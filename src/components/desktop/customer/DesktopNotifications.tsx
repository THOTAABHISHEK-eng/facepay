'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { apiGet } from '@/lib/client-api';
import { formatFpc } from '@/lib/fpc';
import { normalizeTransactionStatus } from '@/lib/payments';
import { formatDateTime } from '@/components/ui';
import type { ActivityItem, Profile, TransactionsResponse } from '@/lib/types';
import styles from './DesktopExperience.module.css';
import { cx, Empty, Notice, StatusBadge, useDialogFocus } from './DesktopUi';

type AlertItem = {
  id: string;
  title: string;
  body: string;
  time: string | null;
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
      title: 'Face template enrolled',
      body: 'A face geometry template is stored for payment verification. You can delete it any time from Profile.',
      time: profile.updated_at,
    });
  } else if (consentActive) {
    alerts.push({
      id: 'account:consent-active',
      kind: 'account',
      title: 'Biometric consent is active',
      body: 'No face template is stored yet. You can open biometric setup or withdraw consent from Profile.',
      time: profile.biometric_consent_at,
    });
  }
  if (profile.biometric_consent_revoked_at) {
    alerts.push({
      id: `account:consent-revoked:${profile.biometric_consent_revoked_at}`,
      kind: 'account',
      title: 'Biometric consent withdrawn',
      body: 'Payments stay blocked until you record consent and enroll face and palm templates again.',
      time: profile.biometric_consent_revoked_at,
    });
  }
  return alerts;
}

/**
 * Desktop in-app notifications drawer. Uses the same account-scoped activity
 * endpoint and browser-local read/cleared state keys as the mobile Alerts tab,
 * and publishes the shared facepay:alerts-unread event for the topbar badge.
 */
export default function DesktopNotifications({
  profile,
  refreshToken = 0,
  open,
  onClose,
  onUnreadChange,
}: {
  profile: Profile;
  refreshToken?: number;
  open: boolean;
  onClose: () => void;
  onUnreadChange: (count: number) => void;
}) {
  const panelRef = useRef<HTMLDivElement | null>(null);
  const [items, setItems] = useState<ActivityItem[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [readIds, setReadIds] = useState<Set<string>>(new Set());
  const [dismissedIds, setDismissedIds] = useState<Set<string>>(new Set());
  const [storageReady, setStorageReady] = useState(false);

  useDialogFocus(open, panelRef, onClose);

  useEffect(() => {
    setReadIds(readIdSet(READ_KEY));
    setDismissedIds(readIdSet(DISMISSED_KEY));
    setStorageReady(true);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const result = await apiGet<TransactionsResponse>('/api/transactions?limit=20');
    if (!result.ok) {
      setError(result.message);
      setItems(null);
      setLoading(false);
      return;
    }
    setItems(Array.isArray(result.data.transactions) ? result.data.transactions : []);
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
  const unreadCount = useMemo(
    () => visibleAlerts.filter((alert) => !readIds.has(alert.id)).length,
    [visibleAlerts, readIds]
  );
  const dismissedCount = allAlerts.length - visibleAlerts.length;

  useEffect(() => {
    if (!storageReady) return;
    const count = items ? unreadCount : 0;
    window.dispatchEvent(
      new CustomEvent('facepay:alerts-unread', {
        detail: { count },
      })
    );
    onUnreadChange(count);
  }, [storageReady, items, unreadCount, onUnreadChange]);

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

  if (!open) return null;

  const hasReadVisible = visibleAlerts.some((alert) => readIds.has(alert.id));

  return (
    <div
      className={styles.drawerOverlay}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="desktop-notifications-heading"
        tabIndex={-1}
        className={cx(styles.drawer, styles.drawerNarrow)}
      >
        <div className={styles.drawerHeader}>
          <div>
            <p className={styles.drawerEyebrow}>In-app alerts</p>
            <h2 id="desktop-notifications-heading" className={styles.drawerTitle}>
              Notifications
            </h2>
            <p className={styles.drawerSubtitle}>
              Built from your recent account activity. Read and cleared state stays in this browser; FacePay does not
              send email or SMS alerts.
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close notifications" className={styles.drawerClose}>
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        <div className={styles.drawerBody}>
          <div className={styles.drawerToolbar}>
            <button
              type="button"
              onClick={markAllRead}
              disabled={visibleAlerts.length === 0 || unreadCount === 0}
              className={styles.secondaryButton}
            >
              Mark all read
            </button>
            <button
              type="button"
              onClick={clearRead}
              disabled={!hasReadVisible}
              className={styles.secondaryButton}
            >
              Clear read
            </button>
            {dismissedCount > 0 && (
              <button type="button" onClick={restoreCleared} className={styles.secondaryButton}>
                Restore cleared
              </button>
            )}
          </div>

          <p className={styles.drawerCount}>
            {items ? `${visibleAlerts.length} alert${visibleAlerts.length === 1 ? '' : 's'} · ${unreadCount} unread · ${dismissedCount} cleared` : 'Loading alerts…'}
          </p>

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

          {loading && items === null && !error && (
            <p role="status" className={styles.tiny}>
              Loading alerts…
            </p>
          )}

          {!loading && !error && items !== null && visibleAlerts.length === 0 && (
            <Empty
              title={dismissedCount > 0 ? 'All caught up' : 'No alerts yet'}
              description={
                dismissedCount > 0
                  ? 'Cleared alerts are hidden. Restore them above to review them again.'
                  : 'Payment and account alerts will appear here as you use the demo.'
              }
            />
          )}

          {items !== null && visibleAlerts.length > 0 && (
            <ul className={styles.notificationList}>
              {visibleAlerts.map((alert) => {
                const isRead = readIds.has(alert.id);
                return (
                  <li
                    key={alert.id}
                    className={cx(styles.notificationItem, !isRead && styles.notificationItemUnread)}
                  >
                    <div className={styles.notificationCopy}>
                      <p className={styles.notificationTitle}>{alert.title}</p>
                      <p className={styles.notificationBody}>{alert.body}</p>
                      <p className={styles.notificationTime}>{formatDateTime(alert.time)}</p>
                    </div>
                    <div className={styles.notificationSide}>
                      <StatusBadge tone={isRead ? 'neutral' : 'info'}>{isRead ? 'Read' : 'Unread'}</StatusBadge>
                      {!isRead && (
                        <button type="button" onClick={() => markRead(alert.id)} className={styles.rowButton}>
                          Mark read
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
