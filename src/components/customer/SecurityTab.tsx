'use client';

import Link from 'next/link';
import CopyButton from '@/components/CopyButton';
import { getBiometricSetupStatus } from '@/lib/biometrics';
import { STARTING_BALANCE, formatFpc } from '@/lib/fpc';
import type { MeResponse } from '@/lib/types';
import {
  Alert,
  Card,
  LockIcon,
  SectionTitle,
  ShieldIcon,
  StatusPill,
  formatDateTime,
  primaryButtonClass,
  secondaryButtonClass,
} from '@/components/ui';

/**
 * Security & privacy centre for the customer. This is an informational and
 * self-service hub: password changes use the existing recovery flow,
 * mandatory biometric setup and template controls live on Profile, and the
 * prototype limits are stated plainly. No new backend endpoints are required.
 */
export default function SecurityTab({
  me,
  onNavigate,
  signOut,
}: {
  me: MeResponse;
  onNavigate: (tab: 'profile' | 'activity' | 'help') => void;
  signOut: () => Promise<void>;
}) {
  const { profile } = me;
  const bioStatus = getBiometricSetupStatus(profile);
  const consentActive = bioStatus.consentActive;
  const gestureEnrolled = bioStatus.gestureEnrolled;
  const faceEnrolled = bioStatus.faceEnrolled;
  const palmEnrolled = bioStatus.palmEnrolled;
  const setupComplete = bioStatus.complete;

  return (
    <div className="space-y-5">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand">Security &amp; privacy</p>
        <h2 className="mt-1 text-2xl font-bold tracking-tight text-ink">Security centre</h2>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-muted">
          Review how your demo account is protected, what data is stored, and the controls you can use right now.
        </p>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card className="space-y-4">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-soft-blue text-brand-strong">
            <LockIcon className="h-5 w-5" />
          </span>
          <SectionTitle
            title="Sign-in & password"
            description="FacePay uses your Supabase email/password session. No password is stored in this app."
          />
          <dl className="space-y-2.5 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <dt className="text-muted">Signed in as</dt>
              <dd className="font-medium text-ink">{profile.email}</dd>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <dt className="text-muted">Account created</dt>
              <dd className="text-ink">{formatDateTime(profile.created_at)}</dd>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <dt className="text-muted">Role</dt>
              <dd className="text-ink">Customer</dd>
            </div>
          </dl>
          <div className="flex flex-wrap gap-2 border-t border-line pt-4">
            <Link href="/forgot-password" className={secondaryButtonClass}>
              Change password via email link
            </Link>
            <button type="button" onClick={() => void signOut()} className={secondaryButtonClass}>
              Sign out of this browser
            </button>
          </div>
          <p className="text-xs leading-5 text-muted">
            A password reset link is sent to your email by Supabase. Email delivery depends on the project&apos;s SMTP
            settings. Signing out ends the current browser session; your balance stays with your account.
          </p>
        </Card>

        <Card className="space-y-4">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-soft-teal text-teal-strong">
            <ShieldIcon className="h-5 w-5" />
          </span>
          <SectionTitle
            title="Mandatory biometric setup & data controls"
            description="Every payment requires face, palm, and confirmation-gesture verification."
          />
          <dl className="space-y-2.5 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <dt className="text-muted">Biometric consent</dt>
              <dd>
                <StatusPill tone={consentActive ? 'info' : 'neutral'}>
                  {consentActive ? 'Active' : 'Not active'}
                </StatusPill>
              </dd>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <dt className="text-muted">Gesture verification</dt>
              <dd>
                <StatusPill tone={gestureEnrolled ? 'success' : 'neutral'}>
                  {gestureEnrolled ? 'Enrolled' : 'Not enrolled'}
                </StatusPill>
              </dd>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <dt className="text-muted">Stored face template</dt>
              <dd>
                <StatusPill tone={faceEnrolled ? 'success' : 'neutral'}>
                  {faceEnrolled ? `Enrolled · v${profile.face_model_version}` : 'Not enrolled'}
                </StatusPill>
              </dd>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <dt className="text-muted">Stored palm template</dt>
              <dd>
                <StatusPill tone={palmEnrolled ? 'success' : 'neutral'}>
                  {palmEnrolled ? `Enrolled · v${profile.palm_model_version}` : 'Not enrolled'}
                </StatusPill>
              </dd>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <dt className="text-muted">Payment setup</dt>
              <dd>
                <StatusPill tone={setupComplete ? 'success' : 'warning'}>
                  {setupComplete ? 'Complete' : 'Incomplete — payments blocked'}
                </StatusPill>
              </dd>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <dt className="text-muted">Consent withdrawn on</dt>
              <dd className="text-ink">
                {profile.biometric_consent_revoked_at ? formatDateTime(profile.biometric_consent_revoked_at) : '—'}
              </dd>
            </div>
          </dl>
          <div className="flex flex-wrap gap-2 border-t border-line pt-4">
            <button type="button" onClick={() => onNavigate('profile')} className={primaryButtonClass}>
              Manage in Profile
            </button>
            <Link href="/enroll-face" className={secondaryButtonClass}>
              Open biometric setup
            </Link>
          </div>
          <p className="text-xs leading-5 text-muted">
            Face setup stores one numeric 128-value template. Palm setup stores a rotation/scale-normalised 42-value
            descriptor derived server-side from 21 hand landmarks — hand-landmark geometry, not palmprint or palm-vein
            recognition. Camera images are not uploaded or stored. Delete templates or withdraw consent any time from
            Profile.
          </p>
        </Card>
      </div>

      <Card className="space-y-4">
        <SectionTitle
          title="Payment protections in this prototype"
          description="Server-authoritative safeguards that apply to every payment."
        />
        <ul className="grid gap-3 text-sm leading-6 text-muted sm:grid-cols-2">
          <li className="rounded-xl border border-line bg-canvas p-4">
            <span className="block font-semibold text-ink">Review before you pay</span>
            Each payment is a short-lived server-created intent. Recipient, amount, and note are bound on the server
            before you confirm.
          </li>
          <li className="rounded-xl border border-line bg-canvas p-4">
            <span className="block font-semibold text-ink">Atomic, idempotent ledger</span>
            A confirmed payment writes one debit and one credit entry together, or nothing at all. Retries reuse the same
            request key and cannot pay twice.
          </li>
          <li className="rounded-xl border border-line bg-canvas p-4">
            <span className="block font-semibold text-ink">Scoped data access</span>
            Activity and receipts are scoped to your own account by database functions. The browser never queries ledger
            tables directly.
          </li>
          <li className="rounded-xl border border-line bg-canvas p-4">
            <span className="block font-semibold text-ink">Mandatory biometric authorization</span>
            Every payment requires server-verified face, then open-palm, then confirmation-gesture proofs in order.
            Each proof is bound to the payment review and expires quickly; the server rejects missing, failed,
            out-of-order, replayed, or expired checks.
          </li>
        </ul>
      </Card>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card className="space-y-3">
          <SectionTitle title="Your identifiers" description="Safe to share so others can pay you." />
          <div className="rounded-xl border border-brand/20 bg-soft-blue p-4">
            <p className="text-xs font-medium text-muted">FacePay ID</p>
            <p className="mt-0.5 break-all font-mono text-lg font-bold text-ink">
              {profile.facepay_id ?? 'Unavailable'}
            </p>
            <div className="mt-2">
              {profile.facepay_id && <CopyButton value={profile.facepay_id} label="Copy FacePay ID" />}
            </div>
          </div>
          <p className="text-xs leading-5 text-muted">
            Never share your password or email confirmation links. FacePay staff will not ask for them.
          </p>
        </Card>

        <Card className="space-y-3">
          <SectionTitle title="Demo limits & account help" description="What this prototype does and does not do." />
          <Alert tone="info">
            Simulated FPC has no cash value. New accounts start with {formatFpc(STARTING_BALANCE)}. There are no
            deposits, withdrawals, bank links, cards, UPI, or real-money settlement.
          </Alert>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => onNavigate('activity')} className={secondaryButtonClass}>
              Review activity &amp; receipts
            </button>
            <button type="button" onClick={() => onNavigate('help')} className={secondaryButtonClass}>
              Open help &amp; support
            </button>
          </div>
          <p className="text-xs leading-5 text-muted">
            Session/device management, account closure, and attempt history are not stored in this prototype. The admin
            console is read-only and cannot change balances, roles, or suspend accounts.
          </p>
        </Card>
      </div>
    </div>
  );
}
