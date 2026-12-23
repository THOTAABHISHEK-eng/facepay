'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { apiGet } from '@/lib/client-api';
import { formatFpc, formatSignedFpc } from '@/lib/fpc';
import { normalizeTransactionStatus } from '@/lib/payments';
import type { ActivityItem, TransactionsResponse } from '@/lib/types';
import {
  Alert,
  Card,
  ChartIcon,
  EmptyState,
  PageIntro,
  SectionTitle,
  StatCard,
  formatDate,
} from '@/components/ui';

type MonthBucket = {
  key: string;
  label: string;
  sent: number;
  received: number;
};

function monthLabel(date: Date): string {
  return date.toLocaleDateString(undefined, { month: 'short', year: '2-digit' });
}

/**
 * Spending insights computed entirely in the browser from the participant's
 * own activity feed. No extra analytics tables or third-party trackers.
 */
export default function InsightsTab({ refreshToken = 0 }: { refreshToken?: number }) {
  const [items, setItems] = useState<ActivityItem[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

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

  const insights = useMemo(() => {
    const all = items ?? [];
    const completed = all.filter((item) => normalizeTransactionStatus(item.tx_status) === 'completed');
    const pending = all.length - completed.length;
    const credits = completed.filter((item) => item.direction === 'credit');
    const debits = completed.filter((item) => item.direction === 'debit');

    const totalReceived = credits.reduce((sum, item) => sum + Number(item.amount || 0), 0);
    const totalSent = debits.reduce((sum, item) => sum + Number(item.amount || 0), 0);
    const merchantSpend = debits
      .filter((item) => item.counterpart_role === 'merchant' || item.is_merchant_payment)
      .reduce((sum, item) => sum + Number(item.amount || 0), 0);
    const personSpend = totalSent - merchantSpend;
    const largestSent = debits.reduce<ActivityItem | null>(
      (largest, item) => (!largest || Number(item.amount) > Number(largest.amount) ? item : largest),
      null
    );

    const counterpartMap = new Map<string, { name: string; role: string | null; count: number; volume: number }>();
    for (const item of completed) {
      const key = item.counterpart_facepay_id || item.counterpart_name;
      const current = counterpartMap.get(key) || {
        name: item.counterpart_name,
        role: item.counterpart_role,
        count: 0,
        volume: 0,
      };
      current.count += 1;
      current.volume += Number(item.amount || 0);
      counterpartMap.set(key, current);
    }
    const topCounterparts = Array.from(counterpartMap.values())
      .sort((a, b) => b.volume - a.volume || b.count - a.count)
      .slice(0, 5);

    const months: MonthBucket[] = [];
    const now = new Date();
    for (let i = 5; i >= 0; i -= 1) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      months.push({
        key: `${d.getFullYear()}-${d.getMonth()}`,
        label: monthLabel(d),
        sent: 0,
        received: 0,
      });
    }
    const bucketByKey = new Map(months.map((bucket) => [bucket.key, bucket]));
    for (const item of completed) {
      const date = new Date(item.created_at);
      if (!Number.isFinite(date.getTime())) continue;
      const bucket = bucketByKey.get(`${date.getFullYear()}-${date.getMonth()}`);
      if (!bucket) continue;
      if (item.direction === 'credit') bucket.received += Number(item.amount || 0);
      else bucket.sent += Number(item.amount || 0);
    }
    const maxMonth = Math.max(1, ...months.map((bucket) => Math.max(bucket.sent, bucket.received)));

    return {
      allCount: all.length,
      completedCount: completed.length,
      pending,
      totalReceived,
      totalSent,
      net: totalReceived - totalSent,
      merchantSpend,
      personSpend,
      averageSent: debits.length ? Math.round(totalSent / debits.length) : 0,
      largestSent,
      topCounterparts,
      months,
      maxMonth,
    };
  }, [items]);

  if (loading && items === null) {
    return (
      <div className="space-y-4">
        <PageIntro eyebrow="Insights" title="Spending insights" />
        <Card>
          <p role="status" className="text-sm text-muted">
            Loading your activity to calculate insights…
          </p>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageIntro
        eyebrow="Insights"
        title="Spending insights"
        description="Private summaries calculated in your browser from up to your 50 most recent payments. Simulated FPC only — no bank or external data is used."
        action={
          <button
            type="button"
            onClick={() => void load()}
            disabled={loading}
            className="rounded-lg border border-line bg-surface px-3 py-2 text-xs font-semibold text-muted transition hover:border-brand/35 hover:text-ink disabled:opacity-50"
          >
            {loading ? 'Refreshing…' : 'Refresh insights'}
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

      {items !== null && insights.completedCount === 0 && !error ? (
        <Card>
          <EmptyState
            title="Not enough activity yet"
            description={
              insights.pending > 0
                ? 'You have pending payments that have not completed. Completed payments will appear in your insights.'
                : 'Make or receive a payment and your monthly summary will appear here.'
            }
          />
        </Card>
      ) : items !== null ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              label="Total received"
              value={formatFpc(insights.totalReceived)}
              hint={`${insights.completedCount} completed payments in view`}
              tone="teal"
            />
            <StatCard
              label="Total sent"
              value={formatFpc(insights.totalSent)}
              hint={`Average sent ${formatFpc(insights.averageSent)}`}
              tone="brand"
            />
            <StatCard
              label="Net movement"
              value={formatSignedFpc(Math.abs(insights.net), insights.net >= 0 ? 'credit' : 'debit')}
              hint="Received minus sent across completed payments"
              tone={insights.net >= 0 ? 'teal' : 'ink'}
            />
            <StatCard
              label="Merchant vs person"
              value={`${formatFpc(insights.merchantSpend)} / ${formatFpc(insights.personSpend)}`}
              hint="Sent to merchants / sent to people"
              tone="indigo"
            />
          </div>

          <div className="grid gap-5 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,0.75fr)]">
            <Card className="space-y-4">
              <SectionTitle
                title="Last six months"
                description="Completed sent and received simulated FPC by calendar month."
              />
              <div className="space-y-4">
                {insights.months.map((bucket) => (
                  <div key={bucket.key}>
                    <div className="mb-1.5 flex items-center justify-between text-xs">
                      <span className="font-semibold text-ink">{bucket.label}</span>
                      <span className="text-muted">
                        Sent {formatFpc(bucket.sent)} · Received {formatFpc(bucket.received)}
                      </span>
                    </div>
                    <div className="space-y-1.5">
                      <div className="h-2 overflow-hidden rounded-full bg-canvas">
                        <motion.div
                          initial={{ width: 0 }}
                          animate={{ width: `${Math.max(bucket.sent > 0 ? 4 : 0, (bucket.sent / insights.maxMonth) * 100)}%` }}
                          transition={{ duration: 0.65, ease: 'easeOut' }}
                          className="h-full rounded-full bg-brand"
                        />
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-canvas">
                        <motion.div
                          initial={{ width: 0 }}
                          animate={{ width: `${Math.max(bucket.received > 0 ? 4 : 0, (bucket.received / insights.maxMonth) * 100)}%` }}
                          transition={{ duration: 0.65, delay: 0.08, ease: 'easeOut' }}
                          className="h-full rounded-full bg-teal"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
              <div className="flex flex-wrap gap-4 border-t border-line pt-3 text-xs text-muted">
                <span className="flex items-center gap-1.5">
                  <span className="h-2 w-4 rounded-full bg-brand" /> Sent
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-2 w-4 rounded-full bg-teal" /> Received
                </span>
              </div>
            </Card>

            <div className="space-y-5">
              <Card className="space-y-3">
                <SectionTitle title="Top counterparts" description="By completed simulated FPC volume." />
                {insights.topCounterparts.length === 0 ? (
                  <p className="text-sm text-muted">No completed counterparts yet.</p>
                ) : (
                  <ul className="space-y-2.5">
                    {insights.topCounterparts.map((person) => (
                      <li key={person.name} className="flex items-start justify-between gap-3 text-sm">
                        <span className="min-w-0">
                          <span className="block truncate font-semibold text-ink">{person.name}</span>
                          <span className="text-xs text-muted">
                            {person.role === 'merchant' ? 'Merchant' : 'Customer'} · {person.count} payment
                            {person.count === 1 ? '' : 's'}
                          </span>
                        </span>
                        <span className="shrink-0 font-semibold text-ink">{formatFpc(person.volume)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>

              <Card className="space-y-3">
                <SectionTitle title="Highlights" />
                <dl className="space-y-2.5 text-sm">
                  <div>
                    <dt className="text-xs text-muted">Largest completed payment sent</dt>
                    <dd className="mt-0.5 font-semibold text-ink">
                      {insights.largestSent
                        ? `${formatFpc(insights.largestSent.amount)} to ${insights.largestSent.counterpart_name}`
                        : '—'}
                    </dd>
                    {insights.largestSent && (
                      <dd className="text-xs text-muted">{formatDate(insights.largestSent.created_at)}</dd>
                    )}
                  </div>
                  <div>
                    <dt className="text-xs text-muted">Pending or non-completed records in view</dt>
                    <dd className="mt-0.5 font-semibold text-ink">{insights.pending}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted">Merchant share of spending</dt>
                    <dd className="mt-0.5 font-semibold text-ink">
                      {insights.totalSent > 0
                        ? `${Math.round((insights.merchantSpend / insights.totalSent) * 100)}%`
                        : '—'}
                    </dd>
                  </div>
                </dl>
              </Card>
            </div>
          </div>
        </>
      ) : null}

      {!error && items === null && (
        <Card>
          <EmptyState
            title="Insights unavailable"
            description="Your activity could not be loaded. Try refreshing."
            action={
              <button
                type="button"
                onClick={() => void load()}
                className="rounded-lg border border-line px-3 py-2 text-xs font-semibold text-ink hover:bg-canvas"
              >
                Try again
              </button>
            }
          />
        </Card>
      )}

      <p className="flex items-center gap-2 text-xs leading-5 text-muted">
        <ChartIcon className="h-4 w-4 shrink-0" />
        Insights use only the participant-scoped activity returned by the server for your own account.
      </p>
    </div>
  );
}
