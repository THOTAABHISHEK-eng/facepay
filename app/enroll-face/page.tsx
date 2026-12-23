'use client';

import { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useMe } from '@/lib/use-me';
import { apiPost } from '@/lib/client-api';
import { getBiometricSetupStatus } from '@/lib/biometrics';
import type {
  BiometricChallengeResponse,
  ConsentResponse,
  EnrollFaceResponse,
  EnrollGestureResponse,
  EnrollPalmResponse,
  VerifyFaceResponse,
} from '@/lib/types';
import {
  Alert,
  BrandHeader,
  Card,
  CheckIcon,
  PageIntro,
  SimulationBadge,
  StatusPill,
  primaryButtonClass,
  secondaryButtonClass,
} from '@/components/ui';

const HandGestureScanner = dynamic(() => import('@/components/HandGestureScanner'), {
  ssr: false,
  loading: () => (
    <div className="flex aspect-[4/3] items-center justify-center rounded-xl border border-line bg-canvas text-sm text-muted">
      Loading gesture scanner…
    </div>
  ),
});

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
      Loading palm scanner…
    </div>
  ),
});

type StepId = 'gesture' | 'face' | 'palm';
type FaceScanMode = 'enroll' | 'verify';

export default function EnrollFacePage() {
  const { me, loading, error: loadError, refresh, signOut } = useMe('customer');

  const [consentBusy, setConsentBusy] = useState(false);
  const [consentError, setConsentError] = useState<string | null>(null);

  const [activeStep, setActiveStep] = useState<StepId>('gesture');
  const [scannerOpen, setScannerOpen] = useState(false);

  const [busy, setBusy] = useState(false);
  const [stepError, setStepError] = useState<string | null>(null);
  const [stepMessage, setStepMessage] = useState<string | null>(null);
  const [faceMode, setFaceMode] = useState<FaceScanMode>('enroll');
  const [verifyMatched, setVerifyMatched] = useState<boolean | null>(null);

  const status = me ? getBiometricSetupStatus(me.profile) : null;

  useEffect(() => {
    if (!status) return;
    if (!status.gestureEnrolled) setActiveStep('gesture');
    else if (!status.faceEnrolled) setActiveStep('face');
    else if (!status.palmEnrolled) setActiveStep('palm');
    // Only run when enrollment flags transition.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status?.gestureEnrolled, status?.faceEnrolled, status?.palmEnrolled]);

  useEffect(() => {
    if (status) setFaceMode(status.faceEnrolled ? 'verify' : 'enroll');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status?.faceEnrolled]);

  const requestChallenge = async (purpose: 'enroll_gesture' | 'enroll_face' | 'enroll_palm'): Promise<string | null> => {
    const res = await apiPost<BiometricChallengeResponse>('/api/biometrics/challenge', { purpose });
    return res.ok ? res.data.challenge : null;
  };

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

  const handleGestureCapture = async (landmarks: number[]) => {
    if (!me) return;
    setBusy(true);
    setStepError(null);
    setStepMessage(null);
    try {
      const challenge = await requestChallenge('enroll_gesture');
      const result = await apiPost<EnrollGestureResponse>('/api/biometrics/gesture', {
        landmarks,
        challenge,
        model_version: 1,
      });
      if (!result.ok) {
        setStepError(result.message);
        return;
      }
      await refresh();
      setScannerOpen(false);
      setStepMessage(
        `Gesture verified (${result.data.gesture_type === 'thumbs_up' ? 'thumbs-up' : 'open palm'}). Proceed to the next step.`
      );
    } catch {
      setStepError('Gesture verification failed. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const handleFaceCapture = async (embedding: number[]) => {
    if (!me) return;
    setBusy(true);
    setStepError(null);
    setStepMessage(null);
    setVerifyMatched(null);
    try {
      if (faceMode === 'enroll') {
        const result = await apiPost<EnrollFaceResponse>('/api/biometrics/enroll', {
          embedding,
          model_version: 1,
          sample_count: 3,
        });
        if (!result.ok) {
          setStepError(result.message);
          return;
        }
        await refresh();
        setScannerOpen(false);
        setStepMessage('Face template enrolled securely. Only one current template is kept.');
        setFaceMode('verify');
      } else {
        const result = await apiPost<VerifyFaceResponse>('/api/biometrics/verify', { embedding });
        if (!result.ok) {
          setStepError(result.message);
          return;
        }
        setVerifyMatched(Boolean(result.data.matched));
        setScannerOpen(false);
        setStepMessage(
          result.data.matched
            ? 'Self-check passed — matched your enrolled face template.'
            : 'Self-check did not match your enrolled face template. Try again in good lighting.'
        );
      }
    } catch {
      setStepError('Face scan failed. Check your camera and try again.');
    } finally {
      setBusy(false);
    }
  };

  const handlePalmCapture = async (landmarks: number[]) => {
    if (!me) return;
    setBusy(true);
    setStepError(null);
    setStepMessage(null);
    try {
      const result = await apiPost<EnrollPalmResponse>('/api/biometrics/palm', {
        landmarks,
        model_version: 1,
        sample_count: 1,
      });
      if (!result.ok) {
        setStepError(result.message);
        return;
      }
      await refresh();
      setScannerOpen(false);
      setStepMessage('Palm geometry template enrolled securely.');
    } catch {
      setStepError('Palm verification failed. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const selectStep = (step: StepId) => {
    setActiveStep(step);
    setScannerOpen(false);
    setStepError(null);
    setStepMessage(null);
    setVerifyMatched(null);
  };

  if (loading) {
    return (
      <>
        <BrandHeader roleLabel="Customer" />
        <main id="main-content" className="flex flex-1 items-center justify-center px-4 py-16 text-muted">
          <p role="status">Loading biometric setup…</p>
        </main>
      </>
    );
  }

  if (!me || !status) {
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

  const steps: ReadonlyArray<{ id: StepId; number: number; title: string; subtitle: string; done: boolean }> = [
    { id: 'gesture', number: 1, title: 'Gesture', subtitle: 'Thumbs-up or open palm', done: status.gestureEnrolled },
    { id: 'face', number: 2, title: 'Face', subtitle: 'Numeric face template', done: status.faceEnrolled },
    { id: 'palm', number: 3, title: 'Palm', subtitle: 'Open-palm geometry', done: status.palmEnrolled },
  ];

  return (
    <>
      <BrandHeader
        roleLabel="Customer"
        right={
          <Link href="/customer/dashboard" className={secondaryButtonClass}>
            Dashboard
          </Link>
        }
      />

      <main id="main-content" className="mx-auto w-full max-w-3xl flex-1 space-y-6 px-4 py-8 sm:px-6">
        <PageIntro
          eyebrow="Mandatory onboarding"
          title="Biometric verification setup"
          description="Complete all three steps to unlock payments. Cameras stay off until you press Start and close automatically after each capture."
        />

        <div className="flex flex-wrap items-center gap-2">
          <SimulationBadge />
          <StatusPill tone={status.complete ? 'success' : 'warning'}>
            {status.complete ? 'All 3 steps complete' : `${status.completedCount} of 3 complete`}
          </StatusPill>
        </div>

        {status.complete && (
          <Alert tone="success">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span>All three mandatory biometric steps are complete. Payments are now unlocked.</span>
              <Link href="/customer/dashboard?tab=pay" className={`${primaryButtonClass} px-3.5 py-2 text-xs`}>
                Go to Pay
              </Link>
            </div>
          </Alert>
        )}

        {consentError && <Alert tone="error">{consentError}</Alert>}

        {!status.consentActive ? (
          <Card className="space-y-4">
            <h2 className="text-base font-bold text-ink">Before you start: biometric consent</h2>
            <p className="text-sm leading-6 text-muted">
              FacePay stores numeric templates only — never camera frames or videos. Palm checks use hand-landmark
              geometry (not palmprint/vein scans), and the blink cue is a capture cue rather than certified liveness. You
              can delete your templates and withdraw consent anytime in Profile &amp; Security.
            </p>
            <button
              type="button"
              disabled={consentBusy}
              onClick={() => void enableConsent()}
              className={primaryButtonClass}
            >
              {consentBusy ? 'Saving…' : 'Give consent & continue'}
            </button>
          </Card>
        ) : (
          <>
            <ol className="grid gap-3 sm:grid-cols-3">
              {steps.map((step) => {
                const isActive = activeStep === step.id;
                return (
                  <li key={step.id}>
                    <button
                      type="button"
                      onClick={() => selectStep(step.id)}
                      className={`flex w-full items-center gap-3 rounded-2xl border p-4 text-left transition ${
                        isActive
                          ? 'border-brand bg-soft-blue/60'
                          : step.done
                            ? 'border-teal/30 bg-soft-teal/40'
                            : 'border-line bg-surface hover:border-brand/35'
                      }`}
                    >
                      <span
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                          step.done ? 'bg-teal text-white' : isActive ? 'bg-brand text-white' : 'bg-canvas text-muted'
                        }`}
                      >
                        {step.done ? <CheckIcon className="h-4 w-4" /> : step.number}
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-ink">{step.title}</p>
                        <p className="truncate text-xs text-muted">{step.done ? 'Complete' : step.subtitle}</p>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ol>

            <Card className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-ink">
                    {activeStep === 'gesture'
                      ? 'Step 1 · Gesture verification'
                      : activeStep === 'face'
                        ? 'Step 2 · Face enrollment'
                        : 'Step 3 · Palm enrollment'}
                  </h2>
                  <p className="mt-1 text-sm text-muted">
                    {activeStep === 'gesture'
                      ? 'Show a clear thumbs-up or open palm and hold steady.'
                      : activeStep === 'face'
                        ? 'Center only your face inside the outline. Multiple faces are rejected.'
                        : 'Show a clearly open palm with all fingers extended.'}
                  </p>
                </div>
                <StatusPill
                  tone={
                    (activeStep === 'gesture' && status.gestureEnrolled) ||
                    (activeStep === 'face' && status.faceEnrolled) ||
                    (activeStep === 'palm' && status.palmEnrolled)
                      ? 'success'
                      : 'neutral'
                  }
                >
                  {(activeStep === 'gesture' && status.gestureEnrolled) ||
                  (activeStep === 'face' && status.faceEnrolled) ||
                  (activeStep === 'palm' && status.palmEnrolled)
                    ? 'Enrolled'
                    : 'Required'}
                </StatusPill>
              </div>

              {stepMessage && (
                <Alert tone={verifyMatched === false ? 'info' : 'success'}>{stepMessage}</Alert>
              )}
              {stepError && <Alert tone="error">{stepError}</Alert>}

              {activeStep === 'face' && status.faceEnrolled && (
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setFaceMode('verify');
                      setScannerOpen(false);
                      setStepMessage(null);
                      setStepError(null);
                    }}
                    className={faceMode === 'verify' ? primaryButtonClass : secondaryButtonClass}
                  >
                    Self-check
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setFaceMode('enroll');
                      setScannerOpen(false);
                      setStepMessage(null);
                      setStepError(null);
                    }}
                    className={faceMode === 'enroll' ? primaryButtonClass : secondaryButtonClass}
                  >
                    Replace template
                  </button>
                </div>
              )}

              {scannerOpen ? (
                <div className="space-y-3">
                  {activeStep === 'gesture' && (
                    <HandGestureScanner disabled={busy} onCapture={handleGestureCapture} />
                  )}
                  {activeStep === 'face' && (
                    <FaceScanner
                      samples={3}
                      disabled={busy}
                      buttonLabel={
                        busy
                          ? 'Saving…'
                          : faceMode === 'verify'
                            ? 'Scan & self-check'
                            : 'Scan & save face'
                      }
                      onCapture={handleFaceCapture}
                    />
                  )}
                  {activeStep === 'palm' && (
                    <PalmVerificationScanner
                      disabled={busy}
                      buttonLabel={busy ? 'Saving…' : 'Start palm camera'}
                      onCapture={handlePalmCapture}
                    />
                  )}
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setScannerOpen(false)}
                    className={secondaryButtonClass}
                  >
                    Cancel scan
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setStepError(null);
                    setStepMessage(null);
                    setVerifyMatched(null);
                    setScannerOpen(true);
                  }}
                  className={primaryButtonClass}
                >
                  {activeStep === 'gesture'
                    ? status.gestureEnrolled
                      ? 'Re-verify gesture'
                      : 'Start gesture camera'
                    : activeStep === 'face'
                      ? status.faceEnrolled && faceMode === 'verify'
                        ? 'Open self-check camera'
                        : 'Open face camera'
                      : status.palmEnrolled
                        ? 'Replace palm template'
                        : 'Start palm camera'}
                </button>
              )}
            </Card>
          </>
        )}

        <div className="flex flex-wrap gap-3">
          <Link href="/customer/dashboard" className={secondaryButtonClass}>
            Back to dashboard
          </Link>
          <Link href="/customer/dashboard?tab=profile" className={secondaryButtonClass}>
            Profile &amp; Security
          </Link>
        </div>
      </main>
    </>
  );
}
