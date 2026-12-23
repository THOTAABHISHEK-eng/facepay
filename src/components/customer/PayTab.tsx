'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { EyeOff, Lock } from 'lucide-react';
import PaymentReviewPanel from '@/components/PaymentReviewPanel';
import { PaymentKeypad } from '@/components/PaymentKeypad';
import BiometricSetupCard from '@/components/BiometricSetupCard';
import { CheckBalanceModal } from '@/components/CheckBalanceModal';
import { AnimatedNumber } from '@/components/AnimatedPrimitives';
import { useBalancePrivacy } from '@/components/AppProviders';
import { apiGet, apiPost } from '@/lib/client-api';
import { getBiometricSetupStatus } from '@/lib/biometrics';
import { useCustomerSensitiveFlow } from '@/lib/customer-experience';
import {
  MAX_AMOUNT,
  MAX_NOTE_LENGTH,
  normalizeFacePayId,
  parseFpcAmount,
  parseRecognizedAmount,
  sanitizeNote,
} from '@/lib/fpc';
import { gestureLabel } from '@/lib/payments';
import type {
  CreateIntentResponse,
  CreatedPaymentIntent,
  Profile,
  Recipient,
  Wallet,
} from '@/lib/types';
import {
  Alert,
  Card,
  PageIntro,
  QrIcon,
  WalletIcon,
  inputClass,
  labelClass,
  primaryButtonClass,
  secondaryButtonClass,
} from '@/components/ui';

const AirWritingScanner = dynamic(() => import('@/components/AirWritingScanner'), {
  ssr: false,
  loading: () => (
    <div className="flex aspect-[4/3] items-center justify-center rounded-xl border border-line bg-canvas text-sm text-muted">
      Loading the optional air-writing helper…
    </div>
  ),
});

const QrScanner = dynamic(() => import('@/components/QrScanner'), {
  ssr: false,
  loading: () => (
    <div className="flex aspect-video items-center justify-center rounded-xl border border-line bg-canvas text-sm text-muted">
      Loading the QR reader…
    </div>
  ),
});

type LookupResponse = { recipient: Recipient };

/**
 * Customer "Pay" tab: pick a recipient (FacePay ID, QR, or request link),
 * enter an amount, then review and confirm a server-created intent. Every
 * payment requires face, palm, and confirmation-gesture verification at the
 * review step. The optional air-writing helper only fills the form; it can
 * never authorize a payment.
 */
export default function PayTab({
  profile,
  wallet,
  active = true,
  onSettled,
  onViewActivity,
  initialRecipientId = '',
  initialRecipientNonce = 0,
  scanRequestToken = 0,
}: {
  profile: Profile;
  wallet: Wallet | null;
  /** False while another dashboard tab is active. Scanners unmount so cameras stop. */
  active?: boolean;
  onSettled: () => void;
  onViewActivity: () => void;
  initialRecipientId?: string;
  initialRecipientNonce?: number;
  scanRequestToken?: number;
}) {
  const [recipient, setRecipient] = useState<Recipient | null>(null);
  const [lookupId, setLookupId] = useState('');
  const [lookupBusy, setLookupBusy] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);

  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [intent, setIntent] = useState<CreatedPaymentIntent | null>(null);

  const [airOpen, setAirOpen] = useState(false);
  const [airNotice, setAirNotice] = useState<string | null>(null);
  const [qrOpen, setQrOpen] = useState(false);
  const [balanceModalOpen, setBalanceModalOpen] = useState(false);
  const autoLookupKeyRef = useRef<string | null>(null);
  const lastScanRequestRef = useRef(0);
  const router = useRouter();

  const { revealed, secondsLeft, hide, reveal } = useBalancePrivacy();
  const biometricStatus = getBiometricSetupStatus(profile);
  const setupReady = biometricStatus.complete;
  const balance = wallet?.balance ?? 0;

  // Keep the current workspace mounted if the viewport crosses the breakpoint
  // while a payment is being created/reviewed or a camera helper is open.
  useCustomerSensitiveFlow(
    creating || intent !== null || (active && (qrOpen || airOpen)),
    'customer-payment'
  );

  const lookupRecipient = useCallback(
    async (raw: string): Promise<Recipient | null> => {
      setLookupError(null);
      const normalized = normalizeFacePayId(raw);
      if (!normalized) {
        setLookupError('Enter a FacePay ID in the format FP-XXXXXXXX.');
        return null;
      }
      if (profile.facepay_id && normalized === profile.facepay_id) {
        setLookupError('That is your own FacePay ID. Enter someone else’s.');
        return null;
      }

      setLookupBusy(true);
      const result = await apiGet<LookupResponse>(
        `/api/recipients/lookup?facepay_id=${encodeURIComponent(normalized)}`
      );
      setLookupBusy(false);
      if (!result.ok) {
        setRecipient(null);
        setLookupError(
          result.code === 'NOT_FOUND'
            ? 'No account was found for that FacePay ID. Check the characters and try again.'
            : result.message
        );
        return null;
      }
      setRecipient(result.data.recipient);
      setLookupId(result.data.recipient.facepay_id);
      return result.data.recipient;
    },
    [profile.facepay_id]
  );

  useEffect(() => {
    const candidate = normalizeFacePayId(initialRecipientId);
    if (!candidate) return;
    const key = `${candidate}:${initialRecipientNonce}`;
    if (autoLookupKeyRef.current === key) return;
    autoLookupKeyRef.current = key;
    setLookupId(candidate);
    void lookupRecipient(candidate);
  }, [initialRecipientId, initialRecipientNonce, lookupRecipient]);

  // Home "Scan QR" asks the Pay tab to open its QR reader once.
  useEffect(() => {
    if (!active || !scanRequestToken || scanRequestToken === lastScanRequestRef.current) return;
    lastScanRequestRef.current = scanRequestToken;
    setFormError(null);
    setAirOpen(false);
    setQrOpen(true);
  }, [active, scanRequestToken]);

  const applyPreset = useCallback((preset: number) => {
    setAmount((prev) => {
      const current = parseInt(prev || '0', 10);
      const base = Number.isFinite(current) ? current : 0;
      return String(Math.min(MAX_AMOUNT, base + preset));
    });
    setFormError(null);
  }, []);

  const handleQrDetected = useCallback(
    (raw: string) => {
      setQrOpen(false);
      setFormError(null);
      const text = raw.trim();
      if (!text) {
        setFormError('The QR code was empty. Try again or enter a FacePay ID manually.');
        return;
      }

      let url: URL | null = null;
      try {
        url = new URL(text, window.location.origin);
      } catch {
        url = null;
      }

      if (url && url.origin !== window.location.origin) {
        setFormError('That QR code points to a different site. Open FacePay and scan a FacePay code instead.');
        return;
      }

      if (url) {
        const requestMatch = url.pathname.match(/^\/pay\/request\/([0-9a-f]{64})\/?$/i);
        if (requestMatch) {
          router.push(`/pay/request/${requestMatch[1].toLowerCase()}`);
          return;
        }
        if (url.pathname === '/pay' || url.pathname === '/customer/dashboard') {
          const to = url.searchParams.get('to');
          if (to) {
            void lookupRecipient(to);
            return;
          }
        }
      }

      if (/^[0-9a-f]{64}$/i.test(text)) {
        router.push(`/pay/request/${text.toLowerCase()}`);
        return;
      }

      if (normalizeFacePayId(text)) {
        void lookupRecipient(text);
        return;
      }

      setFormError('That QR code does not contain a FacePay ID or payment request link.');
    },
    [lookupRecipient, router]
  );

  const handleLookup = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    await lookupRecipient(lookupId);
  };

  const handleAmountRecognized = useCallback((recognized: string) => {
    const value = parseRecognizedAmount(recognized);
    if (value === null) {
      setAirNotice('Could not read a valid whole-number amount. Enter it manually.');
      return;
    }
    setAmount(String(value));
    setFormError(null);
    setAirNotice(`Filled ${value} FPC from the optional air-writing helper. Check the amount before continuing.`);
  }, []);

  const handleCreateIntent = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFormError(null);

    if (!setupReady) {
      setFormError('Complete gesture, face, and palm enrollment before starting a payment.');
      return;
    }
    if (!recipient) {
      setFormError('Look up a recipient first.');
      return;
    }
    const parsedAmount = parseFpcAmount(amount);
    if (!parsedAmount.ok) {
      setFormError(parsedAmount.message);
      return;
    }
    const cleanNote = note.trim() ? sanitizeNote(note) : null;

    setCreating(true);
    const result = await apiPost<CreateIntentResponse>('/api/payments/intents', {
      recipient_facepay_id: recipient.facepay_id,
      amount: parsedAmount.value,
      note: cleanNote,
    });
    setCreating(false);

    if (!result.ok) {
      setFormError(result.message);
      return;
    }
    setIntent(result.data.intent);
  };

  const resetAfterPayment = () => {
    setIntent(null);
    setAmount('');
    setNote('');
    setFormError(null);
    setAirNotice(null);
    onSettled();
  };

  if (intent) {
    return (
      <PaymentReviewPanel
        key={intent.id}
        intent={intent}
        active={active}
        profile={profile}
        onNewPayment={resetAfterPayment}
        onSettled={onSettled}
        onViewActivity={onViewActivity}
      />
    );
  }

  const parsedPreview = amount.trim() ? parseFpcAmount(amount) : null;
  const exceedsBalance = parsedPreview?.ok === true && parsedPreview.value > balance;

  return (
    <div className="space-y-5">
      <PageIntro
        eyebrow="Send"
        title="Pay someone"
        description="Choose a recipient, enter a whole number of simulated FPC, then review the details before anything moves. Every payment requires face, palm, and confirmation-gesture verification on the review screen. Typing the amount manually always works — the air-writing helper is optional."
      />

      <Card className="flex flex-wrap items-center justify-between gap-3 py-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">Available balance</p>
          {revealed ? (
            <p className="mt-0.5 text-2xl font-extrabold tracking-tight text-ink">
              <AnimatedNumber value={balance} suffix="FPC" />
            </p>
          ) : (
            <p className="mt-0.5 font-mono text-2xl font-extrabold tracking-[0.16em] text-ink">•••• FPC</p>
          )}
          {!revealed && (
            <p className="mt-1 text-[11px] leading-5 text-muted">
              Hidden by default. Reveal requires face, palm, and gesture verification.
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {revealed ? (
            <button
              type="button"
              onClick={hide}
              className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-3 py-1.5 text-xs font-semibold text-ink transition hover:border-brand/40 hover:bg-soft-blue"
            >
              <EyeOff className="h-3.5 w-3.5" /> Hide · {secondsLeft}s
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setBalanceModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-full border border-brand/30 bg-soft-blue px-3.5 py-1.5 text-xs font-bold text-brand-strong transition hover:border-brand/50"
            >
              <Lock className="h-3.5 w-3.5" /> Check balance
            </button>
          )}
        </div>
      </Card>

      {!setupReady && <BiometricSetupCard profile={profile} />}

      {/* Step 1 — recipient */}
      <Card className="space-y-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-brand">Step 1</p>
          <h3 className="mt-1 text-base font-bold text-ink">Recipient</h3>
        </div>

        <form onSubmit={handleLookup} className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="flex-1">
            <label htmlFor="pay-recipient-id" className={labelClass}>
              Recipient FacePay ID
            </label>
            <input
              id="pay-recipient-id"
              value={lookupId}
              onChange={(e) => setLookupId(e.target.value)}
              placeholder="FP-XXXXXXXX"
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              maxLength={11}
              className={inputClass}
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={lookupBusy} className={secondaryButtonClass}>
              {lookupBusy ? 'Looking up…' : 'Look up'}
            </button>
            <button
              type="button"
              onClick={() => setQrOpen((open) => !open)}
              aria-expanded={qrOpen}
              className={secondaryButtonClass}
            >
              <QrIcon className="h-4 w-4" />
              {qrOpen ? 'Hide QR reader' : 'Scan QR'}
            </button>
          </div>
        </form>

        {active && qrOpen && <QrScanner onDetected={handleQrDetected} onClose={() => setQrOpen(false)} />}

        {lookupError && <Alert tone="error">{lookupError}</Alert>}

        {recipient && (
          <div className="rounded-xl border border-brand/20 bg-soft-blue/60 p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-muted">Recipient</p>
                <p className="mt-0.5 text-base font-bold text-ink">{recipient.display_name}</p>
                <p className="mt-0.5 text-xs text-muted">
                  {recipient.role === 'merchant' ? 'Merchant' : 'Customer'} · {recipient.facepay_id}
                  {recipient.role === 'merchant' && recipient.merchant_id ? ` · ${recipient.merchant_id}` : ''}
                </p>
                {recipient.role === 'merchant' && recipient.business_name && (
                  <p className="mt-0.5 text-xs text-muted">
                    {recipient.business_name}
                    {recipient.business_category ? ` · ${recipient.business_category}` : ''}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  setRecipient(null);
                  setLookupError(null);
                }}
                className="rounded-lg border border-line bg-surface px-3 py-2 text-xs font-semibold text-muted hover:border-brand/35 hover:text-ink"
              >
                Change recipient
              </button>
            </div>
          </div>
        )}

        <p className="text-xs leading-5 text-muted">
          Recipient selection uses a FacePay ID, receive link, QR code, or merchant request link. Face lookup across
          other accounts is disabled — your face template is used only to verify your own payments.
        </p>
      </Card>

      {/* Step 2 — amount and note */}
      <Card>
        <form onSubmit={handleCreateIntent} className="space-y-4" noValidate>
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-brand">Step 2</p>
            <h3 className="mt-1 text-base font-bold text-ink">Amount and note</h3>
          </div>

          <div className="space-y-4">
            <div className="rounded-2xl border border-line bg-canvas p-5 text-center">
              <label htmlFor="pay-amount" className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">
                Amount (FPC)
              </label>
              <div className="mt-2 flex items-baseline justify-center gap-2">
                <input
                  id="pay-amount"
                  value={amount}
                  onChange={(e) => {
                    setAmount(e.target.value.replace(/[^0-9]/g, ''));
                    setFormError(null);
                  }}
                  inputMode="numeric"
                  pattern="[0-9]*"
                  autoComplete="off"
                  placeholder="0"
                  maxLength={9}
                  aria-describedby="pay-amount-hint"
                  className="w-44 bg-transparent text-center font-mono text-5xl font-extrabold tracking-tight text-ink outline-none placeholder:text-muted/35"
                />
                <span className="text-sm font-bold text-muted">FPC</span>
              </div>

              {parsedPreview?.ok === true && revealed && (
                <div className="mx-auto mt-3 max-w-xs">
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        exceedsBalance
                          ? 'bg-error'
                          : parsedPreview.value / Math.max(1, balance) > 0.75
                            ? 'bg-warning'
                            : 'bg-teal'
                      }`}
                      style={{
                        width: `${Math.min(100, Math.round((parsedPreview.value / Math.max(1, balance)) * 100))}%`,
                      }}
                    />
                  </div>
                  <p id="pay-amount-hint" className={`mt-1.5 text-[11px] font-medium ${exceedsBalance ? 'text-error' : 'text-muted'}`}>
                    {exceedsBalance ? 'Exceeds available balance.' : 'Within your wallet balance.'}
                  </p>
                </div>
              )}
              {(!parsedPreview?.ok || !revealed) && (
                <p id="pay-amount-hint" className="mt-2 text-[11px] text-muted">
                  {parsedPreview?.ok === true
                    ? 'Balance hidden — reveal it to compare before review.'
                    : 'Whole FPC only. Choose a recipient, then enter the amount.'}
                </p>
              )}
            </div>

            <PaymentKeypad
              value={amount}
              onChange={(next) => {
                setAmount(next);
                setFormError(null);
              }}
              disabled={creating}
              presets={[50, 100, 250, 500]}
              onPreset={applyPreset}
            />

            <div>
              <label htmlFor="pay-note" className={labelClass}>
                Note <span className="font-normal text-muted">(optional)</span>
              </label>
              <input
                id="pay-note"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="e.g. Lunch"
                maxLength={MAX_NOTE_LENGTH}
                autoComplete="off"
                aria-describedby="pay-note-hint"
                className={inputClass}
              />
              <p id="pay-note-hint" className="mt-1.5 text-xs text-muted">
                {note.length}/{MAX_NOTE_LENGTH}
              </p>
            </div>
          </div>

          {/* Optional air-writing helper */}
          <div className="border-t border-line pt-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="max-w-xl text-xs leading-5 text-muted">
                Optional helper: write digits in the air with your camera and finish with{' '}
                <span className="font-semibold text-ink">{gestureLabel(profile.payment_finish_gesture)}</span>. OCR
                suggests an amount that you must check and confirm before it fills the field. You can always type it
                instead.
              </p>
              <button
                type="button"
                onClick={() => {
                  setAirOpen((open) => !open);
                  setAirNotice(null);
                }}
                aria-expanded={airOpen}
                className="rounded-lg border border-line bg-surface px-3 py-2 text-xs font-semibold text-muted hover:border-brand/35 hover:text-ink"
              >
                {airOpen ? 'Hide air-writing helper' : 'Show air-writing helper'}
              </button>
            </div>

            {active && airOpen && (
              <div className="mt-3 space-y-3 rounded-xl border border-line bg-canvas/70 p-4">
                <AirWritingScanner
                  finishGesture={profile.payment_finish_gesture}
                  disabled={creating}
                  onAmountRecognized={handleAmountRecognized}
                />
                {airNotice && <Alert tone="info">{airNotice}</Alert>}
                <p className="text-xs leading-5 text-muted">
                  Air-writing is an experimental helper, not a security check. Recognition can misread digits — always
                  check the filled amount, and confirm the payment on the review screen.
                </p>
              </div>
            )}
          </div>

          {formError && <Alert tone="error">{formError}</Alert>}

          <div className="flex flex-wrap items-center gap-4">
            <button type="submit" disabled={creating || !setupReady} className={primaryButtonClass}>
              {creating ? 'Creating review…' : 'Review payment'}
            </button>
            <p className="text-xs leading-5 text-muted">
              This only creates a review. No FPC moves until you verify face, palm, and gesture in order and confirm it.
            </p>
          </div>
        </form>
      </Card>

      <CheckBalanceModal
        open={balanceModalOpen}
        faceEnrolled={Boolean(profile.face_enrolled)}
        palmEnrolled={Boolean(profile.palm_enrolled)}
        gestureEnrolled={Boolean(profile.gesture_enrolled)}
        gestureType={profile.gesture_enrolled_type ?? null}
        onClose={() => setBalanceModalOpen(false)}
        onReveal={(method) => reveal(method)}
      />
    </div>
  );
}
