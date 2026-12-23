'use client';

import { useState } from 'react';
import Link from 'next/link';
import CopyButton from '@/components/CopyButton';
import { apiDelete, apiPatch, apiPost } from '@/lib/client-api';
import { PAYMENT_FINISH_GESTURES, MAX_NAME_LENGTH, MAX_PHONE_LENGTH, type PaymentFinishGesture } from '@/lib/fpc';
import { gestureLabel } from '@/lib/payments';
import type { ConsentResponse, DeleteFaceResponse, MeResponse, Profile } from '@/lib/types';
import {
  Alert,
  Card,
  StatusPill,
  dangerButtonClass,
  formatDateTime,
  inputClass,
  labelClass,
  primaryButtonClass,
  secondaryButtonClass,
} from '@/components/ui';

/**
 * Customer profile tab: allowlisted self-service fields plus explicit
 * controls for the optional face demo (consent, enrollment link, delete and
 * withdraw). Similarity scores are never requested or displayed.
 */
export default function ProfileTab({
  profile,
  refresh,
  signOut,
}: {
  profile: Profile;
  refresh: () => Promise<MeResponse | null>;
  signOut: () => Promise<void>;
}) {
  const [fullName, setFullName] = useState(profile.full_name);
  const [phone, setPhone] = useState(profile.phone ?? '');
  const [gesture, setGesture] = useState<PaymentFinishGesture>(profile.payment_finish_gesture);
  const [saving, setSaving] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileNotice, setProfileNotice] = useState<string | null>(null);

  const [biometricBusy, setBiometricBusy] = useState(false);
  const [biometricError, setBiometricError] = useState<string | null>(null);
  const [biometricNotice, setBiometricNotice] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const consentActive = Boolean(profile.biometric_consent_at && !profile.biometric_consent_revoked_at);
  const enrolled = Boolean(profile.face_enrolled);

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
    setBiometricNotice('Optional face demo consent enabled. You can enroll a face template next, or stop here.');
    await refresh();
  };

  const handleDeleteTemplate = async () => {
    setBiometricError(null);
    setBiometricNotice(null);
    setBiometricBusy(true);
    const result = await apiDelete<DeleteFaceResponse>('/api/biometrics/face');
    setBiometricBusy(false);
    setConfirmDelete(false);
    if (!result.ok) {
      setBiometricError(result.message);
      return;
    }
    setBiometricNotice(
      `Face template deleted (${result.data.deleted_enrollments} enrollment record${result.data.deleted_enrollments === 1 ? '' : 's'} removed) and optional face demo consent withdrawn. You can keep using FacePay without it.`
    );
    await refresh();
  };

  return (
    <div className="space-y-5">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand">Profile</p>
        <h2 className="mt-1 text-2xl font-bold tracking-tight text-ink">Profile and privacy</h2>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-muted">
          Update your details and control the optional face demo. Only the fields below can be changed from this page.
        </p>
      </div>

      <Card>
        <h3 className="text-base font-bold text-ink">Your details</h3>
        <div className="mt-4 flex flex-wrap items-center gap-2 rounded-xl border border-brand/20 bg-soft-blue p-4">
          <div className="min-w-0 flex-1">
            <p className="text-xs font-medium text-muted">FacePay ID (share this so others can pay you)</p>
            <p className="mt-0.5 break-all font-mono text-lg font-bold text-ink">{profile.facepay_id ?? 'Unavailable'}</p>
          </div>
          {profile.facepay_id && <CopyButton value={profile.facepay_id} label="Copy FacePay ID" />}
        </div>
        <p className="mt-3 text-xs text-muted">
          Email: <span className="font-medium text-ink">{profile.email}</span> · Role: Customer · Member since{' '}
          {formatDateTime(profile.created_at)}
        </p>

        <form onSubmit={handleSaveProfile} className="mt-5 space-y-4" noValidate>
          {profileError && <Alert tone="error">{profileError}</Alert>}
          {profileNotice && <Alert tone="success">{profileNotice}</Alert>}

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="profile-name" className={labelClass}>
                Full name
              </label>
              <input
                id="profile-name"
                required
                maxLength={MAX_NAME_LENGTH}
                autoComplete="name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="profile-phone" className={labelClass}>
                Phone <span className="font-normal text-muted">(optional)</span>
              </label>
              <input
                id="profile-phone"
                type="tel"
                maxLength={MAX_PHONE_LENGTH}
                autoComplete="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="Phone number"
                className={inputClass}
              />
            </div>
          </div>

          <div>
            <label htmlFor="profile-gesture" className={labelClass}>
              Air-writing finish preference
            </label>
            <select
              id="profile-gesture"
              value={gesture}
              onChange={(e) => {
                const next = e.target.value;
                if ((PAYMENT_FINISH_GESTURES as readonly string[]).includes(next)) {
                  setGesture(next as PaymentFinishGesture);
                }
              }}
              className={inputClass}
            >
              {PAYMENT_FINISH_GESTURES.map((value) => (
                <option key={value} value={value}>
                  {gestureLabel(value)}
                </option>
              ))}
            </select>
            <p className="mt-1.5 text-xs text-muted">
              Only affects the optional air-writing helper that fills the amount field. It never authorizes a payment.
            </p>
          </div>

          <button type="submit" disabled={saving} className={primaryButtonClass}>
            {saving ? 'Saving…' : 'Save profile'}
          </button>
        </form>
      </Card>

      <Card className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-ink">Optional face demo</h3>
            <p className="mt-1 max-w-2xl text-sm leading-6 text-muted">
              The face demo is optional. It stores one numeric template to suggest your account to other signed-in
              customers. It is not identity verification, never authorizes payments, and can be deleted at any time.
            </p>
          </div>
          <StatusPill tone={consentActive ? (enrolled ? 'success' : 'info') : 'neutral'}>
            {!consentActive ? 'Consent off' : enrolled ? 'Enrolled' : 'Consent recorded'}
          </StatusPill>
        </div>

        <dl className="grid gap-3 rounded-xl border border-line bg-canvas p-4 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-xs text-muted">Demo consent</dt>
            <dd className="mt-0.5 font-semibold text-ink">
              {consentActive ? 'Active' : 'Not active'}
              {consentActive && profile.biometric_consent_version ? (
                <span className="ml-1.5 text-xs font-normal text-muted">
                  version {profile.biometric_consent_version}
                </span>
              ) : null}
            </dd>
            {profile.biometric_consent_revoked_at && (
              <dd className="mt-0.5 text-xs text-muted">
                Withdrawn {formatDateTime(profile.biometric_consent_revoked_at)}
              </dd>
            )}
          </div>
          <div>
            <dt className="text-xs text-muted">Face template</dt>
            <dd className="mt-0.5 font-semibold text-ink">
              {enrolled ? `Enrolled · model v${profile.face_model_version}` : 'Not enrolled'}
            </dd>
          </div>
        </dl>

        {biometricError && <Alert tone="error">{biometricError}</Alert>}
        {biometricNotice && <Alert tone="success">{biometricNotice}</Alert>}

        <div className="flex flex-wrap gap-3">
          {!consentActive && (
            <button
              type="button"
              disabled={biometricBusy}
              onClick={() => void handleEnableConsent()}
              className={primaryButtonClass}
            >
              {biometricBusy ? 'Saving consent…' : 'Enable optional face demo'}
            </button>
          )}
          {consentActive && (
            <Link href="/enroll-face" className={enrolled ? secondaryButtonClass : primaryButtonClass}>
              {enrolled ? 'Replace or self-check template' : 'Enroll a face template'}
            </Link>
          )}
          {(consentActive || enrolled) && !confirmDelete && (
            <button
              type="button"
              disabled={biometricBusy}
              onClick={() => {
                setBiometricError(null);
                setConfirmDelete(true);
              }}
              className={dangerButtonClass}
            >
              {enrolled ? 'Delete face template & withdraw consent' : 'Withdraw face demo consent'}
            </button>
          )}
        </div>

        {confirmDelete && (
          <Alert tone="warning">
            <p className="font-semibold">
              {enrolled
                ? 'Delete your face template and withdraw face demo consent?'
                : 'Withdraw face demo consent?'}
            </p>
            <p className="mt-1 text-xs leading-5">
              {enrolled
                ? 'This permanently removes your stored template. Other customers will no longer be able to suggest you by face. Payments by FacePay ID and request links keep working. You would need to give consent again before enrolling in future.'
                : 'You will need to give consent again before enrolling a template in future.'}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                disabled={biometricBusy}
                onClick={() => void handleDeleteTemplate()}
                className="rounded-lg border border-error/30 bg-red-100 px-3 py-2 text-xs font-bold text-error hover:bg-red-200 disabled:opacity-50"
              >
                {biometricBusy ? 'Deleting…' : 'Yes, delete and withdraw'}
              </button>
              <button
                type="button"
                disabled={biometricBusy}
                onClick={() => setConfirmDelete(false)}
                className="rounded-lg border border-line bg-surface px-3 py-2 text-xs font-semibold text-ink hover:bg-canvas"
              >
                Keep it
              </button>
            </div>
          </Alert>
        )}
      </Card>

      <Card>
        <h3 className="text-base font-bold text-ink">Session</h3>
        <p className="mt-1 text-sm leading-6 text-muted">
          Signing out ends this browser session. Your simulated FPC balance stays with your account.
        </p>
        <button type="button" onClick={() => void signOut()} className={`${secondaryButtonClass} mt-4`}>
          Sign out
        </button>
      </Card>
    </div>
  );
}
