'use client';

import { usePathname } from 'next/navigation';
import Link from 'next/link';
import { FacePayLogo } from '@/components/ui';

const APP_PREFIXES = ['/customer/dashboard', '/merchant/dashboard', '/admin/dashboard', '/enroll-face', '/pay'];

/** Hides the marketing footer inside authenticated payment app workspaces. */
export function ConditionalFooter() {
  const pathname = usePathname() || '';
  const inApp = APP_PREFIXES.some((prefix) => pathname.startsWith(prefix));
  if (inApp) return null;

  return (
    <footer className="mt-auto border-t border-line bg-surface/80 backdrop-blur">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-4 py-6 text-xs leading-5 text-muted sm:flex-row sm:items-start sm:justify-between sm:px-6">
        <div className="max-w-2xl">
          <p className="font-semibold text-warning">Simulated FPC — no cash value.</p>
          <p className="mt-1">
            FacePay is a demonstration prototype. No real money, banks, cards, UPI, or withdrawals are connected.
            Payments require mandatory gesture, face, and palm verification enforced server-side.
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-2">
          <Link href="/help" className="font-semibold text-ink hover:text-brand hover:underline">
            Help &amp; support
          </Link>
          <Link href="/forgot-password" className="hover:text-ink hover:underline">
            Account recovery
          </Link>
          <FacePayLogo />
        </div>
      </div>
    </footer>
  );
}
