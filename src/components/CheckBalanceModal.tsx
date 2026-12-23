'use client';

import { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import dynamic from 'next/dynamic';
import { AnimatePresence, motion } from 'framer-motion';
import { Hand, Lock, RotateCcw, ScanFace, X } from 'lucide-react';
import { apiPost } from '@/lib/client-api';
import {
  useCustomerExperienceOverride,
  useCustomerSensitiveFlow,
  useCustomerViewportExperience,
} from '@/lib/customer-experience';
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

type BalanceMethod = 'face' | 'palm';

/**
 * Payment-app "Check Balance" sheet. Offers exactly two ways to reveal the
 * customer's own simulated balance:
 *   1. Face self-check against the enrolled face template.
 *   2. Palm self-check against the enrolled palm template.
 * Either method alone is sufficient. The balance is revealed only after the
 * selected server check passes, and both paths write to the single shared
 * privacy state, which auto-hides after 10 seconds and on navigation, tab
 * hide, logout, or manual hide. There is no tap/peek bypass.
 */
export function CheckBalanceModal({
  open,
  faceEnrolled,
  palmEnrolled = false,
  onClose,
  onReveal,
}: {
  open: boolean;
  faceEnrolled: boolean;
  palmEnrolled?: boolean;
  onClose: () => void;
  onReveal: (method: BalanceMethod) => void;
}) {
  const [mode, setMode] = useState<'choose' | 'scan'>('choose');
  const [method, setMethod] = useState<BalanceMethod>('face');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mounted, setMounted] = useState(false);

  const viewportExperience = useCustomerViewportExperience();
  const overrideExperience = useCustomerExperienceOverride();
  // Mobile (and desktop's "Mobile view") uses a bottom sheet; the desktop
  // workspace uses a centered dialog. Portal to <body> so the overlay is
  // viewport-relative even when opened from a transformed card.
  const isMobileSheet = (overrideExperience ?? viewportExperience) !== 'desktop';

  const noMethodsReady = !faceEnrolled && !palmEnrolled;

  useEffect(() => {
    setMounted(true);
  }, []);

  // Defer viewport-driven workspace switching while biometric verification is active.
  useCustomerSensitiveFlow(open && mode === 'scan', 'biometric-verification');

  const reset = useCallback(() => {
    setMode('choose');
    setMethod('face');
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

  const verifySelected = useCallback(
    async (selected: BalanceMethod, body: Record<string, unknown>): Promise<void> => {
      if (busy) return;
      setBusy(true);
      setError(null);
      try {
        const endpoint =
          selected === 'face' ? '/api/biometrics/verify' : '/api/biometrics/verify/palm';
        const res = await apiPost<VerifyFaceResponse>(endpoint, body);
        if (!res.ok) {
          setError(res.message);
          return;
        }
        if (!res.data.matched) {
          setError(
            selected === 'face'
              ? 'Face did not match your enrolled template. Try again; your balance stays hidden.'
              : 'Palm did not match your enrolled template. Show a clearly open palm and try again.'
          );
          return;
        }
        // The selected server check passed: either Face OR Palm alone reveals the balance.
        setMode('choose');
        setMethod('face');
        setError(null);
        onReveal(selected);
        onClose();
      } catch {
        setError('Could not reach the verification server. Your balance stays hidden. Please try again.');
      } finally {
        setBusy(false);
      }
    },
    [busy, onClose, onReveal]
  );

  const handleFaceCapture = useCallback(
    (embedding: number[]) => verifySelected('face', { embedding }),
    [verifySelected]
  );
  const handlePalmCapture = useCallback(
    (landmarks: number[]) => verifySelected('palm', { landmarks }),
    [verifySelected]
  );

  if (!mounted) return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <div
          className={`fixed inset-0 z-[80] flex justify-center ${
            isMobileSheet ? 'items-end' : 'items-center px-4 py-6'
          }`}
          role="dialog"
          aria-modal="true"
          aria-label="Check balance"
          data-presentation={isMobileSheet ? 'mobile-sheet' : 'desktop-dialog'}
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={handleClose}
            className="fixed inset-0 bg-black/60 backdrop-blur-sm"
          />

          <motion.div
            initial={isMobileSheet ? { y: 56, opacity: 0 } : { y: 16, opacity: 0, scale: 0.96 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={isMobileSheet ? { y: 56, opacity: 0 } : { y: 16, opacity: 0, scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 400, damping: 30 }}
            className={`relative z-10 max-h-[92dvh] w-full overflow-y-auto border border-line bg-surface p-6 shadow-2xl ${
              isMobileSheet
                ? 'max-w-md rounded-t-3xl pb-[max(1.5rem,env(safe-area-inset-bottom))]'
                : 'max-w-lg rounded-3xl'
            }`}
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
                    Your balance remains hidden until the selected verification succeeds.
                  </p>
                </Alert>
              </div>
            )}

            {mode === 'choose' ? (
              <div className="mt-5 space-y-2.5">
                <p className="px-1 text-xs leading-5 text-muted">
                  Choose one of two ways to verify it is you. Either Face or Palm alone reveals your balance.
                </p>

                <button
                  type="button"
                  disabled={!faceEnrolled}
                  onClick={() => {
                    setError(null);
                    setMethod('face');
                    setMode('scan');
                  }}
                  className="brand-gradient flex w-full items-center justify-between gap-3 rounded-2xl px-4 py-4 text-left text-white shadow-lg shadow-brand/25 transition hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <span className="flex items-center gap-3">
                    <ScanFace className="h-5 w-5 shrink-0" />
                    <span>
                      <span className="block text-sm font-bold">Verify with Face</span>
                      <span className="block text-[11px] text-blue-100/90">
                        {faceEnrolled
                          ? 'Match your enrolled face template'
                          : 'Enroll your face first'}
                      </span>
                    </span>
                  </span>
                  <span className="rounded-full bg-white/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider">
                    Option 1
                  </span>
                </button>

                <button
                  type="button"
                  disabled={!palmEnrolled}
                  onClick={() => {
                    setError(null);
                    setMethod('palm');
                    setMode('scan');
                  }}
                  className="flex w-full items-center justify-between gap-3 rounded-2xl border border-line bg-canvas px-4 py-4 text-left transition hover:border-brand/40 hover:bg-surface-elevated disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <span className="flex items-center gap-3">
                    <Hand className="h-5 w-5 shrink-0 text-muted" />
                    <span>
                      <span className="block text-sm font-semibold text-ink">Verify with Palm</span>
                      <span className="block text-[11px] text-muted">
                        {palmEnrolled
                          ? 'Match your enrolled palm template'
                          : 'Enroll your palm first'}
                      </span>
                    </span>
                  </span>
                  <span className="rounded-full border border-line bg-surface px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-muted">
                    Option 2
                  </span>
                </button>

                {noMethodsReady && (
                  <p className="px-1 text-[11px] leading-5 text-muted">
                    Complete biometric setup from Profile to use Face or Palm verification for balance reveal.
                  </p>
                )}
              </div>
            ) : (
              <div className="mt-5 space-y-4">
                <div className="rounded-2xl border border-line bg-canvas/60 p-3">
                  <div className="mb-2 flex items-center gap-2">
                    {method === 'face' ? (
                      <ScanFace className="h-4 w-4 text-brand-strong" />
                    ) : (
                      <Hand className="h-4 w-4 text-brand-strong" />
                    )}
                    <p className="text-sm font-bold text-ink">
                      {method === 'face' ? 'Face verification' : 'Palm verification'}
                    </p>
                  </div>
                  <p className="mb-3 text-xs leading-5 text-muted">
                    {method === 'face'
                      ? 'Center your face and complete the face scan. Camera frames stay in your browser; only the numeric embedding is sent for server comparison.'
                      : 'Show a clearly open palm with all fingers extended and hold steady. The server compares palm geometry with your enrolled template.'}
                  </p>

                  {method === 'face' && (
                    <FaceScanner
                      samples={1}
                      disabled={busy}
                      buttonLabel={busy ? 'Checking face…' : 'Scan face to reveal balance'}
                      onCapture={handleFaceCapture}
                    />
                  )}
                  {method === 'palm' && (
                    <PalmVerificationScanner
                      disabled={busy}
                      buttonLabel={busy ? 'Checking palm…' : 'Start palm verification camera'}
                      onCapture={handlePalmCapture}
                    />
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
    </AnimatePresence>,
    document.body
  );
}
