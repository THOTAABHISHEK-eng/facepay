'use client';

import { useState } from 'react';
import Link from 'next/link';
import { EyeOff, Lock, LogOut } from 'lucide-react';
import BiometricSetupCard from '@/components/BiometricSetupCard';
import { CheckBalanceModal } from '@/components/CheckBalanceModal';
import CopyButton from '@/components/CopyButton';
import { useBalancePrivacy } from '@/components/AppProviders';
import { apiDelete, apiPatch, apiPost } from '@/lib/client-api';
import { getBiometricSetupStatus } from '@/lib/biometrics';
import { PAYMENT_FINISH_GESTURES, MAX_NAME_LENGTH, MAX_PHONE_LENGTH, type PaymentFinishGesture } from '@/lib/fpc';
import { gestureLabel } from '@/lib/payments';
import type {
  ConsentResponse,
  DeleteFaceResponse,
  DeletePalmResponse,
  MeResponse,
  Profile,
} from '@/lib/types';
import { formatDateTime } from '@/components/ui';
import styles from './DesktopExperience.module.css';
import { cx, Notice, PageHeader, Panel, StatusBadge } from './DesktopUi';

/**
 * Desktop profile & privacy view: uses the same allowlisted PATCH /api/me
 * fields and biometric consent/template-delete endpoints as the mobile
 * ProfileTab, and exposes the shared balance-privacy state through the
 * existing CheckBalanceModal. Similarity scores are never requested.
 */
export default function DesktopProfile({
  profile,
  refresh,
  signOut,
}: {
  profile: Profile;
  refresh: () => Promise<MeResponse | null>;
  signOut: () => Promise<void>;
}) {
  const { revealed, secondsLeft, hide, reveal } = useBalancePrivacy();

  const [fullName, setFullName] = useState(profile.full_name);
  const [phone, setPhone] = useState(profile.phone ?? '');
  const [gesture, setGesture] = useState<PaymentFinishGesture>(profile.payment_finish_gesture);
  const [saving, setSaving] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileNotice, setProfileNotice] = useState<string | null>(null);

  const [biometricBusy, setBiometricBusy] = useState(false);
  const [biometricError, setBiometricError] = useState<string | null>(null);
  const [biometricNotice, setBiometricNotice] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<'face' | 'palm' | null>(null);
  const [balanceModalOpen, setBalanceModalOpen] = useState(false);

  const bioStatus = getBiometricSetupStatus(profile);
  const { consentActive, gestureEnrolled, faceEnrolled, palmEnrolled, complete: setupComplete } = bioStatus;

  const handleSaveProfile = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setProfileError(null);
    setProfileNotice(null);
    if (!fullName.trim()) {
      setProfileError('Full name is required.');
      return;
    }
    setSaving(true);
    const result = await apiPatch<{ profile: Profile }>('/api/me', {
      full_name: fullName.trim(),
      phone: phone.trim() || null,
      payment_finish_gesture: gesture,
    });
    setSaving(false);
    if (!result.ok) {
      setProfileError(result.message);
      return;
    }
    setProfileNotice('Profile saved.');
    await refresh();
  };

  const handleEnableConsent = async () => {
    setBiometricError(null);
    setBiometricNotice(null);
    setBiometricBusy(true);
    const result = await apiPost<ConsentResponse>('/api/biometrics/consent', { version: 'v1' });
    setBiometricBusy(false);
    if (!result.ok) {
      setBiometricError(result.message);
      return;
    }
    setBiometricNotice('Biometric consent recorded. Enroll your face and palm templates to enable payments.');
    await refresh();
  };

  const handleDeleteFace = async () => {
    setBiometricError(null);
    setBiometricNotice(null);
    setBiometricBusy(true);
    const result = await apiDelete<DeleteFaceResponse>('/api/biometrics/face');
    setBiometricBusy(false);
    setConfirmDelete(null);
    if (!result.ok) {
      setBiometricError(result.message);
      return;
    }
    const deletedPalms = typeof result.data.deleted_palms === 'number' ? result.data.deleted_palms : 0;
    setBiometricNotice(
      `Face template deleted (${result.data.deleted_enrollments} enrollment record${
        result.data.deleted_enrollments === 1 ? '' : 's'
      } removed), ${deletedPalms} palm template record${
        deletedPalms === 1 ? '' : 's'
      } removed, and biometric consent withdrawn. Payments stay blocked until you record consent and enroll both templates again.`
    );
    await refresh();
  };

  const handleDeletePalm = async () => {
    setBiometricError(null);
    setBiometricNotice(null);
    setBiometricBusy(true);
    const result = await apiDelete<DeletePalmResponse>('/api/biometrics/palm');
    setBiometricBusy(false);
    setConfirmDelete(null);
    if (!result.ok) {
      setBiometricError(result.message);
      return;
    }
    setBiometricNotice(
      `Palm template deleted (${result.data.deleted_palms} record${
        result.data.deleted_palms === 1 ? '' : 's'
      } removed). Biometric consent stays active, but payments stay blocked until you enroll a palm template again.`
    );
    await refresh();
  };

  return (
    <>
      <PageHeader
        eyebrow="Profile"
        title="Profile and privacy"
        description="Update your details, manage the biometric templates required for payments, and control balance privacy. Only the fields below can be changed from this page."
      />

      <Panel title="Your details">
        <div className={styles.stack}>
          <div className={styles.idCard}>
            <div className={styles.inlineRow}>
              <div style={{ minWidth: 0, flex: 1 }}>
                <p className={styles.fieldLabel} style={{ marginBottom: 3, fontWeight: 500 }}>
                  FacePay ID (share this so others can pay you)
                </p>
                <p className={cx(styles.idValue, 'mono')} style={{ margin: 0, fontSize: 19 }}>
                  {profile.facepay_id ?? 'Unavailable'}
                </p>
              </div>
              {profile.facepay_id && <CopyButton value={profile.facepay_id} label="Copy FacePay ID" />}
            </div>
          </div>

          <p className={styles.tiny} style={{ margin: 0 }}>
            Email: <strong style={{ color: 'var(--d-text)' }}>{profile.email}</strong> · Role: Customer · Member since{' '}
            {formatDateTime(profile.created_at)}
          </p>

          <form onSubmit={handleSaveProfile} className={styles.stack} noValidate>
            {profileError && <Notice tone="error">{profileError}</Notice>}
            {profileNotice && <Notice tone="success">{profileNotice}</Notice>}

            <div className={styles.fieldGrid}>
              <div>
                <label htmlFor="desktop-profile-name" className={styles.fieldLabel}>
                  Full name
                </label>
                <input
                  id="desktop-profile-name"
                  required
                  maxLength={MAX_NAME_LENGTH}
                  autoComplete="name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className={styles.input}
                />
              </div>
              <div>
                <label htmlFor="desktop-profile-phone" className={styles.fieldLabel}>
                  Phone <span className={styles.fieldLabelMuted}>(optional)</span>
                </label>
                <input
                  id="desktop-profile-phone"
                  type="tel"
                  maxLength={MAX_PHONE_LENGTH}
                  autoComplete="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="Phone number"
                  className={styles.input}
                />
              </div>
            </div>

            <div>
              <label htmlFor="desktop-profile-gesture" className={styles.fieldLabel}>
                Air-writing finish preference
              </label>
              <select
                id="desktop-profile-gesture"
                value={gesture}
                onChange={(e) => {
                  const next = e.target.value;
                  if ((PAYMENT_FINISH_GESTURES as readonly string[]).includes(next)) {
                    setGesture(next as PaymentFinishGesture);
                  }
                }}
                className={styles.select}
              >
                {PAYMENT_FINISH_GESTURES.map((value) => (
                  <option key={value} value={value}>
                    {gestureLabel(value)}
                  </option>
                ))}
              </select>
              <p className={styles.fieldHint}>
                Only affects the optional air-writing helper that fills the amount field. It never authorizes a payment
                — every payment still requires face, palm, and confirmation-gesture verification.
              </p>
            </div>

            <div className={styles.buttonRow}>
              <button type="submit" disabled={saving} className={styles.primaryButton}>
                {saving ? 'Saving…' : 'Save profile'}
              </button>
            </div>
          </form>
        </div>
      </Panel>

      <Panel
        title="Biometric setup & data controls"
        description="Payments require recorded consent plus enrolled face and palm templates, followed by a face, palm, and gesture check for every payment. This is a prototype — not certified identity verification or liveness detection — and you can delete templates at any time."
        action={
          <StatusBadge tone={setupComplete ? 'success' : consentActive ? 'info' : 'neutral'}>
            {!consentActive ? 'Consent off' : setupComplete ? 'Setup complete' : 'Setup incomplete'}
          </StatusBadge>
        }
      >
        <div className={styles.stack}>
          <BiometricSetupCard profile={profile} compact />

          <dl className={styles.definitionList} style={{ margin: 0 }}>
            <div className={styles.definitionRow}>
              <dt>1. Gesture</dt>
              <dd>
                {gestureEnrolled
                  ? `Enrolled${
                      profile.gesture_enrolled_type
                        ? ` · ${profile.gesture_enrolled_type === 'thumbs_up' ? 'thumbs-up' : 'open palm'}`
                        : ''
                    }`
                  : 'Not enrolled'}
              </dd>
            </div>
            <div className={styles.definitionRow}>
              <dt>2. Face template</dt>
              <dd>{faceEnrolled ? `Enrolled · model v${profile.face_model_version}` : 'Not enrolled'}</dd>
            </div>
            <div className={styles.definitionRow}>
              <dt>3. Palm template</dt>
              <dd>
                {palmEnrolled ? `Enrolled · model v${profile.palm_model_version}` : 'Not enrolled'}
                <span style={{ display: 'block', fontWeight: 400, color: 'var(--d-muted)' }}>
                  Hand-landmark geometry only
                </span>
              </dd>
            </div>
          </dl>

          {biometricError && <Notice tone="error">{biometricError}</Notice>}
          {biometricNotice && <Notice tone="success">{biometricNotice}</Notice>}

          <div className={styles.buttonRow}>
            {!consentActive && (
              <button
                type="button"
                disabled={biometricBusy}
                onClick={() => void handleEnableConsent()}
                className={styles.primaryButton}
              >
                {biometricBusy ? 'Saving consent…' : 'Record biometric consent'}
              </button>
            )}
            {consentActive && (
              <Link href="/enroll-face" className={setupComplete ? styles.secondaryButton : styles.primaryButton}>
                {setupComplete ? 'Replace or self-check templates' : 'Complete face & palm setup'}
              </Link>
            )}
            {consentActive && palmEnrolled && !confirmDelete && (
              <button
                type="button"
                disabled={biometricBusy}
                onClick={() => {
                  setBiometricError(null);
                  setConfirmDelete('palm');
                }}
                className={styles.secondaryButton}
              >
                Delete palm template
              </button>
            )}
            {(consentActive || faceEnrolled || palmEnrolled) && !confirmDelete && (
              <button
                type="button"
                disabled={biometricBusy}
                onClick={() => {
                  setBiometricError(null);
                  setConfirmDelete('face');
                }}
                className={styles.dangerButton}
              >
                {faceEnrolled ? 'Delete face & palm templates + withdraw consent' : 'Withdraw biometric consent'}
              </button>
            )}
          </div>

          {confirmDelete === 'palm' && (
            <Notice tone="warning">
              <p style={{ margin: 0, fontWeight: 700 }}>Delete your palm template?</p>
              <p className={styles.tiny} style={{ margin: '4px 0 0' }}>
                This permanently removes your stored palm geometry descriptor. Consent stays active and your face
                template is kept, but payments stay blocked until you enroll a palm template again.
              </p>
              <div className={styles.buttonRow} style={{ marginTop: 10 }}>
                <button
                  type="button"
                  disabled={biometricBusy}
                  onClick={() => void handleDeletePalm()}
                  className={styles.dangerButton}
                >
                  {biometricBusy ? 'Deleting…' : 'Yes, delete palm template'}
                </button>
                <button
                  type="button"
                  disabled={biometricBusy}
                  onClick={() => setConfirmDelete(null)}
                  className={styles.secondaryButton}
                >
                  Keep it
                </button>
              </div>
            </Notice>
          )}

          {confirmDelete === 'face' && (
            <Notice tone="warning">
              <p style={{ margin: 0, fontWeight: 700 }}>
                {faceEnrolled || palmEnrolled
                  ? 'Delete your face and palm templates and withdraw biometric consent?'
                  : 'Withdraw biometric consent?'}
              </p>
              <p className={styles.tiny} style={{ margin: '4px 0 0' }}>
                {faceEnrolled || palmEnrolled
                  ? 'This permanently removes your stored face template and any palm template, and withdraws biometric consent. Payments stay blocked until you record consent and enroll both templates again. Receiving FPC with your FacePay ID still works.'
                  : 'You will need to record consent again before enrolling templates or making payments.'}
              </p>
              <div className={styles.buttonRow} style={{ marginTop: 10 }}>
                <button
                  type="button"
                  disabled={biometricBusy}
                  onClick={() => void handleDeleteFace()}
                  className={styles.dangerButton}
                >
                  {biometricBusy ? 'Deleting…' : 'Yes, delete and withdraw'}
                </button>
                <button
                  type="button"
                  disabled={biometricBusy}
                  onClick={() => setConfirmDelete(null)}
                  className={styles.secondaryButton}
                >
                  Keep it
                </button>
              </div>
            </Notice>
          )}
        </div>
      </Panel>

      <div className={styles.twoCol}>
        <Panel
          title="Balance privacy"
          description="Balances are masked by default everywhere in this workspace, re-mask after 10 seconds, and hide when you switch sections or leave the page."
          action={
            <StatusBadge tone={revealed ? 'warning' : 'neutral'}>{revealed ? 'Visible' : 'Hidden'}</StatusBadge>
          }
        >
          <div className={styles.stack}>
            <Notice tone="info">
              Revealing a balance uses the existing Check balance flow. It either requires face → palm → gesture server
              verification or a quick tap reveal, and always auto-hides after 10 seconds. No balance is rendered while
              hidden.
            </Notice>
            <div className={styles.buttonRow}>
              {revealed ? (
                <button type="button" onClick={hide} className={styles.secondaryButton}>
                  <EyeOff size={14} aria-hidden="true" /> Hide balance now · {secondsLeft}s
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setBalanceModalOpen(true)}
                  className={styles.secondaryButton}
                >
                  <Lock size={14} aria-hidden="true" /> Check balance
                </button>
              )}
            </div>
          </div>
        </Panel>

        <Panel title="Session">
          <div className={styles.stack}>
            <p className={styles.tiny} style={{ margin: 0 }}>
              Signing out ends this browser session. Your simulated FPC balance stays with your account. Session/device
              management and attempt history are not stored in this prototype.
            </p>
            <div className={styles.buttonRow}>
              <button type="button" onClick={() => void signOut()} className={styles.secondaryButton}>
                <LogOut size={14} aria-hidden="true" /> Sign out
              </button>
            </div>
          </div>
        </Panel>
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
