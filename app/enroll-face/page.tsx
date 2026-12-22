'use client';

import { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useMe } from '@/lib/use-me';
import { apiPost } from '@/lib/client-api';
import type {
  ConsentResponse,
  EnrollFaceResponse,
  EnrollPalmResponse,
  VerifyFaceResponse,
} from '@/lib/types';
import {
  Alert,
  BrandHeader,
  Card,
  FaceMarkIcon,
  LockIcon,
  PageIntro,
  SimulationBadge,
  StatusPill,
  primaryButtonClass,
  secondaryButtonClass,
} from '@/components/ui';

const FaceScanner = dynamic(() => import('@/components/FaceScanner'), {
  ssr: false,
  loading: () => (
    <div className="flex aspect-[4/3] items-center justify-center rounded-xl border border-line bg-canvas text-sm text-muted">
      Loading face scanner…
    </div>
  ),
});

const PalmVerificationScanner = dynamic(() => import('@/components/PalmVerificationScanner'), {
  ssr: false,
  loading: () => (
    <div className="flex aspect-[4/3] items-center justify-center rounded-xl border border-line bg-canvas text-sm text-muted">
      Loading palm-landmark scanner…
    </div>
  ),
});

type ScanMode = 'enroll' | 'verify';

export default function EnrollFacePage() {
  const { me, loading, error: loadError, refresh, signOut } = useMe('customer');

  const [consentBusy, setConsentBusy] = useState(false);
  const [consentError, setConsentError] = useState<string | null>(null);

  const [faceBusy, setFaceBusy] = useState(false);
  const [faceError, setFaceError] = useState<string | null>(null);
  const [faceMessage, setFaceMessage] = useState<string | null>(null);
  const [faceMode, setFaceMode] = useState<ScanMode>('enroll');
  const [verifyMatched, setVerifyMatched] = useState<boolean | null>(null);

  const [faceScannerOpen, setFaceScannerOpen] = useState(false);
  const [palmBusy, setPalmBusy] = useState(false);
  const [palmError, setPalmError] = useState<string | null>(null);
  const [palmMessage, setPalmMessage] = useState<string | null>(null);
  const [palmScannerOpen, setPalmScannerOpen] = useState(false);

  const faceEnrolled = Boolean(me?.profile.face_enrolled);
  const palmEnrolled = Boolean(me?.profile.palm_enrolled);
  const consentActive = Boolean(
    me?.profile.biometric_consent_at && !me?.profile.biometric_consent_revoked_at
  );
  const setupComplete = consentActive && faceEnrolled && palmEnrolled;

  useEffect(() => {
    if (me) {
      setFaceMode(me.profile.face_enrolled ? 'verify' : 'enroll');
    }
    // Only re-sync when the enrolled flag changes, so the user can switch to
    // "Replace template" without the effect immediately flipping back.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [faceEnrolled]);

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
    setConsentBusy(false);
  };

  const handleFaceCapture = async (embedding: number[]) => {
    if (!me) return;
    if (
      !Array.isArray(embedding) ||
      embedding.length !== 128 ||
      !embedding.every((value) => typeof value === 'number' && Number.isFinite(value))
    ) {
      setFaceError('The capture did not produce a valid 128-value template. Hold still and try again.');
      return;
    }

    setFaceBusy(true);
    setFaceError(null);
    setFaceMessage(null);
    setVerifyMatched(null);

    try {
      if (faceMode === 'enroll') {
        const result = await apiPost<EnrollFaceResponse>('/api/biometrics/enroll', {
          embedding,
          model_version: 1,
          sample_count: 3,
        });
        if (!result.ok) {
          setFaceError(result.message);
          return;
        }
        await refresh();
        setFaceMessage(
          `Face template saved (model version ${result.data.model_version}). Only one current face template is kept for your account, and you can replace or delete it later.`
        );
        setFaceMode('verify');
      } else {
        const result = await apiPost<VerifyFaceResponse>('/api/biometrics/verify', { embedding });
        if (!result.ok) {
          setFaceError(result.message);
          return;
        }
        setVerifyMatched(Boolean(result.data.matched));
        setFaceMessage(
          result.data.message ||
            'Face self-check only. Payment authorization requires intent-bound face, palm, and gesture verification.'
        );
      }
      // Capture finished: close the scanner so the camera is released immediately.
      setFaceScannerOpen(false);
    } catch {
      setFaceError('The face capture step could not finish. Check your camera and try again.');
    } finally {
      setFaceBusy(false);
    }
  };

  const handlePalmCapture = async (landmarks: number[]) => {
    if (!me) return;
    if (
      !Array.isArray(landmarks) ||
      landmarks.length !== 42 ||
      !landmarks.every((value) => typeof value === 'number' && Number.isFinite(value))
    ) {
      setPalmError('The capture did not produce 21 valid hand landmarks. Hold your open palm steady and try again.');
      return;
    }

    setPalmBusy(true);
    setPalmError(null);
    setPalmMessage(null);
    try {
      const result = await apiPost<EnrollPalmResponse>('/api/biometrics/palm', {
        landmarks,
        model_version: 1,
        sample_count: 1,
      });
      if (!result.ok) {
        setPalmError(result.message);
        return;
      }
      await refresh();
      setPalmMessage(
        `Palm template saved (model version ${result.data.model_version}). The server stored a 42-value hand-landmark geometry descriptor, not a camera image.`
      );
      setPalmScannerOpen(false);
    } catch {
      setPalmError('The palm capture step could not finish. Check your camera and try again.');
    } finally {
      setPalmBusy(false);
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
          eyebrow="Required setup"
          title="Biometric payment setup"
          description="Every payment requires face recognition, an open-palm check, and a deliberate confirmation gesture. Record consent and enroll both templates before starting a payment review. Receiving simulated FPC does not require this setup."
        />

        <div className="flex flex-wrap items-center gap-3">
          <SimulationBadge />
          <StatusPill tone={consentActive ? 'success' : 'neutral'}>
            {consentActive ? 'Consent active' : 'Consent required'}
          </StatusPill>
          <StatusPill tone={faceEnrolled ? 'success' : 'info'}>
            {faceEnrolled ? `Face enrolled · v${me.profile.face_model_version}` : 'Face not enrolled'}
          </StatusPill>
          <StatusPill tone={palmEnrolled ? 'success' : 'info'}>
            {palmEnrolled ? `Palm enrolled · v${me.profile.palm_model_version}` : 'Palm not enrolled'}
          </StatusPill>
        </div>

        {setupComplete && (
          <Alert tone="success">
            Biometric setup is complete. You will still verify face, palm, and gesture in order for every individual
            payment before it can be confirmed.
          </Alert>
        )}

        <div className="grid gap-5 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
          <Card className="space-y-4">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-soft-blue text-brand-strong">
              <FaceMarkIcon className="h-5 w-5" />
            </span>
            <h2 className="text-base font-bold text-ink">What setup stores and how payments are verified</h2>
            <ul className="space-y-2.5 text-sm leading-6 text-muted">
              <li className="flex gap-2.5">
                <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-brand" />
                Nothing is captured until you record explicit biometric consent and then start a camera and capture.
              </li>
              <li className="flex gap-2.5">
                <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-brand" />
                Face setup stores one numeric 128-value template with your account. Palm setup sends 21 hand landmarks
                to the server, which checks open-palm geometry and stores a rotation/scale-normalised 42-value geometry
                descriptor. Camera frames are not uploaded or stored.
              </li>
              <li className="flex gap-2.5">
                <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-brand" />
                Palm verification uses MediaPipe hand-landmark geometry — it is not palmprint or palm-vein recognition.
              </li>
              <li className="flex gap-2.5">
                <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-brand" />
                During each payment the server verifies face, then palm, then a deliberate thumbs-up or open-palm
                gesture, and records short-lived one-time proofs bound to that payment review. Confirmation requires all
                three proofs in order.
              </li>
              <li className="flex gap-2.5">
                <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-brand" />
                This is a prototype, not certified identity verification or liveness detection. The blink cue in the
                face scanner is a visual capture cue only. Image and hand matching can fail or be fooled.
              </li>
              <li className="flex gap-2.5">
                <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-brand" />
                You can delete templates any time from Profile. Deleting your face template also removes your palm
                template and withdraws consent; payments stay blocked until setup is completed again.
              </li>
            </ul>
            <div className="flex items-start gap-2.5 rounded-xl bg-canvas p-3 text-xs leading-5 text-muted">
              <LockIcon className="mt-0.5 h-4 w-4 shrink-0 text-muted" />
              Templates are protected by database row-level security and bounded server functions. Similarity scores
              are never shown to the browser.
            </div>
          </Card>

          <div className="space-y-4">
            {consentError && <Alert tone="error">{consentError}</Alert>}

            {!consentActive ? (
              <Card>
                <h2 className="text-base font-bold text-ink">Record biometric consent</h2>
                <p className="mt-2 text-sm leading-6 text-muted">
                  FacePay needs your explicit consent before enrolling a face or palm template or verifying a payment.
                  Payments stay disabled until consent is recorded and both templates are enrolled. You can withdraw
                  consent and delete templates any time from Profile.
                </p>
                <div className="mt-4 flex flex-wrap gap-3">
                  <button
                    type="button"
                    disabled={consentBusy}
                    onClick={() => void enableConsent()}
                    className={primaryButtonClass}
                  >
                    {consentBusy ? 'Saving consent…' : 'I understand — record biometric consent'}
                  </button>
                  <Link href="/customer/dashboard" className={secondaryButtonClass}>
                    Back to dashboard
                  </Link>
                </div>
              </Card>
            ) : (
              <>
                <Card className="space-y-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h2 className="text-base font-bold text-ink">
                        {faceEnrolled ? 'Face template enrolled' : 'Step 1 · Enroll your face template'}
                      </h2>
                      <p className="mt-1 text-sm leading-6 text-muted">
                        Position your face in the outline and press Start face scan. Capture begins automatically once
                        your face is steady; scanning again replaces your previous face template, and only one face
                        template is kept.
                      </p>
                    </div>
                    <StatusPill tone={faceEnrolled ? 'success' : 'neutral'}>
                      {faceEnrolled ? `Enrolled · model v${me.profile.face_model_version}` : 'Not enrolled'}
                    </StatusPill>
                  </div>

                  {faceMessage && !faceBusy && (
                    <Alert tone={verifyMatched === false ? 'info' : 'success'}>
                      {verifyMatched !== null && (
                        <span className="mb-1 block font-semibold">
                          {verifyMatched
                            ? 'Self-check result: similar to your stored face template.'
                            : 'Self-check result: not similar enough to your stored face template.'}
                        </span>
                      )}
                      {faceMessage}
                    </Alert>
                  )}
                  {faceError && <Alert tone="error">{faceError}</Alert>}

                  {faceEnrolled && (
                    <div className="flex flex-wrap gap-2" role="group" aria-label="Choose face setup action">
                      <button
                        type="button"
                        aria-pressed={faceMode === 'verify'}
                        onClick={() => {
                          setFaceMode('verify');
                          setFaceScannerOpen(false);
                          setFaceError(null);
                          setFaceMessage(null);
                          setVerifyMatched(null);
                        }}
                        disabled={faceBusy}
                        className={faceMode === 'verify' ? primaryButtonClass : secondaryButtonClass}
                      >
                        Self-check
                      </button>
                      <button
                        type="button"
                        aria-pressed={faceMode === 'enroll'}
                        onClick={() => {
                          setFaceMode('enroll');
                          setFaceScannerOpen(false);
                          setFaceError(null);
                          setFaceMessage(null);
                          setVerifyMatched(null);
                        }}
                        disabled={faceBusy}
                        className={faceMode === 'enroll' ? primaryButtonClass : secondaryButtonClass}
                      >
                        Replace template
                      </button>
                    </div>
                  )}

                  <p className="text-sm leading-6 text-muted">
                    {faceMode === 'verify'
                      ? 'Self-check compares a new capture with your stored face template. The result is shown as match / no match only. It is informational and never authorizes a payment by itself.'
                      : 'The camera stays off until you open the scanner and press “Start face scan”. Only the numeric 128-value embedding leaves your browser, and only after the automatic scan completes.'}
                  </p>

                  {faceScannerOpen ? (
                    <div className="space-y-3">
                      <FaceScanner
                        samples={3}
                        disabled={faceBusy}
                        buttonLabel={
                          faceBusy
                            ? 'Saving…'
                            : faceMode === 'verify'
                              ? 'Scan & run self-check'
                              : faceEnrolled
                                ? 'Scan & replace face template'
                                : 'Scan & save face template'
                        }
                        onCapture={handleFaceCapture}
                      />
                      <button
                        type="button"
                        disabled={faceBusy}
                        onClick={() => setFaceScannerOpen(false)}
                        className={secondaryButtonClass}
                      >
                        Close face scanner
                      </button>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        disabled={faceBusy}
                        onClick={() => {
                          setFaceError(null);
                          setFaceMessage(null);
                          setVerifyMatched(null);
                          setFaceScannerOpen(true);
                        }}
                        className={faceEnrolled ? primaryButtonClass : secondaryButtonClass}
                      >
                        {faceEnrolled
                          ? faceMode === 'verify'
                            ? 'Open face self-check camera'
                            : 'Open face replacement camera'
                          : 'Open face enrollment camera'}
                      </button>
                      <span className="text-xs leading-5 text-muted">
                        Camera stays off until you open the scanner and press its Start face scan button.
                      </span>
                    </div>
                  )}
                </Card>

                <Card className="space-y-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h2 className="text-base font-bold text-ink">
                        {palmEnrolled ? 'Palm template enrolled' : 'Step 2 · Enroll your open-palm template'}
                      </h2>
                      <p className="mt-1 text-sm leading-6 text-muted">
                        Show a clearly open palm with all fingers extended and hold steady. The server checks
                        open-palm geometry and stores a 42-value hand-landmark geometry descriptor. This is
                        hand-landmark geometry, not palmprint or palm-vein recognition.
                      </p>
                    </div>
                    <StatusPill tone={palmEnrolled ? 'success' : 'neutral'}>
                      {palmEnrolled ? `Enrolled · model v${me.profile.palm_model_version}` : 'Not enrolled'}
                    </StatusPill>
                  </div>

                  {palmMessage && !palmBusy && <Alert tone="success">{palmMessage}</Alert>}
                  {palmError && <Alert tone="error">{palmError}</Alert>}

                  {palmScannerOpen ? (
                    <div className="space-y-3">
                      <PalmVerificationScanner
                        disabled={palmBusy}
                        buttonLabel={palmBusy ? 'Saving palm template…' : 'Start palm enrollment camera'}
                        onCapture={handlePalmCapture}
                      />
                      <button
                        type="button"
                        disabled={palmBusy}
                        onClick={() => {
                          setPalmError(null);
                          setPalmScannerOpen(false);
                        }}
                        className={secondaryButtonClass}
                      >
                        Close palm scanner
                      </button>
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-3">
                      <button
                        type="button"
                        disabled={palmBusy}
                        onClick={() => {
                          setPalmError(null);
                          setPalmMessage(null);
                          setPalmScannerOpen(true);
                        }}
                        className={palmEnrolled ? secondaryButtonClass : primaryButtonClass}
                      >
                        {palmBusy
                          ? 'Saving palm template…'
                          : palmEnrolled
                            ? 'Replace palm template'
                            : 'Enroll palm template'}
                      </button>
                      {palmEnrolled && (
                        <span className="self-center text-xs text-muted">
                          Palm template is stored on the server; the camera is off until you start it.
                        </span>
                      )}
                    </div>
                  )}
                </Card>
              </>
            )}

            <div className="flex flex-wrap gap-3">
              <Link href="/customer/dashboard" className={secondaryButtonClass}>
                Back to dashboard
              </Link>
              <Link href="/customer/dashboard?tab=profile" className={secondaryButtonClass}>
                Manage or delete templates in Profile
              </Link>
            </div>
          </div>
        </div>

        <p className="text-center text-xs leading-5 text-muted">
          To delete your templates or withdraw consent, open Profile on your customer dashboard. Deleting your face
          template also deletes your palm template and withdraws consent.
        </p>
      </main>
    </>
  );
}
