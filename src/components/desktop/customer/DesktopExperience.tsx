'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  BarChart3,
  Bell,
  EyeOff,
  HelpCircle,
  Home,
  Lock,
  LogOut,
  Moon,
  QrCode,
  Send,
  ShieldCheck,
  Smartphone,
  Sun,
  UserRound,
} from 'lucide-react';
import { useBalancePrivacy, useTheme } from '@/components/AppProviders';
import { setCustomerExperienceOverride } from '@/lib/customer-experience';
import { useMe } from '@/lib/use-me';
import styles from './DesktopExperience.module.css';
import { cx, type DesktopSectionId } from './DesktopUi';
import DesktopHome from './DesktopHome';
import DesktopSend from './DesktopSend';
import DesktopReceive from './DesktopReceive';
import DesktopActivity from './DesktopActivity';
import DesktopInsights from './DesktopInsights';
import DesktopSecurity from './DesktopSecurity';
import DesktopProfile from './DesktopProfile';
import DesktopHelp from './DesktopHelp';
import DesktopNotifications from './DesktopNotifications';

type NavItem = {
  id: DesktopSectionId;
  label: string;
  icon: typeof Home;
};

const NAV_GROUPS: ReadonlyArray<{ label: string; items: ReadonlyArray<NavItem> }> = [
  {
    label: 'Workspace',
    items: [
      { id: 'home', label: 'Home', icon: Home },
      { id: 'send', label: 'Send FPC', icon: Send },
      { id: 'receive', label: 'Receive', icon: QrCode },
    ],
  },
  {
    label: 'Ledger',
    items: [
      { id: 'activity', label: 'Activity', icon: Activity },
      { id: 'insights', label: 'Insights', icon: BarChart3 },
    ],
  },
  {
    label: 'Account',
    items: [
      { id: 'security', label: 'Security', icon: ShieldCheck },
      { id: 'profile', label: 'Profile', icon: UserRound },
      { id: 'help', label: 'Help', icon: HelpCircle },
    ],
  },
];

const SECTION_LABELS: Record<DesktopSectionId, string> = {
  home: 'Home',
  send: 'Send FPC',
  receive: 'Receive',
  activity: 'Activity',
  insights: 'Insights',
  security: 'Security',
  profile: 'Profile',
  help: 'Help',
};

const SECTION_IDS: ReadonlyArray<DesktopSectionId> = [
  'home',
  'send',
  'receive',
  'activity',
  'insights',
  'security',
  'profile',
  'help',
];

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean).slice(0, 2);
  if (parts.length === 0) return 'FP';
  return parts.map((part) => part[0]?.toUpperCase() ?? '').join('');
}

function dispatchPrivacyHide() {
  try {
    window.dispatchEvent(new Event('facepay:privacy-hide'));
  } catch {
    // Ignore environments without window events.
  }
}

/**
 * Isolated desktop customer workspace. Mounted only by /customer/desktop and
 * styled by its own scoped CSS module; the mobile customer dashboard, shared
 * providers, shared UI, and globals.css are untouched.
 */
export default function DesktopExperience() {
  const { me, loading, error, refresh, signOut } = useMe('customer');
  const { theme, toggleTheme } = useTheme();
  const { revealed, secondsLeft, hide } = useBalancePrivacy();

  const [section, setSection] = useState<DesktopSectionId>('home');
  const [refreshToken, setRefreshToken] = useState(0);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [selectedRecipientId, setSelectedRecipientId] = useState('');
  const [recipientNonce, setRecipientNonce] = useState(0);
  const [retrying, setRetrying] = useState(false);
  const contentRef = useRef<HTMLDivElement | null>(null);

  // Read optional ?section= (or a legacy ?tab=) plus ?to= once on mount.
  // Invalid values fall back to Home; ?to= opens pre-filled Send, mirroring
  // the mobile dashboard's receive-link handling.
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const requested = params.get('section');
      const requestedTab = (params.get('tab') ?? '').trim().toLowerCase();
      const tabToSection: Record<string, DesktopSectionId> = {
        home: 'home',
        wallet: 'home',
        pay: 'send',
        send: 'send',
        receive: 'receive',
        activity: 'activity',
        insights: 'insights',
        profile: 'profile',
        security: 'security',
        alerts: 'profile',
        help: 'help',
      };
      let nextSection: DesktopSectionId | null = null;
      if (requested && (SECTION_IDS as readonly string[]).includes(requested)) {
        nextSection = requested as DesktopSectionId;
      } else if (requestedTab in tabToSection) {
        nextSection = tabToSection[requestedTab];
      }
      const to = params.get('to');
      if (to) {
        setSelectedRecipientId(to);
        setRecipientNonce((value) => value + 1);
        nextSection = 'send';
      }
      if (nextSection) setSection(nextSection);
    } catch {
      // Ignore malformed query strings.
    }
  }, []);

  // The desktop workspace is a fixed full-viewport surface, so prevent the
  // document behind it from scrolling (and hide any body-level scrollbar).
  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  // Leaving a section re-masks balances and stops any section-local camera.
  useEffect(() => {
    setNotificationsOpen(false);
    contentRef.current?.scrollTo({ top: 0 });
  }, [section]);

  const navigate = useCallback((next: DesktopSectionId) => {
    dispatchPrivacyHide();
    setNotificationsOpen(false);
    if (next !== 'send') setSelectedRecipientId('');
    setSection(next);
    contentRef.current?.scrollTo({ top: 0 });
  }, []);

  const pickRecipient = useCallback(
    (facepayId: string) => {
      dispatchPrivacyHide();
      setSelectedRecipientId(facepayId);
      setRecipientNonce((value) => value + 1);
      setNotificationsOpen(false);
      setSection('send');
      contentRef.current?.scrollTo({ top: 0 });
    },
    []
  );

  const handleSettled = useCallback(() => {
    setRefreshToken((value) => value + 1);
    void refresh();
  }, [refresh]);

  // Switch the whole customer app to the mobile experience on this device
  // until the customer chooses to return to the desktop workspace.
  const switchToMobileView = useCallback(() => {
    dispatchPrivacyHide();
    setCustomerExperienceOverride('mobile');
  }, []);

  const handleRetry = useCallback(async () => {
    setRetrying(true);
    await refresh();
    setRetrying(false);
  }, [refresh]);

  const isDark = theme === 'dark';

  if (loading && !me) {
    return (
      <div className={styles.root} data-desktop-customer-workspace="">
        <aside className={styles.sidebar} aria-label="FacePay navigation">
          <div className={styles.brand}>
            <span className={styles.brandMark} aria-hidden="true">
              <ShieldCheck size={19} />
            </span>
            <div className={styles.brandText}>
              <div className={styles.brandName}>FacePay</div>
              <div className={styles.brandSub}>Customer workspace</div>
            </div>
          </div>
          <div className={styles.loadingSidebar} aria-hidden="true">
            <div className={cx(styles.skeletonBlock)} style={{ height: 38 }} />
            <div className={cx(styles.skeletonBlock)} style={{ height: 38 }} />
            <div className={cx(styles.skeletonBlock)} style={{ height: 38 }} />
            <div className={cx(styles.skeletonBlock)} style={{ height: 38 }} />
          </div>
        </aside>
        <main id="main-content" tabIndex={-1} className={styles.main}>
          <div className={styles.topbar}>
            <div className={styles.topbarLeft}>
              <p className={styles.breadcrumb}>Customer workspace</p>
              <p className={styles.pageTitle}>Loading…</p>
            </div>
          </div>
          <div className={styles.content} ref={contentRef}>
            <div className={styles.canvas} aria-busy="true" aria-label="Loading customer workspace">
              <div className={styles.skeletonBlock} style={{ height: 72 }} />
              <div className={styles.skeletonBlock} style={{ height: 230 }} />
              <div className={styles.skeletonBlock} style={{ height: 180 }} />
            </div>
          </div>
        </main>
      </div>
    );
  }

  if (!me) {
    return (
      <div className={styles.root} data-desktop-customer-workspace="">
        <aside className={styles.sidebar} aria-label="FacePay navigation">
          <div className={styles.brand}>
            <span className={styles.brandMark} aria-hidden="true">
              <ShieldCheck size={19} />
            </span>
            <div className={styles.brandText}>
              <div className={styles.brandName}>FacePay</div>
              <div className={styles.brandSub}>Customer workspace</div>
            </div>
          </div>
        </aside>
        <main id="main-content" tabIndex={-1} className={styles.main}>
          <div className={styles.loadingErrorWrap}>
            <section className={styles.loadingErrorPanel} aria-labelledby="desktop-load-error-heading">
              <p className={styles.eyebrow}>FacePay</p>
              <h1 id="desktop-load-error-heading" className={styles.pageHeading} style={{ margin: 0 }}>
                {error ? 'We could not load your workspace' : 'Checking your session…'}
              </h1>
              {error ? (
                <>
                  <p className={styles.pageDescription} style={{ margin: 0 }} role="alert">
                    {error}
                  </p>
                  <div className={styles.buttonRow}>
                    <button
                      type="button"
                      onClick={() => void handleRetry()}
                      disabled={retrying}
                      className={styles.primaryButton}
                    >
                      {retrying ? 'Retrying…' : 'Try again'}
                    </button>
                    <Link href="/customer/dashboard" className={styles.secondaryButton}>
                      Open mobile dashboard
                    </Link>
                  </div>
                </>
              ) : (
                <p className={styles.tiny} role="status">
                  If you are not redirected automatically, sign in again from the login page.
                </p>
              )}
            </section>
          </div>
        </main>
      </div>
    );
  }

  const { profile } = me;
  const sectionLabel = SECTION_LABELS[section];

  return (
    <div className={styles.root} data-desktop-customer-workspace="">
      <aside className={styles.sidebar} aria-label="FacePay navigation">
        <a
          href="/customer/desktop"
          className={styles.brand}
          onClick={(event) => {
            event.preventDefault();
            navigate('home');
          }}
        >
          <span className={styles.brandMark} aria-hidden="true">
            <ShieldCheck size={19} />
          </span>
          <div className={styles.brandText}>
            <div className={styles.brandName}>FacePay</div>
            <div className={styles.brandSub}>Customer workspace</div>
          </div>
        </a>

        <nav className={styles.navScroll} aria-label="Primary">
          {NAV_GROUPS.map((group) => (
            <div key={group.label} className={styles.navGroup}>
              <p className={styles.navGroupLabel}>{group.label}</p>
              <ul className={styles.navList}>
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = section === item.id;
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        aria-current={active ? 'page' : undefined}
                        onClick={() => navigate(item.id)}
                        className={cx(styles.navItem, active && styles.navItemActive)}
                      >
                        <Icon size={16} className={styles.navIcon} aria-hidden="true" />
                        {item.label}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        <div className={styles.sidebarFooter}>
          <div className={styles.privacyMini}>
            <span className={styles.privacyMiniIcon} aria-hidden="true">
              <Lock size={14} />
            </span>
            <div>
              <div className={styles.privacyMiniTitle}>Privacy first</div>
              Balances stay masked by default, auto-hide after 10 seconds, and re-mask when you change sections.
            </div>
          </div>
          <div className={styles.userCard}>
            <span className={styles.avatar} aria-hidden="true">
              {initialsOf(profile.full_name)}
            </span>
            <div className={styles.userMeta}>
              <div className={styles.userName}>{profile.full_name}</div>
              <div className={styles.userId}>{profile.facepay_id ?? 'FacePay ID unavailable'}</div>
            </div>
          </div>
        </div>
      </aside>

      <main id="main-content" tabIndex={-1} className={styles.main}>
        <header className={styles.topbar}>
          <div className={styles.topbarLeft}>
            <p className={styles.breadcrumb}>Customer workspace / {sectionLabel}</p>
            <p className={styles.pageTitle}>{sectionLabel}</p>
          </div>
          <div className={styles.topbarActions}>
            {revealed ? (
              <button
                type="button"
                onClick={hide}
                className={cx(styles.privacyPill, styles.privacyPillRevealed)}
                title="Hide balance now"
              >
                <EyeOff size={14} aria-hidden="true" />
                Balance visible · {secondsLeft}s
              </button>
            ) : (
              <span className={styles.privacyPill} aria-live="polite">
                <Lock size={13} aria-hidden="true" />
                Balance hidden
              </span>
            )}

            <button
              type="button"
              onClick={switchToMobileView}
              className={styles.viewSwitchButton}
              aria-label="Switch to mobile view"
              title="Switch to mobile view"
            >
              <Smartphone size={15} aria-hidden="true" />
              <span className={styles.viewSwitchLabel}>Mobile view</span>
            </button>

            <button
              type="button"
              onClick={() => setNotificationsOpen(true)}
              className={styles.iconButton}
              aria-label={
                unreadCount > 0
                  ? `Open notifications, ${unreadCount} unread`
                  : 'Open notifications'
              }
              aria-haspopup="dialog"
              aria-expanded={notificationsOpen}
              title="Notifications"
            >
              <Bell size={16} aria-hidden="true" />
              {unreadCount > 0 && (
                <span className={styles.badge} aria-hidden="true">
                  {unreadCount > 99 ? '99+' : unreadCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              className={styles.iconButton}
              aria-label={`Switch to ${isDark ? 'light' : 'dark'} theme`}
              title={`Switch to ${isDark ? 'light' : 'dark'} theme`}
            >
              {isDark ? <Sun size={16} aria-hidden="true" /> : <Moon size={16} aria-hidden="true" />}
            </button>

            <button
              type="button"
              onClick={() => navigate('profile')}
              className={styles.profileButton}
              aria-label={`Open profile for ${profile.full_name}`}
              title="Profile"
            >
              <span className={styles.avatar} aria-hidden="true">
                {initialsOf(profile.full_name)}
              </span>
              <span className={styles.profileButtonLabel}>{profile.full_name}</span>
            </button>

            <button
              type="button"
              onClick={() => void signOut()}
              className={cx(styles.iconButton, styles.iconButtonDanger)}
              aria-label="Sign out"
              title="Sign out"
            >
              <LogOut size={16} aria-hidden="true" />
            </button>
          </div>
        </header>

        <nav className={styles.mobileNav} aria-label="Sections">
          {NAV_GROUPS.flatMap((group) => group.items).map((item) => (
            <button
              key={item.id}
              type="button"
              aria-current={section === item.id ? 'page' : undefined}
              onClick={() => navigate(item.id)}
              className={cx(styles.mobileNavItem, section === item.id && styles.mobileNavItemActive)}
            >
              {item.label}
            </button>
          ))}
        </nav>

        <div className={styles.content} ref={contentRef}>
          <div className={styles.canvas}>
            {section === 'home' && (
              <DesktopHome
                me={me}
                refreshToken={refreshToken}
                onNavigate={navigate}
                onPickRecipient={pickRecipient}
              />
            )}

            {section === 'send' && (
              <DesktopSend
                profile={profile}
                wallet={me.wallet}
                active={section === 'send'}
                onSettled={handleSettled}
                onViewActivity={() => navigate('activity')}
                initialRecipientId={selectedRecipientId}
                initialRecipientNonce={recipientNonce}
              />
            )}

            {section === 'receive' && <DesktopReceive profile={profile} />}

            {section === 'activity' && (
              <DesktopActivity refreshToken={refreshToken} onSend={() => navigate('send')} />
            )}

            {section === 'insights' && (
              <DesktopInsights refreshToken={refreshToken} onActivity={() => navigate('activity')} />
            )}

            {section === 'security' && (
              <DesktopSecurity me={me} onNavigate={navigate} signOut={signOut} />
            )}

            {section === 'profile' && (
              <DesktopProfile profile={profile} refresh={refresh} signOut={signOut} />
            )}

            {section === 'help' && (
              <DesktopHelp
                me={me}
                onNavigate={navigate}
                onOpenNotifications={() => setNotificationsOpen(true)}
              />
            )}
          </div>
        </div>
      </main>

      <DesktopNotifications
        profile={profile}
        refreshToken={refreshToken}
        open={notificationsOpen}
        onClose={() => setNotificationsOpen(false)}
        onUnreadChange={setUnreadCount}
      />
    </div>
  );
}
