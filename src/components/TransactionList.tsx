'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Share2, X } from 'lucide-react';
import { AnimatedCheckmark } from '@/components/AnimatedPrimitives';
import { useToast } from '@/components/AppProviders';
import CopyButton from '@/components/CopyButton';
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
  const { toast } = useToast();
  const [items, setItems] = useState<ActivityItem[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [openId, setOpenId] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<ReceiptTransaction | null>(null);
  const [receiptLoading, setReceiptLoading] = useState(false);
  const [receiptError, setReceiptError] = useState<string | null>(null);
  const [shareSupported, setShareSupported] = useState(false);

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [directionFilter, setDirectionFilter] = useState<DirectionFilter>('all');

  useEffect(() => {
    setShareSupported(typeof navigator !== 'undefined' && typeof navigator.share === 'function');
  }, []);

  const closeReceipt = useCallback(() => {
    setOpenId(null);
    setReceipt(null);
    setReceiptError(null);
    setReceiptLoading(false);
  }, []);

  useEffect(() => {
    if (!openId) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeReceipt();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [openId, closeReceipt]);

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
      closeReceipt();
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

  const shareReceipt = async (current: ReceiptTransaction) => {
    const text = [
      'FacePay simulated receipt',
      `Amount: ${formatSignedFpc(current.amount, current.direction)}`,
      `Counterpart: ${current.counterpart_name}${current.counterpart_facepay_id ? ` (${current.counterpart_facepay_id})` : ''}`,
      `Status: ${transactionStatusLabel(current.tx_status)}`,
      `Reference: ${current.reference}`,
      `Transaction ID: ${current.id}`,
      `Time: ${formatDateTime(current.created_at)}`,
      'Simulated FPC — no cash value.',
    ].join('\n');
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: 'FacePay receipt', text });
        return;
      } catch {
        // Fall through to copy when the share sheet is dismissed or unavailable.
      }
    }
    try {
      await navigator.clipboard.writeText(text);
      toast('Receipt details copied.', 'success');
    } catch {
      toast('Sharing is not available in this browser. Copy the transaction ID instead.', 'info');
    }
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
          {filtered.map((item, idx) => {
            const isOpen = openId === item.id;
            const isCredit = item.direction === 'credit';
            return (
              <motion.li
                key={item.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.22, delay: Math.min(idx * 0.035, 0.28) }}
                className="rounded-xl border border-line bg-surface p-4 transition hover:border-brand/35 hover:bg-surface-elevated/40"
              >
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
                  <span className="font-mono text-xs text-muted">
                    Ref {item.reference} · {formatFpc(item.amount)}
                  </span>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => void toggleReceipt(item.id)}
                    className="rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-semibold text-ink transition hover:border-brand/40 hover:bg-soft-blue"
                  >
                    View receipt
                  </button>
                </div>
              </motion.li>
            );
          })}
        </ul>
      )}

      {/* Animated Slide-Over Receipt Drawer (Desktop) / Bottom Sheet (Mobile) */}
      <AnimatePresence>
        {openId && (
          <div className="fixed inset-0 z-50 flex items-end justify-end sm:items-stretch" role="dialog" aria-modal="true" aria-label="Transaction receipt">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={closeReceipt}
              className="fixed inset-0 bg-black/55 backdrop-blur-sm"
            />
            <motion.div
              initial={{ x: '100%', opacity: 0.8 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: '100%', opacity: 0.8 }}
              transition={{ type: 'spring', stiffness: 360, damping: 32 }}
              className="relative z-10 flex h-[100dvh] w-full flex-col overflow-y-auto border-line bg-surface p-5 shadow-2xl sm:h-full sm:w-[440px] sm:border-l sm:p-6"
            >
              <div className="flex items-center justify-between gap-3 border-b border-line pb-4">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-brand">Ledger receipt</p>
                  <h3 className="mt-0.5 text-lg font-bold text-ink">Transaction details</h3>
                </div>
                <button
                  type="button"
                  onClick={closeReceipt}
                  aria-label="Close receipt"
                  className="rounded-xl border border-line p-2 text-muted transition hover:border-brand/40 hover:text-ink"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-5 flex-1">
                {receiptLoading && (
                  <div className="space-y-3" role="status">
                    <div className="skeleton h-14 rounded-2xl" />
                    <div className="skeleton h-10 rounded-xl" />
                    <div className="skeleton h-10 rounded-xl" />
                    <div className="skeleton h-10 rounded-xl" />
                  </div>
                )}
                {receiptError && <Alert tone="error">{receiptError}</Alert>}
                {receipt && (
                  <div className="space-y-5">
                    <div className="rounded-2xl border border-line bg-canvas p-5 text-center">
                      {normalizeTransactionStatus(receipt.tx_status) === 'completed' && (
                        <div className="mb-3 flex justify-center">
                          <AnimatedCheckmark size={48} />
                        </div>
                      )}
                      <p className="text-xs font-medium text-muted">
                        {receipt.direction === 'debit' ? 'Amount sent' : 'Amount received'}
                      </p>
                      <p className={`mt-1 text-3xl font-extrabold tabular-nums ${receipt.direction === 'credit' ? 'text-success' : 'text-ink'}`}>
                        {formatSignedFpc(receipt.amount, receipt.direction)}
                      </p>
                      <div className="mt-3 flex justify-center">
                        <StatusPill tone={statusTone(receipt.tx_status)}>
                          {transactionStatusLabel(receipt.tx_status)}
                        </StatusPill>
                      </div>
                    </div>

                    <dl className="space-y-3 text-sm">
                      <div className="flex items-start justify-between gap-4 border-b border-line-soft pb-2.5">
                        <dt className="text-xs text-muted">Counterpart</dt>
                        <dd className="text-right font-semibold text-ink">
                          {receipt.counterpart_name}
                          <span className="block text-xs font-normal text-muted">
                            {roleLabel(receipt.counterpart_role)}
                            {receipt.counterpart_facepay_id ? ` · ${receipt.counterpart_facepay_id}` : ''}
                          </span>
                        </dd>
                      </div>
                      <div className="flex items-start justify-between gap-4 border-b border-line-soft pb-2.5">
                        <dt className="text-xs text-muted">Reference</dt>
                        <dd className="flex flex-wrap items-center justify-end gap-1.5">
                          <span className="break-all font-mono text-xs text-ink">{receipt.reference}</span>
                          <CopyButton value={receipt.reference} label="Copy" copiedLabel="Copied" />
                        </dd>
                      </div>
                      <div className="flex items-center justify-between gap-4 border-b border-line-soft pb-2.5">
                        <dt className="text-xs text-muted">Time</dt>
                        <dd className="text-right text-xs text-ink">{formatDateTime(receipt.created_at)}</dd>
                      </div>
                      <div className="flex items-center justify-between gap-4 border-b border-line-soft pb-2.5">
                        <dt className="text-xs text-muted">Note</dt>
                        <dd className="text-right text-xs text-ink">{receipt.note || 'No note'}</dd>
                      </div>
                      <div>
                        <dt className="text-xs text-muted">Transaction ID</dt>
                        <dd className="mt-1 flex flex-wrap items-center gap-2 rounded-lg bg-canvas px-2.5 py-1.5">
                          <span className="break-all font-mono text-[11px] text-muted">{receipt.id}</span>
                          <CopyButton value={receipt.id} label="Copy" copiedLabel="Copied" />
                        </dd>
                      </div>
                    </dl>

                    <p className="rounded-xl border border-line bg-canvas p-3 text-xs leading-5 text-muted">
                      Simulated FPC — no cash value. Counterparty wallet balances are strictly private and never included.
                    </p>

                    <div className="flex flex-wrap gap-2.5 pb-2">
                      <button
                        type="button"
                        onClick={closeReceipt}
                        className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-brand px-4 py-2.5 text-sm font-bold text-white shadow-sm shadow-brand/20 transition hover:bg-brand-strong"
                      >
                        Close receipt
                      </button>
                      {shareSupported && (
                        <button
                          type="button"
                          onClick={() => void shareReceipt(receipt)}
                          className="inline-flex items-center justify-center gap-2 rounded-xl border border-line bg-surface px-4 py-2.5 text-sm font-semibold text-ink transition hover:border-brand/35 hover:bg-soft-blue"
                        >
                          <Share2 className="h-4 w-4" /> Share
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
