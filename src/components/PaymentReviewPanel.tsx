'use client';

import { useCallback, useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { EyeOff, Lock, Share2 } from 'lucide-react';
import { apiDelete, apiGet, apiPost } from '@/lib/client-api';
import { AnimatedCheckmark } from '@/components/AnimatedPrimitives';
import { useBalancePrivacy, useToast } from '@/components/AppProviders';
import { CheckBalanceModal } from '@/components/CheckBalanceModal';
import CopyButton from '@/components/CopyButton';
import { preloadHandLandmarker } from '@/lib/biometric-models';
import { formatFpc, generateUuid, SIMULATION_NOTICE } from '@/lib/fpc';
import {
  canConfirmIntent,
  errorEndsReview,
  errorRequiresStatusCheck,
  secondsUntil,
  statusTone,
  transactionStatusLabel,
} from '@/lib/payments';
import type {
  BiometricChallengeResponse,
  BiometricStepResponse,
  ConfirmIntentResponse,
  CreatedPaymentIntent,
  GetIntentResponse,
  Profile,
} from '@/lib/types';
import {
  Alert,
  StatusPill,
  dangerButtonClass,
  formatDateTime,
  primaryButtonClass,
  secondaryButtonClass,
} from '@/components/ui';

const FaceScanner = dynamic(() => import('@/components/FaceScanner'), {
  ssr: false,
  loading: () => (
    <div className="flex aspect-[4/3] items-center justify-center rounded-xl border border-line bg-canvas text-sm text-muted">
      Loading face scanner…
    </div>
  ),
});

const PalmVerificationScanner = dynamic(() => import('@/components/PalmVerificationScanner'), {
  ssr: false,
  loading: () => (
    <div className="flex aspect-[4/3] items-center justify-center rounded-xl border border-line bg-canvas text-sm text-muted">
      Loading palm-landmark scanner…
    </div>
  ),
});

const HandGestureScanner = dynamic(() => import('@/components/HandGestureScanner'), {
  ssr: false,
  loading: () => (
    <div className="flex aspect-[4/3] items-center justify-center rounded-xl border border-line bg-canvas text-sm text-muted">
      Loading confirmation-gesture scanner…
    </div>
  ),
});

type Phase = 'review' | 'submitting' | 'cancelling' | 'completed' | 'cancelled' | 'dead';
type BiometricStep = 'face' | 'palm' | 'gesture';

const BIOMETRIC_STEPS: ReadonlyArray<{ id: BiometricStep; title: string; detail: string }> = [
  { id: 'face', title: '1 · Face', detail: 'Match your enrolled face template' },
  { id: 'palm', title: '2 · Open palm', detail: 'Match your enrolled palm geometry' },
  { id: 'gesture', title: '3 · Gesture', detail: 'Deliberate thumbs-up or open palm' },
];

function normalizeStep(value: unknown): BiometricStep | null {
  return value === 'face' || value === 'palm' || value === 'gesture' ? value : null;
}

function nextStepAfter(step: BiometricStep): BiometricStep | null {
  if (step === 'face') return 'palm';
  if (step === 'palm') return 'gesture';
  return null;
}

type ConfirmedPayment = {
  transactionId: string;
  reference: string;
  amount: number;
  replayed: boolean;
  fromStatusCheck: boolean;
  transactionStatus: string;
  completedAt: string | null;
  senderBalance: number | null;
  recipientName: string;
  recipientFacepayId: string;
  recipientRole: string;
  requestStatus: string | null;
};

function formatCountdown(totalSeconds: number): string {
  const safe = Math.max(0, totalSeconds);
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

/**
 * Review-and-confirm panel for a server-created payment intent.
 *
 * Every payment requires three server-verified checks in order: face, open
 * palm, then a deliberate confirmation gesture. The browser submits only
 * embeddings/landmarks for each step; the database decides each result and
 * records short-lived one-time proofs bound to this intent. Confirm sends only
 * the server-issued challenge and a payer-scoped idempotency key generated once
 * per reviewed intent. Retries reuse the same key; after an unknown network
 * result the panel checks server status before suggesting a retry.
 *
 * Mount with `key={intent.id}` so state resets when a new intent is created.
 */
export default function PaymentReviewPanel({
  intent,
  active = true,
  profile,
  onNewPayment,
  onSettled,
  onViewActivity,
}: {
  intent: CreatedPaymentIntent;
  /** When false (for example the customer switched dashboard tabs), scanners unmount and stop the camera. */
  active?: boolean;
  /** Used only for the optional balance-privacy self-check launched from this review. */
  profile?: Profile;
  onNewPayment: () => void;
  onSettled?: () => void;
  onViewActivity?: () => void;
}) {
  const { revealed, secondsLeft, hide, reveal } = useBalancePrivacy();
  const { toast } = useToast();
  const [balanceModalOpen, setBalanceModalOpen] = useState(false);
  const [shareSupported, setShareSupported] = useState(false);
  const [phase, setPhase] = useState<Phase>('review');
  const [idempotencyKey] = useState(() => generateUuid());
  const [confirmed, setConfirmed] = useState<ConfirmedPayment | null>(null);
  const [deadMessage, setDeadMessage] = useState<string>('');
  const [error, setError] = useState<{ code?: string; message: string } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [remaining, setRemaining] = useState(() => secondsUntil(intent.expires_at));

  const [verified, setVerified] = useState<Record<BiometricStep, boolean>>({
    face: false,
    palm: false,
    gesture: false,
  });
  const [activeStep, setActiveStep] = useState<BiometricStep | null>('face');
  const [biometricBusy, setBiometricBusy] = useState(false);
  const [biometricError, setBiometricError] = useState<{ code?: string; message: string } | null>(null);

  useEffect(() => {
    const tick = () => setRemaining(secondsUntil(intent.expires_at));
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [intent.expires_at]);

  useEffect(() => {
    setShareSupported(typeof navigator !== 'undefined' && typeof navigator.share === 'function');
  }, []);

  const expired = phase === 'review' && remaining <= 0;
  const busy = phase === 'submitting' || phase === 'cancelling';
  const allVerified = verified.face && verified.palm && verified.gesture;

  const resetAllBiometrics = useCallback(() => {
    setVerified({ face: false, palm: false, gesture: false });
    setActiveStep('face');
    setBiometricError(null);
  }, []);

  const resetFromBiometrics = useCallback((step: BiometricStep) => {
    setVerified((prev) => ({
      face: step === 'face' ? false : prev.face,
      palm: step === 'face' || step === 'palm' ? false : prev.palm,
      gesture: step === 'face' || step === 'palm' || step === 'gesture' ? false : prev.gesture,
    }));
    setActiveStep(step);
  }, []);

  const advanceFrom = useCallback((step: BiometricStep) => {
    setVerified((prev) => ({ ...prev, [step]: true }));
    setActiveStep(nextStepAfter(step));
    setBiometricError(null);
  }, []);

  const verifyStep = useCallback(
    async (step: BiometricStep, body: Record<string, unknown>) => {
      if (biometricBusy || busy) return;
      setBiometricBusy(true);
      setBiometricError(null);
      setError(null);
      setNotice(null);

      // Request a short-lived, intent-bound challenge nonce before verifying.
      const challengeRes = await apiPost<BiometricChallengeResponse>('/api/biometrics/challenge', {
        purpose: `verify_${step}`,
        intent_id: intent.id,
      });
      const payload = challengeRes.ok
        ? { ...body, challenge: challengeRes.data.challenge }
        : body;

      const result = await apiPost<BiometricStepResponse>(
        `/api/payments/intents/${encodeURIComponent(intent.id)}/verify/${step}`,
        payload
      );
      setBiometricBusy(false);

      if (result.ok) {
        if (step === 'face') preloadHandLandmarker();
        advanceFrom(step);
        return;
      }

      if (result.code === 'AUTH_REQUIRED') {
        window.location.href = `/login?next=${encodeURIComponent(window.location.pathname + window.location.search)}`;
        return;
      }

      if (result.code === 'BIOMETRIC_REPLAY') {
        // The server already holds a valid one-time proof for this step.
        advanceFrom(step);
        return;
      }

      if (result.code === 'BIOMETRIC_EXPIRED') {
        resetFromBiometrics(normalizeStep(result.step) ?? step);
        setBiometricError({ code: result.code, message: result.message });
        return;
      }

      if (result.code === 'BIOMETRIC_SEQUENCE') {
        resetAllBiometrics();
        setBiometricError({ code: result.code, message: result.message });
        return;
      }

      if (result.code === 'NOT_FOUND') {
        setDeadMessage('This payment is no longer available. Start a new payment to try again.');
        setPhase('dead');
        return;
      }

      if (errorEndsReview(result.code)) {
        setDeadMessage(result.message);
        setPhase('dead');
        setBiometricError(null);
        return;
      }

      // BIOMETRIC_FAILED (mismatch/invalid capture) keeps earlier verified
      // steps and lets the customer retry the current step.
      setBiometricError({ code: result.code, message: result.message });
    },
    [advanceFrom, biometricBusy, busy, intent.id, resetAllBiometrics, resetFromBiometrics]
  );

  const handleFaceCapture = useCallback(
    (embedding: number[]) => verifyStep('face', { embedding }),
    [verifyStep]
  );
  const handlePalmCapture = useCallback(
    (landmarks: number[]) => verifyStep('palm', { landmarks }),
    [verifyStep]
  );
  const handleGestureCapture = useCallback(
    (landmarks: number[]) => verifyStep('gesture', { landmarks }),
    [verifyStep]
  );

  const applyIntentView = useCallback(
    (view: GetIntentResponse['intent']): 'completed' | 'open' | 'dead' | 'error' => {
      switch (view.intent_status) {
        case 'completed': {
          setConfirmed({
            transactionId: view.transaction_id ?? 'Unavailable',
            reference: view.reference,
            amount: view.amount,
            replayed: false,
            fromStatusCheck: true,
            transactionStatus: view.transaction_status ?? 'completed',
            completedAt: view.completed_at,
            senderBalance: null,
            recipientName: view.recipient.display_name,
            recipientFacepayId: view.recipient.facepay_id,
            recipientRole: view.recipient.role,
            requestStatus: null,
          });
          setPhase('completed');
          setError(null);
          setNotice(null);
          onSettled?.();
          return 'completed';
        }
        case 'failed':
          setDeadMessage('This payment attempt did not complete. No simulated FPC was moved by the failed confirmation. Start a new payment to try again.');
          setPhase('dead');
          setError(null);
          setNotice(null);
          return 'dead';
        case 'expired':
          setDeadMessage('This payment review expired before it was confirmed. Start a new payment to try again.');
          setPhase('dead');
          setError(null);
          setNotice(null);
          return 'dead';
        case 'cancelled':
          setDeadMessage('This payment review was cancelled. No simulated FPC was moved.');
          setPhase('dead');
          setError(null);
          setNotice(null);
          return 'dead';
        case 'created':
        case 'awaiting_confirmation':
          return 'open';
        default:
          return 'error';
      }
    },
    [onSettled]
  );

  const checkStatus = useCallback(async (): Promise<'completed' | 'open' | 'dead' | 'error'> => {
    const result = await apiGet<GetIntentResponse>(`/api/payments/intents/${encodeURIComponent(intent.id)}`);
    if (!result.ok) {
      if (result.code === 'NOT_FOUND') {
        setDeadMessage('This payment is no longer available. Start a new payment to try again.');
        setPhase('dead');
        setError(null);
        return 'dead';
      }
      setError({ code: result.code, message: result.message });
      return 'error';
    }
    return applyIntentView(result.data.intent);
  }, [applyIntentView, intent.id]);

  const handleConfirm = async () => {
    if (busy || biometricBusy) return;
    const check = canConfirmIntent({ status: intent.intent_status, expiresAt: intent.expires_at });
    if (!check.allowed) {
      setError({ code: check.code, message: check.message });
      return;
    }
    if (!allVerified) {
      setError({
        code: 'BIOMETRIC_REQUIRED',
        message: 'Complete face, palm, and gesture verification before confirming this payment.',
      });
      return;
    }

    setPhase('submitting');
    setError(null);
    setNotice(null);

    const result = await apiPost<ConfirmIntentResponse>(
      `/api/payments/intents/${encodeURIComponent(intent.id)}/confirm`,
      { challenge: intent.challenge, idempotency_key: idempotencyKey }
    );

    if (result.ok) {
      setConfirmed({
        transactionId: result.data.transaction_id,
        reference: result.data.reference,
        amount: result.data.amount,
        replayed: Boolean(result.data.replayed),
        fromStatusCheck: false,
        transactionStatus: result.data.transaction_status,
        completedAt: result.data.completed_at ?? null,
        senderBalance: typeof result.data.sender_balance === 'number' ? result.data.sender_balance : null,
        recipientName: intent.recipient.display_name,
        recipientFacepayId: intent.recipient.facepay_id,
        recipientRole: intent.recipient.role,
        requestStatus: result.data.request_status ?? null,
      });
      setPhase('completed');
      onSettled?.();
      return;
    }

    if (result.code === 'AUTH_REQUIRED') {
      window.location.href = `/login?next=${encodeURIComponent(window.location.pathname + window.location.search)}`;
      return;
    }

    if (result.code === 'BIOMETRIC_EXPIRED') {
      resetFromBiometrics(normalizeStep(result.step) ?? 'face');
      setPhase('review');
      setError({ code: result.code, message: result.message });
      return;
    }

    if (
      result.code === 'BIOMETRIC_REQUIRED' ||
      result.code === 'BIOMETRIC_SEQUENCE' ||
      result.code === 'BIOMETRIC_REPLAY'
    ) {
      resetAllBiometrics();
      setPhase('review');
      setError({ code: result.code, message: result.message });
      return;
    }

    if (codeNeedsStatusCheck(result.code) || result.status === 0) {
      const outcome = await checkStatus();
      if (outcome === 'open') {
        setPhase('review');
        setError({
          code: result.code,
          message:
            'We could not confirm whether the payment went through. A status check shows it has not completed yet. Retrying is safe — the same request key is reused and cannot pay twice.',
        });
      } else if (outcome === 'error') {
        setPhase('review');
        setError({
          code: 'STATUS_UNKNOWN',
          message:
            'Payment status could not be confirmed. Check status before trying again. Retrying reuses the same request key, so it cannot pay twice.',
        });
      }
      return;
    }

    if (errorEndsReview(result.code)) {
      setDeadMessage(result.message);
      setPhase('dead');
      setError(null);
      setNotice(null);
      return;
    }

    setPhase('review');
    setError({ code: result.code, message: result.message });
  };

  const handleCheckStatus = async () => {
    if (busy) return;
    setPhase('submitting');
    setError(null);
    const outcome = await checkStatus();
    if (outcome === 'open') {
      setPhase('review');
      setNotice('Status check: this payment is still awaiting confirmation. No simulated FPC has moved yet.');
    } else if (outcome === 'error') {
      setPhase('review');
    }
  };

  const handleCancel = async () => {
    if (busy) return;
    if (expired) {
      onNewPayment();
      return;
    }
    setPhase('cancelling');
    setError(null);
    setNotice(null);

    const result = await apiDelete<{ intent_status: string }>(
      `/api/payments/intents/${encodeURIComponent(intent.id)}`
    );

    if (result.ok) {
      setPhase('cancelled');
      return;
    }

    if (result.code === 'INTENT_ALREADY_USED' || result.code === 'INTENT_STALE' || result.code === 'INTENT_EXPIRED') {
      // The review moved on before the cancel arrived — check the real status.
      const outcome = await checkStatus();
      if (outcome === 'open') {
        setPhase('review');
        setError({ code: result.code, message: result.message });
      }
      return;
    }

    setPhase('review');
    setError({ code: result.code, message: result.message });
  };

  // -------------------------------------------------------------------------
  // Completed / cancelled / dead states
  // -------------------------------------------------------------------------

  const shareReceipt = async (payment: ConfirmedPayment) => {
    const text = [
      'FacePay simulated receipt',
      `Amount: ${formatFpc(payment.amount)}`,
      `Paid to: ${payment.recipientName} (${payment.recipientFacepayId})`,
      `Transaction ID: ${payment.transactionId}`,
      `Reference: ${payment.reference}`,
      payment.completedAt ? `Completed: ${new Date(payment.completedAt).toLocaleString()}` : '',
      'Simulated FPC — no cash value.',
    ]
      .filter(Boolean)
      .join('\n');
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: 'FacePay receipt', text });
        return;
      } catch {
        // User dismissed the share sheet or it was unavailable; fall through to copy.
      }
    }
    try {
      await navigator.clipboard.writeText(text);
      toast('Receipt details copied.', 'success');
    } catch {
      toast('Sharing is not available in this browser. Copy the transaction ID instead.', 'info');
    }
  };

  if (phase === 'completed' && confirmed) {
    return (
      <section
        className="animate-fade-rise rounded-2xl border border-teal/25 bg-soft-teal p-5 sm:p-6"
        aria-live="polite"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3.5">
            <AnimatedCheckmark size={48} />
            <h2 className="text-xl font-bold text-ink">
              {confirmed.replayed || confirmed.fromStatusCheck ? 'Payment already recorded' : 'Payment complete'}
            </h2>
          </div>
          <StatusPill tone={statusTone(confirmed.transactionStatus)}>
            {transactionStatusLabel(confirmed.transactionStatus)}
          </StatusPill>
        </div>
        <p className="mt-3 text-sm leading-6 text-muted">
          {confirmed.replayed || confirmed.fromStatusCheck
            ? 'The server confirms this payment was processed earlier. It was recorded only once — no extra FPC was moved.'
            : 'The server verified face, palm, and gesture for this review, then processed your payment once. Debit and credit entries were written together.'}
        </p>

        <dl className="mt-5 grid gap-4 rounded-xl border border-teal/20 bg-surface p-4 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-xs text-muted">Amount</dt>
            <dd className="mt-0.5 text-lg font-bold text-ink tabular-nums">{formatFpc(confirmed.amount)}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted">Paid to</dt>
            <dd className="mt-0.5 font-semibold text-ink">
              {confirmed.recipientName}
              <span className="ml-1.5 text-xs font-normal text-muted">
                ({confirmed.recipientRole === 'merchant' ? 'Merchant' : 'Customer'} · {confirmed.recipientFacepayId})
              </span>
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted">Status</dt>
            <dd className="mt-0.5 font-semibold text-ink">
              {transactionStatusLabel(confirmed.transactionStatus)}
            </dd>
          </div>
          {confirmed.completedAt && (
            <div>
              <dt className="text-xs text-muted">Completed</dt>
              <dd className="mt-0.5 text-xs font-medium text-ink">{formatDateTime(confirmed.completedAt)}</dd>
            </div>
          )}
          <div>
            <dt className="text-xs text-muted">Reference</dt>
            <dd className="mt-0.5 flex flex-wrap items-center gap-2 break-all font-mono text-xs text-ink">
              {confirmed.reference}
              <CopyButton value={confirmed.reference} label="Copy" copiedLabel="Copied" />
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted">Transaction ID</dt>
            <dd className="mt-0.5 flex flex-wrap items-center gap-2 break-all font-mono text-xs text-ink">
              {confirmed.transactionId}
              <CopyButton value={confirmed.transactionId} label="Copy" copiedLabel="Copied" />
            </dd>
          </div>
          {confirmed.senderBalance !== null && (
            <div>
              <dt className="text-xs text-muted">Your balance now</dt>
              <dd className="mt-0.5 font-semibold text-ink">
                {revealed ? (
                  formatFpc(confirmed.senderBalance)
                ) : (
                  <span className="font-mono tracking-[0.14em]">•••• FPC</span>
                )}
              </dd>
              {revealed && (
                <dd className="mt-0.5 text-[11px] text-muted">Auto-hides in {secondsLeft}s</dd>
              )}
            </div>
          )}
          {confirmed.requestStatus === 'completed' && (
            <div className="sm:col-span-2">
              <dt className="text-xs text-muted">Merchant request</dt>
              <dd className="mt-0.5 font-semibold text-teal-strong">Marked as paid</dd>
            </div>
          )}
        </dl>

        <p className="mt-4 text-xs leading-5 text-muted">
          {SIMULATION_NOTICE}. This is a demonstration ledger receipt and not a bank or card transaction.
        </p>

        <div className="mt-5 flex flex-wrap gap-3">
          <button type="button" onClick={onNewPayment} className={primaryButtonClass}>
            Make another payment
          </button>
          {shareSupported && (
            <button
              type="button"
              onClick={() => void shareReceipt(confirmed)}
              className={secondaryButtonClass}
            >
              <Share2 className="h-4 w-4" /> Share receipt
            </button>
          )}
          {onViewActivity && (
            <button type="button" onClick={onViewActivity} className={secondaryButtonClass}>
              View in activity
            </button>
          )}
        </div>
      </section>
    );
  }

  if (phase === 'cancelled' || phase === 'dead') {
    return (
      <section className="rounded-2xl border border-line bg-surface p-5 card-shadow sm:p-6" aria-live="polite">
        <h2 className="text-lg font-bold text-ink">
          {phase === 'cancelled' ? 'Payment review cancelled' : 'This payment did not complete'}
        </h2>
        <p className="mt-2 text-sm leading-6 text-muted">
          {phase === 'cancelled'
            ? 'The review was cancelled before confirmation. No simulated FPC was moved.'
            : deadMessage || 'This payment attempt ended. No simulated FPC was moved by it. Start a new payment to try again.'}
        </p>
        <div className="mt-5 flex flex-wrap gap-3">
          <button type="button" onClick={onNewPayment} className={primaryButtonClass}>
            Start a new payment
          </button>
          {onViewActivity && (
            <button type="button" onClick={onViewActivity} className={secondaryButtonClass}>
              View activity
            </button>
          )}
        </div>
      </section>
    );
  }

  // -------------------------------------------------------------------------
  // Review / biometric verification / submitting / cancelling
  // -------------------------------------------------------------------------

  return (
    <section
      className="animate-fade-rise rounded-2xl border border-brand/25 bg-surface p-5 card-shadow sm:p-6"
      aria-labelledby="review-payment-heading"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-brand">Step 2 of 2 · Verify &amp; confirm</p>
          <h2 id="review-payment-heading" className="mt-1 text-xl font-bold text-ink">
            Review and confirm
          </h2>
        </div>
        <StatusPill tone={expired ? 'warning' : statusTone(intent.intent_status)}>
          {expired
            ? 'Expired'
            : phase === 'submitting'
              ? 'Processing…'
              : phase === 'cancelling'
                ? 'Cancelling…'
                : `Expires in ${formatCountdown(remaining)}`}
        </StatusPill>
      </div>

      <dl className="mt-5 space-y-4">
        <div className="rounded-xl border border-line bg-canvas p-4">
          <dt className="text-xs font-medium text-muted">Paying</dt>
          <dd className="mt-1 text-base font-semibold text-ink">
            {intent.recipient.display_name}
            <span className="ml-2 text-xs font-normal text-muted">
              {intent.recipient.role === 'merchant' ? 'Merchant' : 'Customer'}
              {intent.recipient.role === 'merchant' && intent.recipient.business_name
                ? ` · ${intent.recipient.business_name}`
                : ''}
            </span>
          </dd>
          <dd className="mt-0.5 text-xs text-muted">FacePay ID: {intent.recipient.facepay_id}</dd>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="rounded-xl border border-brand/20 bg-soft-blue p-4">
            <dt className="text-xs font-medium text-muted">Amount</dt>
            <dd className="mt-1 text-2xl font-extrabold tracking-tight text-ink tabular-nums">
              {formatFpc(intent.amount)}
            </dd>
            <dd className="mt-0.5 text-xs text-muted">Simulated FPC — no cash value</dd>
          </div>
          <div className="rounded-xl border border-line bg-canvas p-4">
            <dt className="text-xs font-medium text-muted">Review reference</dt>
            <dd className="mt-1 break-all font-mono text-xs text-ink">{intent.reference}</dd>
            <dd className="mt-1 text-xs text-muted">
              {typeof intent.payer_balance_after_preview === 'number'
                ? revealed
                  ? `Balance after payment (preview): ${formatFpc(intent.payer_balance_after_preview)}`
                  : 'Balance after payment: •••• FPC (hidden)'
                : 'Your balance updates only when the server confirms.'}
            </dd>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-canvas px-4 py-3">
          <div>
            <dt className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">Available balance</dt>
            <dd className="mt-0.5 text-sm font-bold text-ink">
              {revealed ? (
                <span>
                  {typeof intent.payer_balance_after_preview === 'number'
                    ? formatFpc(intent.payer_balance_after_preview + intent.amount)
                    : 'Revealed'}{' '}
                  <span className="text-[11px] font-normal text-muted">· hides in {secondsLeft}s</span>
                </span>
              ) : (
                <span className="font-mono tracking-[0.14em]">•••• FPC</span>
              )}
            </dd>
          </div>
          {revealed ? (
            <button
              type="button"
              onClick={hide}
              className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-3 py-1.5 text-xs font-semibold text-ink transition hover:border-brand/40"
            >
              <EyeOff className="h-3.5 w-3.5" /> Hide now
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setBalanceModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-full border border-brand/30 bg-soft-blue px-3 py-1.5 text-xs font-bold text-brand-strong transition hover:border-brand/50"
            >
              <Lock className="h-3.5 w-3.5" /> Check balance
            </button>
          )}
        </div>

        {intent.note && (
          <div className="rounded-xl border border-line bg-canvas p-4">
            <dt className="text-xs font-medium text-muted">Note</dt>
            <dd className="mt-1 text-sm text-ink">{intent.note}</dd>
          </div>
        )}
      </dl>

      {/* Mandatory biometric authorization: face -> open palm -> gesture */}
      <div className="mt-5 space-y-3 rounded-2xl border border-line bg-canvas/50 p-4">
        <div>
          <h3 className="text-sm font-bold text-ink">Verify face, palm, and gesture</h3>
          <p className="mt-1 text-xs leading-5 text-muted">
            Every payment requires all three checks in order. The server verifies each capture against your enrolled
            templates (or classifies the gesture) and records short-lived, one-time proofs bound to this review. Nothing
            moves until all three pass and you confirm. Cameras stay off until you press a scanner start button, stop
            automatically after each capture, and turn off if you switch tabs or leave the page.
          </p>
        </div>

        <ol className="grid gap-2 sm:grid-cols-3">
          {BIOMETRIC_STEPS.map((step) => {
            const isVerified = verified[step.id];
            const isCurrent = activeStep === step.id;
            return (
              <li
                key={step.id}
                className={`rounded-xl border p-3 ${
                  isVerified
                    ? 'border-teal/30 bg-soft-teal/70'
                    : isCurrent
                      ? 'border-brand/30 bg-soft-blue/60'
                      : 'border-line bg-surface'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-ink">{step.title}</span>
                  <StatusPill tone={isVerified ? 'success' : isCurrent ? 'info' : 'neutral'}>
                    {isVerified ? 'Verified' : isCurrent ? (biometricBusy ? 'Checking…' : 'Current') : 'Pending'}
                  </StatusPill>
                </div>
                <p className="mt-1 text-[11px] leading-4 text-muted">{step.detail}</p>
              </li>
            );
          })}
        </ol>

        {biometricError && (
          <Alert tone="error">
            <p>{biometricError.message}</p>
            {(biometricError.code === 'SETUP_REQUIRED' || biometricError.code === 'CONSENT_REQUIRED') && (
              <Link href="/enroll-face" className="mt-2 inline-block text-xs font-semibold underline">
                Open face &amp; palm setup
              </Link>
            )}
          </Alert>
        )}

        {activeStep && active && !expired && (
          <div className="space-y-3 rounded-xl border border-line bg-surface p-4">
            <div>
              <h4 className="text-sm font-bold text-ink">
                {activeStep === 'face'
                  ? 'Step 1 · Face verification'
                  : activeStep === 'palm'
                    ? 'Step 2 · Open palm verification'
                    : 'Step 3 · Confirmation gesture'}
              </h4>
              <p className="mt-1 text-xs leading-5 text-muted">
                {activeStep === 'face'
                  ? 'Center your face and press Scan face. Capture starts automatically once your face is detected and steady. Camera frames stay in your browser; only a 128-value numeric face embedding is sent to the server for comparison with your enrolled template. The blink cue is a visual capture cue only, not certified liveness detection.'
                  : activeStep === 'palm'
                    ? 'Show a clearly open palm with all fingers extended and hold steady. 21 hand landmarks are sent to the server, which compares palm geometry with your enrolled descriptor. This is hand-landmark geometry, not palmprint or palm-vein recognition.'
                    : 'Show a deliberate thumbs-up or open palm and hold steady. The server classifies the gesture as the final one-time proof for this payment.'}
              </p>
            </div>

            {activeStep === 'face' && (
              <FaceScanner
                disabled={biometricBusy || busy}
                samples={1}
                buttonLabel={biometricBusy ? 'Verifying face…' : 'Scan face & verify'}
                onCapture={handleFaceCapture}
              />
            )}
            {activeStep === 'palm' && (
              <PalmVerificationScanner
                disabled={biometricBusy || busy}
                buttonLabel={biometricBusy ? 'Verifying palm…' : 'Start palm verification camera'}
                onCapture={handlePalmCapture}
              />
            )}
            {activeStep === 'gesture' && (
              <HandGestureScanner disabled={biometricBusy || busy} onCapture={handleGestureCapture} />
            )}
          </div>
        )}

        {!active && activeStep && !expired && (
          <Alert tone="info">
            This review is paused while you are on another tab. No camera is active. Return to Pay to continue
            verification; your progress on completed steps is kept.
          </Alert>
        )}

        {activeStep === null && allVerified && !expired && (
          <Alert tone="success">
            Face, palm, and confirmation gesture are verified for this review. Confirm below to authorize this payment
            once.
          </Alert>
        )}
      </div>

      <div className="mt-5 space-y-3">
        {notice && <Alert tone="info">{notice}</Alert>}
        {error && (
          <Alert tone={error.code === 'STATUS_UNKNOWN' || error.code === 'INTERNAL_ERROR' ? 'warning' : 'error'}>
            <p>{error.message}</p>
            {(error.code === 'SETUP_REQUIRED' || error.code === 'CONSENT_REQUIRED') && (
              <Link href="/enroll-face" className="mt-2 inline-block text-xs font-semibold underline">
                Open face &amp; palm setup
              </Link>
            )}
            {(error.code === 'STATUS_UNKNOWN' || error.code === 'INTERNAL_ERROR') && (
              <button
                type="button"
                onClick={() => void handleCheckStatus()}
                disabled={busy}
                className="mt-2 rounded-lg border border-warning/30 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-warning hover:bg-amber-100 disabled:opacity-50"
              >
                Check payment status
              </button>
            )}
          </Alert>
        )}
        {expired && !error && (
          <Alert tone="warning">
            This review expired. Nothing was charged. Start a new payment to get a fresh review and expiry.
          </Alert>
        )}
        {phase === 'submitting' && (
          <p role="status" className="text-sm font-medium text-info">
            Processing your payment with the server. Please wait…
          </p>
        )}
      </div>

      <p className="mt-4 text-xs leading-5 text-muted">
        Nothing has moved yet. Complete all three verification checks in order, then confirm. Confirming asks the server
        to consume those one-time proofs and process this reviewed payment once. If the connection drops, FacePay checks
        the payment status and retries with the same request key, so the same review cannot pay twice.
      </p>

      <div className="mt-5 flex flex-wrap gap-3">
        {expired ? (
          <button type="button" onClick={onNewPayment} className={primaryButtonClass}>
            Start a new payment
          </button>
        ) : (
          <button
            type="button"
            onClick={() => void handleConfirm()}
            disabled={busy || biometricBusy || !allVerified || intent.intent_status === 'processing'}
            className={primaryButtonClass}
          >
            {phase === 'submitting'
              ? 'Confirming…'
              : allVerified
                ? `Confirm ${formatFpc(intent.amount)} payment`
                : 'Complete face, palm & gesture checks'}
          </button>
        )}
        {!expired && (
          <button
            type="button"
            onClick={() => void handleCancel()}
            disabled={busy}
            className={dangerButtonClass}
          >
            {phase === 'cancelling' ? 'Cancelling…' : 'Cancel review'}
          </button>
        )}
        {!expired && (
          <Link href="/customer/dashboard" className={secondaryButtonClass}>
            Leave without paying
          </Link>
        )}
      </div>

      {profile && (
        <CheckBalanceModal
          open={balanceModalOpen}
          faceEnrolled={Boolean(profile.face_enrolled)}
          palmEnrolled={Boolean(profile.palm_enrolled)}
          gestureEnrolled={Boolean(profile.gesture_enrolled)}
          gestureType={profile.gesture_enrolled_type ?? null}
          onClose={() => setBalanceModalOpen(false)}
          onReveal={(method) => reveal(method)}
        />
      )}
    </section>
  );
}

function codeNeedsStatusCheck(code: string): boolean {
  return errorRequiresStatusCheck(code) || code === 'STATUS_UNKNOWN' || code === 'INTERNAL_ERROR';
}
