'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiGet } from '@/lib/client-api';
import { formatFpc } from '@/lib/fpc';
import { isRequestOpen, requestStatusLabel, secondsUntil, statusTone } from '@/lib/payments';
import type { ActivityItem, MerchantRequestRecord, MerchantRequestsResponse, TransactionsResponse } from '@/lib/types';
import {
  Alert,
  Card,
  EmptyState,
  PageIntro,
  SectionTitle,
  StatCard,
  StatusPill,
  formatDate,
  formatDateTime,
  secondaryButtonClass,
} from '@/components/ui';

type CustomerSummary = {
  name: string;
  facepayId: string | null;
  count: number;
  volume: number;
  lastAt: string;
};

function isSameLocalDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function monthKey(date: Date): string {
  return `${date.getFullYear()}-${date.getMonth()}`;
}

function monthLabel(date: Date): string {
  return date.toLocaleDateString(undefined, { month: 'short', year: '2-digit' });
}

/**
 * Merchant overview & analytics derived entirely from the merchant's own
 * requests and transaction feed. No extra tables or backend endpoints are
 * needed, and all figures are simulated FPC.
 */
export default function MerchantOverviewTab({
  refreshToken = 0,
  onNavigate,
}: {
  refreshToken?: number;
  onNavigate?: (tab: 'requests' | 'activity' | 'customers') => void;
}) {
  const [requests, setRequests] = useState<MerchantRequestRecord[] | null>(null);
  const [transactions, setTransactions] = useState<ActivityItem[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const [reqResult, txResult] = await Promise.all([
      apiGet<MerchantRequestsResponse>('/api/merchant/requests'),
      apiGet<TransactionsResponse>('/api/transactions?limit=50'),
    ]);
    if (!reqResult.ok) {
      setError(reqResult.message);
      setLoading(false);
      return;
    }
    setRequests(Array.isArray(reqResult.data.requests) ? reqResult.data.requests : []);
    if (!txResult.ok) {
      setTransactions(null);
      setError(txResult.message);
    } else {
      setTransactions(Array.isArray(txResult.data.transactions) ? txResult.data.transactions : []);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load, refreshToken]);

  const metrics = useMemo(() => {
    const reqs = requests ?? [];
    const txs = transactions ?? [];
    const now = new Date();

    const completedCredits = txs.filter(
      (item) => item.direction === 'credit' && (item.tx_status === 'completed' || item.tx_status === 'success')
    );
    const totalVolume = completedCredits.reduce((sum, item) => sum + Number(item.amount || 0), 0);

    let todayVolume = 0;
    let todayCount = 0;
    for (const item of completedCredits) {
      const date = new Date(item.created_at);
      if (Number.isFinite(date.getTime()) && isSameLocalDay(date, now)) {
        todayVolume += Number(item.amount || 0);
        todayCount += 1;
      }
    }

    const openRequests = reqs.filter((request) => {
      const remaining = secondsUntil(request.expires_at);
      return isRequestOpen(request.status) && remaining > 0;
    });
    const pendingVolume = openRequests.reduce((sum, request) => sum + Number(request.amount || 0), 0);
    const paidRequests = reqs.filter((request) => request.status === 'completed');
    const paidRequestVolume = paidRequests.reduce((sum, request) => sum + Number(request.amount || 0), 0);

    // Six-month revenue series from completed credits.
    const months: Array<{ key: string; label: string; volume: number; count: number }> = [];
    for (let i = 5; i >= 0; i -= 1) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      months.push({ key: monthKey(d), label: monthLabel(d), volume: 0, count: 0 });
    }
    const byMonth = new Map(months.map((bucket) => [bucket.key, bucket]));
    for (const item of completedCredits) {
      const date = new Date(item.created_at);
      if (!Number.isFinite(date.getTime())) continue;
      const bucket = byMonth.get(monthKey(date));
      if (!bucket) continue;
      bucket.volume += Number(item.amount || 0);
      bucket.count += 1;
    }
    const maxMonth = Math.max(1, ...months.map((bucket) => bucket.volume));

    // Minimal customer list derived from recent receipts only.
    const customerMap = new Map<string, CustomerSummary>();
    for (const item of completedCredits) {
      const key = item.counterpart_facepay_id || item.counterpart_name;
      const current = customerMap.get(key) || {
        name: item.counterpart_name,
        facepayId: item.counterpart_facepay_id,
        count: 0,
        volume: 0,
        lastAt: item.created_at,
      };
      current.count += 1;
      current.volume += Number(item.amount || 0);
      if (Date.parse(item.created_at) > Date.parse(current.lastAt)) current.lastAt = item.created_at;
      customerMap.set(key, current);
    }
    const customers = Array.from(customerMap.values()).sort((a, b) => b.volume - a.volume || b.count - a.count);

    return {
      totalVolume,
      todayVolume,
      todayCount,
      openRequests,
      pendingVolume,
      paidRequests,
      paidRequestVolume,
      months,
      maxMonth,
      customers,
      recentPayments: completedCredits.slice(0, 5),
      totalPayments: completedCredits.length,
    };
  }, [requests, transactions]);

  if (loading && requests === null && transactions === null) {
    return (
      <div className="space-y-4">
        <PageIntro eyebrow="Overview" title="Merchant overview" />
        <Card>
          <p role="status" className="text-sm text-muted">
            Loading your requests and payments…
          </p>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageIntro
        eyebrow="Overview"
        title="Business at a glance"
        description="Today’s simulated FPC activity, open requests, and revenue summaries calculated in your browser from your own merchant data."
        action={
          <button type="button" onClick={() => void load()} disabled={loading} className={secondaryButtonClass}>
            {loading ? 'Refreshing…' : 'Refresh overview'}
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

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Today’s collected"
          value={formatFpc(metrics.todayVolume)}
          hint={`${metrics.todayCount} payment${metrics.todayCount === 1 ? '' : 's'} today`}
          tone="teal"
        />
        <StatCard
          label="Pending requests"
          value={String(metrics.openRequests.length)}
          hint={`${formatFpc(metrics.pendingVolume)} awaiting customers`}
          tone="warning"
        />
        <StatCard
          label="Recent volume"
          value={formatFpc(metrics.totalVolume)}
          hint={`Across ${metrics.totalPayments} completed payment${metrics.totalPayments === 1 ? '' : 's'} in view`}
          tone="brand"
        />
        <StatCard
          label="Paid requests"
          value={String(metrics.paidRequests.length)}
          hint={`${formatFpc(metrics.paidRequestVolume)} from request records`}
          tone="indigo"
        />
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,0.75fr)]">
        <Card className="space-y-4">
          <SectionTitle
            title="Last six months"
            description="Completed simulated FPC received from customers, by calendar month."
          />
          <div className="space-y-4">
            {metrics.months.map((bucket) => (
              <div key={bucket.key}>
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <span className="font-semibold text-ink">{bucket.label}</span>
                  <span className="text-muted">
                    {formatFpc(bucket.volume)} · {bucket.count} payment{bucket.count === 1 ? '' : 's'}
                  </span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-canvas">
                  <div
                    className="h-full rounded-full bg-teal"
                    style={{
                      width: `${Math.max(bucket.volume > 0 ? 4 : 0, (bucket.volume / metrics.maxMonth) * 100)}%`,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </Card>

        <div className="space-y-5">
          <Card className="space-y-3">
            <SectionTitle
              title="Open requests"
              description="Awaiting customer payment before expiry."
              action={
                onNavigate ? (
                  <button
                    type="button"
                    onClick={() => onNavigate('requests')}
                    className="text-xs font-semibold text-teal-strong hover:underline"
                  >
                    Manage
                  </button>
                ) : undefined
              }
            />
            {metrics.openRequests.length === 0 ? (
              <EmptyState
                title="No open requests"
                description="Create a payment request to get a shareable link and QR code."
              />
            ) : (
              <ul className="space-y-2.5">
                {metrics.openRequests.slice(0, 4).map((request) => (
                  <li
                    key={request.id}
                    className="flex flex-wrap items-start justify-between gap-2 rounded-xl border border-line bg-canvas p-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-ink">{formatFpc(request.amount)}</p>
                      <p className="mt-0.5 text-xs text-muted">
                        {request.note ? `“${request.note}” · ` : ''}
                        Created {formatDateTime(request.created_at)}
                      </p>
                    </div>
                    <StatusPill tone={statusTone(request.status)}>{requestStatusLabel(request.status)}</StatusPill>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card className="space-y-3">
            <SectionTitle
              title="Recent payments"
              description="Latest completed customer payments."
              action={
                onNavigate ? (
                  <button
                    type="button"
                    onClick={() => onNavigate('activity')}
                    className="text-xs font-semibold text-brand hover:underline"
                  >
                    View all
                  </button>
                ) : undefined
              }
            />
            {metrics.recentPayments.length === 0 ? (
              <p className="text-sm text-muted">No completed payments yet.</p>
            ) : (
              <ul className="space-y-2.5">
                {metrics.recentPayments.map((item) => (
                  <li key={item.id} className="flex items-start justify-between gap-3 text-sm">
                    <span className="min-w-0">
                      <span className="block truncate font-semibold text-ink">{item.counterpart_name}</span>
                      <span className="text-xs text-muted">{formatDateTime(item.created_at)}</span>
                    </span>
                    <span className="shrink-0 font-semibold text-success tabular-nums">
                      +{formatFpc(item.amount)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>

      <Card className="space-y-3">
        <SectionTitle
          title="Top customers"
          description="Minimal permitted identifiers derived from your own receipts. No emails or phone numbers are shown."
          action={
            onNavigate ? (
              <button
                type="button"
                onClick={() => onNavigate('customers')}
                className="text-xs font-semibold text-teal-strong hover:underline"
              >
                View customers
              </button>
            ) : undefined
          }
        />
        {metrics.customers.length === 0 ? (
          <p className="text-sm text-muted">Repeat customers will appear after a completed payment.</p>
        ) : (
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
                    Volume
                  </th>
                  <th scope="col" className="whitespace-nowrap px-3 py-2 text-xs font-semibold uppercase tracking-wide text-muted">
                    Last payment
                  </th>
                </tr>
              </thead>
              <tbody>
                {metrics.customers.slice(0, 5).map((customer) => (
                  <tr key={customer.facepayId || customer.name} className="border-t border-line-soft">
                    <td className="whitespace-nowrap px-3 py-2.5 text-sm font-semibold text-ink">{customer.name}</td>
                    <td className="whitespace-nowrap px-3 py-2.5 font-mono text-xs text-muted">
                      {customer.facepayId ?? '—'}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-sm text-ink">{customer.count}</td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-sm font-semibold text-ink tabular-nums">
                      {formatFpc(customer.volume)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-xs text-muted">
                      {formatDate(customer.lastAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
