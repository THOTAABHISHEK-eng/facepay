'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { EyeOff, Lock, QrCode } from 'lucide-react';
import PaymentReviewPanel from '@/components/PaymentReviewPanel';
import { CheckBalanceModal } from '@/components/CheckBalanceModal';
import { useBalancePrivacy } from '@/components/AppProviders';
import { apiGet, apiPost } from '@/lib/client-api';
import { getBiometricSetupStatus } from '@/lib/biometrics';
import { useCustomerSensitiveFlow } from '@/lib/customer-experience';
import {
  MAX_AMOUNT,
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
  Profile,
  Recipient,
  Wallet,
} from '@/lib/types';
import styles from './DesktopExperience.module.css';
import { cx, Notice, PageHeader, Panel } from './DesktopUi';

const AirWritingScanner = dynamic(() => import('@/components/AirWritingScanner'), {
  ssr: false,
  loading: () => <div className={styles.scannerLoader}>Loading the optional air-writing helper…</div>,
});

const QrScanner = dynamic(() => import('@/components/QrScanner'), {
  ssr: false,
  loading: () => <div className={styles.scannerLoader}>Loading the QR reader…</div>,
});

type LookupResponse = { recipient: Recipient };

/**
 * Desktop Send FPC flow: recipient lookup / QR / request link entry, accessible
 * whole-number amount and optional note, a live summary, then a server-created
 * intent reviewed through the unchanged PaymentReviewPanel (face, palm, and
 * confirmation gesture in order).
 */
export default function DesktopSend({
  profile,
  wallet,
  active = true,
  onSettled,
  onViewActivity,
  initialRecipientId = '',
  initialRecipientNonce = 0,
}: {
  profile: Profile;
  wallet: Wallet | null;
  active?: boolean;
  onSettled: () => void;
  onViewActivity: () => void;
  initialRecipientId?: string;
  initialRecipientNonce?: number;
}) {
  const router = useRouter();
  const { revealed, secondsLeft, hide, reveal } = useBalancePrivacy();

  const [recipient, setRecipient] = useState<Recipient | null>(null);
  const [lookupId, setLookupId] = useState('');
  const [linkInput, setLinkInput] = useState('');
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

  const bioStatus = getBiometricSetupStatus(profile);
  const setupReady = bioStatus.complete;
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
    setQrOpen(false);
    setFormError(null);
    void lookupRecipient(candidate);
  }, [initialRecipientId, initialRecipientNonce, lookupRecipient]);

  const applyPreset = useCallback((preset: number) => {
    setAmount((previous) => {
      const current = parseInt(previous || '0', 10);
      const base = Number.isFinite(current) ? current : 0;
      return String(Math.min(MAX_AMOUNT, base + preset));
    });
    setFormError(null);
  }, []);

  const handleDetectedText = useCallback(
    (raw: string) => {
      setLookupError(null);
      setFormError(null);
      const text = raw.trim();
      if (!text) {
        setLookupError('The QR code was empty. Try again or enter a FacePay ID manually.');
        return;
      }

      let url: URL | null = null;
      try {
        url = new URL(text, window.location.origin);
      } catch {
        url = null;
      }

      if (url && url.origin !== window.location.origin) {
        setLookupError('That QR code or link points to a different site. Open FacePay and use a FacePay link instead.');
        return;
      }

      if (url) {
        const requestMatch = url.pathname.match(/^\/pay\/request\/([0-9a-f]{64})\/?$/i);
        if (requestMatch) {
          setQrOpen(false);
          router.push(`/pay/request/${requestMatch[1].toLowerCase()}`);
          return;
        }
        if (
          url.pathname === '/pay' ||
          url.pathname === '/customer/dashboard' ||
          url.pathname === '/customer/desktop'
        ) {
          const to = url.searchParams.get('to');
          if (to) {
            setQrOpen(false);
            void lookupRecipient(to);
            return;
          }
        }
      }

      if (/^[0-9a-f]{64}$/i.test(text)) {
        setQrOpen(false);
        router.push(`/pay/request/${text.toLowerCase()}`);
        return;
      }

      if (normalizeFacePayId(text)) {
        setQrOpen(false);
        void lookupRecipient(text);
        return;
      }

      setLookupError('That code or link does not contain a FacePay ID, receive link, or payment request link.');
    },
    [lookupRecipient, router]
  );

  const handleLookup = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    await lookupRecipient(lookupId);
  };

  const handleLinkSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!linkInput.trim()) {
      setLookupError('Paste a FacePay receive link or payment request link first.');
      return;
    }
    handleDetectedText(linkInput);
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

  const handleCreateIntent = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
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
      <div className={styles.reviewWrap}>
        <PaymentReviewPanel
          key={intent.id}
          intent={intent}
          active={active}
          profile={profile}
          onNewPayment={resetAfterPayment}
          onSettled={onSettled}
          onViewActivity={onViewActivity}
        />
      </div>
    );
  }

  const parsedPreview = amount.trim() ? parseFpcAmount(amount) : null;
  const amountValid = parsedPreview?.ok === true;
  const exceedsBalance = amountValid && wallet !== null && parsedPreview.value > balance;
  const cleanNotePreview = note.trim() ? sanitizeNote(note) : null;

  return (
    <>
      <PageHeader
        eyebrow="Payments"
        title="Send FPC"
        description="Look up a recipient, enter a whole number of simulated FPC, then review the details before anything moves. Typing the amount always works — the air-writing helper is optional. Every payment requires face, palm, and confirmation-gesture checks in order on the review screen."
      />

      <div className={styles.stack}>
        <Panel
          title="Recipient"
          description="Step 1 of 2 · Find someone by FacePay ID, QR code, receive link, or merchant request link."
        >
          <div className={styles.stack}>
            <form onSubmit={handleLookup} className={styles.lookupRow} noValidate>
              <div className={styles.lookupField}>
                <label htmlFor="desktop-pay-recipient-id" className={styles.fieldLabel}>
                  Recipient FacePay ID
                </label>
                <input
                  id="desktop-pay-recipient-id"
                  value={lookupId}
                  onChange={(event) => setLookupId(event.target.value)}
                  placeholder="FP-XXXXXXXX"
                  autoComplete="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                  maxLength={11}
                  className={cx(styles.input, styles.inputMono)}
                  aria-describedby="desktop-pay-recipient-hint"
                />
              </div>
              <div className={styles.buttonRow}>
                <button type="submit" disabled={lookupBusy} className={styles.secondaryButton}>
                  {lookupBusy ? 'Looking up…' : 'Look up'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setLookupError(null);
                    setQrOpen((open) => !open);
                  }}
                  aria-expanded={qrOpen}
                  className={styles.secondaryButton}
                >
                  <QrCode size={15} aria-hidden="true" />
                  {qrOpen ? 'Hide QR reader' : 'Scan QR'}
                </button>
              </div>
            </form>

            {active && qrOpen && (
              <QrScanner onDetected={handleDetectedText} onClose={() => setQrOpen(false)} />
            )}

            <form onSubmit={handleLinkSubmit} className={styles.lookupRow} noValidate>
              <div className={styles.lookupField}>
                <label htmlFor="desktop-pay-link" className={styles.fieldLabel}>
                  Receive or request link <span className={styles.fieldLabelMuted}>(optional)</span>
                </label>
                <input
                  id="desktop-pay-link"
                  value={linkInput}
                  onChange={(event) => setLinkInput(event.target.value)}
                  placeholder="Paste a FacePay link or /pay/request/… link"
                  autoComplete="off"
                  spellCheck={false}
                  className={styles.input}
                />
              </div>
              <button type="submit" className={styles.secondaryButton}>
                Use link
              </button>
            </form>

            {lookupError && <Notice tone="error">{lookupError}</Notice>}

            {recipient && (
              <div className={styles.recipientCard}>
                <div>
                  <p className={styles.recipientName}>{recipient.display_name}</p>
                  <p className={styles.recipientMeta}>
                    {recipient.role === 'merchant' ? 'Merchant' : 'Customer'}
                    {recipient.role === 'merchant' && recipient.merchant_id ? ` · ${recipient.merchant_id}` : ''}
                  </p>
                  <p className={styles.recipientId}>{recipient.facepay_id}</p>
                  {recipient.role === 'merchant' && recipient.business_name && (
                    <p className={styles.recipientMeta}>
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
                  className={styles.secondaryButton}
                >
                  Change recipient
                </button>
              </div>
            )}

            <p id="desktop-pay-recipient-hint" className={styles.tiny}>
              Recipient lookup uses a FacePay ID, a same-origin FacePay receive link, a QR code, or a merchant request
              link. Cross-account face lookup is disabled — your face template is used only to verify your own
              payments. Recipient balances are never shown.
            </p>
          </div>
        </Panel>

        <form onSubmit={handleCreateIntent} noValidate>
          <div className={styles.payGrid}>
            <div className={styles.stack}>
              <Panel title="Amount & note" description="Step 2 of 2 · Whole-number FPC only.">
                <div className={styles.stack}>
                  <div>
                    <label htmlFor="desktop-pay-amount" className={styles.fieldLabel}>
                      Amount (FPC)
                    </label>
                    <div className={styles.amountBox}>
                      <input
                        id="desktop-pay-amount"
                        value={amount}
                        onChange={(event) => {
                          setAmount(event.target.value.replace(/[^0-9]/g, ''));
                          setFormError(null);
                        }}
                        inputMode="numeric"
                        pattern="[0-9]*"
                        autoComplete="off"
                        placeholder="0"
                        maxLength={10}
                        aria-describedby="desktop-pay-amount-hint"
                        className={styles.amountInput}
                      />
                      <span className={styles.amountUnit}>FPC</span>
                    </div>
                    <p
                      id="desktop-pay-amount-hint"
                      className={styles.fieldHint}
                      style={exceedsBalance ? { color: 'var(--d-error)' } : undefined}
                    >
                      {parsedPreview && !parsedPreview.ok
                        ? parsedPreview.message
                        : amountValid && revealed
                          ? wallet
                            ? exceedsBalance
                              ? 'Exceeds your available balance.'
                              : 'Within your available balance.'
                            : 'Wallet balance is unavailable; the server still validates the payment.'
                          : amountValid && !revealed
                            ? 'Balance hidden — reveal it from the review summary to compare before review.'
                            : 'Enter a whole number of FPC. No decimals or signs.'}
                    </p>
                  </div>

                  <div className={styles.presetRow} aria-label="Quick amount presets">
                    {[50, 100, 250, 500].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => applyPreset(preset)}
                        className={styles.presetChip}
                      >
                        +{preset} FPC
                      </button>
                    ))}
                  </div>

                  <div>
                    <label htmlFor="desktop-pay-note" className={styles.fieldLabel}>
                      Note <span className={styles.fieldLabelMuted}>(optional)</span>
                    </label>
                    <input
                      id="desktop-pay-note"
                      value={note}
                      onChange={(event) => setNote(event.target.value)}
                      placeholder="e.g. Lunch"
                      maxLength={MAX_NOTE_LENGTH}
                      autoComplete="off"
                      aria-describedby="desktop-pay-note-hint"
                      className={styles.input}
                    />
                    <p id="desktop-pay-note-hint" className={styles.fieldHint}>
                      {note.length}/{MAX_NOTE_LENGTH} characters
                    </p>
                  </div>

                  <div className={styles.helperSection}>
                    <div className={styles.amountHelper}>
                      <p className={styles.tiny} style={{ margin: 0, maxWidth: '58ch' }}>
                        Optional helper: write digits in the air with your camera and finish with{' '}
                        <strong>{gestureLabel(profile.payment_finish_gesture)}</strong>. Recognition can misread
                        digits; check the filled amount before continuing. Typing always works.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setAirOpen((open) => !open);
                          setAirNotice(null);
                        }}
                        aria-expanded={airOpen}
                        className={styles.secondaryButton}
                      >
                        {airOpen ? 'Hide air-writing helper' : 'Show air-writing helper'}
                      </button>
                    </div>

                    {active && airOpen && (
                      <div className={styles.helperBody}>
                        <AirWritingScanner
                          finishGesture={profile.payment_finish_gesture}
                          disabled={creating}
                          onAmountRecognized={handleAmountRecognized}
                        />
                        {airNotice && <Notice tone="info">{airNotice}</Notice>}
                        <p className={styles.tiny} style={{ margin: 0 }}>
                          Air-writing is an experimental amount-entry helper, not a security check. It never authorizes
                          a payment; confirm the amount on the review screen.
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              </Panel>
            </div>

            <Panel
              title="Review summary"
              description="Check the details before the server creates a short-lived review."
              className={styles.summarySticky}
            >
              <div className={styles.stack}>
                <dl className={styles.summaryRows} style={{ margin: 0 }}>
                  <div className={styles.summaryRow}>
                    <dt>Recipient</dt>
                    <dd>
                      {recipient
                        ? `${recipient.display_name} · ${recipient.role === 'merchant' ? 'Merchant' : 'Customer'}`
                        : 'Not selected'}
                    </dd>
                  </div>
                  <div className={styles.summaryRow}>
                    <dt>Amount</dt>
                    <dd className={styles.summaryAmount}>
                      {amountValid
                        ? formatFpc(parsedPreview.value)
                        : parsedPreview && !parsedPreview.ok
                          ? 'Invalid amount'
                          : 'Not entered'}
                    </dd>
                  </div>
                  <div className={styles.summaryRow}>
                    <dt>Note</dt>
                    <dd>{cleanNotePreview || (note.trim() ? '—' : 'No note')}</dd>
                  </div>
                </dl>

                <div className={styles.helperSection} style={{ marginTop: 0 }}>
                  <div className={styles.inlineRow}>
                    <div>
                      <p className={styles.fieldLabel} style={{ marginBottom: 3 }}>
                        Available balance
                      </p>
                      <p className={styles.mono} style={{ margin: 0, fontSize: 15, fontWeight: 800 }}>
                        {wallet ? (revealed ? formatFpc(wallet.balance) : '•••• FPC') : 'Unavailable'}
                      </p>
                    </div>
                    {wallet ? (
                      revealed ? (
                        <button type="button" onClick={hide} className={styles.secondaryButton}>
                          <EyeOff size={15} aria-hidden="true" /> Hide · {secondsLeft}s
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setBalanceModalOpen(true)}
                          className={styles.secondaryButton}
                        >
                          <Lock size={15} aria-hidden="true" /> Check balance
                        </button>
                      )
                    ) : null}
                  </div>
                  {wallet && !revealed && (
                    <p className={styles.fieldHint}>
                      Hidden by default. Revealing requires face, palm, and gesture verification and auto-hides after
                      10 seconds.
                    </p>
                  )}
                </div>

                {!setupReady && (
                  <Notice tone="warning">
                    Complete gesture, face, and palm enrollment before creating a review.{' '}
                    <Link href="/enroll-face" className={styles.linkButton}>
                      Open biometric setup
                    </Link>
                  </Notice>
                )}

                {formError && <Notice tone="error">{formError}</Notice>}

                <button
                  type="submit"
                  disabled={creating || !setupReady}
                  className={styles.primaryButton}
                >
                  {creating ? 'Creating review…' : 'Review payment'}
                </button>
                <p className={styles.tiny} style={{ margin: 0 }}>
                  This only creates a review. No FPC moves until you verify face, palm, and gesture in order and
                  confirm it on the review screen. Retries reuse the same request key after a server status check.
                </p>
              </div>
            </Panel>
          </div>
        </form>
      </div>

      <CheckBalanceModal
        open={balanceModalOpen}
        faceEnrolled={Boolean(profile.face_enrolled)}
        palmEnrolled={Boolean(profile.palm_enrolled)}
        gestureEnrolled={Boolean(profile.gesture_enrolled)}
        gestureType={profile.gesture_enrolled_type ?? null}
        onClose={() => setBalanceModalOpen(false)}
        onReveal={(method) => reveal(method)}
      />
    </>
  );
}
