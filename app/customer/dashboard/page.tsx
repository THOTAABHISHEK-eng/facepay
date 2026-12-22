'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import AppShell from '@/components/AppShell';
import { useMe } from '@/lib/use-me';
import { STARTING_BALANCE, formatFpc } from '@/lib/fpc';
import type { MeResponse, Wallet } from '@/lib/types';
import PayTab from '@/components/customer/PayTab';
import ReceiveTab from '@/components/customer/ReceiveTab';
import ProfileTab from '@/components/customer/ProfileTab';
import InsightsTab from '@/components/customer/InsightsTab';
import AlertsTab from '@/components/customer/AlertsTab';
import SecurityTab from '@/components/customer/SecurityTab';
import HelpTab from '@/components/customer/HelpTab';
import TransactionList from '@/components/TransactionList';
import CopyButton from '@/components/CopyButton';
import {
  ActivityIcon,
  Alert,
  ArrowRightIcon,
  BellIcon,
  BrandHeader,
  Card,
  ChartIcon,
  FaceMarkIcon,
  HelpIcon,
  HomeIcon,
  LockIcon,
  PageIntro,
  QrIcon,
  SectionTitle,
  SendIcon,
  SimulationBadge,
  StatCard,
  UserIcon,
  WalletIcon,
  formatDateTime,
  primaryButtonClass,
  secondaryButtonClass,
} from '@/components/ui';

type TabId =
  | 'home'
  | 'wallet'
  | 'pay'
  | 'receive'
  | 'activity'
  | 'insights'
  | 'alerts'
  | 'profile'
  | 'security'
  | 'help';

const TABS: ReadonlyArray<{ id: TabId; label: string; icon: React.ReactNode }> = [
  { id: 'home', label: 'Home', icon: <HomeIcon className="h-4 w-4" /> },
  { id: 'wallet', label: 'Wallet', icon: <WalletIcon className="h-4 w-4" /> },
  { id: 'pay', label: 'Pay', icon: <SendIcon className="h-4 w-4" /> },
  { id: 'receive', label: 'Receive', icon: <QrIcon className="h-4 w-4" /> },
  { id: 'activity', label: 'Activity', icon: <ActivityIcon className="h-4 w-4" /> },
  { id: 'insights', label: 'Insights', icon: <ChartIcon className="h-4 w-4" /> },
  { id: 'alerts', label: 'Alerts', icon: <BellIcon className="h-4 w-4" /> },
  { id: 'profile', label: 'Profile', icon: <UserIcon className="h-4 w-4" /> },
  { id: 'security', label: 'Security', icon: <LockIcon className="h-4 w-4" /> },
  { id: 'help', label: 'Help', icon: <HelpIcon className="h-4 w-4" /> },
];

function HomeTab({
  me,
  onNavigate,
  refreshToken,
}: {
  me: MeResponse;
  onNavigate: (tab: TabId) => void;
  refreshToken: number;
}) {
  const { profile, wallet } = me;
  const consentActive = Boolean(profile.biometric_consent_at && !profile.biometric_consent_revoked_at);
  const faceEnrolled = Boolean(profile.face_enrolled);
  const palmEnrolled = Boolean(profile.palm_enrolled);
  const setupComplete = consentActive && faceEnrolled && palmEnrolled;

  return (
    <div className="space-y-6">
      <PageIntro
        eyebrow="Customer home"
        title={`Hi, ${profile.full_name}`}
        description="Your simulated FPC wallet and payment shortcuts. No real money is involved."
      />

      <div className="grid gap-5 md:grid-cols-2">
        <Card className="flex flex-col justify-between gap-4 border-brand/20">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-brand">Demo balance</p>
            <p className="mt-2 text-4xl font-extrabold tracking-tight text-ink tabular-nums">
              {formatFpc(wallet?.balance ?? 0)}
            </p>
            <p className="mt-1 text-xs text-muted">Simulated FPC — no cash value</p>
          </div>
          <div className="flex flex-wrap gap-3">
            <button type="button" onClick={() => onNavigate('pay')} className={primaryButtonClass}>
              <SendIcon className="h-4 w-4" />
              Pay someone
            </button>
            <button type="button" onClick={() => onNavigate('receive')} className={secondaryButtonClass}>
              <QrIcon className="h-4 w-4" />
              Receive / QR
            </button>
          </div>
        </Card>

        <Card className="flex flex-col justify-between gap-4 border-teal/20">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-teal-strong">Your FacePay ID</p>
            <p className="mt-2 break-all font-mono text-2xl font-bold text-ink">
              {profile.facepay_id ?? 'Unavailable'}
            </p>
            <p className="mt-1 text-xs leading-5 text-muted">
              Share this ID so another customer or merchant can look you up and pay you. It is safe to share.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            {profile.facepay_id && <CopyButton value={profile.facepay_id} label="Copy FacePay ID" />}
            <button type="button" onClick={() => onNavigate('activity')} className={secondaryButtonClass}>
              View activity
            </button>
          </div>
        </Card>
      </div>

      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        <button
          type="button"
          onClick={() => onNavigate('pay')}
          className="group rounded-2xl border border-line bg-surface p-5 text-left card-shadow transition hover:border-brand/35 hover:bg-soft-blue/40"
        >
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-soft-blue text-brand-strong">
            <SendIcon className="h-5 w-5" />
          </span>
          <span className="mt-3 flex items-center justify-between gap-2 text-sm font-bold text-ink">
            Send FPC
            <ArrowRightIcon className="h-4 w-4 text-muted transition group-hover:translate-x-0.5 group-hover:text-brand" />
          </span>
          <span className="mt-1 block text-xs leading-5 text-muted">Pay by FacePay ID, scan a QR, or open a merchant request link.</span>
        </button>
        <button
          type="button"
          onClick={() => onNavigate('receive')}
          className="group rounded-2xl border border-line bg-surface p-5 text-left card-shadow transition hover:border-teal/35 hover:bg-soft-teal/50"
        >
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-soft-teal text-teal-strong">
            <QrIcon className="h-5 w-5" />
          </span>
          <span className="mt-3 flex items-center justify-between gap-2 text-sm font-bold text-ink">
            Receive / QR
            <ArrowRightIcon className="h-4 w-4 text-muted transition group-hover:translate-x-0.5 group-hover:text-teal" />
          </span>
          <span className="mt-1 block text-xs leading-5 text-muted">Share your ID, link, or downloadable QR code.</span>
        </button>
        <button
          type="button"
          onClick={() => onNavigate('insights')}
          className="group rounded-2xl border border-line bg-surface p-5 text-left card-shadow transition hover:border-indigo/35 hover:bg-indigo-50/60"
        >
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo">
            <ChartIcon className="h-5 w-5" />
          </span>
          <span className="mt-3 flex items-center justify-between gap-2 text-sm font-bold text-ink">
            Spending insights
            <ArrowRightIcon className="h-4 w-4 text-muted transition group-hover:translate-x-0.5 group-hover:text-indigo" />
          </span>
          <span className="mt-1 block text-xs leading-5 text-muted">Private monthly summaries from your own activity.</span>
        </button>
        <button
          type="button"
          onClick={() => onNavigate('alerts')}
          className="group rounded-2xl border border-line bg-surface p-5 text-left card-shadow transition hover:border-brand/35 hover:bg-soft-blue/40"
        >
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-soft-blue text-brand-strong">
            <BellIcon className="h-5 w-5" />
          </span>
          <span className="mt-3 flex items-center justify-between gap-2 text-sm font-bold text-ink">
            Notifications
            <ArrowRightIcon className="h-4 w-4 text-muted transition group-hover:translate-x-0.5 group-hover:text-brand" />
          </span>
          <span className="mt-1 block text-xs leading-5 text-muted">In-app payment and account alerts.</span>
        </button>
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <StatCard
          label="Total received"
          value={formatFpc(wallet?.total_earned ?? 0)}
          hint="Credits recorded in this demo, including the starting balance."
          tone="teal"
        />
        <StatCard
          label="Total sent"
          value={formatFpc(wallet?.total_spent ?? 0)}
          hint="Debits recorded from completed payments."
          tone="brand"
        />
      </div>

      <Card>
        <TransactionList
          refreshToken={refreshToken}
          limit={5}
          compact
          emptyMessage="No payments yet. Your latest simulated FPC activity will appear here."
          onViewAll={() => onNavigate('activity')}
        />
      </Card>

      <Card>
        <SectionTitle title="How a payment works" description="Four steps, one clear record." />
        <ol className="mt-4 grid gap-3 text-sm leading-6 text-muted sm:grid-cols-2">
          <li className="rounded-xl border border-line bg-canvas p-4">
            <span className="block font-semibold text-ink">1. Choose a recipient</span>
            Pick a FacePay ID, or pay a merchant&apos;s request link / QR code.
          </li>
          <li className="rounded-xl border border-line bg-canvas p-4">
            <span className="block font-semibold text-ink">2. Review the intent</span>
            Enter a whole number of FPC and check the recipient, amount, and note. Nothing has moved yet.
          </li>
          <li className="rounded-xl border border-line bg-canvas p-4">
            <span className="block font-semibold text-ink">3. Verify face, palm &amp; gesture</span>
            Match your face, show an open palm, then give a deliberate thumbs-up or open palm. The server checks each
            step in order and records short-lived one-time proofs.
          </li>
          <li className="rounded-xl border border-line bg-canvas p-4">
            <span className="block font-semibold text-ink">4. Confirm once &amp; keep the receipt</span>
            The server consumes all three proofs and moves FPC atomically. If your connection drops, a status check and
            safe retry reuse the same request key.
          </li>
        </ol>
      </Card>

      <Card>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-soft-blue text-brand-strong">
              <FaceMarkIcon className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-base font-bold text-ink">Biometric payment setup</h2>
              <p className="mt-1 max-w-2xl text-sm leading-6 text-muted">
                {!consentActive
                  ? 'Not started. Every payment requires recorded biometric consent plus enrolled face and palm templates.'
                  : setupComplete
                    ? 'Complete. Each payment still verifies your face, then an open palm, then a confirmation gesture before the server processes it once.'
                    : `Incomplete — ${!faceEnrolled ? 'no face template enrolled' : 'no palm template enrolled'}. Payments stay blocked until both templates are enrolled.`}
              </p>
            </div>
          </div>
          <Link href="/enroll-face" className={setupComplete ? secondaryButtonClass : primaryButtonClass}>
            {!consentActive ? 'Start biometric setup' : setupComplete ? 'Replace or self-check templates' : 'Complete setup'}
          </Link>
        </div>
        <p className="mt-3 text-xs leading-5 text-muted">
          Manage or delete templates in Profile. Face and palm captures stay in your browser; only numeric templates are
          sent to the server. Palm verification uses hand-landmark geometry, not palmprint or palm-vein recognition, and
          the blink cue is a visual capture cue only.
        </p>
      </Card>
    </div>
  );
}

function WalletTab({ wallet, onNavigate }: { wallet: Wallet | null; onNavigate: (tab: TabId) => void }) {
  return (
    <div className="space-y-6">
      <PageIntro
        eyebrow="Wallet"
        title="Simulated FPC wallet"
        description="Your balance is held in a demonstration ledger. FPC cannot be bought, sold, withdrawn, or exchanged for anything."
      />

      {!wallet ? (
        <Alert tone="warning">
          Your wallet could not be loaded. Refresh the page or try again shortly. No payment can be made without a
          wallet.
        </Alert>
      ) : (
        <>
          <Card className="border-brand/20">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-brand">Demo balance</p>
            <p className="mt-2 text-4xl font-extrabold tracking-tight text-ink tabular-nums sm:text-5xl">
              {formatFpc(wallet.balance)}
            </p>
            <p className="mt-2 text-xs text-muted">
              Simulated FPC — no cash value · as of {formatDateTime(wallet.updated_at)}
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              <button type="button" onClick={() => onNavigate('pay')} className={primaryButtonClass}>
                <SendIcon className="h-4 w-4" />
                Pay someone
              </button>
              <button type="button" onClick={() => onNavigate('receive')} className={secondaryButtonClass}>
                <QrIcon className="h-4 w-4" />
                Receive / QR
              </button>
              <button type="button" onClick={() => onNavigate('activity')} className={secondaryButtonClass}>
                View activity
              </button>
            </div>
          </Card>

          <div className="grid gap-5 sm:grid-cols-2">
            <StatCard
              label="Total received"
              value={formatFpc(wallet.total_earned)}
              hint="Credits recorded in this demo, including the starting balance."
              tone="teal"
            />
            <StatCard
              label="Total sent"
              value={formatFpc(wallet.total_spent)}
              hint="Debits recorded from completed payments."
              tone="brand"
            />
          </div>

          <Card>
            <h3 className="text-sm font-bold text-ink">About simulated FPC</h3>
            <ul className="mt-2 space-y-1.5 text-sm leading-6 text-muted">
              <li>• New accounts start with {formatFpc(STARTING_BALANCE)} of simulated FPC.</li>
              <li>• There are no deposits, top-ups, cash-outs, bank links, cards, or UPI connections.</li>
              <li>• Every payment writes one debit and one credit entry together, or nothing at all.</li>
              <li>• Wallet opened {formatDateTime(wallet.created_at)}.</li>
            </ul>
          </Card>
        </>
      )}
    </div>
  );
}

export default function CustomerDashboardPage() {
  const { me, loading, error, refresh, signOut } = useMe('customer');
  const [tab, setTab] = useState<TabId>('home');
  const [activityVersion, setActivityVersion] = useState(0);
  const [initialRecipientId, setInitialRecipientId] = useState('');

  // Allow deep links such as /customer/dashboard?tab=activity or ?to=FP-… after
  // a payment, notification, or receive-link redirect.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const requested = params.get('tab');
    if (requested && TABS.some((item) => item.id === requested)) {
      setTab(requested as TabId);
    }
    const to = params.get('to');
    if (to) {
      setInitialRecipientId(to);
      setTab('pay');
    }
  }, []);

  const handleSettled = useCallback(() => {
    void refresh();
    setActivityVersion((version) => version + 1);
  }, [refresh]);

  if (loading) {
    return (
      <>
        <BrandHeader roleLabel="Customer" />
        <main id="main-content" className="flex flex-1 items-center justify-center px-4 py-16 text-muted">
          <p role="status">Loading your dashboard…</p>
        </main>
      </>
    );
  }

  if (!me) {
    return (
      <>
        <BrandHeader roleLabel="Customer" />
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

  return (
    <AppShell
      role="customer"
      tabs={TABS}
      active={tab}
      onSelect={setTab}
      onSignOut={signOut}
      helpHref="/help"
    >
      {tab === 'home' && <HomeTab me={me} onNavigate={setTab} refreshToken={activityVersion} />}
      {tab === 'wallet' && <WalletTab wallet={me.wallet} onNavigate={setTab} />}
      {/* Pay tab stays mounted so an in-progress review is not lost when switching tabs.
          The active flag unmounts camera scanners so no camera remains on in the background. */}
      <div className={tab === 'pay' ? '' : 'hidden'}>
        <PayTab
          active={tab === 'pay'}
          profile={me.profile}
          wallet={me.wallet}
          onSettled={handleSettled}
          onViewActivity={() => setTab('activity')}
          initialRecipientId={initialRecipientId}
        />
      </div>
      {tab === 'receive' && <ReceiveTab profile={me.profile} />}
      {tab === 'activity' && (
        <div className="space-y-5">
          <PageIntro
            eyebrow="Activity"
            title="Transaction history"
            description="Completed and pending payments where you are the payer or recipient. Search and filter your records, then expand a receipt for details."
          />
          <Card>
            <TransactionList refreshToken={activityVersion} limit={50} />
          </Card>
        </div>
      )}
      {tab === 'insights' && <InsightsTab refreshToken={activityVersion} />}
      {tab === 'alerts' && <AlertsTab profile={me.profile} refreshToken={activityVersion} />}
      {tab === 'profile' && <ProfileTab profile={me.profile} refresh={refresh} signOut={signOut} />}
      {tab === 'security' && (
        <SecurityTab
          me={me}
          onNavigate={(next) => setTab(next)}
          signOut={signOut}
        />
      )}
      {tab === 'help' && <HelpTab me={me} onNavigate={(next) => setTab(next)} />}
    </AppShell>
  );
}
