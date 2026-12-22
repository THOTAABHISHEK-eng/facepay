'use client';

import { useState } from 'react';
import Link from 'next/link';
import CopyButton from '@/components/CopyButton';
import { apiDelete, apiPatch, apiPost } from '@/lib/client-api';
import { PAYMENT_FINISH_GESTURES, MAX_NAME_LENGTH, MAX_PHONE_LENGTH, type PaymentFinishGesture } from '@/lib/fpc';
import { gestureLabel } from '@/lib/payments';
import type {
  ConsentResponse,
  DeleteFaceResponse,
  DeletePalmResponse,
  MeResponse,
  Profile,
} from '@/lib/types';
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
 * controls for mandatory biometric setup (consent, enrollment link, face and
 * palm template deletion). Similarity scores are never requested or displayed.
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
  const [confirmDelete, setConfirmDelete] = useState<'face' | 'palm' | null>(null);

  const consentActive = Boolean(profile.biometric_consent_at && !profile.biometric_consent_revoked_at);
  const faceEnrolled = Boolean(profile.face_enrolled);
  const palmEnrolled = Boolean(profile.palm_enrolled);
  const setupComplete = consentActive && faceEnrolled && palmEnrolled;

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
      `Face template deleted (${result.data.deleted_enrollments} enrollment record${result.data.deleted_enrollments === 1 ? '' : 's'} removed), ${deletedPalms} palm template record${deletedPalms === 1 ? '' : 's'} removed, and biometric consent withdrawn. Payments stay blocked until you record consent and enroll both templates again.`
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
      `Palm template deleted (${result.data.deleted_palms} record${result.data.deleted_palms === 1 ? '' : 's'} removed). Biometric consent stays active, but payments stay blocked until you enroll a palm template again.`
    );
    await refresh();
  };

  return (
    <div className="space-y-5">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand">Profile</p>
        <h2 className="mt-1 text-2xl font-bold tracking-tight text-ink">Profile and privacy</h2>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-muted">
          Update your details and manage the biometric templates required for payments. Only the fields below can be
          changed from this page.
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
              Only affects the optional air-writing helper that fills the amount field. It never authorizes a payment —
              every payment still requires face, palm, and confirmation-gesture verification.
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
            <h3 className="text-base font-bold text-ink">Biometric setup &amp; data controls</h3>
            <p className="mt-1 max-w-2xl text-sm leading-6 text-muted">
              Payments require recorded consent plus enrolled face and palm templates, followed by a face, palm, and
              gesture check for every payment. This is a prototype — not certified identity verification or liveness
              detection — and you can delete templates at any time.
            </p>
          </div>
          <StatusPill tone={setupComplete ? 'success' : consentActive ? 'info' : 'neutral'}>
            {!consentActive ? 'Consent off' : setupComplete ? 'Setup complete' : 'Setup incomplete'}
          </StatusPill>
        </div>

        <dl className="grid gap-3 rounded-xl border border-line bg-canvas p-4 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-xs text-muted">Biometric consent</dt>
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
              {faceEnrolled ? `Enrolled · model v${profile.face_model_version}` : 'Not enrolled'}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted">Palm template</dt>
            <dd className="mt-0.5 font-semibold text-ink">
              {palmEnrolled ? `Enrolled · model v${profile.palm_model_version}` : 'Not enrolled'}
            </dd>
            <dd className="mt-0.5 text-xs text-muted">Hand-landmark geometry only</dd>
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
              {biometricBusy ? 'Saving consent…' : 'Record biometric consent'}
            </button>
          )}
          {consentActive && (
            <Link href="/enroll-face" className={setupComplete ? secondaryButtonClass : primaryButtonClass}>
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
              className={secondaryButtonClass}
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
              className={dangerButtonClass}
            >
              {faceEnrolled ? 'Delete face & palm templates + withdraw consent' : 'Withdraw biometric consent'}
            </button>
          )}
        </div>

        {confirmDelete === 'palm' && (
          <Alert tone="warning">
            <p className="font-semibold">Delete your palm template?</p>
            <p className="mt-1 text-xs leading-5">
              This permanently removes your stored palm geometry descriptor. Consent stays active and your face
              template is kept, but payments stay blocked until you enroll a palm template again.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                disabled={biometricBusy}
                onClick={() => void handleDeletePalm()}
                className="rounded-lg border border-error/30 bg-red-100 px-3 py-2 text-xs font-bold text-error hover:bg-red-200 disabled:opacity-50"
              >
                {biometricBusy ? 'Deleting…' : 'Yes, delete palm template'}
              </button>
              <button
                type="button"
                disabled={biometricBusy}
                onClick={() => setConfirmDelete(null)}
                className="rounded-lg border border-line bg-surface px-3 py-2 text-xs font-semibold text-ink hover:bg-canvas"
              >
                Keep it
              </button>
            </div>
          </Alert>
        )}

        {confirmDelete === 'face' && (
          <Alert tone="warning">
            <p className="font-semibold">
              {faceEnrolled || palmEnrolled
                ? 'Delete your face and palm templates and withdraw biometric consent?'
                : 'Withdraw biometric consent?'}
            </p>
            <p className="mt-1 text-xs leading-5">
              {faceEnrolled || palmEnrolled
                ? 'This permanently removes your stored face template and any palm template, and withdraws biometric consent. Payments stay blocked until you record consent and enroll both templates again. Receiving FPC with your FacePay ID still works.'
                : 'You will need to record consent again before enrolling templates or making payments.'}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                disabled={biometricBusy}
                onClick={() => void handleDeleteFace()}
                className="rounded-lg border border-error/30 bg-red-100 px-3 py-2 text-xs font-bold text-error hover:bg-red-200 disabled:opacity-50"
              >
                {biometricBusy ? 'Deleting…' : 'Yes, delete and withdraw'}
              </button>
              <button
                type="button"
                disabled={biometricBusy}
                onClick={() => setConfirmDelete(null)}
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
