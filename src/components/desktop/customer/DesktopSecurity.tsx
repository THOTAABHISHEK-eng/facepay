'use client';

import Link from 'next/link';
import { Lock, LogOut, ShieldCheck } from 'lucide-react';
import CopyButton from '@/components/CopyButton';
import { getBiometricSetupStatus } from '@/lib/biometrics';
import { STARTING_BALANCE, formatFpc } from '@/lib/fpc';
import type { MeResponse } from '@/lib/types';
import { formatDateTime } from '@/components/ui';
import styles from './DesktopExperience.module.css';
import {
  cx,
  Notice,
  PageHeader,
  Panel,
  StatusBadge,
  type DesktopSectionId,
} from './DesktopUi';

const PROTECTIONS: ReadonlyArray<{ title: string; body: string }> = [
  {
    title: 'Review before you pay',
    body: 'Each payment is a short-lived server-created intent. Recipient, amount, and note are bound on the server before you confirm.',
  },
  {
    title: 'Atomic, idempotent ledger',
    body: 'A confirmed payment writes one debit and one credit entry together, or nothing at all. Retries reuse the same request key and cannot pay twice.',
  },
  {
    title: 'Scoped data access',
    body: 'Activity and receipts are scoped to your own account by database functions. The browser never queries ledger tables directly.',
  },
  {
    title: 'Mandatory biometric authorization',
    body: 'Every payment requires server-verified face, then open-palm, then confirmation-gesture proofs in order. Each proof is bound to the payment review and expires quickly; the server rejects missing, failed, out-of-order, replayed, or expired checks.',
  },
];

/**
 * Desktop security centre: informational and self-service, matching the
 * mobile SecurityTab. Password recovery uses the existing /forgot-password
 * flow, biometric controls live in Profile and /enroll-face, and account
 * activity links back into this workspace. No new endpoints.
 */
export default function DesktopSecurity({
  me,
  onNavigate,
  signOut,
}: {
  me: MeResponse;
  onNavigate: (section: DesktopSectionId) => void;
  signOut: () => Promise<void>;
}) {
  const { profile } = me;
  const bioStatus = getBiometricSetupStatus(profile);
  const { consentActive, gestureEnrolled, faceEnrolled, palmEnrolled, complete } = bioStatus;

  return (
    <>
      <PageHeader
        eyebrow="Security & privacy"
        title="Security centre"
        description="Review how your demo account is protected, what data is stored, and which controls you can use right now."
      />

      <div className={styles.twoCol}>
        <Panel
          title="Sign-in & password"
          description="FacePay uses your Supabase email/password session. No password is stored in this app."
        >
          <div className={styles.stack}>
            <span
              style={{
                display: 'inline-grid',
                placeItems: 'center',
                width: 38,
                height: 38,
                borderRadius: 11,
                background: 'var(--d-soft-blue)',
                color: 'var(--d-brand-strong)',
              }}
              aria-hidden="true"
            >
              <Lock size={18} />
            </span>
            <dl className={styles.definitionList} style={{ margin: 0 }}>
              <div className={styles.definitionRow}>
                <dt>Signed in as</dt>
                <dd>{profile.email}</dd>
              </div>
              <div className={styles.definitionRow}>
                <dt>Account created</dt>
                <dd>{formatDateTime(profile.created_at)}</dd>
              </div>
              <div className={styles.definitionRow}>
                <dt>Role</dt>
                <dd>Customer</dd>
              </div>
            </dl>
            <div className={styles.buttonRow}>
              <Link href="/forgot-password" className={styles.secondaryButton}>
                Change password via email link
              </Link>
              <button type="button" onClick={() => void signOut()} className={styles.secondaryButton}>
                <LogOut size={14} aria-hidden="true" /> Sign out of this browser
              </button>
            </div>
            <p className={styles.tiny} style={{ margin: 0 }}>
              A password reset link is sent to your email by Supabase. Email delivery depends on the project&apos;s
              SMTP settings. Signing out ends the current browser session; your balance stays with your account.
            </p>
          </div>
        </Panel>

        <Panel
          title="Mandatory biometric setup & data controls"
          description="Every payment requires face, palm, and confirmation-gesture verification."
        >
          <div className={styles.stack}>
            <span
              style={{
                display: 'inline-grid',
                placeItems: 'center',
                width: 38,
                height: 38,
                borderRadius: 11,
                background: 'var(--d-soft-teal)',
                color: 'var(--d-teal-strong)',
              }}
              aria-hidden="true"
            >
              <ShieldCheck size={18} />
            </span>
            <dl className={styles.definitionList} style={{ margin: 0 }}>
              <div className={styles.definitionRow}>
                <dt>Biometric consent</dt>
                <dd>
                  <StatusBadge tone={consentActive ? 'info' : 'neutral'}>
                    {consentActive ? 'Active' : 'Not active'}
                  </StatusBadge>
                </dd>
              </div>
              <div className={styles.definitionRow}>
                <dt>Gesture verification</dt>
                <dd>
                  <StatusBadge tone={gestureEnrolled ? 'success' : 'neutral'}>
                    {gestureEnrolled ? 'Enrolled' : 'Not enrolled'}
                  </StatusBadge>
                </dd>
              </div>
              <div className={styles.definitionRow}>
                <dt>Stored face template</dt>
                <dd>
                  <StatusBadge tone={faceEnrolled ? 'success' : 'neutral'}>
                    {faceEnrolled ? `Enrolled · v${profile.face_model_version}` : 'Not enrolled'}
                  </StatusBadge>
                </dd>
              </div>
              <div className={styles.definitionRow}>
                <dt>Stored palm template</dt>
                <dd>
                  <StatusBadge tone={palmEnrolled ? 'success' : 'neutral'}>
                    {palmEnrolled ? `Enrolled · v${profile.palm_model_version}` : 'Not enrolled'}
                  </StatusBadge>
                </dd>
              </div>
              <div className={styles.definitionRow}>
                <dt>Payment setup</dt>
                <dd>
                  <StatusBadge tone={complete ? 'success' : 'warning'}>
                    {complete ? 'Complete' : 'Incomplete — payments blocked'}
                  </StatusBadge>
                </dd>
              </div>
              <div className={styles.definitionRow}>
                <dt>Consent withdrawn on</dt>
                <dd>
                  {profile.biometric_consent_revoked_at
                    ? formatDateTime(profile.biometric_consent_revoked_at)
                    : '—'}
                </dd>
              </div>
            </dl>
            <div className={styles.buttonRow}>
              <button type="button" onClick={() => onNavigate('profile')} className={styles.primaryButton}>
                Manage in Profile
              </button>
              <Link href="/enroll-face" className={styles.secondaryButton}>
                Open biometric setup
              </Link>
            </div>
            <p className={styles.tiny} style={{ margin: 0 }}>
              Face setup stores one numeric 128-value template. Palm setup stores a rotation/scale-normalised 42-value
              descriptor derived server-side from 21 hand landmarks — hand-landmark geometry, not palmprint or
              palm-vein recognition. Camera images are not uploaded or stored. Delete templates or withdraw consent any
              time from Profile.
            </p>
          </div>
        </Panel>
      </div>

      <Panel
        title="Payment protections in this prototype"
        description="Server-authoritative safeguards that apply to every payment."
      >
        <ul className={styles.protectionGrid}>
          {PROTECTIONS.map((item) => (
            <li key={item.title} className={styles.protectionItem}>
              <span className={styles.protectionTitle}>{item.title}</span>
              {item.body}
            </li>
          ))}
        </ul>
      </Panel>

      <div className={styles.twoCol}>
        <Panel title="Your identifiers" description="Safe to share so others can pay you.">
          <div className={styles.stack}>
            <div className={styles.idCard}>
              <p className={styles.idLabel}>FacePay ID</p>
              <p className={cx(styles.idValue, 'mono')} style={{ fontSize: 20 }}>
                {profile.facepay_id ?? 'Unavailable'}
              </p>
              {profile.facepay_id && (
                <div style={{ marginTop: 10 }}>
                  <CopyButton value={profile.facepay_id} label="Copy FacePay ID" />
                </div>
              )}
            </div>
            <p className={styles.tiny} style={{ margin: 0 }}>
              Never share your password or email confirmation links. FacePay staff will not ask for them.
            </p>
          </div>
        </Panel>

        <Panel title="Demo limits & account help" description="What this prototype does and does not do.">
          <div className={styles.stack}>
            <Notice tone="info">
              Simulated FPC has no cash value. New accounts start with {formatFpc(STARTING_BALANCE)}. There are no
              deposits, withdrawals, bank links, cards, UPI, or real-money settlement.
            </Notice>
            <div className={styles.buttonRow}>
              <button type="button" onClick={() => onNavigate('activity')} className={styles.secondaryButton}>
                Review activity &amp; receipts
              </button>
              <button type="button" onClick={() => onNavigate('help')} className={styles.secondaryButton}>
                Open help &amp; support
              </button>
            </div>
            <p className={styles.tiny} style={{ margin: 0 }}>
              Session/device management, account closure, and attempt history are not stored in this prototype. The
              admin console is read-only and cannot change balances, roles, or suspend accounts.
            </p>
          </div>
        </Panel>
      </div>
    </>
  );
}
