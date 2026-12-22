'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import PaymentReviewPanel from '@/components/PaymentReviewPanel';
import { apiPost } from '@/lib/client-api';
import { formatFpc, normalizeRequestToken } from '@/lib/fpc';
import {
  isRequestOpen,
  isRequestPayable,
  requestStatusLabel,
  secondsUntil,
  statusTone,
} from '@/lib/payments';
import { useMe } from '@/lib/use-me';
import type {
  CreateIntentResponse,
  CreatedPaymentIntent,
  LookupCollectionRequestResponse,
  PublicCollectionRequest,
} from '@/lib/types';
import {
  Alert,
  BrandHeader,
  Card,
  SimulationBadge,
  StatusPill,
  formatDateTime,
  primaryButtonClass,
  secondaryButtonClass,
} from '@/components/ui';

type LookupError = { code: string; message: string };

function formatCountdown(totalSeconds: number): string {
  const safe = Math.max(0, totalSeconds);
  return `${Math.floor(safe / 60)}:${String(safe % 60).padStart(2, '0')}`;
}

function dashboardFor(role: string): string {
  if (role === 'merchant') return '/merchant/dashboard';
  if (role === 'admin') return '/admin/dashboard';
  return '/customer/dashboard';
}

export default function PayRequestPage({ params }: { params: { token: string } }) {
  const router = useRouter();
  const token = normalizeRequestToken(params.token);
  const { me, loading, error: meError, refresh, signOut } = useMe();

  const [request, setRequest] = useState<PublicCollectionRequest | null>(null);
  const [requestLoading, setRequestLoading] = useState(true);
  const [requestError, setRequestError] = useState<LookupError | null>(null);

  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [intent, setIntent] = useState<CreatedPaymentIntent | null>(null);
  const [nowTick, setNowTick] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => setNowTick((value) => value + 1), 1000);
    return () => clearInterval(timer);
  }, []);

  const loadRequest = useCallback(
    async (quiet = false) => {
      if (!token) {
        setRequestError({ code: 'NOT_FOUND', message: 'Payment request not found.' });
        setRequestLoading(false);
        return;
      }
      if (!quiet) setRequestLoading(true);
      const result = await apiPost<LookupCollectionRequestResponse>('/api/merchant/requests/lookup', { token });
      if (!result.ok) {
        if (result.code === 'AUTH_REQUIRED') {
          router.replace(`/login?next=${encodeURIComponent(`/pay/request/${token}`)}`);
          return;
        }
        setRequestError({ code: result.code, message: result.message });
        if (result.code !== 'RATE_LIMITED' && result.code !== 'STATUS_UNKNOWN') setRequest(null);
      } else {
        setRequestError(null);
        setRequest(result.data.request);
      }
      setRequestLoading(false);
    },
    [router, token]
  );

  useEffect(() => {
    if (!me) return;
    void loadRequest();
  }, [me, loadRequest]);

  const handleStartReview = async () => {
    if (!token || creating) return;
    setCreateError(null);
    setCreating(true);
    const result = await apiPost<CreateIntentResponse>('/api/payments/intents', { request_token: token });
    setCreating(false);
    if (!result.ok) {
      if (result.code === 'AUTH_REQUIRED') {
        router.replace(`/login?next=${encodeURIComponent(`/pay/request/${token}`)}`);
        return;
      }
      setCreateError(result.message);
      void loadRequest(true);
      return;
    }
    setIntent(result.data.intent);
  };

  const handleSettled = () => {
    void refresh();
    void loadRequest(true);
  };

  // A malformed token can be rejected before any account or network work.
  if (loading) {
    return (
      <>
        <BrandHeader />
        <main id="main-content" className="flex flex-1 items-center justify-center px-4 py-16 text-muted">
          <p role="status">Loading payment request…</p>
        </main>
      </>
    );
  }

  if (!me) {
    return (
      <>
        <BrandHeader />
        <main id="main-content" className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center gap-4 px-4 py-16 sm:px-6">
          {meError ? (
            <>
              <Alert tone="error">{meError}</Alert>
              <button type="button" onClick={() => void refresh()} className={primaryButtonClass}>
                Try again
              </button>
            </>
          ) : (
            <Alert tone="info">Redirecting to sign in…</Alert>
          )}
        </main>
      </>
    );
  }

  const role = me.profile.role;
  const roleLabel = role === 'merchant' ? 'Merchant' : role === 'admin' ? 'Admin' : 'Customer';
  const isCustomer = role === 'customer';
  const setupComplete = Boolean(
    me.profile.biometric_consent_at &&
      !me.profile.biometric_consent_revoked_at &&
      me.profile.face_enrolled &&
      me.profile.palm_enrolled
  );

  void nowTick;
  const remaining = request ? secondsUntil(request.expires_at) : 0;
  const locallyExpired = request ? isRequestOpen(request.request_status) && remaining <= 0 : false;
  const payable =
    Boolean(request) &&
    isCustomer &&
    request!.payable &&
    isRequestPayable(request!.request_status, request!.expires_at);

  const renderRequestBody = () => {
    if (!token) {
      return (
        <Alert tone="error">
          This payment link is not valid. Check that you copied the full link, or ask the merchant for a new one.
        </Alert>
      );
    }
    if (requestLoading && !request) {
      return (
        <p role="status" className="text-sm text-muted">
          Loading payment request…
        </p>
      );
    }
    if (!request) {
      return (
        <div className="space-y-3">
          <Alert tone={requestError?.code === 'NOT_FOUND' ? 'error' : 'warning'}>
            {requestError?.code === 'NOT_FOUND'
              ? 'Payment request not found. The link may be incomplete or the request may have been removed.'
              : requestError?.message || 'The payment request could not be loaded.'}
          </Alert>
          {requestError && requestError.code !== 'NOT_FOUND' && (
            <button type="button" onClick={() => void loadRequest()} className={secondaryButtonClass}>
              Try again
            </button>
          )}
        </div>
      );
    }

    const displayStatus = locallyExpired ? 'expired' : request.request_status;
    const merchantName = request.merchant.business_name || request.merchant.display_name;
    const isOwnRequest = Boolean(me.profile.facepay_id && request.merchant.facepay_id === me.profile.facepay_id);

    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-teal-strong">Payment request</p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-ink">{merchantName}</h1>
            <p className="mt-1 text-xs text-muted">
              {request.merchant.business_category ? `${request.merchant.business_category} · ` : ''}
              Merchant · {request.merchant.facepay_id}
              {request.merchant.merchant_id ? ` · ${request.merchant.merchant_id}` : ''}
            </p>
          </div>
          <StatusPill tone={statusTone(displayStatus)}>{requestStatusLabel(displayStatus)}</StatusPill>
        </div>

        <div className="rounded-2xl border border-teal/20 bg-soft-teal p-5">
          <p className="text-xs font-medium text-muted">Amount requested</p>
          <p className="mt-1 text-4xl font-extrabold tracking-tight text-ink tabular-nums">
            {formatFpc(request.amount)}
          </p>
          <p className="mt-1 text-xs text-muted">Simulated FPC — no cash value</p>
          {request.note && (
            <p className="mt-3 text-sm text-ink">
              <span className="text-muted">Note: </span>
              {request.note}
            </p>
          )}
          <p className="mt-2 text-xs text-muted">
            {displayStatus === 'completed' && request.completed_at
              ? `Paid ${formatDateTime(request.completed_at)}`
              : displayStatus === 'cancelled' && request.cancelled_at
                ? `Cancelled ${formatDateTime(request.cancelled_at)}`
                : payable
                  ? `Expires in ${formatCountdown(remaining)} · ${formatDateTime(request.expires_at)}`
                  : `Expiry ${formatDateTime(request.expires_at)}`}
          </p>
        </div>

        {createError && <Alert tone="error">{createError}</Alert>}

        {intent ? (
          <PaymentReviewPanel
            key={intent.id}
            intent={intent}
            onNewPayment={() => {
              setIntent(null);
              setCreateError(null);
              void loadRequest(true);
            }}
            onSettled={handleSettled}
            onViewActivity={() => router.push('/customer/dashboard?tab=activity')}
          />
        ) : payable ? (
          setupComplete ? (
            <div className="space-y-3">
              <p className="text-sm leading-6 text-muted">
                Continue to create a review for this exact amount. Nothing moves until you verify face, palm, and
                gesture in order and confirm, and you can cancel the review any time before confirming.
              </p>
              <button
                type="button"
                onClick={() => void handleStartReview()}
                disabled={creating}
                className={primaryButtonClass}
              >
                {creating ? 'Preparing review…' : `Review payment of ${formatFpc(request.amount)}`}
              </button>
            </div>
          ) : (
            <Alert tone="warning">
              <p className="font-semibold">Complete biometric setup before paying this request</p>
              <p className="mt-1">
                Payments require recorded biometric consent plus enrolled face and palm templates. After setup you will
                also verify face, palm, and a confirmation gesture on the review screen.
              </p>
              <Link href="/enroll-face" className={`${primaryButtonClass} mt-3`}>
                Open biometric setup
              </Link>
            </Alert>
          )
        ) : (
          <Alert tone="info">
            {displayStatus === 'completed'
              ? 'This payment request has already been paid. No further payment is needed.'
              : displayStatus === 'cancelled'
                ? 'This payment request was cancelled by the merchant and can no longer be paid.'
                : displayStatus === 'expired'
                  ? 'This payment request has expired. Ask the merchant to create a new one.'
                  : isOwnRequest
                    ? 'This is your own payment request. Share its link or QR code with a customer so they can pay it from their account.'
                    : !isCustomer
                      ? 'Only a signed-in customer account can pay a payment request. You can still view its status here.'
                      : 'This payment request is not payable right now.'}
          </Alert>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <button type="button" onClick={() => void loadRequest(true)} className={secondaryButtonClass}>
            Refresh status
          </button>
          <Link href={dashboardFor(role)} className="text-sm font-semibold text-brand hover:underline">
            Go to my dashboard
          </Link>
        </div>
      </div>
    );
  };

  return (
    <>
      <BrandHeader
        roleLabel={roleLabel}
        right={
          <>
            <span className="hidden sm:inline-flex">
              <SimulationBadge />
            </span>
            <Link href={dashboardFor(role)} className={secondaryButtonClass}>
              My dashboard
            </Link>
            <button type="button" onClick={() => void signOut()} className={secondaryButtonClass}>
              Sign out
            </button>
          </>
        }
      />

      <main id="main-content" className="mx-auto w-full max-w-2xl flex-1 px-4 py-8 sm:px-6">
        <Card className="space-y-5">{renderRequestBody()}</Card>
        <p className="mt-4 text-center text-xs leading-5 text-muted">
          Simulated FPC only — no real money, card, bank, or UPI payment is involved. Only pay requests you expect from
          a merchant you recognise.
        </p>
      </main>
    </>
  );
}
