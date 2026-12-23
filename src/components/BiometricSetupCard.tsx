'use client';

import Link from 'next/link';
import { formatMissingBiometrics, getBiometricSetupStatus, type BiometricProfileLike } from '@/lib/biometrics';
import { CheckIcon, StatusPill, primaryButtonClass, secondaryButtonClass } from '@/components/ui';

/**
 * Reusable single-source-of-truth status card displaying all three mandatory
 * biometric onboarding requirements (Gesture, Face, Palm) and consent.
 */
export default function BiometricSetupCard({
  profile,
  compact = false,
  actionHref = '/enroll-face',
}: {
  profile: BiometricProfileLike;
  compact?: boolean;
  actionHref?: string;
}) {
  const status = getBiometricSetupStatus(profile);

  const steps: ReadonlyArray<{ id: string; label: string; done: boolean; hint: string }> = [
    { id: 'gesture', label: '1. Gesture', done: status.gestureEnrolled, hint: 'Thumbs-up or open palm' },
    { id: 'face', label: '2. Face', done: status.faceEnrolled, hint: 'Face embedding template' },
    { id: 'palm', label: '3. Palm', done: status.palmEnrolled, hint: 'Open-palm geometry' },
  ];

  return (
    <section
      className={`rounded-2xl border p-4 sm:p-5 ${
        status.complete
          ? 'border-teal/25 bg-soft-teal/40'
          : 'border-warning/25 bg-amber-50/40'
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-bold text-ink">Biometric security</h3>
            <StatusPill tone={status.complete ? 'success' : 'warning'}>
              {status.complete ? 'Ready to pay' : `${status.completedCount} of 3 complete`}
            </StatusPill>
          </div>
          <p className="mt-1 text-xs text-muted">
            {status.complete
              ? 'All mandatory steps are enrolled. Every payment verifies face, palm, and gesture in order.'
              : `${formatMissingBiometrics(status)} Payments stay paused until all three are complete.`}
          </p>
        </div>
        <Link
          href={actionHref}
          className={`${status.complete ? secondaryButtonClass : primaryButtonClass} px-3.5 py-2 text-xs`}
        >
          {status.complete ? 'Manage biometrics' : 'Complete setup'}
        </Link>
      </div>

      {!compact && (
        <ol className="mt-4 grid gap-2 sm:grid-cols-3">
          {steps.map((step) => (
            <li
              key={step.id}
              className={`flex items-center gap-2.5 rounded-xl border px-3 py-2.5 ${
                step.done ? 'border-teal/25 bg-surface' : 'border-line bg-surface/80'
              }`}
            >
              <span
                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                  step.done ? 'bg-teal text-white' : 'bg-canvas text-muted'
                }`}
              >
                {step.done ? <CheckIcon className="h-3.5 w-3.5" /> : '·'}
              </span>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-ink">{step.label}</p>
                <p className="truncate text-[11px] text-muted">{step.done ? 'Verified' : step.hint}</p>
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
