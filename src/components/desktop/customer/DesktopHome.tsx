'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowUpRight,
  Check,
  EyeOff,
  Lock,
  QrCode,
  RefreshCw,
  ScanFace,
  Send,
  Wallet,
} from 'lucide-react';
import { apiGet } from '@/lib/client-api';
import { getBiometricSetupStatus } from '@/lib/biometrics';
import { formatFpc, formatSignedFpc } from '@/lib/fpc';
import { statusTone, transactionStatusLabel } from '@/lib/payments';
import type { ActivityItem, MeResponse, TransactionsResponse } from '@/lib/types';
import { CheckBalanceModal } from '@/components/CheckBalanceModal';
import CopyButton from '@/components/CopyButton';
import { useBalancePrivacy } from '@/components/AppProviders';
import { formatDateTime } from '@/components/ui';
import styles from './DesktopExperience.module.css';
import {
  cx,
  Empty,
  initialsOf,
  Notice,
  PageHeader,
  Panel,
  StatusBadge,
  type DesktopSectionId,
} from './DesktopUi';

type RecentCounterpart = {
  key: string;
  facepayId: string | null;
  name: string;
  isMerchant: boolean;
  count: number;
};

function deriveRecentContacts(items: ActivityItem[]): RecentCounterpart[] {
  const seen = new Map<string, RecentCounterpart>();
  for (const item of items) {
    const key = item.counterpart_facepay_id ?? `name:${item.counterpart_name.toLowerCase()}`;
    const existing = seen.get(key);
    if (existing) {
      existing.count += 1;
      continue;
    }
    seen.set(key, {
      key,
      facepayId: item.counterpart_facepay_id,
      name: item.counterpart_name,
      isMerchant: item.counterpart_role === 'merchant' || item.is_merchant_payment,
      count: 1,
    });
  }
  return Array.from(seen.values()).slice(0, 6);
}

export default function DesktopHome({
  me,
  refreshToken,
  onNavigate,
  onPickRecipient,
}: {
  me: MeResponse;
  refreshToken: number;
  onNavigate: (section: DesktopSectionId) => void;
  onPickRecipient: (facepayId: string) => void;
}) {
  const { profile, wallet } = me;
  const { revealed, secondsLeft, hide, reveal } = useBalancePrivacy();
  const [balanceModalOpen, setBalanceModalOpen] = useState(false);
  const [items, setItems] = useState<ActivityItem[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const bio = getBiometricSetupStatus(profile);
  const firstName = profile.full_name.trim().split(/\s+/)[0] || 'there';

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

  const contacts = useMemo(() => deriveRecentContacts(items ?? []), [items]);
  const preview = useMemo(() => (items ?? []).slice(0, 5), [items]);

  const bioSteps: ReadonlyArray<{ id: string; label: string; done: boolean }> = [
    { id: 'gesture', label: 'Gesture', done: bio.gestureEnrolled },
    { id: 'face', label: 'Face', done: bio.faceEnrolled },
    { id: 'palm', label: 'Palm', done: bio.palmEnrolled },
  ];

  return (
    <>
      <PageHeader
        eyebrow="Overview"
        title={`Welcome back, ${firstName}`}
        description="Your simulated FPC wallet, recent activity, and biometric readiness in one place. Balances stay masked by default and re-hide after 10 seconds or when you leave this section."
      />

      <div className={styles.heroGrid}>
        <section className={styles.walletCard} aria-label="FacePay wallet balance">
          <div className={styles.walletInner}>
            <div className={styles.walletTop}>
              <div className={styles.walletBrand}>
                <span className={styles.walletIcon}>
                  <Wallet size={18} aria-hidden="true" />
                </span>
                <div>
                  <p className={styles.walletBrandLabel}>FacePay Wallet</p>
                  <p className={styles.walletBrandName}>{profile.full_name}</p>
                </div>
              </div>
              <span className={styles.walletChip}>Simulated FPC</span>
            </div>

            <div>
              <p className={styles.walletBalanceLabel}>Wallet balance</p>
              {wallet ? (
                revealed ? (
                  <p className={styles.walletBalance}>{formatFpc(wallet.balance)}</p>
                ) : (
                  <p
                    className={cx(styles.walletBalance, styles.walletBalanceHidden)}
                    aria-label="Balance hidden"
                  >
                    •••••• FPC
                  </p>
                )
              ) : (
                <p className={cx(styles.walletBalance, styles.walletBalanceHidden)}>Unavailable</p>
              )}
            </div>

            {wallet ? (
              <div className={styles.walletMeta}>
                <div>
                  <p className={styles.walletMetaLabel}>Total received</p>
                  <p className={styles.walletMetaValue}>
                    {revealed ? formatFpc(wallet.total_earned) : '•••• FPC'}
                  </p>
                </div>
                <div>
                  <p className={styles.walletMetaLabel}>Total sent</p>
                  <p className={styles.walletMetaValue}>
                    {revealed ? formatFpc(wallet.total_spent) : '•••• FPC'}
                  </p>
                </div>
              </div>
            ) : (
              <p className={styles.walletIdRow}>Wallet details are not available for this account yet.</p>
            )}

            <div className={styles.walletActions}>
              {revealed ? (
                <button type="button" className={styles.walletActionButton} onClick={hide}>
                  <EyeOff size={14} aria-hidden="true" /> Hide balance · {secondsLeft}s
                </button>
              ) : (
                <button
                  type="button"
                  className={styles.walletActionButton}
                  onClick={() => setBalanceModalOpen(true)}
                >
                  <Lock size={14} aria-hidden="true" /> Check balance
                </button>
              )}
              {profile.facepay_id && (
                <div className={cx(styles.walletIdRow, styles.walletCopy)}>
                  <span>
                    ID <span className="mono">{profile.facepay_id}</span>
                  </span>
                  <CopyButton value={profile.facepay_id} label="Copy" copiedLabel="Copied" />
                </div>
              )}
            </div>
          </div>
        </section>

        <Panel title="Quick actions" description="Move simulated FPC or share your receive details.">
          <div className={styles.stackSm}>
            <button type="button" onClick={() => onNavigate('send')} className={styles.contactButton}>
              <span className={styles.contactAvatar}>
                <Send size={15} aria-hidden="true" />
              </span>
              <span className={styles.contactMeta}>
                <span className={styles.contactName}>Send FPC</span>
                <span className={styles.contactSub}>Look up a recipient and review a payment</span>
              </span>
              <ArrowUpRight size={15} className={styles.muted} aria-hidden="true" />
            </button>
            <button type="button" onClick={() => onNavigate('receive')} className={styles.contactButton}>
              <span className={cx(styles.contactAvatar, styles.contactAvatarMerchant)}>
                <QrCode size={15} aria-hidden="true" />
              </span>
              <span className={styles.contactMeta}>
                <span className={styles.contactName}>Receive</span>
                <span className={styles.contactSub}>Share your FacePay ID or receive QR link</span>
              </span>
              <ArrowUpRight size={15} className={styles.muted} aria-hidden="true" />
            </button>
            <Notice tone="info">
              Every payment requires face, palm, and confirmation-gesture verification in that order on the review
              screen.
            </Notice>
          </div>
        </Panel>
      </div>

      <div className={styles.twoCol}>
        <Panel
          title="Recent activity"
          description="Latest records returned for your account."
          action={
            <button type="button" className={styles.linkButton} onClick={() => onNavigate('activity')}>
              View all activity
            </button>
          }
        >
          {loading && items === null && (
            <p role="status" className={styles.tiny}>
              Loading recent activity…
            </p>
          )}

          {error && items === null && (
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
              description="Completed payments and their receipts will appear here after you send or receive simulated FPC."
              action={
                <button type="button" onClick={() => onNavigate('send')} className={styles.primaryButton}>
                  Send FPC
                </button>
              }
            />
          )}

          {preview.length > 0 && (
            <div className={styles.tableWrap}>
              <table className={cx(styles.table, styles.tableCompact)} aria-label="Recent activity">
                <thead>
                  <tr>
                    <th scope="col">Date</th>
                    <th scope="col">Counterparty</th>
                    <th scope="col">Amount</th>
                    <th scope="col">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {preview.map((item) => {
                    const credit = item.direction === 'credit';
                    return (
                      <tr key={item.id}>
                        <td>
                          <span className={styles.tableSecondary}>{formatDateTime(item.created_at)}</span>
                        </td>
                        <td>
                          <div className={styles.tablePrimary}>{item.counterpart_name}</div>
                          <div className={styles.tableSecondary}>
                            {credit ? 'Received from' : 'Sent to'} ·{' '}
                            {item.counterpart_role === 'merchant' ? 'Merchant' : 'Customer'}
                          </div>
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
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Panel>

        <div className={styles.stack}>
          <Panel
            title="Biometric status"
            action={
              <StatusBadge tone={bio.complete ? 'success' : 'warning'}>
                {bio.complete ? 'Ready to pay' : `${bio.completedCount}/3 verified`}
              </StatusBadge>
            }
          >
            <div className={styles.bioPanel}>
              <ol className={styles.bioSteps} aria-label="Biometric enrollment steps">
                {bioSteps.map((step, index) => (
                  <li key={step.id} className={cx(styles.bioStep, step.done && styles.bioStepDone)}>
                    <span className={styles.bioStepDot} aria-hidden="true">
                      {step.done ? <Check size={12} /> : index + 1}
                    </span>
                    <div className={styles.bioStepText}>
                      <p className={styles.bioStepLabel}>{step.label}</p>
                      <p className={styles.bioStepState}>{step.done ? 'Enrolled' : 'Not enrolled'}</p>
                    </div>
                  </li>
                ))}
              </ol>

              <div className={styles.bioConsent}>
                <span>Biometric consent</span>
                <StatusBadge tone={bio.consentActive ? 'success' : 'neutral'}>
                  {bio.consentActive ? 'Active' : 'Not active'}
                </StatusBadge>
              </div>

              {!bio.complete && (
                <Notice tone="warning">
                  Payments stay blocked until consent, gesture, face, and palm enrollment are complete.
                </Notice>
              )}

              <div className={styles.buttonRow}>
                <Link
                  href="/enroll-face"
                  className={bio.complete ? styles.secondaryButton : styles.primaryButton}
                >
                  <ScanFace size={15} aria-hidden="true" />
                  {bio.complete ? 'Manage biometrics' : 'Complete setup'}
                </Link>
                <button type="button" className={styles.ghostButton} onClick={() => onNavigate('profile')}>
                  Profile controls
                </button>
              </div>

              <p className={styles.tiny}>
                Payment checks run in order: face → palm → confirmation gesture. Prototype verification is not
                certified liveness detection or identity verification.
              </p>
            </div>
          </Panel>

          <Panel
            title="Recent contacts & merchants"
            description="Derived from payments returned for your account."
            action={
              error && items === null ? (
                <button type="button" onClick={() => void load()} className={styles.linkButton}>
                  <RefreshCw size={12} aria-hidden="true" /> Retry
                </button>
              ) : undefined
            }
          >
            {loading && items === null && (
              <p role="status" className={styles.tiny}>
                Loading contacts…
              </p>
            )}

            {error && items === null && (
              <p className={styles.tiny}>Recent contacts are unavailable until activity reloads.</p>
            )}

            {items !== null && contacts.length === 0 && (
              <Empty
                title="No recent contacts yet"
                description="Pay someone once and they will appear here for quicker repeat payments."
              />
            )}

            {contacts.length > 0 && (
              <ul className={styles.contactList} aria-label="Recent contacts and merchants">
                {contacts.map((person) => {
                  const canPay = Boolean(person.facepayId);
                  return (
                    <li key={person.key}>
                      <button
                        type="button"
                        disabled={!canPay}
                        onClick={() => person.facepayId && onPickRecipient(person.facepayId)}
                        title={canPay ? `Pay ${person.name}` : 'No FacePay ID on record'}
                        className={styles.contactButton}
                      >
                        <span
                          className={cx(
                            styles.contactAvatar,
                            person.isMerchant && styles.contactAvatarMerchant
                          )}
                          aria-hidden="true"
                        >
                          {initialsOf(person.name)}
                        </span>
                        <span className={styles.contactMeta}>
                          <span className={styles.contactName}>{person.name}</span>
                          <span className={styles.contactSub}>
                            {person.isMerchant ? 'Merchant' : 'Customer'} · {person.count} payment
                            {person.count === 1 ? '' : 's'}
                          </span>
                        </span>
                        {canPay && <ArrowUpRight size={14} className={styles.muted} aria-hidden="true" />}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </Panel>

          <Notice tone="info">
            Simulated FPC has no cash value. There are no bank links, cards, UPI, deposits, or withdrawals in this
            demo.
          </Notice>
        </div>
      </div>

      <CheckBalanceModal
        open={balanceModalOpen}
        faceEnrolled={Boolean(profile.face_enrolled)}
        palmEnrolled={Boolean(profile.palm_enrolled)}
        gestureEnrolled={Boolean(profile.gesture_enrolled)}
        gestureType={profile.gesture_enrolled_type ?? null}
        onClose={() => setBalanceModalOpen(false)}
        onReveal={(method) => reveal(method)}
      />
    </>
  );
}
