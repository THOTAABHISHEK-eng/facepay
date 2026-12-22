'use client';

import { useState } from 'react';
import AppShell from '@/components/AppShell';
import { useMe } from '@/lib/use-me';
import { formatFpc } from '@/lib/fpc';
import MerchantOverviewTab from '@/components/merchant/MerchantOverviewTab';
import MerchantRequestsTab from '@/components/merchant/MerchantRequestsTab';
import MerchantCustomersTab from '@/components/merchant/MerchantCustomersTab';
import MerchantProfileTab from '@/components/merchant/MerchantProfileTab';
import TransactionList from '@/components/TransactionList';
import {
  ActivityIcon,
  Alert,
  BrandHeader,
  Card,
  ChartIcon,
  LayoutIcon,
  PageIntro,
  QrIcon,
  StoreIcon,
  UserIcon,
  primaryButtonClass,
  secondaryButtonClass,
} from '@/components/ui';

type TabId = 'overview' | 'requests' | 'activity' | 'customers' | 'profile';

const TABS: ReadonlyArray<{ id: TabId; label: string; icon: React.ReactNode }> = [
  { id: 'overview', label: 'Overview', icon: <LayoutIcon className="h-4 w-4" /> },
  { id: 'requests', label: 'Requests', icon: <QrIcon className="h-4 w-4" /> },
  { id: 'activity', label: 'Activity', icon: <ActivityIcon className="h-4 w-4" /> },
  { id: 'customers', label: 'Customers', icon: <UserIcon className="h-4 w-4" /> },
  { id: 'profile', label: 'Business profile', icon: <StoreIcon className="h-4 w-4" /> },
];

export default function MerchantDashboardPage() {
  const { me, loading, error, refresh, signOut } = useMe('merchant');
  const [tab, setTab] = useState<TabId>('overview');
  const [activityVersion, setActivityVersion] = useState(0);

  if (loading) {
    return (
      <>
        <BrandHeader roleLabel="Merchant" />
        <main id="main-content" className="flex flex-1 items-center justify-center px-4 py-16 text-muted">
          <p role="status">Loading your merchant dashboard…</p>
        </main>
      </>
    );
  }

  if (!me) {
    return (
      <>
        <BrandHeader roleLabel="Merchant" />
        <main id="main-content" className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center gap-4 px-4 py-16 sm:px-6">
          {error ? (
            <>
              <Alert tone="error">{error}</Alert>
              <div className="flex flex-wrap gap-3">
                <button type="button" onClick={() => void refresh()} className={primaryButtonClass}>
                  Try again
                </button>
                <button type="button" onClick={() => void signOut()} className={secondaryButtonClass}>
                  Sign out
                </button>
              </div>
            </>
          ) : (
            <Alert tone="info">Redirecting to sign in…</Alert>
          )}
        </main>
      </>
    );
  }

  const { profile, wallet } = me;
  const businessDisplay = profile.business_name || profile.full_name;
  const bumpVersion = () => setActivityVersion((version) => version + 1);

  return (
    <AppShell role="merchant" tabs={TABS} active={tab} onSelect={setTab} onSignOut={signOut} helpHref="/help">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-teal-strong">Merchant workspace</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-ink sm:text-3xl">{businessDisplay}</h1>
          <p className="mt-1 text-sm text-muted">
            {profile.business_category ? `${profile.business_category} · ` : ''}
            {profile.merchant_id ? `${profile.merchant_id} · ` : ''}
            FacePay ID {profile.facepay_id ?? 'unavailable'}
          </p>
        </div>
      </div>

      <div className="mb-5 grid gap-4 sm:grid-cols-2">
        <Card className="border-teal/20 bg-soft-teal p-4 sm:p-5">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-teal-strong">Available balance</p>
          <p className="mt-1.5 text-3xl font-extrabold tracking-tight text-ink tabular-nums">
            {formatFpc(wallet?.balance ?? 0)}
          </p>
          <p className="mt-1 text-xs text-muted">Simulated FPC — no cash value</p>
        </Card>
        <Card className="p-4 sm:p-5">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted">Total received</p>
          <p className="mt-1.5 text-3xl font-extrabold tracking-tight text-ink tabular-nums">
            {formatFpc(wallet?.total_earned ?? 0)}
          </p>
          <p className="mt-1 text-xs leading-5 text-muted">
            Paid requests credit this wallet atomically. There are no payouts, banks, or real-money settlement.
          </p>
        </Card>
      </div>

      {tab === 'overview' && (
        <MerchantOverviewTab
          refreshToken={activityVersion}
          onNavigate={(next) => setTab(next)}
        />
      )}
      {tab === 'requests' && <MerchantRequestsTab onChanged={bumpVersion} />}
      {tab === 'activity' && (
        <div className="space-y-5">
          <PageIntro
            eyebrow="Activity"
            title="Merchant activity"
            description="Payments from customers to this merchant account. Search and filter records, then expand a receipt for details."
          />
          <Card>
            <TransactionList
              refreshToken={activityVersion}
              limit={50}
              emptyMessage="No customer payments yet. Paid requests will appear here."
            />
          </Card>
        </div>
      )}
      {tab === 'customers' && <MerchantCustomersTab refreshToken={activityVersion} />}
      {tab === 'profile' && <MerchantProfileTab profile={profile} refresh={refresh} signOut={signOut} />}
    </AppShell>
  );
}
