'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiGet } from '@/lib/client-api';
import { formatFpc } from '@/lib/fpc';
import { normalizeTransactionStatus } from '@/lib/payments';
import type { ActivityItem, Profile, TransactionsResponse } from '@/lib/types';
import {
  Alert,
  BellIcon,
  Card,
  EmptyState,
  PageIntro,
  SectionTitle,
  StatusPill,
  formatDateTime,
  secondaryButtonClass,
} from '@/components/ui';

type AlertItem = {
  id: string;
  title: string;
  body: string;
  time: string | null;
  tone: 'info' | 'success' | 'warning';
  kind: 'payment' | 'account';
};

const READ_KEY = 'facepay:alerts-read:v1';
const DISMISSED_KEY = 'facepay:alerts-dismissed:v1';

function readIdSet(key: string): Set<string> {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return new Set();
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.filter((value): value is string => typeof value === 'string'));
  } catch {
    return new Set();
  }
}

function writeIdSet(key: string, ids: Set<string>) {
  try {
    window.localStorage.setItem(key, JSON.stringify(Array.from(ids).slice(-200)));
  } catch {
    // Storage can be unavailable (private mode); alerts still work for this visit.
  }
}

function buildAlerts(items: ActivityItem[], profile: Profile): AlertItem[] {
  const alerts: AlertItem[] = [];
  for (const item of items) {
    const completed = normalizeTransactionStatus(item.tx_status) === 'completed';
    const isCredit = item.direction === 'credit';
    alerts.push({
      id: `tx:${item.id}:${item.tx_status}`,
      kind: 'payment',
      tone: completed ? (isCredit ? 'success' : 'info') : 'warning',
      title: isCredit
        ? `${completed ? 'Received' : 'Pending credit of'} ${formatFpc(item.amount)} from ${item.counterpart_name}`
        : `${completed ? 'Payment' : 'Pending payment'} of ${formatFpc(item.amount)} to ${item.counterpart_name}`,
      body: completed
        ? `Reference ${item.reference}${item.note ? ` · ${item.note}` : ''}`
        : `Status: ${item.tx_status}. Open Activity to check the latest status before retrying.`,
      time: item.created_at,
    });
  }

  const consentActive = Boolean(profile.biometric_consent_at && !profile.biometric_consent_revoked_at);
  if (profile.face_enrolled) {
    alerts.push({
      id: `account:face-enrolled:v${profile.face_model_version}`,
      kind: 'account',
      tone: 'info',
      title: 'Optional face demo template is enrolled',
      body: 'It can suggest your account to other signed-in customers. It never authorizes payments. Delete it any time from Profile.',
      time: profile.updated_at,
    });
  } else if (consentActive) {
    alerts.push({
      id: 'account:consent-active',
      kind: 'account',
      tone: 'info',
      title: 'Optional face demo consent is active',
      body: 'No template is stored yet. You can enroll one or withdraw consent from Profile.',
      time: profile.biometric_consent_at,
    });
  }
  if (profile.biometric_consent_revoked_at) {
    alerts.push({
      id: `account:consent-revoked:${profile.biometric_consent_revoked_at}`,
      kind: 'account',
      tone: 'info',
      title: 'Optional face demo consent withdrawn',
      body: 'No face template is active for your account. You can opt in again whenever you like.',
      time: profile.biometric_consent_revoked_at,
    });
  }
  return alerts;
}

/**
 * In-app alerts derived from the customer's own recent activity and optional
 * face-demo state. No email or SMS is sent; read/dismissed state is local to
 * this browser.
 */
export default function AlertsTab({
  profile,
  refreshToken = 0,
}: {
  profile: Profile;
  refreshToken?: number;
}) {
  const [items, setItems] = useState<ActivityItem[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [readIds, setReadIds] = useState<Set<string>>(new Set());
  const [dismissedIds, setDismissedIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    setReadIds(readIdSet(READ_KEY));
    setDismissedIds(readIdSet(DISMISSED_KEY));
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const result = await apiGet<TransactionsResponse>('/api/transactions?limit=20');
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

  const allAlerts = useMemo(() => (items ? buildAlerts(items, profile) : []), [items, profile]);
  const visibleAlerts = useMemo(
    () => allAlerts.filter((alert) => !dismissedIds.has(alert.id)),
    [allAlerts, dismissedIds]
  );
  const unread = visibleAlerts.filter((alert) => !readIds.has(alert.id));
  const dismissedCount = allAlerts.length - visibleAlerts.length;

  useEffect(() => {
    window.dispatchEvent(
      new CustomEvent('facepay:alerts-unread', {
        detail: { count: items ? unread.length : 0 },
      })
    );
  }, [items, unread.length]);

  const markAllRead = () => {
    const next = new Set(readIds);
    for (const alert of visibleAlerts) next.add(alert.id);
    setReadIds(next);
    writeIdSet(READ_KEY, next);
  };

  const clearRead = () => {
    const nextDismissed = new Set(dismissedIds);
    for (const alert of visibleAlerts) {
      if (readIds.has(alert.id)) nextDismissed.add(alert.id);
    }
    setDismissedIds(nextDismissed);
    writeIdSet(DISMISSED_KEY, nextDismissed);
  };

  const restoreCleared = () => {
    setDismissedIds(new Set());
    writeIdSet(DISMISSED_KEY, new Set());
  };

  const markRead = (id: string) => {
    if (readIds.has(id)) return;
    const next = new Set(readIds);
    next.add(id);
    setReadIds(next);
    writeIdSet(READ_KEY, next);
  };

  return (
    <div className="space-y-5">
      <PageIntro
        eyebrow="Alerts"
        title="Notifications"
        description="In-app alerts about your recent simulated FPC payments and optional face demo. Read and cleared state stays in this browser; FacePay does not send email or SMS alerts."
        action={
          <button
            type="button"
            onClick={() => void load()}
            disabled={loading}
            className="rounded-lg border border-line bg-surface px-3 py-2 text-xs font-semibold text-muted transition hover:border-brand/35 hover:text-ink disabled:opacity-50"
          >
            {loading ? 'Refreshing…' : 'Refresh alerts'}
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

      <Card className="space-y-4">
        <SectionTitle
          title={`${visibleAlerts.length} alert${visibleAlerts.length === 1 ? '' : 's'}`}
          description={`${unread.length} unread · ${dismissedCount} cleared in this browser`}
          action={
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={markAllRead}
                disabled={visibleAlerts.length === 0 || unread.length === 0}
                className={secondaryButtonClass}
              >
                Mark all read
              </button>
              <button
                type="button"
                onClick={clearRead}
                disabled={!visibleAlerts.some((alert) => readIds.has(alert.id))}
                className={secondaryButtonClass}
              >
                Clear read
              </button>
              {dismissedCount > 0 && (
                <button type="button" onClick={restoreCleared} className={secondaryButtonClass}>
                  Restore cleared
                </button>
              )}
            </div>
          }
        />

        {loading && items === null && (
          <p role="status" className="text-sm text-muted">
            Loading alerts…
          </p>
        )}

        {!loading && !error && items !== null && visibleAlerts.length === 0 && (
          <EmptyState
            title={dismissedCount > 0 ? 'All caught up' : 'No alerts yet'}
            description={
              dismissedCount > 0
                ? 'Cleared alerts are hidden. Restore them above if you want to review them again.'
                : 'Payment and account alerts will appear here as you use the demo.'
            }
          />
        )}

        {visibleAlerts.length > 0 && (
          <ul className="space-y-3">
            {visibleAlerts.map((alert) => {
              const isRead = readIds.has(alert.id);
              return (
                <li
                  key={alert.id}
                  className={`rounded-xl border p-4 transition ${
                    isRead ? 'border-line bg-canvas/60' : 'border-brand/20 bg-soft-blue/40'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex min-w-0 items-start gap-3">
                      <span
                        className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                          alert.kind === 'account'
                            ? 'bg-indigo-50 text-indigo'
                            : alert.tone === 'success'
                              ? 'bg-soft-teal text-teal-strong'
                              : 'bg-soft-blue text-brand-strong'
                        }`}
                      >
                        <BellIcon className="h-4 w-4" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-ink">{alert.title}</p>
                        <p className="mt-1 text-xs leading-5 text-muted">{alert.body}</p>
                        <p className="mt-1 text-[11px] text-muted">{formatDateTime(alert.time)}</p>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <StatusPill tone={isRead ? 'neutral' : 'info'}>{isRead ? 'Read' : 'Unread'}</StatusPill>
                      {!isRead && (
                        <button
                          type="button"
                          onClick={() => markRead(alert.id)}
                          className="rounded-lg border border-line bg-surface px-2.5 py-1 text-xs font-semibold text-muted hover:text-ink"
                        >
                          Mark read
                        </button>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </div>
  );
}
