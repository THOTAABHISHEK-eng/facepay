'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useMe } from '@/lib/use-me';
import { BrandHeader } from '@/components/ui';

/**
 * Receive-link landing page (/pay?to=FP-XXXXXXXX). A signed-in customer is
 * forwarded to their Pay tab with the recipient pre-filled; everyone else is
 * sent through sign-in first by useMe. No payment is created or authorized
 * here — the sender still reviews and confirms.
 */
export default function PayLandingPage() {
  const router = useRouter();
  const { me, loading } = useMe();

  useEffect(() => {
    if (loading || !me) return;
    const role = me.profile.role;
    if (role === 'customer') {
      const to = new URLSearchParams(window.location.search).get('to');
      const suffix = to ? `&to=${encodeURIComponent(to)}` : '';
      router.replace(`/customer/dashboard?tab=pay${suffix}`);
      return;
    }
    if (role === 'merchant') {
      router.replace('/merchant/dashboard');
      return;
    }
    router.replace('/admin/dashboard');
  }, [loading, me, router]);

  return (
    <>
      <BrandHeader />
      <main id="main-content" className="flex flex-1 items-center justify-center px-4 py-16 text-muted">
        <p role="status">Opening your Pay tab…</p>
      </main>
    </>
  );
}
