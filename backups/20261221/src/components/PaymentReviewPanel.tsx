'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { apiDelete, apiGet, apiPost } from '@/lib/client-api';
import { formatFpc, generateUuid, SIMULATION_NOTICE } from '@/lib/fpc';
import {
  canConfirmIntent,
  errorEndsReview,
  errorRequiresStatusCheck,
  secondsUntil,
  statusTone,
  transactionStatusLabel,
} from '@/lib/payments';
import type { ConfirmIntentResponse, CreatedPaymentIntent, GetIntentResponse } from '@/lib/types';
import { Alert, StatusPill, dangerButtonClass, primaryButtonClass, secondaryButtonClass } from '@/components/ui';

type Phase = 'review' | 'submitting' | 'cancelling' | 'completed' | 'cancelled' | 'dead';

type ConfirmedPayment = {
  transactionId: string;
  reference: string;
  amount: number;
  replayed: boolean;
  fromStatusCheck: boolean;
  transactionStatus: string;
  completedAt: string | null;
  senderBalance: number | null;
  recipientBalance: number | null;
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
 * The browser sends only the server-issued challenge and a payer-scoped
 * idempotency key generated once per reviewed intent. Retries reuse the same
 * key; after an unknown network result the panel checks server status before
 * suggesting a retry. There is no biometric or gesture input here.
 *
 * Mount with `key={intent.id}` so state resets when a new intent is created.
 */
export default function PaymentReviewPanel({
  intent,
  onNewPayment,
  onSettled,
  onViewActivity,
}: {
  intent: CreatedPaymentIntent;
  onNewPayment: () => void;
  onSettled?: () => void;
  onViewActivity?: () => void;
}) {
  const [phase, setPhase] = useState<Phase>('review');
  const [idempotencyKey] = useState(() => generateUuid());
  const [confirmed, setConfirmed] = useState<ConfirmedPayment | null>(null);
  const [deadMessage, setDeadMessage] = useState<string>('');
  const [error, setError] = useState<{ code?: string; message: string } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [remaining, setRemaining] = useState(() => secondsUntil(intent.expires_at));

  useEffect(() => {
    const tick = () => setRemaining(secondsUntil(intent.expires_at));
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [intent.expires_at]);

  const expired = phase === 'review' && remaining <= 0;
  const busy = phase === 'submitting' || phase === 'cancelling';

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
            recipientBalance: null,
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
    if (busy) return;
    const check = canConfirmIntent({ status: intent.intent_status, expiresAt: intent.expires_at });
    if (!check.allowed) {
      setError({ code: check.code, message: check.message });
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
        recipientBalance: typeof result.data.recipient_balance === 'number' ? result.data.recipient_balance : null,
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

  if (phase === 'completed' && confirmed) {
    return (
      <section
        className="animate-fade-rise rounded-2xl border border-teal/25 bg-soft-teal p-5 sm:p-6"
        aria-live="polite"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal text-lg font-bold text-white">
              ✓
            </span>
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
            : 'The server processed your payment once. Debit and credit entries were written together.'}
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
            <dt className="text-xs text-muted">Reference</dt>
            <dd className="mt-0.5 break-all font-mono text-xs text-ink">{confirmed.reference}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted">Transaction ID</dt>
            <dd className="mt-0.5 break-all font-mono text-xs text-ink">{confirmed.transactionId}</dd>
          </div>
          {confirmed.senderBalance !== null && (
            <div>
              <dt className="text-xs text-muted">Your balance now</dt>
              <dd className="mt-0.5 font-semibold text-ink">{formatFpc(confirmed.senderBalance)}</dd>
            </div>
          )}
          {confirmed.recipientBalance !== null && (
            <div>
              <dt className="text-xs text-muted">Recipient balance now</dt>
              <dd className="mt-0.5 font-semibold text-ink">{formatFpc(confirmed.recipientBalance)}</dd>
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
  // Review / submitting / cancelling
  // -------------------------------------------------------------------------

  return (
    <section
      className="animate-fade-rise rounded-2xl border border-brand/25 bg-surface p-5 card-shadow sm:p-6"
      aria-labelledby="review-payment-heading"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-brand">Step 2 of 2</p>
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
                ? `Balance after payment (preview): ${formatFpc(intent.payer_balance_after_preview)}`
                : 'Your balance updates only when the server confirms.'}
            </dd>
          </div>
        </div>

        {intent.note && (
          <div className="rounded-xl border border-line bg-canvas p-4">
            <dt className="text-xs font-medium text-muted">Note</dt>
            <dd className="mt-1 text-sm text-ink">{intent.note}</dd>
          </div>
        )}
      </dl>

      <div className="mt-5 space-y-3">
        {notice && <Alert tone="info">{notice}</Alert>}
        {error && (
          <Alert tone={error.code === 'STATUS_UNKNOWN' || error.code === 'INTERNAL_ERROR' ? 'warning' : 'error'}>
            <p>{error.message}</p>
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
        Nothing has moved yet. Confirming asks the server to process this reviewed payment once. If the connection
        drops, FacePay checks the payment status and retries with the same request key, so the same review cannot pay
        twice.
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
            disabled={busy || intent.intent_status === 'processing'}
            className={primaryButtonClass}
          >
            {phase === 'submitting' ? 'Confirming…' : `Confirm ${formatFpc(intent.amount)} payment`}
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
    </section>
  );
}

function codeNeedsStatusCheck(code: string): boolean {
  return errorRequiresStatusCheck(code) || code === 'STATUS_UNKNOWN' || code === 'INTERNAL_ERROR';
}
