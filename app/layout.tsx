import type { Metadata } from 'next';
import Link from 'next/link';
import { SetupNotice } from '@/components/SetupNotice';
import { FacePayLogo } from '@/components/ui';
import './globals.css';

export const metadata: Metadata = {
  title: 'FacePay — simulated FPC payments',
  description:
    'FacePay is a demonstration payment prototype with simulated FacePay Coins (FPC). Simulated FPC has no cash value; no real money, banks, cards, or UPI are connected.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="flex min-h-screen flex-col bg-canvas text-ink antialiased">
        <a
          href="#main-content"
          className="sr-only rounded-lg bg-brand px-4 py-2 font-semibold text-white focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50"
        >
          Skip to main content
        </a>
        <SetupNotice />
        {children}
        <footer className="mt-auto border-t border-line bg-surface">
          <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-4 py-6 text-xs leading-5 text-muted sm:flex-row sm:items-start sm:justify-between sm:px-6">
            <div className="max-w-2xl">
              <p className="font-semibold text-warning">Simulated FPC — no cash value.</p>
              <p className="mt-1">
                FacePay is a demonstration prototype. No real money, banks, cards, UPI, or withdrawals are connected. Face
                and hand features are optional demos and never authorize a payment.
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
      </body>
    </html>
  );
}
