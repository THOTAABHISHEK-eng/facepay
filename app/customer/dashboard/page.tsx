'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { QrCode, ScanFace, ScanLine, Send, ShieldCheck } from 'lucide-react';
import AppShell from '@/components/AppShell';
import BiometricSetupCard from '@/components/BiometricSetupCard';
import CustomerExperienceGate from '@/components/CustomerExperienceGate';
import { SkeletonDashboard, SlidingTabs, WalletCard3D } from '@/components/AnimatedPrimitives';
import { useToast } from '@/components/AppProviders';
import { getBiometricSetupStatus } from '@/lib/biometrics';
import {
  setCustomerExperienceOverride,
  useCustomerExperienceOverride,
  useCustomerViewportExperience,
} from '@/lib/customer-experience';
import { useMe } from '@/lib/use-me';
import type { MeResponse } from '@/lib/types';
import PayTab from '@/components/customer/PayTab';
import ReceiveTab from '@/components/customer/ReceiveTab';
import RecentContacts from '@/components/customer/RecentContacts';
import ProfileTab from '@/components/customer/ProfileTab';
import InsightsTab from '@/components/customer/InsightsTab';
import AlertsTab from '@/components/customer/AlertsTab';
import SecurityTab from '@/components/customer/SecurityTab';
import HelpTab from '@/components/customer/HelpTab';
import TransactionList from '@/components/TransactionList';
import {
  ActivityIcon,
  Alert,
  BrandHeader,
  Card,
  HomeIcon,
  PageIntro,
  primaryButtonClass,
  secondaryButtonClass,
} from '@/components/ui';

type TabId = 'home' | 'pay' | 'activity' | 'profile' | 'help';
type PaySubView = 'send' | 'receive';
type ActivitySubView = 'history' | 'insights';
type ProfileSubView = 'profile' | 'security' | 'alerts';

const TABS: ReadonlyArray<{ id: TabId; label: string; icon: React.ReactNode }> = [
  { id: 'home', label: 'Home', icon: <HomeIcon className="h-4 w-4" /> },
  { id: 'pay', label: 'Pay', icon: <Send className="h-4 w-4" /> },
  { id: 'activity', label: 'Activity', icon: <ActivityIcon className="h-4 w-4" /> },
  { id: 'profile', label: 'Profile', icon: <ShieldCheck className="h-4 w-4" /> },
];

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean).slice(0, 2);
  if (parts.length === 0) return 'FP';
  return parts.map((part) => part[0]?.toUpperCase() ?? '').join('');
}

function greetingForNow(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

function HomeTab({
  me,
  onNavigate,
  onOpenReceive,
  onOpenScan,
  onPickRecipient,
  refreshToken,
}: {
  me: MeResponse;
  onNavigate: (tab: TabId) => void;
  onOpenReceive: () => void;
  onOpenScan: () => void;
  onPickRecipient: (facepayId: string) => void;
  refreshToken: number;
}) {
  const { profile, wallet } = me;
  const bio = getBiometricSetupStatus(profile);

  const quickActions = [
    { label: 'Scan QR', icon: ScanLine, tone: 'bg-soft-blue text-brand-strong', onClick: onOpenScan },
    { label: 'Send', icon: Send, tone: 'bg-soft-teal text-teal-strong', onClick: () => onNavigate('pay') },
    { label: 'Receive', icon: QrCode, tone: 'bg-indigo-50 text-indigo', onClick: onOpenReceive },
  ];

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: 'easeOut' }}
      className="space-y-5"
    >
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-xs text-muted">Welcome back</p>
          <h1 className="text-xl font-extrabold tracking-tight text-ink sm:text-2xl">{profile.full_name}</h1>
        </div>
        {bio.complete && (
          <Link
            href="/enroll-face"
            className="inline-flex items-center gap-1.5 rounded-full border border-teal/30 bg-soft-teal px-3 py-1.5 text-[11px] font-semibold text-teal-strong transition hover:opacity-90"
          >
            <ShieldCheck className="h-3.5 w-3.5" /> 3/3 Verified
          </Link>
        )}
      </div>

      <WalletCard3D
        name={profile.full_name}
        balance={wallet?.balance ?? 0}
        totalEarned={wallet?.total_earned ?? 0}
        totalSpent={wallet?.total_spent ?? 0}
        facepayId={profile.facepay_id}
        faceEnrolled={Boolean(profile.face_enrolled)}
        palmEnrolled={Boolean(profile.palm_enrolled)}
      />

      {/* PhonePe / GPay Circular Quick Actions */}
      <div className="grid grid-cols-4 gap-2 py-1">
        {quickActions.map((action) => {
          const Icon = action.icon;
          return (
            <motion.button
              key={action.label}
              type="button"
              whileTap={{ scale: 0.92 }}
              onClick={action.onClick}
              className="flex flex-col items-center gap-2 rounded-2xl py-2 transition hover:bg-surface/70"
            >
              <span className={`flex h-12 w-12 items-center justify-center rounded-2xl border border-line ${action.tone}`}>
                <Icon className="h-5 w-5" />
              </span>
              <span className="text-[11px] font-semibold text-ink">{action.label}</span>
            </motion.button>
          );
        })}
        <Link
          href="/enroll-face"
          className="flex flex-col items-center gap-2 rounded-2xl py-2 transition hover:bg-surface/70"
        >
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl border border-line bg-soft-teal text-teal-strong">
            <ScanFace className="h-5 w-5" />
          </span>
          <span className="text-[11px] font-semibold text-ink">Biometrics</span>
        </Link>
      </div>

      {!bio.complete && <BiometricSetupCard profile={profile} />}

      <RecentContacts refreshToken={refreshToken} onPick={onPickRecipient} />

      <Card>
        <TransactionList
          refreshToken={refreshToken}
          limit={5}
          compact
          emptyMessage="No payments yet. Tap Pay below to send FPC."
          onViewAll={() => onNavigate('activity')}
        />
      </Card>
    </motion.div>
  );
}

function CustomerDashboardContent() {
  const { me, loading, error, refresh, signOut } = useMe('customer');
  const { toast } = useToast();
  const viewportExperience = useCustomerViewportExperience();
  const experienceOverride = useCustomerExperienceOverride();
  const showSwitchToDesktop = viewportExperience === 'desktop' && experienceOverride === 'mobile';
  const [tab, setTab] = useState<TabId>('home');
  const [payView, setPayView] = useState<PaySubView>('send');
  const [activityView, setActivityView] = useState<ActivitySubView>('history');
  const [profileView, setProfileView] = useState<ProfileSubView>('profile');
  const [activityVersion, setActivityVersion] = useState(0);
  const [initialRecipientId, setInitialRecipientId] = useState('');
  const [initialRecipientNonce, setInitialRecipientNonce] = useState(0);
  const [scanRequestToken, setScanRequestToken] = useState(0);
  const [unreadAlerts, setUnreadAlerts] = useState(0);
  const previousTabRef = useRef<TabId>('home');

  // Navigating away from a dashboard tab (including leaving Home) always re-masks balances.
  useEffect(() => {
    if (previousTabRef.current === tab) return;
    previousTabRef.current = tab;
    window.dispatchEvent(new Event('facepay:privacy-hide'));
  }, [tab]);

  useEffect(() => {
    const onAlerts = (event: Event) => {
      const detail = (event as CustomEvent<{ count?: number }>).detail;
      setUnreadAlerts(typeof detail?.count === 'number' ? Math.max(0, detail.count) : 0);
    };
    window.addEventListener('facepay:alerts-unread', onAlerts);
    return () => window.removeEventListener('facepay:alerts-unread', onAlerts);
  }, []);

  // Preserve all existing deep links and map legacy 10-tab URLs cleanly.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const requested = params.get('tab');
    if (requested === 'home' || requested === 'wallet') {
      setTab('home');
    } else if (requested === 'pay') {
      setTab('pay');
      setPayView('send');
    } else if (requested === 'receive') {
      setTab('pay');
      setPayView('receive');
    } else if (requested === 'activity') {
      setTab('activity');
      setActivityView('history');
    } else if (requested === 'insights') {
      setTab('activity');
      setActivityView('insights');
    } else if (requested === 'profile') {
      setTab('profile');
      setProfileView('profile');
    } else if (requested === 'security') {
      setTab('profile');
      setProfileView('security');
    } else if (requested === 'alerts') {
      setTab('profile');
      setProfileView('alerts');
    } else if (requested === 'help') {
      setTab('help');
    }

    const to = params.get('to');
    if (to) {
      setInitialRecipientId(to);
      setPayView('send');
      setTab('pay');
    }
  }, []);

  const handleSettled = useCallback(() => {
    void refresh();
    setActivityVersion((version) => version + 1);
    toast('Wallet & activity updated.', 'success');
  }, [refresh, toast]);

  const handlePickRecipient = useCallback((facepayId: string) => {
    setInitialRecipientId(facepayId);
    setInitialRecipientNonce((nonce) => nonce + 1);
    setPayView('send');
    setTab('pay');
  }, []);

  const handleOpenScan = useCallback(() => {
    setPayView('send');
    setTab('pay');
    setScanRequestToken((token) => token + 1);
  }, []);

  const handleLegacyNavigate = useCallback((next: string) => {
    if (next === 'home' || next === 'wallet') setTab('home');
    else if (next === 'pay') { setPayView('send'); setTab('pay'); }
    else if (next === 'receive') { setPayView('receive'); setTab('pay'); }
    else if (next === 'activity') { setActivityView('history'); setTab('activity'); }
    else if (next === 'insights') { setActivityView('insights'); setTab('activity'); }
    else if (next === 'profile') { setProfileView('profile'); setTab('profile'); }
    else if (next === 'security') { setProfileView('security'); setTab('profile'); }
    else if (next === 'alerts') { setProfileView('alerts'); setTab('profile'); }
    else if (next === 'help') setTab('help');
  }, []);

  if (loading) {
    return (
      <>
        <BrandHeader roleLabel="Customer" />
        <SkeletonDashboard />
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
      onSelect={(next) => {
        setTab(next);
        if (next === 'pay' && !initialRecipientId) setPayView('send');
      }}
      onSignOut={signOut}
      helpHref="/help"
      customerHeader={{
        name: me.profile.full_name,
        initials: initialsOf(me.profile.full_name),
        greeting: greetingForNow(),
        unreadAlerts,
        onOpenAlerts: () => {
          setProfileView('alerts');
          setTab('profile');
        },
        onOpenProfile: () => {
          setProfileView('profile');
          setTab('profile');
        },
        onSwitchToDesktop: showSwitchToDesktop
          ? () => setCustomerExperienceOverride(null)
          : undefined,
      }}
    >
      {tab === 'home' && (
        <HomeTab
          me={me}
          onNavigate={setTab}
          onOpenReceive={() => {
            setPayView('receive');
            setTab('pay');
          }}
          onOpenScan={handleOpenScan}
          onPickRecipient={handlePickRecipient}
          refreshToken={activityVersion}
        />
      )}

      {/* Pay tab stays mounted so an in-progress review is not lost when switching tabs.
          The active flag unmounts camera scanners so no camera remains on in the background. */}
      <div className={tab === 'pay' ? 'space-y-5' : 'hidden'}>
        <SlidingTabs
          layoutId="pay-sub-tabs"
          label="Payment mode"
          value={payView}
          onChange={setPayView}
          options={[
            { id: 'send', label: 'Send FPC' },
            { id: 'receive', label: 'Receive / QR' },
          ]}
        />
        <div className={payView === 'send' ? '' : 'hidden'}>
          <PayTab
            active={tab === 'pay' && payView === 'send'}
            profile={me.profile}
            wallet={me.wallet}
            onSettled={handleSettled}
            onViewActivity={() => {
              setActivityView('history');
              setTab('activity');
            }}
            initialRecipientId={initialRecipientId}
            initialRecipientNonce={initialRecipientNonce}
            scanRequestToken={scanRequestToken}
          />
        </div>
        {payView === 'receive' && <ReceiveTab profile={me.profile} />}
      </div>

      {tab === 'activity' && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25 }}
          className="space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <PageIntro
              eyebrow="Activity"
              title="Transaction history"
              description="Search, filter, and inspect receipts for your account."
            />
            <SlidingTabs
              layoutId="activity-sub-tabs"
              label="Activity view"
              value={activityView}
              onChange={setActivityView}
              options={[
                { id: 'history', label: 'Transactions' },
                { id: 'insights', label: 'Insights' },
              ]}
            />
          </div>
          {activityView === 'history' ? (
            <Card>
              <TransactionList refreshToken={activityVersion} limit={50} />
            </Card>
          ) : (
            <InsightsTab refreshToken={activityVersion} />
          )}
        </motion.div>
      )}

      {tab === 'profile' && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25 }}
          className="space-y-5"
        >
          <SlidingTabs
            layoutId="profile-sub-tabs"
            label="Profile and security sections"
            value={profileView}
            onChange={setProfileView}
            options={[
              { id: 'profile', label: 'Profile & Biometrics' },
              { id: 'security', label: 'Security' },
              { id: 'alerts', label: 'Alerts' },
            ]}
          />
          {profileView === 'profile' && (
            <ProfileTab profile={me.profile} refresh={refresh} signOut={signOut} />
          )}
          {profileView === 'security' && (
            <SecurityTab
              me={me}
              onNavigate={(next) => handleLegacyNavigate(next)}
              signOut={signOut}
            />
          )}
          {profileView === 'alerts' && (
            <AlertsTab profile={me.profile} refreshToken={activityVersion} />
          )}
        </motion.div>
      )}

      {tab === 'help' && <HelpTab me={me} onNavigate={(next) => handleLegacyNavigate(next)} />}
    </AppShell>
  );
}

export default function CustomerDashboardPage() {
  return (
    <CustomerExperienceGate experience="mobile">
      <CustomerDashboardContent />
    </CustomerExperienceGate>
  );
}
