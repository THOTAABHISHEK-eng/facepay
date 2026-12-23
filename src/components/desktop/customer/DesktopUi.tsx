'use client';

import { useEffect, type ReactNode } from 'react';
import { AlertCircle, CheckCircle2, Info, TriangleAlert } from 'lucide-react';
import type { StatusTone } from '@/lib/payments';
import styles from './DesktopExperience.module.css';

export type DesktopSectionId =
  | 'home'
  | 'send'
  | 'receive'
  | 'activity'
  | 'insights'
  | 'security'
  | 'profile'
  | 'help';

export type DesktopNoticeTone = 'info' | 'success' | 'warning' | 'error';

export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ');
}

export function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean).slice(0, 2);
  if (parts.length === 0) return 'FP';
  return parts.map((part) => part[0]?.toUpperCase() ?? '').join('');
}

export function roleLabel(role: string | null | undefined): string {
  if (role === 'merchant') return 'Merchant';
  if (role === 'customer') return 'Customer';
  if (!role) return 'Counterpart';
  return role;
}

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: string;
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className={styles.pageHeader}>
      <div className={styles.pageHeaderCopy}>
        {eyebrow && <p className={styles.eyebrow}>{eyebrow}</p>}
        <h1 className={styles.pageHeading}>{title}</h1>
        {description && <p className={styles.pageDescription}>{description}</p>}
      </div>
      {actions && <div className={styles.pageActions}>{actions}</div>}
    </div>
  );
}

export function Panel({
  title,
  description,
  action,
  children,
  flush = false,
  className = '',
}: {
  title?: string;
  description?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  flush?: boolean;
  className?: string;
}) {
  const hasHeader = Boolean(title || description || action);
  return (
    <section className={cx(styles.panel, flush && styles.panelFlush, className)}>
      {hasHeader && (
        <div className={cx(styles.panelHeader, !description && styles.panelHeaderTight)}>
          <div>
            {title && <h2 className={styles.panelTitle}>{title}</h2>}
            {description && <p className={styles.panelSubtitle}>{description}</p>}
          </div>
          {action && <div className={styles.panelActions}>{action}</div>}
        </div>
      )}
      {children}
    </section>
  );
}

export function Notice({
  tone = 'info',
  children,
}: {
  tone?: DesktopNoticeTone;
  children: ReactNode;
}) {
  const toneClass =
    tone === 'error'
      ? styles.noticeError
      : tone === 'success'
        ? styles.noticeSuccess
        : tone === 'warning'
          ? styles.noticeWarning
          : styles.noticeInfo;
  const Icon =
    tone === 'error'
      ? AlertCircle
      : tone === 'success'
        ? CheckCircle2
        : tone === 'warning'
          ? TriangleAlert
          : Info;

  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      aria-live={tone === 'error' ? 'assertive' : 'polite'}
      className={cx(styles.notice, toneClass)}
    >
      <Icon size={16} className={styles.noticeIcon} aria-hidden="true" />
      <div>{children}</div>
    </div>
  );
}

export function StatusBadge({
  tone = 'neutral',
  children,
}: {
  tone?: StatusTone;
  children: ReactNode;
}) {
  const toneClass =
    tone === 'success'
      ? styles.statusSuccess
      : tone === 'info'
        ? styles.statusInfo
        : tone === 'warning'
          ? styles.statusWarning
          : tone === 'danger'
            ? styles.statusDanger
            : '';
  return <span className={cx(styles.statusPill, toneClass)}>{children}</span>;
}

export function Empty({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className={styles.emptyState}>
      <p className={styles.emptyTitle}>{title}</p>
      {description && <p className={styles.emptyDescription}>{description}</p>}
      {action && <div className={styles.emptyAction}>{action}</div>}
    </div>
  );
}

/**
 * Keeps keyboard focus inside an open desktop dialog/drawer, closes it on
 * Escape, and restores focus to the previously focused control on close.
 */
export function useDialogFocus(
  open: boolean,
  panelRef: { current: HTMLElement | null },
  onClose: () => void
) {
  useEffect(() => {
    if (!open) return;
    const panel = panelRef.current;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const focusableSelector =
      'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

    const getFocusable = () =>
      panel
        ? Array.from(panel.querySelectorAll<HTMLElement>(focusableSelector)).filter(
            (node) => node.offsetParent !== null
          )
        : [];

    const first = getFocusable()[0];
    (first ?? panel)?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key !== 'Tab' || !panel) return;
      const nodes = getFocusable();
      if (nodes.length === 0) {
        event.preventDefault();
        panel.focus();
        return;
      }
      const firstNode = nodes[0];
      const lastNode = nodes[nodes.length - 1];
      if (event.shiftKey && document.activeElement === firstNode) {
        event.preventDefault();
        lastNode.focus();
      } else if (!event.shiftKey && document.activeElement === lastNode) {
        event.preventDefault();
        firstNode.focus();
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      previous?.focus();
    };
  }, [open, panelRef, onClose]);
}
