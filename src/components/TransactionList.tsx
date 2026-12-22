'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiGet } from '@/lib/client-api';
import { formatFpc, formatSignedFpc } from '@/lib/fpc';
import { normalizeTransactionStatus, statusTone, transactionStatusLabel } from '@/lib/payments';
import type { ActivityItem, ReceiptResponse, ReceiptTransaction, TransactionsResponse } from '@/lib/types';
import {
  Alert,
  EmptyState,
  SearchIcon,
  StatusPill,
  formatDateTime,
  inputClass,
  secondaryButtonClass,
} from '@/components/ui';

function roleLabel(role: string | null | undefined): string {
  if (role === 'merchant') return 'Merchant';
  if (role === 'customer') return 'Customer';
  if (!role) return 'Counterpart';
  return role;
}

type StatusFilter = 'all' | 'completed' | 'pending' | 'ended';
type DirectionFilter = 'all' | 'credit' | 'debit';

/**
 * Participant-scoped activity list with search, status filters, and receipt
 * lookup. Every row comes from the server-side list_my_transactions /
 * get_transaction_receipt RPCs; the browser never queries ledger tables
 * directly.
 */
export default function TransactionList({
  refreshToken = 0,
  limit = 20,
  emptyMessage = 'No payments yet. Completed payments will appear here.',
  compact = false,
  onViewAll,
}: {
  refreshToken?: number;
  limit?: number;
  emptyMessage?: string;
  compact?: boolean;
  onViewAll?: () => void;
}) {
  const [items, setItems] = useState<ActivityItem[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [openId, setOpenId] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<ReceiptTransaction | null>(null);
  const [receiptLoading, setReceiptLoading] = useState(false);
  const [receiptError, setReceiptError] = useState<string | null>(null);

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [directionFilter, setDirectionFilter] = useState<DirectionFilter>('all');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const result = await apiGet<TransactionsResponse>(`/api/transactions?limit=${limit}`);
    if (!result.ok) {
      setError(result.message);
      setItems(null);
    } else {
      setItems(Array.isArray(result.data.transactions) ? result.data.transactions : []);
    }
    setLoading(false);
  }, [limit]);

  useEffect(() => {
    void load();
  }, [load, refreshToken]);

  const toggleReceipt = async (id: string) => {
    if (openId === id) {
      setOpenId(null);
      setReceipt(null);
      setReceiptError(null);
      return;
    }
    setOpenId(id);
    setReceipt(null);
    setReceiptError(null);
    setReceiptLoading(true);
    const result = await apiGet<ReceiptResponse>(`/api/transactions/${encodeURIComponent(id)}/receipt`);
    if (!result.ok) {
      setReceiptError(result.message);
    } else {
      setReceipt(result.data.transaction);
    }
    setReceiptLoading(false);
  };

  const filtered = useMemo(() => {
    const all = items ?? [];
    const needle = query.trim().toLowerCase();
    return all.filter((item) => {
      const normalized = normalizeTransactionStatus(item.tx_status);
      if (statusFilter === 'completed' && normalized !== 'completed') return false;
      if (statusFilter === 'pending' && !(normalized === 'pending' || normalized === 'processing')) return false;
      if (statusFilter === 'ended' && !['failed', 'cancelled', 'expired'].includes(normalized)) return false;
      if (directionFilter !== 'all' && item.direction !== directionFilter) return false;
      if (!needle) return true;
      const haystack = [
        item.counterpart_name,
        item.counterpart_facepay_id ?? '',
        item.reference,
        item.note ?? '',
        item.tx_status,
        String(item.amount),
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(needle);
    });
  }, [items, query, statusFilter, directionFilter]);

  const hasActiveFilters = query.trim().length > 0 || statusFilter !== 'all' || directionFilter !== 'all';

  const resetFilters = () => {
    setQuery('');
    setStatusFilter('all');
    setDirectionFilter('all');
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-ink">{compact ? 'Recent activity' : 'Payments'}</h2>
          {items !== null && (
            <p className="mt-0.5 text-xs text-muted">
              Showing {filtered.length} of {items.length} recent record{items.length === 1 ? '' : 's'}
              {hasActiveFilters ? ' (filtered)' : ''}
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {compact && onViewAll && (
            <button type="button" onClick={onViewAll} className={secondaryButtonClass}>
              View all activity
            </button>
          )}
          {!compact && (
            <button type="button" onClick={() => void load()} disabled={loading} className={secondaryButtonClass}>
              {loading ? 'Refreshing…' : 'Refresh'}
            </button>
          )}
        </div>
      </div>

      {!compact && items !== null && items.length > 0 && (
        <div className="grid gap-3 rounded-2xl border border-line bg-surface p-4 sm:grid-cols-[minmax(0,1fr)_auto_auto]">
          <div className="relative">
            <label htmlFor="activity-search" className="sr-only">
              Search payments
            </label>
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted">
              <SearchIcon className="h-4 w-4" />
            </span>
            <input
              id="activity-search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search name, FacePay ID, reference, note…"
              autoComplete="off"
              className={`${inputClass} pl-9`}
            />
          </div>
          <div>
            <label htmlFor="activity-status-filter" className="sr-only">
              Filter by status
            </label>
            <select
              id="activity-status-filter"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
              className={inputClass}
            >
              <option value="all">All statuses</option>
              <option value="completed">Completed</option>
              <option value="pending">Pending</option>
              <option value="ended">Failed / cancelled / expired</option>
            </select>
          </div>
          <div>
            <label htmlFor="activity-direction-filter" className="sr-only">
              Filter by direction
            </label>
            <select
              id="activity-direction-filter"
              value={directionFilter}
              onChange={(e) => setDirectionFilter(e.target.value as DirectionFilter)}
              className={inputClass}
            >
              <option value="all">Sent &amp; received</option>
              <option value="debit">Sent only</option>
              <option value="credit">Received only</option>
            </select>
          </div>
          {hasActiveFilters && (
            <div className="sm:col-span-3">
              <button
                type="button"
                onClick={resetFilters}
                className="text-xs font-semibold text-brand hover:underline"
              >
                Clear filters
              </button>
            </div>
          )}
        </div>
      )}

      {loading && items === null && (
        <p role="status" className="text-sm text-muted">
          Loading payments…
        </p>
      )}

      {error && (
        <Alert tone="error">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span>{error}</span>
            <button
              type="button"
              onClick={() => void load()}
              className="rounded-lg border border-error/30 px-3 py-1.5 text-xs font-semibold text-error hover:bg-red-100"
            >
              Try again
            </button>
          </div>
        </Alert>
      )}

      {items !== null && items.length === 0 && (
        <EmptyState title="No payments yet" description={emptyMessage} />
      )}

      {items !== null && items.length > 0 && filtered.length === 0 && (
        <EmptyState
          title="No matching payments"
          description="No records match your current search and filters."
          action={
            <button type="button" onClick={resetFilters} className={secondaryButtonClass}>
              Clear filters
            </button>
          }
        />
      )}

      {filtered.length > 0 && (
        <ul className="space-y-3">
          {filtered.map((item) => {
            const isOpen = openId === item.id;
            const panelId = `receipt-panel-${item.id}`;
            const normalized = normalizeTransactionStatus(item.tx_status);
            const isCredit = item.direction === 'credit';
            return (
              <li key={item.id} className="rounded-xl border border-line bg-surface p-4 transition hover:border-brand/25">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex min-w-0 items-start gap-3">
                    <span
                      className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-sm font-bold ${
                        isCredit ? 'bg-soft-teal text-teal-strong' : 'bg-soft-blue text-brand-strong'
                      }`}
                      aria-hidden="true"
                    >
                      {isCredit ? '↓' : '↑'}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-ink">
                        {isCredit ? 'Received from ' : 'Paid '}
                        {item.counterpart_name}
                        {item.counterpart_role === 'merchant' ? ' · Merchant' : ''}
                      </p>
                      <p className="mt-0.5 text-xs text-muted">
                        {formatDateTime(item.created_at)}
                        {item.counterpart_facepay_id ? ` · ${item.counterpart_facepay_id}` : ''}
                        {item.note ? ` · “${item.note}”` : ''}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-col items-end gap-1.5">
                    <span className={`text-base font-bold tabular-nums ${isCredit ? 'text-success' : 'text-ink'}`}>
                      {formatSignedFpc(item.amount, item.direction)}
                    </span>
                    <StatusPill tone={statusTone(item.tx_status)}>{transactionStatusLabel(item.tx_status)}</StatusPill>
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line-soft pt-3">
                  <span className="text-xs text-muted">
                    Ref {item.reference} · {formatFpc(item.amount)}
                  </span>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    aria-controls={panelId}
                    onClick={() => void toggleReceipt(item.id)}
                    className="rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-semibold text-ink transition hover:border-brand/35 hover:bg-soft-blue"
                  >
                    {isOpen ? 'Hide receipt' : 'View receipt'}
                  </button>
                </div>

                {isOpen && (
                  <div id={panelId} className="mt-3 rounded-xl border border-line bg-canvas p-4 text-sm">
                    {receiptLoading && (
                      <p role="status" className="text-muted">
                        Loading receipt…
                      </p>
                    )}
                    {receiptError && (
                      <Alert tone="error">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span>{receiptError}</span>
                          <button type="button" onClick={() => void toggleReceipt(item.id)} className="underline">
                            Dismiss
                          </button>
                        </div>
                      </Alert>
                    )}
                    {receipt && (
                      <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
                        <div>
                          <dt className="text-xs text-muted">Receipt reference</dt>
                          <dd className="font-mono text-xs text-ink">{receipt.reference}</dd>
                        </div>
                        <div>
                          <dt className="text-xs text-muted">Status</dt>
                          <dd className="text-ink">
                            {transactionStatusLabel(receipt.tx_status)}
                            {normalized === 'completed' ? '' : ' (pending confirmation)'}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-xs text-muted">Amount</dt>
                          <dd className="font-semibold text-ink">{formatFpc(receipt.amount)} (simulated)</dd>
                        </div>
                        <div>
                          <dt className="text-xs text-muted">Direction</dt>
                          <dd className="text-ink">
                            {receipt.direction === 'debit'
                              ? `Sent to ${receipt.counterpart_name}`
                              : receipt.direction === 'credit'
                                ? `Received from ${receipt.counterpart_name}`
                                : `${receipt.counterpart_name}`}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-xs text-muted">Counterpart</dt>
                          <dd className="text-ink">
                            {receipt.counterpart_name} · {roleLabel(receipt.counterpart_role)}
                            {receipt.counterpart_facepay_id ? ` · ${receipt.counterpart_facepay_id}` : ''}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-xs text-muted">Time</dt>
                          <dd className="text-ink">{formatDateTime(receipt.created_at)}</dd>
                        </div>
                        <div>
                          <dt className="text-xs text-muted">Note</dt>
                          <dd className="text-ink">{receipt.note || 'No note'}</dd>
                        </div>
                        <div>
                          <dt className="text-xs text-muted">Transaction ID</dt>
                          <dd className="break-all font-mono text-xs text-ink">{receipt.id}</dd>
                        </div>
                        {receipt.is_merchant_payment && (
                          <div className="sm:col-span-2">
                            <dt className="text-xs text-muted">Type</dt>
                            <dd className="text-ink">Merchant payment (simulated FPC)</dd>
                          </div>
                        )}
                        <p className="text-xs text-muted sm:col-span-2">
                          Simulated FPC — no cash value. This receipt records a demonstration ledger entry only.
                        </p>
                      </dl>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
