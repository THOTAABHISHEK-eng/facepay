'use client';

import { useCallback, useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import { AnimatePresence, motion } from 'framer-motion';
import { Eye, Hand, Lock, RotateCcw, ScanFace, ThumbsUp, X } from 'lucide-react';
import { apiPost } from '@/lib/client-api';
import { useCustomerSensitiveFlow } from '@/lib/customer-experience';
import type { VerifyFaceResponse } from '@/lib/types';
import { Alert, dangerButtonClass, secondaryButtonClass } from '@/components/ui';

const FaceScanner = dynamic(() => import('@/components/FaceScanner'), {
  ssr: false,
  loading: () => (
    <div className="flex aspect-[4/3] items-center justify-center rounded-2xl border border-line bg-canvas text-xs text-muted">
      Loading face scanner…
    </div>
  ),
});

const PalmVerificationScanner = dynamic(() => import('@/components/PalmVerificationScanner'), {
  ssr: false,
  loading: () => (
    <div className="flex aspect-[4/3] items-center justify-center rounded-2xl border border-line bg-canvas text-xs text-muted">
      Loading palm scanner…
    </div>
  ),
});

const HandGestureScanner = dynamic(() => import('@/components/HandGestureScanner'), {
  ssr: false,
  loading: () => (
    <div className="flex aspect-[4/3] items-center justify-center rounded-2xl border border-line bg-canvas text-xs text-muted">
      Loading gesture scanner…
    </div>
  ),
});

type BiometricStep = 'face' | 'palm' | 'gesture';

const STEPS: ReadonlyArray<{
  id: BiometricStep;
  label: string;
  detail: string;
  icon: typeof ScanFace;
}> = [
  { id: 'face', label: 'Face', detail: 'Match your enrolled face template', icon: ScanFace },
  { id: 'palm', label: 'Palm', detail: 'Show a clearly open palm', icon: Hand },
  { id: 'gesture', label: 'Gesture', detail: 'Confirm with your enrolled gesture', icon: ThumbsUp },
];

function nextStep(step: BiometricStep): BiometricStep | null {
  if (step === 'face') return 'palm';
  if (step === 'palm') return 'gesture';
  return null;
}

/**
 * Payment-app "Check Balance" sheet. Offers:
 *   1. Real Face -> Palm -> Gesture server verification against enrolled
 *      templates. The balance is revealed only after all three checks pass.
 *   2. Instant tap-to-reveal quick peek.
 * Both paths write to the single shared privacy state, which auto-hides after
 * 10 seconds and on navigation, tab hide, logout, or manual hide.
 */
export function CheckBalanceModal({
  open,
  faceEnrolled,
  palmEnrolled = false,
  gestureEnrolled = false,
  gestureType = null,
  onClose,
  onReveal,
}: {
  open: boolean;
  faceEnrolled: boolean;
  palmEnrolled?: boolean;
  gestureEnrolled?: boolean;
  gestureType?: 'thumbs_up' | 'open_palm' | null;
  onClose: () => void;
  onReveal: (method: 'biometric' | 'tap') => void;
}) {
  const [mode, setMode] = useState<'choose' | 'scan'>('choose');
  const [step, setStep] = useState<BiometricStep>('face');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const biometricReady = faceEnrolled && palmEnrolled && gestureEnrolled;

  // Defer viewport-driven workspace switching while biometric verification is active.
  useCustomerSensitiveFlow(open && mode === 'scan', 'biometric-verification');

  const reset = useCallback(() => {
    setMode('choose');
    setStep('face');
    setError(null);
    setBusy(false);
  }, []);

  const handleClose = useCallback(() => {
    reset();
    onClose();
  }, [onClose, reset]);

  useEffect(() => {
    if (!open) reset();
  }, [open, reset]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') handleClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, handleClose]);

  const verifyStep = useCallback(
    async (current: BiometricStep, body: Record<string, unknown>): Promise<void> => {
      if (busy) return;
      setBusy(true);
      setError(null);
      try {
        const endpoint =
          current === 'face'
            ? '/api/biometrics/verify'
            : current === 'palm'
              ? '/api/biometrics/verify/palm'
              : '/api/biometrics/verify/gesture';
        const res = await apiPost<VerifyFaceResponse>(endpoint, body);
        if (!res.ok) {
          setError(res.message);
          return;
        }
        if (!res.data.matched) {
          setError(
            current === 'face'
              ? 'Face did not match your enrolled template. Try again; your balance stays hidden.'
              : current === 'palm'
                ? 'Palm did not match your enrolled template. Show a clearly open palm and try again.'
                : gestureType === 'thumbs_up'
                  ? 'Gesture did not match. Show the thumbs-up gesture you enrolled and try again.'
                  : 'Gesture did not match. Show a clear open palm and try again.'
          );
          return;
        }
        const upcoming = nextStep(current);
        if (upcoming) {
          setStep(upcoming);
          setError(null);
          return;
        }
        // All three real server checks passed: reveal via shared privacy state.
        setMode('choose');
        setStep('face');
        setError(null);
        onReveal('biometric');
        onClose();
      } catch {
        setError('Could not reach the verification server. Your balance stays hidden. Please try again.');
      } finally {
        setBusy(false);
      }
    },
    [busy, gestureType, onClose, onReveal]
  );

  const handleFaceCapture = useCallback(
    (embedding: number[]) => verifyStep('face', { embedding }),
    [verifyStep]
  );
  const handlePalmCapture = useCallback(
    (landmarks: number[]) => verifyStep('palm', { landmarks }),
    [verifyStep]
  );
  const handleGestureCapture = useCallback(
    (landmarks: number[]) => verifyStep('gesture', { landmarks }),
    [verifyStep]
  );

  const currentStepIndex = STEPS.findIndex((item) => item.id === step);

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center sm:items-center"
          role="dialog"
          aria-modal="true"
          aria-label="Check balance"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={handleClose}
            className="fixed inset-0 bg-black/60 backdrop-blur-sm"
          />

          <motion.div
            initial={{ y: 40, opacity: 0, scale: 0.96 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 40, opacity: 0, scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 400, damping: 30 }}
            className="relative z-10 max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-t-3xl border border-line bg-surface p-6 shadow-2xl sm:rounded-3xl"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-soft-blue text-brand-strong">
                  <Lock className="h-4 w-4" />
                </span>
                <div>
                  <h3 className="text-base font-bold text-ink">Check balance</h3>
                  <p className="text-xs text-muted">Auto-hides after 10 seconds</p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleClose}
                aria-label="Close"
                className="rounded-xl border border-line p-2 text-muted transition hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {error && (
              <div className="mt-4">
                <Alert tone="error">
                  <p>{error}</p>
                  <p className="mt-1 text-xs opacity-80">
                    Your balance remains hidden until every biometric step succeeds.
                  </p>
                </Alert>
              </div>
            )}

            {mode === 'choose' ? (
              <div className="mt-5 space-y-2.5">
                <button
                  type="button"
                  disabled={!biometricReady}
                  onClick={() => {
                    setError(null);
                    setStep('face');
                    setMode('scan');
                  }}
                  className="brand-gradient flex w-full items-center justify-between gap-3 rounded-2xl px-4 py-4 text-left text-white shadow-lg shadow-brand/25 transition hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <span className="flex items-center gap-3">
                    <ScanFace className="h-5 w-5 shrink-0" />
                    <span>
                      <span className="block text-sm font-bold">Verify with Biometrics</span>
                      <span className="block text-[11px] text-blue-100/90">
                        {biometricReady
                          ? 'Face → Palm → Gesture · real server checks'
                          : 'Enroll face, palm, and gesture first'}
                      </span>
                    </span>
                  </span>
                  <span className="rounded-full bg-white/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider">
                    Secure
                  </span>
                </button>

                {!biometricReady && (
                  <p className="px-1 text-[11px] leading-5 text-muted">
                    Complete biometric setup from the Biometrics quick action or Profile to use three-factor
                    verification for balance reveal.
                  </p>
                )}

                <button
                  type="button"
                  onClick={() => {
                    onReveal('tap');
                    handleClose();
                  }}
                  className="flex w-full items-center justify-between gap-3 rounded-2xl border border-line bg-canvas px-4 py-3.5 text-left transition hover:border-brand/40 hover:bg-surface-elevated"
                >
                  <span className="flex items-center gap-3">
                    <Eye className="h-4 w-4 shrink-0 text-muted" />
                    <span>
                      <span className="block text-sm font-semibold text-ink">Tap to reveal</span>
                      <span className="block text-[11px] text-muted">Quick peek · masks automatically in 10s</span>
                    </span>
                  </span>
                </button>
              </div>
            ) : (
              <div className="mt-5 space-y-4">
                <ol className="grid grid-cols-3 gap-2" aria-label="Biometric verification steps">
                  {STEPS.map((item, index) => {
                    const Icon = item.icon;
                    const isDone = index < currentStepIndex;
                    const isCurrent = item.id === step;
                    return (
                      <li
                        key={item.id}
                        aria-current={isCurrent ? 'step' : undefined}
                        className={`rounded-xl border px-2.5 py-2 ${
                          isDone
                            ? 'border-teal/30 bg-soft-teal text-teal-strong'
                            : isCurrent
                              ? 'border-brand/35 bg-soft-blue text-brand-strong'
                              : 'border-line bg-canvas text-muted'
                        }`}
                      >
                        <span className="flex items-center gap-1.5 text-[11px] font-bold">
                          <Icon className="h-3.5 w-3.5" />
                          {index + 1}. {item.label}
                        </span>
                        <span className="mt-0.5 block text-[10px] leading-4 opacity-80">
                          {isDone ? 'Verified' : isCurrent ? (busy ? 'Checking…' : 'Current') : 'Pending'}
                        </span>
                      </li>
                    );
                  })}
                </ol>

                <div className="rounded-2xl border border-line bg-canvas/60 p-3">
                  <p className="mb-3 text-xs leading-5 text-muted">
                    {step === 'face'
                      ? 'Step 1 of 3 — center your face and complete the face scan. Camera frames stay in your browser; only the numeric embedding is sent for server comparison.'
                      : step === 'palm'
                        ? 'Step 2 of 3 — show a clearly open palm with all fingers extended and hold steady. The server compares palm geometry with your enrolled template.'
                        : gestureType === 'thumbs_up'
                          ? 'Step 3 of 3 — show the thumbs-up gesture you enrolled and hold steady. The server classifies it as the final check.'
                          : 'Step 3 of 3 — show your enrolled open-palm gesture and hold steady. The server classifies it as the final check.'}
                  </p>

                  {step === 'face' && (
                    <FaceScanner
                      samples={1}
                      disabled={busy}
                      buttonLabel={busy ? 'Checking face…' : 'Scan face to continue'}
                      onCapture={handleFaceCapture}
                    />
                  )}
                  {step === 'palm' && (
                    <PalmVerificationScanner
                      disabled={busy}
                      buttonLabel={busy ? 'Checking palm…' : 'Start palm verification camera'}
                      onCapture={handlePalmCapture}
                    />
                  )}
                  {step === 'gesture' && (
                    <HandGestureScanner disabled={busy} onCapture={handleGestureCapture} />
                  )}
                </div>

                <div className="flex flex-wrap gap-2">
                  {error && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setError(null)}
                      className={secondaryButtonClass}
                    >
                      <RotateCcw className="h-4 w-4" /> Try again
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setMode('choose');
                      setStep('face');
                      setError(null);
                    }}
                    className={secondaryButtonClass}
                  >
                    Back
                  </button>
                  <button type="button" onClick={handleClose} className={dangerButtonClass}>
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
