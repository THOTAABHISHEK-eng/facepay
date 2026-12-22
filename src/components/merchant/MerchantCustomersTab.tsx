'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiGet } from '@/lib/client-api';
import { formatFpc } from '@/lib/fpc';
import { normalizeTransactionStatus } from '@/lib/payments';
import type { ActivityItem, TransactionsResponse } from '@/lib/types';
import {
  Alert,
  Card,
  EmptyState,
  PageIntro,
  SearchIcon,
  SectionTitle,
  StatCard,
  formatDate,
  inputClass,
  secondaryButtonClass,
} from '@/components/ui';

type CustomerRow = {
  key: string;
  name: string;
  facepayId: string | null;
  count: number;
  volume: number;
  lastAt: string;
  lastAmount: number;
  note: string | null;
};

/**
 * Merchant customers view derived from recent completed credits. It exposes
 * only minimal permitted identifiers already present on the merchant's own
 * receipts — no emails, phone numbers, or admin-only data. This prototype
 * does not support editing or suspending customer accounts.
 */
export default function MerchantCustomersTab({ refreshToken = 0 }: { refreshToken?: number }) {
  const [items, setItems] = useState<ActivityItem[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');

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

  const rows = useMemo<CustomerRow[]>(() => {
    const map = new Map<string, CustomerRow>();
    for (const item of items ?? []) {
      if (item.direction !== 'credit') continue;
      if (normalizeTransactionStatus(item.tx_status) !== 'completed') continue;
      const key = item.counterpart_facepay_id || item.counterpart_name;
      const current = map.get(key) || {
        key,
        name: item.counterpart_name,
        facepayId: item.counterpart_facepay_id,
        count: 0,
        volume: 0,
        lastAt: item.created_at,
        lastAmount: Number(item.amount || 0),
        note: item.note,
      };
      current.count += 1;
      current.volume += Number(item.amount || 0);
      if (Date.parse(item.created_at) >= Date.parse(current.lastAt)) {
        current.lastAt = item.created_at;
        current.lastAmount = Number(item.amount || 0);
        current.note = item.note;
      }
      map.set(key, current);
    }
    return Array.from(map.values()).sort((a, b) => b.volume - a.volume || b.count - a.count);
  }, [items]);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return rows;
    return rows.filter((row) =>
      `${row.name} ${row.facepayId ?? ''} ${row.note ?? ''}`.toLowerCase().includes(needle)
    );
  }, [query, rows]);

  const repeatCount = rows.filter((row) => row.count > 1).length;
  const totalVolume = rows.reduce((sum, row) => sum + row.volume, 0);

  return (
    <div className="space-y-5">
      <PageIntro
        eyebrow="Customers"
        title="Customer insights"
        description="Minimal customer summary derived from your own completed receipts. No contact details beyond what appears on a receipt are shown, and no account actions are available."
        action={
          <button type="button" onClick={() => void load()} disabled={loading} className={secondaryButtonClass}>
            {loading ? 'Refreshing…' : 'Refresh customers'}
          </button>
        }
      />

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

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Customers in view" value={String(rows.length)} hint="From up to 50 recent transactions" tone="teal" />
        <StatCard label="Repeat customers" value={String(repeatCount)} hint="More than one completed payment" tone="brand" />
        <StatCard label="Volume in view" value={formatFpc(totalVolume)} hint="Completed simulated FPC received" tone="ink" />
      </div>

      <Card className="space-y-4">
        <SectionTitle
          title="Customers"
          description="Search by name, FacePay ID, or receipt note. Sorted by simulated FPC volume."
        />
        <div className="relative max-w-md">
          <label htmlFor="merchant-customer-search" className="sr-only">
            Search customers
          </label>
          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted">
            <SearchIcon className="h-4 w-4" />
          </span>
          <input
            id="merchant-customer-search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search customers…"
            autoComplete="off"
            className={`${inputClass} pl-9`}
          />
        </div>

        {loading && items === null && (
          <p role="status" className="text-sm text-muted">
            Loading customers…
          </p>
        )}

        {items !== null && rows.length === 0 && (
          <EmptyState
            title="No customers yet"
            description="Completed customer payments will appear here with minimal receipt details."
          />
        )}

        {items !== null && rows.length > 0 && filtered.length === 0 && (
          <EmptyState
            title="No matching customers"
            description="Try a different name or FacePay ID."
            action={
              <button type="button" onClick={() => setQuery('')} className={secondaryButtonClass}>
                Clear search
              </button>
            }
          />
        )}

        {filtered.length > 0 && (
          <div className="overflow-x-auto">
            <table className="min-w-full text-left">
              <thead>
                <tr>
                  <th scope="col" className="whitespace-nowrap px-3 py-2 text-xs font-semibold uppercase tracking-wide text-muted">
                    Customer
                  </th>
                  <th scope="col" className="whitespace-nowrap px-3 py-2 text-xs font-semibold uppercase tracking-wide text-muted">
                    FacePay ID
                  </th>
                  <th scope="col" className="whitespace-nowrap px-3 py-2 text-xs font-semibold uppercase tracking-wide text-muted">
                    Payments
                  </th>
                  <th scope="col" className="whitespace-nowrap px-3 py-2 text-xs font-semibold uppercase tracking-wide text-muted">
                    Total volume
                  </th>
                  <th scope="col" className="whitespace-nowrap px-3 py-2 text-xs font-semibold uppercase tracking-wide text-muted">
                    Last payment
                  </th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((row) => (
                  <tr key={row.key} className="border-t border-line-soft">
                    <td className="whitespace-nowrap px-3 py-2.5 text-sm font-semibold text-ink">{row.name}</td>
                    <td className="whitespace-nowrap px-3 py-2.5 font-mono text-xs text-muted">
                      {row.facepayId ?? '—'}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-sm text-ink">{row.count}</td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-sm font-semibold text-ink tabular-nums">
                      {formatFpc(row.volume)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-xs text-muted">
                      {formatDate(row.lastAt)} · {formatFpc(row.lastAmount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <p className="text-xs leading-5 text-muted">
          Customer management actions such as suspension or profile editing are not part of this read-only prototype.
          For a payment issue, ask the customer for their receipt reference.
        </p>
      </Card>
    </div>
  );
}
