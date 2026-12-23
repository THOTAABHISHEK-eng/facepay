'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import { motion } from 'framer-motion';
import { Monitor } from 'lucide-react';
import { BellIcon, BrandHeader, FacePayLogo, HelpIcon, SimulationBadge, secondaryButtonClass } from '@/components/ui';
import { ThemeToggle } from '@/components/ThemeToggle';

export type ShellRole = 'customer' | 'merchant' | 'admin';

export type ShellNavItem<T extends string = string> = {
  id: T;
  label: string;
  icon?: ReactNode;
  badge?: number | null;
};

const ROLE_META: Record<
  ShellRole,
  { label: string; accentText: string; accentBg: string; accentBorder: string; activeItem: string; note: string }
> = {
  customer: {
    label: 'Customer',
    accentText: 'text-brand-strong',
    accentBg: 'bg-soft-blue',
    accentBorder: 'border-brand/20',
    activeItem: 'bg-soft-blue text-brand-strong border-brand/20',
    note: 'Simulated FPC wallet for everyday demo payments.',
  },
  merchant: {
    label: 'Merchant',
    accentText: 'text-teal-strong',
    accentBg: 'bg-soft-teal',
    accentBorder: 'border-teal/20',
    activeItem: 'bg-soft-teal text-teal-strong border-teal/20',
    note: 'Collect simulated FPC with expiring request links and QR codes.',
  },
  admin: {
    label: 'Admin',
    accentText: 'text-indigo',
    accentBg: 'bg-indigo-50',
    accentBorder: 'border-indigo/20',
    activeItem: 'bg-indigo-50 text-indigo border-indigo/20',
    note: 'Read-only, least-data operations console.',
  },
};

export default function AppShell<T extends string>({
  role,
  tabs,
  active,
  onSelect,
  onSignOut,
  children,
  helpHref = '/help',
  customerHeader,
}: {
  role: ShellRole;
  tabs: ReadonlyArray<ShellNavItem<T>>;
  active: T;
  onSelect: (tab: T) => void;
  onSignOut: () => void | Promise<void>;
  children: ReactNode;
  helpHref?: string;
  /** Customer app top-bar identity and quick navigation. */
  customerHeader?: {
    name: string;
    initials: string;
    greeting: string;
    unreadAlerts?: number;
    onOpenAlerts?: () => void;
    onOpenProfile?: () => void;
    /** Present when a laptop/desktop customer explicitly chose the mobile view. */
    onSwitchToDesktop?: () => void;
  };
}) {
  // CUSTOMER: True mobile-first Payment App shell (centered column + floating glass bottom dock)
  if (role === 'customer') {
    return (
      <div className="relative flex min-h-screen flex-col bg-canvas">
        {/* Subtle ambient top halo */}
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-x-0 top-0 h-72 bg-gradient-to-b from-blue-500/10 via-indigo-500/5 to-transparent"
        />

        {/* Minimal App Top Bar */}
        <header className="sticky top-0 z-30 border-b border-line/60 bg-canvas/80 backdrop-blur-xl">
          <div className="mx-auto flex w-full max-w-2xl items-center justify-between gap-3 px-4 py-2.5">
            <FacePayLogo href="/customer/dashboard" />
            <div className="flex items-center gap-1.5 sm:gap-2">
              {customerHeader?.onSwitchToDesktop && (
                <button
                  type="button"
                  onClick={customerHeader.onSwitchToDesktop}
                  aria-label="Switch to desktop view"
                  title="Switch to desktop view"
                  className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-line bg-surface px-3 text-xs font-semibold text-muted transition hover:border-brand/40 hover:text-ink"
                >
                  <Monitor className="h-4 w-4" aria-hidden="true" />
                  <span>Desktop view</span>
                </button>
              )}
              {customerHeader && (
                <div className="mr-1 hidden text-right sm:block">
                  <p className="text-[10px] font-medium leading-tight text-muted">{customerHeader.greeting}</p>
                  <p className="max-w-[140px] truncate text-xs font-bold leading-tight text-ink">
                    {customerHeader.name}
                  </p>
                </div>
              )}
              {customerHeader?.onOpenAlerts && (
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.92 }}
                  onClick={customerHeader.onOpenAlerts}
                  aria-label={
                    customerHeader.unreadAlerts && customerHeader.unreadAlerts > 0
                      ? `Alerts, ${customerHeader.unreadAlerts} unread`
                      : 'Alerts'
                  }
                  title="Alerts"
                  className="relative inline-flex h-10 w-10 items-center justify-center rounded-xl border border-line bg-surface text-muted transition hover:border-brand/40 hover:text-ink"
                >
                  <BellIcon className="h-4 w-4" />
                  {(customerHeader.unreadAlerts ?? 0) > 0 && (
                    <span
                      aria-hidden="true"
                      className="absolute right-2 top-2 flex h-2 w-2"
                    >
                      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-brand opacity-60" />
                      <span className="relative inline-flex h-2 w-2 rounded-full bg-brand" />
                    </span>
                  )}
                </motion.button>
              )}
              <ThemeToggle />
              {customerHeader?.onOpenProfile && (
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.92 }}
                  onClick={customerHeader.onOpenProfile}
                  aria-label={`Open profile for ${customerHeader.name}`}
                  title={customerHeader.name}
                  className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-brand/25 bg-soft-blue text-xs font-extrabold text-brand-strong transition hover:border-brand/45"
                >
                  {customerHeader.initials || 'FP'}
                </motion.button>
              )}
            </div>
          </div>
        </header>

        {/* Focused App Content Column */}
        <main
          id="main-content"
          className="relative mx-auto w-full max-w-2xl flex-1 px-4 pb-28 pt-5 sm:px-5"
        >
          {children}
        </main>

        {/* Floating Glass Bottom Navigation Dock */}
        <nav
          aria-label="Customer app navigation"
          className="fixed inset-x-0 bottom-3 z-40 mx-auto w-[min(96vw,540px)] px-2"
        >
          <div className="flex items-center justify-around rounded-3xl border border-line bg-surface/90 p-1.5 shadow-2xl backdrop-blur-xl">
            {tabs.map((item) => {
              const isActive = active === item.id;
              const isPay = (item.id as string) === 'pay';
              if (isPay) {
                return (
                  <motion.button
                    key={item.id}
                    type="button"
                    whileTap={{ scale: 0.92 }}
                    onClick={() => onSelect(item.id)}
                    aria-current={isActive ? 'page' : undefined}
                    className={`brand-gradient -mt-5 flex h-14 w-14 flex-col items-center justify-center rounded-2xl text-white shadow-xl shadow-brand/35 ring-4 transition hover:scale-105 ${
                      isActive ? 'ring-brand/35' : 'ring-canvas'
                    }`}
                  >
                    {item.icon}
                    <span className="mt-0.5 text-[10px] font-bold leading-none">Pay</span>
                  </motion.button>
                );
              }
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelect(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`relative flex min-w-[58px] flex-col items-center gap-0.5 rounded-2xl px-2.5 py-2 text-[10px] font-semibold transition ${
                    isActive ? 'text-brand-strong' : 'text-muted hover:text-ink'
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="customer-dock-active"
                      transition={{ type: 'spring', stiffness: 460, damping: 32 }}
                      className="absolute inset-0 -z-10 rounded-2xl bg-soft-blue"
                    />
                  )}
                  <span aria-hidden="true">{item.icon}</span>
                  <span className="truncate leading-none">
                    {item.label === 'Profile & Security' ? 'Profile' : item.label}
                  </span>
                </button>
              );
            })}
          </div>
        </nav>
      </div>
    );
  }

  // MERCHANT & ADMIN: spacious operational workspace
  const meta = ROLE_META[role];

  const navButtons = (mobile: boolean) => (
    <nav
      aria-label={`${meta.label} dashboard sections`}
      className={
        mobile
          ? 'thin-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 pb-1'
          : 'flex flex-col gap-1'
      }
    >
      {tabs.map((item) => {
        const isActive = active === item.id;
        return (
          <button
            key={item.id}
            type="button"
            aria-current={isActive ? 'page' : undefined}
            onClick={() => onSelect(item.id)}
            className={
              mobile
                ? `inline-flex shrink-0 items-center gap-2 rounded-xl border px-3.5 py-2 text-sm font-semibold transition ${
                    isActive
                      ? `${meta.activeItem}`
                      : 'border-line bg-surface text-muted hover:border-line hover:text-ink'
                  }`
                : `flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left text-sm font-semibold transition ${
                    isActive
                      ? meta.activeItem
                      : 'border-transparent text-muted hover:bg-canvas hover:text-ink'
                  }`
            }
          >
            <span className="flex items-center gap-2.5">
              {item.icon && <span aria-hidden="true" className="shrink-0 opacity-90">{item.icon}</span>}
              {item.label}
            </span>
            {typeof item.badge === 'number' && item.badge > 0 && (
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                  isActive ? 'bg-white/70 text-ink' : 'bg-canvas text-muted'
                }`}
              >
                {item.badge}
              </span>
            )}
          </button>
        );
      })}
    </nav>
  );

  return (
    <>
      <BrandHeader
        roleLabel={meta.label}
        right={
          <>
            <span className="hidden sm:inline-flex">
              <SimulationBadge />
            </span>
            <Link href={helpHref} className={secondaryButtonClass}>
              <HelpIcon className="h-4 w-4" />
              <span className="hidden sm:inline">Help</span>
            </Link>
            <button type="button" onClick={() => void onSignOut()} className={secondaryButtonClass}>
              Sign out
            </button>
          </>
        }
      />

      <div className="mx-auto w-full max-w-7xl flex-1 px-4 py-5 sm:px-6 sm:py-7">
        <div className="grid gap-6 lg:grid-cols-[232px_minmax(0,1fr)]">
          <aside className="hidden lg:block">
            <div className="sticky top-24 space-y-4">
              <div className={`rounded-2xl border bg-surface p-3 card-shadow ${meta.accentBorder}`}>
                <p className={`px-2 pb-2 text-[11px] font-bold uppercase tracking-[0.16em] ${meta.accentText}`}>
                  {meta.label} workspace
                </p>
                {navButtons(false)}
              </div>
              <div className={`rounded-2xl border p-4 ${meta.accentBorder} ${meta.accentBg}`}>
                <p className="text-xs font-semibold text-ink">{meta.note}</p>
              </div>
            </div>
          </aside>

          <div className="min-w-0 space-y-5">
            <div className="lg:hidden">
              {navButtons(true)}
              <div className="mt-2 sm:hidden">
                <SimulationBadge />
              </div>
            </div>
            <main id="main-content" className="min-w-0 animate-fade-rise">
              {children}
            </main>
          </div>
        </div>
      </div>
    </>
  );
}
