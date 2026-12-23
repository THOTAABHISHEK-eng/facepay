'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { BarChart3, RefreshCw } from 'lucide-react';
import { apiGet } from '@/lib/client-api';
import { formatFpc, formatSignedFpc } from '@/lib/fpc';
import { normalizeTransactionStatus } from '@/lib/payments';
import type { ActivityItem, TransactionsResponse } from '@/lib/types';
import { formatDate } from '@/components/ui';
import styles from './DesktopExperience.module.css';
import { cx, Empty, Notice, PageHeader, Panel } from './DesktopUi';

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
 * Desktop insights computed in the browser from at most the 50 most recent
 * participant-scoped records returned by GET /api/transactions. No extra
 * analytics tables, trackers, sample data, or lifetime claims.
 */
export default function DesktopInsights({
  refreshToken = 0,
  onActivity,
}: {
  refreshToken?: number;
  onActivity: () => void;
}) {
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

    const counterpartMap = new Map<
      string,
      { key: string; name: string; role: string | null; count: number; volume: number }
    >();
    for (const item of completed) {
      const key = item.counterpart_facepay_id || `${item.counterpart_name}:${item.counterpart_role ?? ''}`;
      const current = counterpartMap.get(key) || {
        key,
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

  return (
    <>
      <PageHeader
        eyebrow="Insights"
        title="Spending insights"
        description="Private summaries calculated in your browser from up to your 50 most recent records returned by the server. These are recent-record summaries, not lifetime totals, and use simulated FPC only."
        actions={
          <button
            type="button"
            onClick={() => void load()}
            disabled={loading}
            className={styles.secondaryButton}
          >
            <RefreshCw size={14} aria-hidden="true" />
            {loading ? 'Refreshing…' : 'Refresh insights'}
          </button>
        }
      />

      {loading && items === null && (
        <Panel>
          <p role="status" className={styles.tiny}>
            Loading your activity to calculate insights…
          </p>
        </Panel>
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

      {items !== null && insights.completedCount === 0 && (
        <Panel>
          <Empty
            title="Not enough completed activity yet"
            description={
              insights.pending > 0
                ? 'You have pending or non-completed records in the latest set. Completed payments will appear in your insights.'
                : 'Make or receive a completed payment and your recent-record summary will appear here.'
            }
            action={
              <button type="button" onClick={onActivity} className={styles.secondaryButton}>
                Open activity
              </button>
            }
          />
        </Panel>
      )}

      {items !== null && insights.completedCount > 0 && (
        <>
          <div className={styles.statGrid}>
            <div className={styles.statCard}>
              <p className={styles.statLabel}>Total received</p>
              <p className={cx(styles.statValue, styles.statValueTeal)}>{formatFpc(insights.totalReceived)}</p>
              <p className={styles.statHint}>
                {insights.completedCount} completed record{insights.completedCount === 1 ? '' : 's'} in view
              </p>
            </div>
            <div className={styles.statCard}>
              <p className={styles.statLabel}>Total sent</p>
              <p className={cx(styles.statValue, styles.statValueBrand)}>{formatFpc(insights.totalSent)}</p>
              <p className={styles.statHint}>Average sent {formatFpc(insights.averageSent)}</p>
            </div>
            <div className={styles.statCard}>
              <p className={styles.statLabel}>Net movement</p>
              <p className={cx(styles.statValue, insights.net >= 0 && styles.statValueTeal)}>
                {formatSignedFpc(Math.abs(insights.net), insights.net >= 0 ? 'credit' : 'debit')}
              </p>
              <p className={styles.statHint}>Received minus sent across completed records in view</p>
            </div>
            <div className={styles.statCard}>
              <p className={styles.statLabel}>Merchant vs person sent</p>
              <p className={cx(styles.statValue, styles.statValueIndigo)}>
                {formatFpc(insights.merchantSpend)} / {formatFpc(insights.personSpend)}
              </p>
              <p className={styles.statHint}>Sent to merchants / sent to people</p>
            </div>
          </div>

          <div className={styles.insightsGrid}>
            <Panel
              title="Last six calendar months"
              description="Completed sent and received simulated FPC from the loaded records, grouped by month."
            >
              <div className={styles.barList}>
                {insights.months.map((bucket) => {
                  const sentWidth = Math.max(
                    bucket.sent > 0 ? 4 : 0,
                    (bucket.sent / insights.maxMonth) * 100
                  );
                  const receivedWidth = Math.max(
                    bucket.received > 0 ? 4 : 0,
                    (bucket.received / insights.maxMonth) * 100
                  );
                  return (
                    <div key={bucket.key} className={styles.barItem}>
                      <div className={styles.barHeader}>
                        <span className={styles.barMonth}>{bucket.label}</span>
                        <span className={styles.barValues}>
                          Sent {formatFpc(bucket.sent)} · Received {formatFpc(bucket.received)}
                        </span>
                      </div>
                      <div
                        className={styles.barTrack}
                        role="img"
                        aria-label={`${bucket.label}: sent ${formatFpc(bucket.sent)}, received ${formatFpc(bucket.received)}`}
                      >
                        <div className={styles.barFillSent} style={{ width: `${sentWidth}%` }} />
                      </div>
                      <div className={styles.barTrack} aria-hidden="true">
                        <div className={styles.barFillReceived} style={{ width: `${receivedWidth}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className={styles.legend} aria-label="Chart legend">
                <span className={styles.legendItem}>
                  <span className={cx(styles.legendDot, styles.legendSent)} aria-hidden="true" /> Sent
                </span>
                <span className={styles.legendItem}>
                  <span className={cx(styles.legendDot, styles.legendReceived)} aria-hidden="true" /> Received
                </span>
              </div>
            </Panel>

            <div className={styles.stack}>
              <Panel title="Top counterparts" description="By completed simulated FPC volume in the loaded records.">
                {insights.topCounterparts.length === 0 ? (
                  <p className={styles.tiny} style={{ margin: 0 }}>
                    No completed counterparts in view yet.
                  </p>
                ) : (
                  <ul className={styles.counterpartList}>
                    {insights.topCounterparts.map((person) => (
                      <li key={person.key} className={styles.counterpartRow}>
                        <span style={{ minWidth: 0 }}>
                          <span className={styles.tablePrimary} style={{ display: 'block' }}>
                            {person.name}
                          </span>
                          <span className={styles.tableSecondary}>
                            {person.role === 'merchant' ? 'Merchant' : 'Customer'} · {person.count} payment
                            {person.count === 1 ? '' : 's'}
                          </span>
                        </span>
                        <span className={cx(styles.tableNumeric, styles.tablePrimary)}>
                          {formatFpc(person.volume)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </Panel>

              <Panel title="Highlights">
                <dl className={styles.definitionList} style={{ margin: 0 }}>
                  <div className={styles.definitionRow}>
                    <dt>Largest completed payment sent</dt>
                    <dd>
                      {insights.largestSent
                        ? `${formatFpc(insights.largestSent.amount)} to ${insights.largestSent.counterpart_name}`
                        : '—'}
                      {insights.largestSent && (
                        <span style={{ display: 'block', fontWeight: 400, color: 'var(--d-muted)' }}>
                          {formatDate(insights.largestSent.created_at)}
                        </span>
                      )}
                    </dd>
                  </div>
                  <div className={styles.definitionRow}>
                    <dt>Pending or non-completed records in view</dt>
                    <dd>{insights.pending}</dd>
                  </div>
                  <div className={styles.definitionRow}>
                    <dt>Merchant share of spending</dt>
                    <dd>
                      {insights.totalSent > 0
                        ? `${Math.round((insights.merchantSpend / insights.totalSent) * 100)}%`
                        : '—'}
                    </dd>
                  </div>
                </dl>
              </Panel>
            </div>
          </div>
        </>
      )}

      <p className={styles.tiny} style={{ display: 'flex', alignItems: 'center', gap: 6, margin: 0 }}>
        <BarChart3 size={14} aria-hidden="true" />
        Insights use at most the 50 most recent activity records returned by the server for your own account. There
        are no bank links, external data sources, or third-party analytics trackers.
      </p>
    </>
  );
}
