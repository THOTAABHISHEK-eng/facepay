'use client';

import { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useMe } from '@/lib/use-me';
import { apiPost } from '@/lib/client-api';
import type { ConsentResponse, EnrollFaceResponse, VerifyFaceResponse } from '@/lib/types';
import {
  Alert,
  BrandHeader,
  Card,
  FaceMarkIcon,
  LockIcon,
  PageIntro,
  SimulationBadge,
  StatusPill,
  dangerButtonClass,
  primaryButtonClass,
  secondaryButtonClass,
} from '@/components/ui';

const FaceScanner = dynamic(() => import('@/components/FaceScanner'), {
  ssr: false,
  loading: () => (
    <div className="flex aspect-[4/3] items-center justify-center rounded-xl border border-line bg-canvas text-sm text-muted">
      Loading the optional face demo…
    </div>
  ),
});

type ScanMode = 'enroll' | 'verify';

export default function EnrollFacePage() {
  const { me, loading, error: loadError, refresh, signOut } = useMe('customer');

  const [consentBusy, setConsentBusy] = useState(false);
  const [consentError, setConsentError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<ScanMode | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [verifyMatched, setVerifyMatched] = useState<boolean | null>(null);

  const enrolled = Boolean(me?.profile.face_enrolled);
  const consentActive = Boolean(
    me?.profile.biometric_consent_at && !me?.profile.biometric_consent_revoked_at
  );

  useEffect(() => {
    if (me && mode === null) {
      setMode(me.profile.face_enrolled ? 'verify' : 'enroll');
    }
  }, [me, mode]);

  const enableConsent = async () => {
    setConsentBusy(true);
    setConsentError(null);
    const result = await apiPost<ConsentResponse>('/api/biometrics/consent', { version: 'v1' });
    if (!result.ok) {
      setConsentError(result.message);
      setConsentBusy(false);
      return;
    }
    await refresh();
    setMessage('Optional face demo consent recorded. Capturing is still up to you.');
    setConsentBusy(false);
  };

  const handleCapture = async (embedding: number[]) => {
    if (!me || !mode) return;
    if (
      !Array.isArray(embedding) ||
      embedding.length !== 128 ||
      !embedding.every((value) => typeof value === 'number' && Number.isFinite(value))
    ) {
      setError('The capture did not produce a valid 128-value template. Hold still and try again.');
      return;
    }

    setBusy(true);
    setError(null);
    setMessage(null);
    setVerifyMatched(null);

    try {
      if (mode === 'enroll') {
        const result = await apiPost<EnrollFaceResponse>('/api/biometrics/enroll', {
          embedding,
          model_version: 1,
          sample_count: 3,
        });
        if (!result.ok) {
          setError(result.message);
          return;
        }
        await refresh();
        setMessage(
          `Optional face demo template saved (model version ${result.data.model_version}). Only one current template is kept for your account, and you can delete it any time from your profile.`
        );
        setMode('verify');
      } else {
        const result = await apiPost<VerifyFaceResponse>('/api/biometrics/verify', { embedding });
        if (!result.ok) {
          setError(result.message);
          return;
        }
        setVerifyMatched(Boolean(result.data.matched));
        setMessage(
          result.data.message ||
            'Optional face demo only — not identity verification and never a payment authorization.'
        );
      }
    } catch {
      setError('The optional camera step could not finish. You can continue without it.');
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <>
        <BrandHeader roleLabel="Customer" />
        <main id="main-content" className="flex flex-1 items-center justify-center px-4 py-16 text-muted">
          <p role="status">Loading your account…</p>
        </main>
      </>
    );
  }

  if (!me) {
    return (
      <>
        <BrandHeader roleLabel="Customer" />
        <main id="main-content" className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center gap-4 px-4 py-16 sm:px-6">
          <Alert tone="error">{loadError || 'Your account could not be loaded.'}</Alert>
          <div className="flex flex-wrap gap-3">
            <button type="button" onClick={() => void refresh()} className={primaryButtonClass}>
              Try again
            </button>
            <button type="button" onClick={() => void signOut()} className={secondaryButtonClass}>
              Sign out
            </button>
          </div>
        </main>
      </>
    );
  }

  return (
    <>
      <BrandHeader
        roleLabel="Customer"
        right={
          <Link href="/customer/dashboard" className={secondaryButtonClass}>
            Back to dashboard
          </Link>
        }
      />

      <main id="main-content" className="mx-auto w-full max-w-4xl flex-1 space-y-6 px-4 py-8 sm:px-6">
        <PageIntro
          eyebrow="Optional demo"
          title="Optional face demo"
          description="Face enrollment is completely optional. It lets other signed-in customers find your account for a payment they still review and confirm themselves. You can pay and get paid without ever turning on the camera."
        />

        <div className="flex flex-wrap items-center gap-3">
          <SimulationBadge />
          <StatusPill tone={consentActive ? (enrolled ? 'success' : 'info') : 'neutral'}>
            {!consentActive ? 'Consent off' : enrolled ? 'Template enrolled' : 'Consent recorded'}
          </StatusPill>
        </div>

        <div className="grid gap-5 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
          <Card className="space-y-4">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-soft-blue text-brand-strong">
              <FaceMarkIcon className="h-5 w-5" />
            </span>
            <h2 className="text-base font-bold text-ink">What this demo does and does not do</h2>
            <ul className="space-y-2.5 text-sm leading-6 text-muted">
              <li className="flex gap-2.5">
                <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-brand" />
                Stores one numeric face template (128 values) with your account for this demonstration. The camera
                image itself is not uploaded or stored.
              </li>
              <li className="flex gap-2.5">
                <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-brand" />
                Lets you run a self-check and lets other signed-in customers see your name and FacePay ID as a suggested
                match.
              </li>
              <li className="flex gap-2.5">
                <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-brand" />
                Is not identity verification and does not prove who you are. Image matching can fail or be fooled.
              </li>
              <li className="flex gap-2.5">
                <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-brand" />
                Never authorizes a payment. Every payment is reviewed and confirmed separately by the signed-in account
                holder.
              </li>
              <li className="flex gap-2.5">
                <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-brand" />
                Can be removed at any time from your profile, which deletes the template and withdraws consent.
              </li>
            </ul>
            <div className="flex items-start gap-2.5 rounded-xl bg-canvas p-3 text-xs leading-5 text-muted">
              <LockIcon className="mt-0.5 h-4 w-4 shrink-0 text-muted" />
              A blink cue in the scanner is an experimental visual demo only — it is not certified liveness detection.
            </div>
          </Card>

          <div className="space-y-4">
            {message && !busy && (
              <Alert tone={verifyMatched === false ? 'info' : 'success'}>
                {verifyMatched !== null && (
                  <span className="mb-1 block font-semibold">
                    {verifyMatched
                      ? 'Demo result: similar to your stored template.'
                      : 'Demo result: not similar enough to your stored template.'}
                  </span>
                )}
                {message}
              </Alert>
            )}
            {error && <Alert tone="error">{error}</Alert>}
            {!consentActive && consentError && <Alert tone="error">{consentError}</Alert>}

            {!consentActive ? (
              <Card>
                <h2 className="text-base font-bold text-ink">Turn on the optional face demo</h2>
                <p className="mt-2 text-sm leading-6 text-muted">
                  Nothing is captured until you explicitly enable this demo and then press the capture button. You can
                  skip this page and still use every payment feature.
                </p>
                <div className="mt-4 flex flex-wrap gap-3">
                  <button
                    type="button"
                    disabled={consentBusy}
                    onClick={() => void enableConsent()}
                    className={primaryButtonClass}
                  >
                    {consentBusy ? 'Saving consent…' : 'I understand — enable the face demo'}
                  </button>
                  <Link href="/customer/dashboard" className={secondaryButtonClass}>
                    Skip for now
                  </Link>
                </div>
              </Card>
            ) : (
              <Card className="space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-base font-bold text-ink">
                      {enrolled ? 'Enrolled — replace or self-check' : 'Capture your optional face template'}
                    </h2>
                    <p className="mt-1 text-sm leading-6 text-muted">
                      Optional face demo consent recorded. Position your face in the outline, then capture. Capturing
                      again replaces your previous template; only one template is kept.
                    </p>
                  </div>
                  <StatusPill tone={enrolled ? 'success' : 'neutral'}>
                    {enrolled ? `Enrolled · model v${me.profile.face_model_version}` : 'Not enrolled'}
                  </StatusPill>
                </div>

                {enrolled && (
                  <div className="flex flex-wrap gap-2" role="group" aria-label="Choose face demo action">
                    <button
                      type="button"
                      aria-pressed={mode === 'verify'}
                      onClick={() => {
                        setMode('verify');
                        setError(null);
                        setVerifyMatched(null);
                      }}
                      disabled={busy}
                      className={mode === 'verify' ? primaryButtonClass : secondaryButtonClass}
                    >
                      Self-check demo
                    </button>
                    <button
                      type="button"
                      aria-pressed={mode === 'enroll'}
                      onClick={() => {
                        setMode('enroll');
                        setError(null);
                        setVerifyMatched(null);
                      }}
                      disabled={busy}
                      className={mode === 'enroll' ? primaryButtonClass : secondaryButtonClass}
                    >
                      Replace template
                    </button>
                  </div>
                )}

                <p className="text-sm leading-6 text-muted">
                  {mode === 'verify'
                    ? 'Self-check compares a new capture with your stored template. The result is shown as a match / no match only and is never used to authorize anything.'
                    : 'The camera stays off until you press “Start Camera”. Only a numeric template leaves your browser, and only after you press capture.'}
                </p>

                {mode && (
                  <FaceScanner
                    autoStart={false}
                    samples={3}
                    disabled={busy}
                    buttonLabel={
                      busy
                        ? 'Saving…'
                        : mode === 'verify'
                          ? 'Capture & run self-check'
                          : enrolled
                            ? 'Capture & replace template'
                            : 'Capture & save template'
                    }
                    onCapture={handleCapture}
                  />
                )}

                <div className="flex flex-wrap gap-3">
                  <Link href="/customer/dashboard" className={secondaryButtonClass}>
                    {enrolled ? 'Back to dashboard' : 'Skip for now'}
                  </Link>
                  <Link href="/customer/dashboard?tab=profile" className={dangerButtonClass}>
                    Manage or delete template in profile
                  </Link>
                </div>
              </Card>
            )}
          </div>
        </div>

        <p className="text-center text-xs leading-5 text-muted">
          To delete your template and withdraw consent, open Profile on your customer dashboard and choose “Delete face
          template &amp; withdraw consent”.
        </p>
      </main>
    </>
  );
}
