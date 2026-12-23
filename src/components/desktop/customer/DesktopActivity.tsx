'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Search, Share2, X } from 'lucide-react';
import CopyButton from '@/components/CopyButton';
import { useToast } from '@/components/AppProviders';
import { apiGet } from '@/lib/client-api';
import { formatSignedFpc } from '@/lib/fpc';
import { normalizeTransactionStatus, statusTone, transactionStatusLabel } from '@/lib/payments';
import type { ActivityItem, ReceiptResponse, ReceiptTransaction, TransactionsResponse } from '@/lib/types';
import { formatDateTime } from '@/components/ui';
import styles from './DesktopExperience.module.css';
import {
  cx,
  Empty,
  Notice,
  PageHeader,
  Panel,
  roleLabel,
  StatusBadge,
  useDialogFocus,
} from './DesktopUi';

function splitStamp(value: string | null): { date: string; time: string } {
  const full = formatDateTime(value);
  const index = full.lastIndexOf(', ');
  if (index === -1) return { date: full, time: '' };
  return { date: full.slice(0, index), time: full.slice(index + 2) };
}

type StatusFilter = 'all' | 'completed' | 'pending' | 'ended';
type DirectionFilter = 'all' | 'credit' | 'debit';

/**
 * Desktop activity table: search and filters operate only over the server
 * records returned by GET /api/transactions. Receipts are fetched on demand
 * from GET /api/transactions/:id/receipt — the browser never reads ledger
 * tables directly.
 */
export default function DesktopActivity({
  refreshToken = 0,
  onSend,
}: {
  refreshToken?: number;
  onSend: () => void;
}) {
  const { toast } = useToast();
  const [items, setItems] = useState<ActivityItem[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [directionFilter, setDirectionFilter] = useState<DirectionFilter>('all');

  const [openId, setOpenId] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<ReceiptTransaction | null>(null);
  const [receiptLoading, setReceiptLoading] = useState(false);
  const [receiptError, setReceiptError] = useState<string | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const result = await apiGet<TransactionsResponse>('/api/transactions?limit=50');
    if (!result.ok) {
      setError(result.message);
      setItems(null);
    } else {
      setItems(Array.isArray(result.data.transactions) ? result.data.transactions : []);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load, refreshToken]);

  const closeReceipt = useCallback(() => {
    setOpenId(null);
    setReceipt(null);
    setReceiptError(null);
    setReceiptLoading(false);
  }, []);

  useDialogFocus(Boolean(openId), panelRef, closeReceipt);

  const openReceipt = async (id: string) => {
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
    <>
      <PageHeader
        eyebrow="Activity"
        title="Payments & receipts"
        description="Search and filter the most recent records returned by the server for your account. Open any row for its server-generated receipt."
        actions={
          <button type="button" onClick={() => void load()} disabled={loading} className={styles.secondaryButton}>
            {loading ? 'Refreshing…' : 'Refresh activity'}
          </button>
        }
      />

      <Panel
        title="Recent records"
        description={
          items !== null
            ? `Showing ${filtered.length} of ${items.length} returned record${items.length === 1 ? '' : 's'}${
                hasActiveFilters ? ' (filtered)' : ''
              }. This is the latest set, not a full lifetime statement.`
            : 'Loading the latest records returned for your account.'
        }
      >
        {items !== null && items.length > 0 && (
          <div className={styles.filterBar}>
            <div className={styles.searchWrap}>
              <label htmlFor="desktop-activity-search" className={styles.srOnly}>
                Search payments
              </label>
              <Search size={15} className={styles.searchIcon} aria-hidden="true" />
              <input
                id="desktop-activity-search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search name, FacePay ID, reference, note…"
                autoComplete="off"
                className={cx(styles.input, styles.searchInput)}
              />
            </div>
            <div>
              <label htmlFor="desktop-activity-status" className={styles.fieldLabel}>
                Status
              </label>
              <select
                id="desktop-activity-status"
                value={statusFilter}
                onChange={(event) => setStatusFilter(event.target.value as StatusFilter)}
                className={styles.select}
              >
                <option value="all">All statuses</option>
                <option value="completed">Completed</option>
                <option value="pending">Pending / processing</option>
                <option value="ended">Failed / cancelled / expired</option>
              </select>
            </div>
            <div>
              <label htmlFor="desktop-activity-direction" className={styles.fieldLabel}>
                Direction
              </label>
              <select
                id="desktop-activity-direction"
                value={directionFilter}
                onChange={(event) => setDirectionFilter(event.target.value as DirectionFilter)}
                className={styles.select}
              >
                <option value="all">Sent &amp; received</option>
                <option value="debit">Sent only</option>
                <option value="credit">Received only</option>
              </select>
            </div>
          </div>
        )}

        {hasActiveFilters && (
          <div className={styles.filterFooter}>
            <span className={styles.tableCount}>
              Filters apply only to the {items?.length ?? 0} records currently loaded.
            </span>
            <button type="button" onClick={resetFilters} className={styles.linkButton}>
              Clear filters
            </button>
          </div>
        )}

        {loading && items === null && (
          <p role="status" className={styles.tiny}>
            Loading payments…
          </p>
        )}

        {error && (
          <Notice tone="error">
            <span>{error}</span>
            <div className={styles.noticeActions}>
              <button type="button" onClick={() => void load()} disabled={loading} className={styles.secondaryButton}>
                {loading ? 'Retrying…' : 'Try again'}
              </button>
            </div>
          </Notice>
        )}

        {items !== null && items.length === 0 && (
          <Empty
            title="No payments yet"
            description="No records have been returned for this account. Completed and attempted payments will appear here."
            action={
              <button type="button" onClick={onSend} className={styles.primaryButton}>
                Send FPC
              </button>
            }
          />
        )}

        {items !== null && items.length > 0 && filtered.length === 0 && (
          <Empty
            title="No matching payments"
            description="No loaded records match your current search and filters."
            action={
              <button type="button" onClick={resetFilters} className={styles.secondaryButton}>
                Clear filters
              </button>
            }
          />
        )}

        {filtered.length > 0 && (
          <div className={styles.tableWrap}>
            <table className={cx(styles.table)} aria-label="Payments and receipts">
              <thead>
                <tr>
                  <th scope="col">Date</th>
                  <th scope="col">Counterparty</th>
                  <th scope="col">Direction</th>
                  <th scope="col">Amount</th>
                  <th scope="col">Status</th>
                  <th scope="col">Receipt</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((item) => {
                  const credit = item.direction === 'credit';
                  const isOpen = openId === item.id;
                  const stamp = splitStamp(item.created_at);
                  return (
                    <tr key={item.id}>
                      <td>
                        <span className={styles.tablePrimary} style={{ whiteSpace: 'nowrap' }}>
                          {stamp.date}
                        </span>
                        <div className={styles.tableSecondary} style={{ marginTop: 1 }}>
                          {stamp.time}
                        </div>
                      </td>
                      <td>
                        <div className={styles.tablePrimary}>{item.counterpart_name}</div>
                        <div className={styles.tableSecondary}>
                          {roleLabel(item.counterpart_role)}
                          {item.counterpart_facepay_id ? ` · ${item.counterpart_facepay_id}` : ''}
                          {item.note ? ` · “${item.note}”` : ''}
                        </div>
                      </td>
                      <td>
                        <span className={styles.tablePrimary}>{credit ? 'Received' : 'Sent'}</span>
                      </td>
                      <td className={styles.tableNumeric}>
                        <span className={credit ? styles.amountCredit : styles.amountDebit}>
                          {formatSignedFpc(item.amount, item.direction)}
                        </span>
                      </td>
                      <td>
                        <StatusBadge tone={statusTone(item.tx_status)}>
                          {transactionStatusLabel(item.tx_status)}
                        </StatusBadge>
                      </td>
                      <td>
                        <button
                          type="button"
                          aria-expanded={isOpen}
                          aria-haspopup="dialog"
                          aria-label={`View receipt for ${item.counterpart_name}`}
                          onClick={() => void openReceipt(item.id)}
                          className={styles.rowButton}
                        >
                          {isOpen ? 'Close' : 'View receipt'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      {openId && (
        <div
          className={styles.drawerOverlay}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeReceipt();
          }}
        >
          <div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="desktop-receipt-heading"
            tabIndex={-1}
            className={styles.drawer}
          >
            <div className={styles.drawerHeader}>
              <div>
                <p className={styles.drawerEyebrow}>Ledger receipt</p>
                <h2 id="desktop-receipt-heading" className={styles.drawerTitle}>
                  Transaction details
                </h2>
                <p className={styles.drawerSubtitle}>
                  Fetched on demand for this record. The server scopes receipts to your own account.
                </p>
              </div>
              <button
                type="button"
                onClick={closeReceipt}
                aria-label="Close receipt"
                className={styles.drawerClose}
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>

            <div className={styles.drawerBody}>
              {receiptLoading && (
                <div className={styles.skeletonStack} role="status" aria-label="Loading receipt">
                  <div className={styles.skeletonBlock} style={{ height: 110 }} />
                  <div className={styles.skeletonBlock} style={{ height: 44 }} />
                  <div className={styles.skeletonBlock} style={{ height: 44 }} />
                  <div className={styles.skeletonBlock} style={{ height: 44 }} />
                </div>
              )}

              {receiptError && (
                <Notice tone="error">
                  <span>{receiptError}</span>
                  <div className={styles.noticeActions}>
                    <button
                      type="button"
                      onClick={() => void openReceipt(openId)}
                      className={styles.secondaryButton}
                    >
                      Retry receipt
                    </button>
                  </div>
                </Notice>
              )}

              {receipt && (
                <>
                  <div className={styles.detailAmountCard}>
                    <p className={styles.detailAmountLabel}>
                      {receipt.direction === 'debit' ? 'Amount sent' : 'Amount received'}
                    </p>
                    <p
                      className={cx(
                        styles.detailAmount,
                        receipt.direction === 'credit' && styles.detailAmountCredit
                      )}
                    >
                      {formatSignedFpc(receipt.amount, receipt.direction)}
                    </p>
                    <div style={{ marginTop: 10, display: 'flex', justifyContent: 'center' }}>
                      <StatusBadge tone={statusTone(receipt.tx_status)}>
                        {transactionStatusLabel(receipt.tx_status)}
                      </StatusBadge>
                    </div>
                  </div>

                  <dl className={styles.definitionList}>
                    <div className={styles.definitionRow}>
                      <dt>Counterpart</dt>
                      <dd>
                        {receipt.counterpart_name}
                        <span style={{ display: 'block', fontWeight: 400, color: 'var(--d-muted)' }}>
                          {roleLabel(receipt.counterpart_role)}
                          {receipt.counterpart_facepay_id ? ` · ${receipt.counterpart_facepay_id}` : ''}
                        </span>
                      </dd>
                    </div>
                    <div className={styles.definitionRow}>
                      <dt>Reference</dt>
                      <dd style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'flex-end', gap: 6 }}>
                        <span className="mono" style={{ fontSize: 11, overflowWrap: 'anywhere' }}>
                          {receipt.reference}
                        </span>
                        <CopyButton value={receipt.reference} label="Copy" copiedLabel="Copied" />
                      </dd>
                    </div>
                    <div className={styles.definitionRow}>
                      <dt>Time</dt>
                      <dd>{formatDateTime(receipt.created_at)}</dd>
                    </div>
                    <div className={styles.definitionRow}>
                      <dt>Note</dt>
                      <dd>{receipt.note || 'No note'}</dd>
                    </div>
                    <div className={styles.definitionRow}>
                      <dt>Transaction ID</dt>
                      <dd>
                        <span className="mono" style={{ fontSize: 10.5, overflowWrap: 'anywhere' }}>
                          {receipt.id}
                        </span>
                        <div style={{ marginTop: 6, display: 'flex', justifyContent: 'flex-end' }}>
                          <CopyButton value={receipt.id} label="Copy" copiedLabel="Copied" />
                        </div>
                      </dd>
                    </div>
                  </dl>

                  <p className={styles.tiny} style={{ margin: 0 }}>
                    Simulated FPC — no cash value. Counterparty wallet balances are private and are never included in
                    receipts.
                  </p>

                  <div className={styles.drawerToolbar}>
                    <button type="button" onClick={closeReceipt} className={styles.primaryButton}>
                      Close receipt
                    </button>
                    <button
                      type="button"
                      onClick={() => void shareReceipt(receipt)}
                      className={styles.secondaryButton}
                    >
                      <Share2 size={14} aria-hidden="true" /> Share receipt
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
