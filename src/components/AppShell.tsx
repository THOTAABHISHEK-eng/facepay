'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import { BrandHeader, HelpIcon, SimulationBadge, secondaryButtonClass } from '@/components/ui';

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
}: {
  role: ShellRole;
  tabs: ReadonlyArray<ShellNavItem<T>>;
  active: T;
  onSelect: (tab: T) => void;
  onSignOut: () => void | Promise<void>;
  children: ReactNode;
  helpHref?: string;
}) {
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
                <p className="mt-1.5 text-[11px] leading-5 text-muted">
                  Simulated FPC has no cash value. Every payment requires face, palm, and gesture verification in order;
                  nothing moves until all three checks pass and you confirm.
                </p>
                <Link href={helpHref} className="mt-2 inline-block text-xs font-semibold text-brand hover:underline">
                  Help &amp; support
                </Link>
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
