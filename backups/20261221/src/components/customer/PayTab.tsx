'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import PaymentReviewPanel from '@/components/PaymentReviewPanel';
import { apiGet, apiPost } from '@/lib/client-api';
import {
  MAX_NOTE_LENGTH,
  formatFpc,
  normalizeFacePayId,
  parseFpcAmount,
  parseRecognizedAmount,
  sanitizeNote,
} from '@/lib/fpc';
import { gestureLabel } from '@/lib/payments';
import type {
  CreateIntentResponse,
  CreatedPaymentIntent,
  FaceMatch,
  Profile,
  Recipient,
  Wallet,
} from '@/lib/types';
import {
  Alert,
  Card,
  FaceMarkIcon,
  PageIntro,
  QrIcon,
  inputClass,
  labelClass,
  primaryButtonClass,
  secondaryButtonClass,
} from '@/components/ui';

const FaceScanner = dynamic(() => import('@/components/FaceScanner'), {
  ssr: false,
  loading: () => (
    <div className="flex aspect-[4/3] items-center justify-center rounded-xl border border-line bg-canvas text-sm text-muted">
      Loading the optional face demo…
    </div>
  ),
});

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
type FaceMatchResponse = { matches: FaceMatch[] };

/**
 * Customer "Pay" tab: pick a recipient (FacePay ID or optional face lookup
 * demo), enter an amount, then review and confirm a server-created intent.
 * Face and air-writing helpers only fill the form; neither can authorize a
 * payment.
 */
export default function PayTab({
  profile,
  wallet,
  onSettled,
  onViewActivity,
  initialRecipientId = '',
}: {
  profile: Profile;
  wallet: Wallet | null;
  onSettled: () => void;
  onViewActivity: () => void;
  initialRecipientId?: string;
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

  const [facePanelOpen, setFacePanelOpen] = useState(false);
  const [faceMatches, setFaceMatches] = useState<FaceMatch[] | null>(null);
  const [faceBusy, setFaceBusy] = useState(false);
  const [faceError, setFaceError] = useState<string | null>(null);
  const [faceNotice, setFaceNotice] = useState<string | null>(null);
  const [airOpen, setAirOpen] = useState(false);
  const [airNotice, setAirNotice] = useState<string | null>(null);
  const [qrOpen, setQrOpen] = useState(false);
  const autoLookupRef = useRef<string | null>(null);
  const router = useRouter();

  const consentActive = Boolean(profile.biometric_consent_at && !profile.biometric_consent_revoked_at);
  const faceReady = consentActive && profile.face_enrolled;
  const balance = wallet?.balance ?? 0;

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
    if (autoLookupRef.current === candidate) return;
    autoLookupRef.current = candidate;
    setLookupId(candidate);
    void lookupRecipient(candidate);
  }, [initialRecipientId, lookupRecipient]);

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

  const handleFaceCapture = async (embedding: number[]) => {
    setFaceError(null);
    setFaceNotice(null);
    setFaceMatches(null);
    setFaceBusy(true);
    const result = await apiPost<FaceMatchResponse>('/api/faces/match', { embedding });
    setFaceBusy(false);
    if (!result.ok) {
      setFaceError(result.message);
      return;
    }
    setFaceMatches(Array.isArray(result.data.matches) ? result.data.matches : []);
  };

  const chooseMatch = (match: FaceMatch) => {
    setRecipient({
      facepay_id: match.facepay_id,
      display_name: match.display_name,
      role: match.role,
      business_name: match.business_name,
      business_category: null,
      merchant_id: match.merchant_id,
    });
    setLookupId(match.facepay_id);
    setLookupError(null);
    setFacePanelOpen(false);
    setFaceMatches(null);
    setFaceError(null);
    setFaceNotice(`Selected ${match.display_name}. Check the recipient details before continuing.`);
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
        description="Choose a recipient, enter a whole number of simulated FPC, then review the details before anything moves. Typing the amount manually always works — camera helpers are optional."
      />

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

        {qrOpen && <QrScanner onDetected={handleQrDetected} onClose={() => setQrOpen(false)} />}

        {lookupError && <Alert tone="error">{lookupError}</Alert>}
        {faceNotice && <Alert tone="success">{faceNotice}</Alert>}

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
                  setFaceNotice(null);
                }}
                className="rounded-lg border border-line bg-surface px-3 py-2 text-xs font-semibold text-muted hover:border-brand/35 hover:text-ink"
              >
                Change recipient
              </button>
            </div>
          </div>
        )}

        {/* Optional face lookup demo */}
        <div className="border-t border-line pt-4">
          {!faceReady ? (
            <p className="text-xs leading-5 text-muted">
              Optional face lookup demo:{' '}
              {!consentActive
                ? 'not enabled. Turn it on only if you want to suggest recipients from a face template.'
                : 'consent is recorded, but no face template is enrolled yet.'}{' '}
              <Link href="/enroll-face" className="font-semibold text-brand hover:underline">
                {!consentActive ? 'Learn about the optional face demo' : 'Enroll a face template'}
              </Link>
            </p>
          ) : (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="flex items-start gap-2 text-xs leading-5 text-muted">
                  <FaceMarkIcon className="mt-0.5 h-4 w-4 shrink-0 text-brand" />
                  Optional: suggest a recipient by face template (demo only — not identity verification). You still
                  choose the recipient and confirm the payment yourself.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setFacePanelOpen((open) => !open);
                    setFaceError(null);
                    setFaceMatches(null);
                  }}
                  aria-expanded={facePanelOpen}
                  className="rounded-lg border border-line bg-surface px-3 py-2 text-xs font-semibold text-muted hover:border-brand/35 hover:text-ink"
                >
                  {facePanelOpen ? 'Hide face lookup demo' : 'Use face lookup demo'}
                </button>
              </div>

              {facePanelOpen && (
                <div className="space-y-3 rounded-xl border border-line bg-canvas/70 p-4">
                  {faceError && <Alert tone="error">{faceError}</Alert>}
                  <FaceScanner
                    disabled={faceBusy}
                    samples={1}
                    buttonLabel={faceBusy ? 'Looking up…' : 'Capture & suggest recipients'}
                    onCapture={handleFaceCapture}
                  />
                  {faceMatches !== null && faceMatches.length === 0 && (
                    <Alert tone="info">
                      No enrolled face template matched closely enough. Use a FacePay ID instead — you can always pay
                      without the face demo.
                    </Alert>
                  )}
                  {faceMatches !== null && faceMatches.length > 0 && (
                    <div className="space-y-2">
                      <p className="text-xs font-semibold uppercase tracking-wide text-muted">Suggested recipients</p>
                      <ul className="space-y-2">
                        {faceMatches.map((match) => (
                          <li key={match.facepay_id}>
                            <button
                              type="button"
                              onClick={() => chooseMatch(match)}
                              className="flex w-full flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-surface px-4 py-3 text-left transition hover:border-brand/35 hover:bg-soft-blue/40"
                            >
                              <span>
                                <span className="block text-sm font-semibold text-ink">{match.display_name}</span>
                                <span className="mt-0.5 block text-xs text-muted">
                                  {match.role === 'merchant' ? 'Merchant' : 'Customer'} · {match.facepay_id}
                                  {match.role === 'merchant' && match.business_name ? ` · ${match.business_name}` : ''}
                                </span>
                              </span>
                              <span className="text-xs font-semibold text-brand">Use this recipient</span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </Card>

      {/* Step 2 — amount and note */}
      <Card>
        <form onSubmit={handleCreateIntent} className="space-y-4" noValidate>
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-brand">Step 2</p>
            <h3 className="mt-1 text-base font-bold text-ink">Amount and note</h3>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="pay-amount" className={labelClass}>
                Amount (FPC)
              </label>
              <input
                id="pay-amount"
                value={amount}
                onChange={(e) => {
                  setAmount(e.target.value);
                  setFormError(null);
                }}
                inputMode="numeric"
                pattern="[0-9]*"
                autoComplete="off"
                placeholder="0"
                maxLength={10}
                aria-describedby="pay-amount-hint"
                className={inputClass}
              />
              <p id="pay-amount-hint" className="mt-1.5 text-xs text-muted">
                Whole number, 1 FPC or more. Available: {formatFpc(balance)} (simulated).
              </p>
              {exceedsBalance && (
                <p className="mt-1.5 text-xs font-medium text-warning">
                  That is more than your available balance — the server will decline it.
                </p>
              )}
            </div>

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
                Visible to both sides on the receipt. {note.length}/{MAX_NOTE_LENGTH}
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

            {airOpen && (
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
            <button type="submit" disabled={creating} className={primaryButtonClass}>
              {creating ? 'Creating review…' : 'Review payment'}
            </button>
            <p className="text-xs leading-5 text-muted">
              This only creates a review. No FPC moves until you confirm it.
            </p>
          </div>
        </form>
      </Card>
    </div>
  );
}
