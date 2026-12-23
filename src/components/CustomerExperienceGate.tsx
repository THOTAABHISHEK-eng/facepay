'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { useMe } from '@/lib/use-me';
import { Alert, primaryButtonClass } from '@/components/ui';
import {
  buildCustomerExperienceUrl,
  useCustomerExperienceOverride,
  useCustomerSensitiveFlowActive,
  useCustomerViewportExperience,
  type CustomerExperience,
} from '@/lib/customer-experience';

function WorkspaceStatus({ message }: { message: string }) {
  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="fixed inset-0 z-50 flex items-center justify-center bg-canvas px-4 text-sm font-medium text-muted"
      aria-busy="true"
    >
      <p role="status" aria-live="polite">
        {message}
      </p>
    </main>
  );
}

function RedirectError({ message, onRetry }: { message: string; onRetry: () => Promise<unknown> }) {
  const [retrying, setRetrying] = useState(false);
  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="fixed inset-0 z-50 flex items-center justify-center bg-canvas px-4"
    >
      <div className="w-full max-w-md space-y-4">
        <Alert tone="error">{message}</Alert>
        <button
          type="button"
          disabled={retrying}
          onClick={() => {
            setRetrying(true);
            void onRetry().finally(() => setRetrying(false));
          }}
          className={primaryButtonClass}
        >
          {retrying ? 'Retrying…' : 'Try again'}
        </button>
      </div>
    </main>
  );
}

/**
 * Redirects a confirmed customer to the experience matching the current
 * viewport. `useMe('customer')` handles signed-out and wrong-role redirects
 * first, so merchant and admin accounts are never sent between customer routes.
 */
function ExperienceRedirector({ targetExperience }: { targetExperience: CustomerExperience }) {
  const router = useRouter();
  const { me, error, refresh } = useMe('customer');
  const redirectedRef = useRef(false);

  useEffect(() => {
    if (!me || me.profile.role !== 'customer' || redirectedRef.current) return;
    redirectedRef.current = true;
    try {
      window.dispatchEvent(new Event('facepay:privacy-hide'));
    } catch {
      // Ignore environments without window events.
    }
    const destination = buildCustomerExperienceUrl(
      targetExperience,
      window.location.search,
      window.location.hash
    );
    router.replace(destination);
  }, [me, router, targetExperience]);

  if (!me && error) {
    return <RedirectError message={error} onRetry={refresh} />;
  }

  return (
    <WorkspaceStatus
      message={me ? 'Opening your customer workspace…' : 'Checking your session…'}
    />
  );
}

/**
 * Client-side experience boundary for the two customer routes.
 *
 * - Before the viewport is measured (SSR/first hydration) it renders a neutral
 *   status surface, so neither dashboard is briefly shown at the wrong width.
 * - When the selected experience matches this route, the existing page mounts
 *   unchanged and keeps its own auth/loading/error behavior.
 * - On a mismatch, a customer is redirected with query parameters preserved;
 *   signed-out or non-customer accounts are handled by the existing useMe flow.
 * - A session override set from the desktop workspace's "Mobile view" button
 *   wins over the viewport until the customer switches back to desktop.
 * - If the viewport changes during an active payment, biometric verification,
 *   or payment confirmation, the mounted workspace stays intact until the
 *   sensitive flow releases, then the switch completes.
 */
export default function CustomerExperienceGate({
  experience,
  children,
}: {
  experience: CustomerExperience;
  children: ReactNode;
}) {
  const viewportExperience = useCustomerViewportExperience();
  const overrideExperience = useCustomerExperienceOverride();
  const sensitiveActive = useCustomerSensitiveFlowActive();
  const wasShowingExperienceRef = useRef(false);

  const targetExperience = overrideExperience ?? viewportExperience;
  const matchesExperience = targetExperience !== null && targetExperience === experience;
  const deferSwitch =
    viewportExperience !== null &&
    targetExperience !== null &&
    !matchesExperience &&
    sensitiveActive &&
    wasShowingExperienceRef.current;
  const showChildren = matchesExperience || deferSwitch;

  useEffect(() => {
    if (matchesExperience) {
      wasShowingExperienceRef.current = true;
    } else if (!deferSwitch) {
      wasShowingExperienceRef.current = false;
    }
  }, [matchesExperience, deferSwitch]);

  if (viewportExperience === null) {
    return <WorkspaceStatus message="Loading your workspace…" />;
  }

  if (showChildren) {
    return <>{children}</>;
  }

  return <ExperienceRedirector targetExperience={targetExperience ?? viewportExperience} />;
}
