'use client';

import { useCallback, useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import CopyButton from '@/components/CopyButton';
import { apiDelete, apiGet, apiPost } from '@/lib/client-api';
import {
  MAX_REQUEST_NOTE_LENGTH,
  formatFpc,
  parseFpcAmount,
  sanitizeText,
} from '@/lib/fpc';
import {
  isRequestOpen,
  merchantRequestPath,
  requestStatusLabel,
  secondsUntil,
  statusTone,
} from '@/lib/payments';
import type {
  CancelCollectionRequestResponse,
  CreateCollectionRequestResponse,
  CreatedCollectionRequest,
  MerchantRequestRecord,
  MerchantRequestsResponse,
} from '@/lib/types';
import {
  Alert,
  Card,
  EmptyState,
  PageIntro,
  SectionTitle,
  StatusPill,
  formatDateTime,
  inputClass,
  labelClass,
  primaryButtonClass,
  secondaryButtonClass,
} from '@/components/ui';

const EXPIRY_OPTIONS = [5, 10, 15, 30, 60] as const;

function formatCountdown(totalSeconds: number): string {
  const safe = Math.max(0, totalSeconds);
  return `${Math.floor(safe / 60)}:${String(safe % 60).padStart(2, '0')}`;
}

/**
 * Merchant payment requests: create a fixed-amount request with an expiry,
 * share its link or QR code, watch status, and cancel while still open.
 */
export default function MerchantRequestsTab({ onChanged }: { onChanged?: () => void }) {
  const [origin, setOrigin] = useState('');
  const [requests, setRequests] = useState<MerchantRequestRecord[] | null>(null);
  const [listError, setListError] = useState<string | null>(null);
  const [listLoading, setListLoading] = useState(true);

  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [expiresMinutes, setExpiresMinutes] = useState<number>(15);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [created, setCreated] = useState<CreatedCollectionRequest | null>(null);

  const [actionError, setActionError] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [nowTick, setNowTick] = useState(0);
  const [statusFilter, setStatusFilter] = useState<'all' | 'open' | 'paid' | 'ended'>('all');

  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  useEffect(() => {
    const timer = setInterval(() => setNowTick((value) => value + 1), 1000);
    return () => clearInterval(timer);
  }, []);

  const loadRequests = useCallback(async (quiet = false) => {
    if (!quiet) setListLoading(true);
    const result = await apiGet<MerchantRequestsResponse>('/api/merchant/requests');
    if (!result.ok) {
      setListError(result.message);
    } else {
      setListError(null);
      setRequests(Array.isArray(result.data.requests) ? result.data.requests : []);
    }
    if (!quiet) setListLoading(false);
  }, []);

  useEffect(() => {
    void loadRequests();
    const timer = setInterval(() => void loadRequests(true), 20000);
    return () => clearInterval(timer);
  }, [loadRequests]);

  const requestPath = (token: string) => merchantRequestPath(token);
  const absoluteLink = (token: string) => (origin ? `${origin}${requestPath(token)}` : requestPath(token));

  const handleCreate = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setCreateError(null);
    setActionError(null);

    const parsed = parseFpcAmount(amount);
    if (!parsed.ok) {
      setCreateError(parsed.message);
      return;
    }
    if (!EXPIRY_OPTIONS.includes(expiresMinutes as (typeof EXPIRY_OPTIONS)[number])) {
      setCreateError('Choose an expiry between 5 and 60 minutes.');
      return;
    }
    const cleanNote = note.trim() ? sanitizeText(note, MAX_REQUEST_NOTE_LENGTH) : null;

    setCreating(true);
    const result = await apiPost<CreateCollectionRequestResponse>('/api/merchant/requests', {
      amount: parsed.value,
      note: cleanNote,
      expires_minutes: expiresMinutes,
    });
    setCreating(false);

    if (!result.ok) {
      setCreateError(result.message);
      return;
    }
    setCreated(result.data.request);
    setAmount('');
    setNote('');
    await loadRequests(true);
    onChanged?.();
  };

  const handleCancel = async (request: MerchantRequestRecord) => {
    setActionError(null);
    setCancellingId(request.id);
    const result = await apiDelete<CancelCollectionRequestResponse>(
      `/api/merchant/requests/${encodeURIComponent(request.id)}`
    );
    setCancellingId(null);
    if (!result.ok) {
      setActionError(
        result.code === 'REQUEST_CANCELLED'
          ? 'That request is no longer open, so it cannot be cancelled. The list has been refreshed.'
          : result.message
      );
    }
    await loadRequests(true);
    onChanged?.();
  };

  // Referenced so the countdown recomputes on each tick.
  void nowTick;

  const visibleRequests = (requests ?? []).filter((request) => {
    const secondsLeft = secondsUntil(request.expires_at);
    const status = isRequestOpen(request.status) && secondsLeft <= 0 ? 'expired' : request.status;
    if (statusFilter === 'open') return isRequestOpen(status) && secondsLeft > 0;
    if (statusFilter === 'paid') return status === 'completed';
    if (statusFilter === 'ended') return ['expired', 'cancelled', 'failed'].includes(status);
    return true;
  });

  return (
    <div className="space-y-5">
      <PageIntro
        eyebrow="Requests"
        title="Payment requests"
        description="Create a request for a fixed amount of simulated FPC. Share its link or QR code with a customer; they review and confirm the payment from their own account."
      />

      <Card>
        <SectionTitle title="Create a payment request" description="Fixed amount · short expiry · one-time payment." />
        <form onSubmit={handleCreate} className="mt-4 space-y-4" noValidate>
          {createError && <Alert tone="error">{createError}</Alert>}
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="request-amount" className={labelClass}>
                Amount (FPC)
              </label>
              <input
                id="request-amount"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                inputMode="numeric"
                pattern="[0-9]*"
                autoComplete="off"
                placeholder="0"
                maxLength={10}
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="request-note" className={labelClass}>
                Note or reference <span className="font-normal text-muted">(optional)</span>
              </label>
              <input
                id="request-note"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                maxLength={MAX_REQUEST_NOTE_LENGTH}
                autoComplete="off"
                placeholder="e.g. Table 4 · Order 128"
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="request-expiry" className={labelClass}>
                Expires after
              </label>
              <select
                id="request-expiry"
                value={expiresMinutes}
                onChange={(e) => setExpiresMinutes(Number(e.target.value))}
                className={inputClass}
              >
                {EXPIRY_OPTIONS.map((minutes) => (
                  <option key={minutes} value={minutes}>
                    {minutes} minutes
                  </option>
                ))}
              </select>
            </div>
          </div>
          <p className="text-xs leading-5 text-muted">
            Whole number of FPC, 1 or more. The amount is fixed once created — the customer cannot change it. Up to 25
            requests can be open at once.
          </p>
          <button type="submit" disabled={creating} className={primaryButtonClass}>
            {creating ? 'Creating request…' : 'Create payment request'}
          </button>
        </form>
      </Card>

      {created && (
        <Card className="border-teal/25 bg-soft-teal">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-teal-strong">Payment request ready</p>
              <h3 className="mt-1 text-2xl font-extrabold text-ink tabular-nums">{formatFpc(created.amount)}</h3>
              <p className="mt-1 text-sm text-muted">
                {created.note ? `“${created.note}” · ` : ''}
                Expires {formatDateTime(created.expires_at)}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setCreated(null)}
              className="rounded-lg border border-line bg-surface px-3 py-2 text-xs font-semibold text-ink hover:bg-canvas"
            >
              Dismiss
            </button>
          </div>

          <div className="mt-4 grid gap-5 md:grid-cols-[minmax(0,1fr)_auto] md:items-start">
            <div className="space-y-3">
              <div>
                <p className="text-xs font-medium text-muted">Customer payment link</p>
                <p className="mt-1 break-all rounded-lg border border-line bg-surface px-3 py-2 font-mono text-xs text-ink">
                  {absoluteLink(created.token)}
                </p>
              </div>
              <div className="flex flex-wrap gap-3">
                <CopyButton value={absoluteLink(created.token)} label="Copy payment link" />
                <a
                  href={requestPath(created.token)}
                  target="_blank"
                  rel="noreferrer"
                  className={secondaryButtonClass}
                >
                  Open payment page
                </a>
              </div>
              <p className="text-xs leading-5 text-muted">
                Share this link or QR code with the customer. Anyone who has the link can view the request, but only a
                signed-in customer can pay it, and only once before it expires or is cancelled.
              </p>
            </div>
            <figure className="flex flex-col items-center gap-2 rounded-xl border border-line bg-white p-3">
              <QRCodeSVG
                value={absoluteLink(created.token)}
                size={168}
                marginSize={2}
                bgColor="#ffffff"
                fgColor="#10253F"
                title="QR code linking to this payment request"
              />
              <figcaption className="text-center text-[11px] font-medium text-muted">Scan to open request</figcaption>
            </figure>
          </div>
        </Card>
      )}

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <SectionTitle
            title="Your requests"
            description="Status updates automatically every 20 seconds."
            action={
              <button
                type="button"
                onClick={() => void loadRequests()}
                disabled={listLoading}
                className={secondaryButtonClass}
              >
                {listLoading ? 'Refreshing…' : 'Refresh'}
              </button>
            }
          />
        </div>

        <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Filter requests by status">
          {(
            [
              ['all', 'All'],
              ['open', 'Open'],
              ['paid', 'Paid'],
              ['ended', 'Expired / cancelled'],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={statusFilter === value}
              onClick={() => setStatusFilter(value)}
              className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                statusFilter === value
                  ? 'border-teal/30 bg-soft-teal text-teal-strong'
                  : 'border-line bg-surface text-muted hover:border-teal/25 hover:text-ink'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="mt-4 space-y-3">
          {actionError && <Alert tone="error">{actionError}</Alert>}
          {listError && (
            <Alert tone="error">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span>{listError}</span>
                <button
                  type="button"
                  onClick={() => void loadRequests()}
                  className="rounded-lg border border-error/30 px-3 py-1.5 text-xs font-semibold text-error hover:bg-red-100"
                >
                  Try again
                </button>
              </div>
            </Alert>
          )}
          {listLoading && requests === null && (
            <p role="status" className="text-sm text-muted">
              Loading payment requests…
            </p>
          )}
          {requests !== null && requests.length === 0 && (
            <EmptyState
              title="No payment requests yet"
              description="Create one above to get a shareable link and QR code."
            />
          )}
          {requests !== null && requests.length > 0 && visibleRequests.length === 0 && (
            <EmptyState
              title="No requests match this filter"
              description="Choose another status filter to see your other requests."
            />
          )}
          {visibleRequests.length > 0 && (
            <ul className="space-y-3">
              {visibleRequests.map((request) => {
                const secondsLeft = secondsUntil(request.expires_at);
                const status = isRequestOpen(request.status) && secondsLeft <= 0 ? 'expired' : request.status;
                const open = isRequestOpen(status) && secondsLeft > 0;
                const link = absoluteLink(request.token);
                return (
                  <li key={request.id} className="rounded-xl border border-line bg-canvas/50 p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-base font-bold text-ink tabular-nums">{formatFpc(request.amount)}</p>
                        <p className="mt-0.5 text-xs text-muted">
                          Created {formatDateTime(request.created_at)}
                          {request.note ? ` · “${request.note}”` : ''}
                        </p>
                        <p className="mt-0.5 text-xs text-muted">
                          {status === 'completed' && request.completed_at
                            ? `Paid ${formatDateTime(request.completed_at)}`
                            : status === 'cancelled' && request.cancelled_at
                              ? `Cancelled ${formatDateTime(request.cancelled_at)}`
                              : open
                                ? `Expires in ${formatCountdown(secondsLeft)} · ${formatDateTime(request.expires_at)}`
                                : `Expired ${formatDateTime(request.expires_at)}`}
                        </p>
                      </div>
                      <StatusPill tone={statusTone(status)}>{requestStatusLabel(status)}</StatusPill>
                    </div>

                    {open && (
                      <>
                        <p className="mt-3 break-all rounded-lg border border-line bg-surface px-3 py-2 font-mono text-[11px] text-muted">
                          {link}
                        </p>
                        <div className="mt-3 flex flex-wrap items-center gap-2">
                          <CopyButton value={link} label="Copy link" />
                          <a
                            href={requestPath(request.token)}
                            target="_blank"
                            rel="noreferrer"
                            className="rounded-lg border border-line bg-surface px-3 py-2 text-xs font-semibold text-ink transition hover:border-teal/35 hover:bg-soft-teal"
                          >
                            Open page
                          </a>
                          <button
                            type="button"
                            disabled={cancellingId === request.id}
                            onClick={() => void handleCancel(request)}
                            className="inline-flex items-center justify-center rounded-lg border border-error/25 bg-red-50 px-3 py-2 text-xs font-semibold text-error transition hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            {cancellingId === request.id ? 'Cancelling…' : 'Cancel request'}
                          </button>
                        </div>
                      </>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </Card>
    </div>
  );
}
