'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import CopyButton from '@/components/CopyButton';
import type { MeResponse } from '@/lib/types';
import {
  Alert,
  Card,
  EmptyState,
  HelpIcon,
  SearchIcon,
  SectionTitle,
  inputClass,
  secondaryButtonClass,
} from '@/components/ui';

type FaqItem = {
  id: string;
  category: 'Payments' | 'Requests & QR' | 'Biometrics' | 'Account & security';
  question: string;
  answer: string;
};

const FAQ_ITEMS: ReadonlyArray<FaqItem> = [
  {
    id: 'fpc-value',
    category: 'Payments',
    question: 'What is FPC and does it have real value?',
    answer:
      'FPC stands for FacePay Coin, a simulated demonstration currency. It has no cash value and cannot be bought, sold, withdrawn, or exchanged for real money. New accounts start with 1,000 simulated FPC.',
  },
  {
    id: 'payment-review',
    category: 'Payments',
    question: 'When does a payment actually move FPC?',
    answer:
      'Only when you confirm on the review screen. Creating a review does not move anything. The server creates a short-lived intent bound to the recipient, amount, and note, and processes it once when you confirm.',
  },
  {
    id: 'double-charge',
    category: 'Payments',
    question: 'What happens if my connection drops during confirmation?',
    answer:
      'FacePay checks the payment status with the server before suggesting a retry. Retrying reuses the same request key, so the same review cannot pay twice. You can also check the latest status in Activity.',
  },
  {
    id: 'pending-payment',
    category: 'Payments',
    question: 'Why does a payment show as pending or failed?',
    answer:
      'Pending means the server has not confirmed completion yet; check Activity and refresh. Failed, cancelled, or expired records did not move simulated FPC. You can start a new payment if needed.',
  },
  {
    id: 'receive',
    category: 'Payments',
    question: 'How do I receive simulated FPC?',
    answer:
      'Open the Receive tab to copy your FacePay ID or share your receive link / QR code. Receiving does not require biometric setup or a camera. The sender looks you up or scans the code, enters the amount, completes face, palm, and gesture verification on their own account, and confirms.',
  },
  {
    id: 'request-link',
    category: 'Requests & QR',
    question: 'How does a merchant payment request work?',
    answer:
      'A merchant creates a request with a fixed amount and an expiry between 5 and 60 minutes, then shares its link or QR code. A signed-in customer opens the link, reviews the exact amount, and confirms once. Open requests can be cancelled by the merchant.',
  },
  {
    id: 'request-expired',
    category: 'Requests & QR',
    question: 'A request link says expired or already paid. What now?',
    answer:
      'A request can only be paid once and only before it expires or is cancelled. Ask the merchant to create a new request if you still need to pay. Do not reuse an old link.',
  },
  {
    id: 'face-demo',
    category: 'Biometrics',
    question: 'Is biometric setup required to pay?',
    answer:
      'Yes. Before your first payment you must record biometric consent and enroll both a face template and a palm template from Biometric setup. Receiving FPC with your FacePay ID, receive link, or QR code does not require setup. You can delete templates and withdraw consent at any time from Profile, but payments stay blocked until setup is complete again.',
  },
  {
    id: 'face-limits',
    category: 'Biometrics',
    question: 'Does FacePay verify identity or liveness?',
    answer:
      'No. Face setup stores one numeric 128-value embedding, and payment verification compares a new capture with it server-side. The blink cue in the scanner is a visual capture cue only, not certified liveness detection or identity verification. Face matching can fail or be fooled, and this prototype is not a certified identity system.',
  },
  {
    id: 'palm-verification',
    category: 'Biometrics',
    question: 'How does palm verification work?',
    answer:
      'Show a clearly open palm with all fingers extended. The browser sends 21 MediaPipe hand landmarks to the server, which checks open-palm geometry and compares a rotation/scale-normalised 42-value geometry descriptor with your enrolled template. This is hand-landmark geometry — not palmprint or palm-vein recognition. Camera images are not uploaded or stored.',
  },
  {
    id: 'gesture-confirmation',
    category: 'Biometrics',
    question: 'What confirmation gesture is required?',
    answer:
      'Every payment ends with a deliberate thumbs-up or open-palm gesture. The browser sends 21 hand landmarks and the server classifies the gesture as the final one-time proof. Face, then palm, then gesture must all pass in order and be confirmed before the server processes the payment once.',
  },
  {
    id: 'air-writing',
    category: 'Biometrics',
    question: 'What is the air-writing helper?',
    answer:
      'An optional experimental helper that traces digits in the air and uses OCR to suggest an amount. Recognition can misread digits. You must check the digits and press “Use amount” to fill the field, then complete face, palm, and gesture verification on the review screen. Typing the amount manually always works.',
  },
  {
    id: 'password',
    category: 'Account & security',
    question: 'How do I change my password?',
    answer:
      'Use “Account recovery” or the Change password link in Security. FacePay sends a reset link to your email through Supabase. Email delivery depends on the project’s SMTP settings. Open the link in the same browser and choose a new password.',
  },
  {
    id: 'report-payment',
    category: 'Account & security',
    question: 'How do I report a payment issue?',
    answer:
      'Open Activity, find the payment, and expand its receipt. Copy the receipt reference (and transaction ID if shown) and include it with a short description of the issue when contacting the operator. Never share your password or email links.',
  },
];

/**
 * Help & support: searchable FAQ with transaction-reference guidance. This is
 * a static client-side knowledge base; no support tickets or emails are sent
 * by this prototype.
 */
export default function HelpTab({
  me,
  onNavigate,
}: {
  me: MeResponse;
  onNavigate: (tab: 'activity' | 'security' | 'receive' | 'alerts') => void;
}) {
  const [query, setQuery] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);
  const [category, setCategory] = useState<'All' | FaqItem['category']>('All');

  const categories: ReadonlyArray<'All' | FaqItem['category']> = [
    'All',
    'Payments',
    'Requests & QR',
    'Biometrics',
    'Account & security',
  ];

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return FAQ_ITEMS.filter((item) => {
      if (category !== 'All' && item.category !== category) return false;
      if (!needle) return true;
      return `${item.question} ${item.answer} ${item.category}`.toLowerCase().includes(needle);
    });
  }, [category, query]);

  return (
    <div className="space-y-5">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand">Help &amp; support</p>
        <h2 className="mt-1 text-2xl font-bold tracking-tight text-ink">How can we help?</h2>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-muted">
          Answers about simulated FPC payments, merchant requests, mandatory face/palm/gesture verification, and
          account security. This demo does not send support emails or create tickets.
        </p>
      </div>

      <Card className="space-y-4">
        <div className="relative">
          <label htmlFor="help-search" className="sr-only">
            Search help topics
          </label>
          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted">
            <SearchIcon className="h-4 w-4" />
          </span>
          <input
            id="help-search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search help topics, e.g. face, palm, gesture, request, password…"
            autoComplete="off"
            className={`${inputClass} pl-9`}
          />
        </div>

        <div className="flex flex-wrap gap-2" role="group" aria-label="Filter help categories">
          {categories.map((item) => (
            <button
              key={item}
              type="button"
              aria-pressed={category === item}
              onClick={() => setCategory(item)}
              className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                category === item
                  ? 'border-brand/30 bg-soft-blue text-brand-strong'
                  : 'border-line bg-surface text-muted hover:border-brand/25 hover:text-ink'
              }`}
            >
              {item}
            </button>
          ))}
        </div>

        {filtered.length === 0 ? (
          <EmptyState
            title="No matching help topics"
            description="Try a different search term, or clear the filters to browse all topics."
            action={
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setCategory('All');
                }}
                className={secondaryButtonClass}
              >
                Clear search
              </button>
            }
          />
        ) : (
          <ul className="space-y-2">
            {filtered.map((item) => {
              const open = openId === item.id;
              const panelId = `faq-panel-${item.id}`;
              return (
                <li key={item.id} className="overflow-hidden rounded-xl border border-line bg-surface">
                  <button
                    type="button"
                    aria-expanded={open}
                    aria-controls={panelId}
                    onClick={() => setOpenId(open ? null : item.id)}
                    className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition hover:bg-canvas"
                  >
                    <span className="min-w-0">
                      <span className="block text-[11px] font-semibold uppercase tracking-wide text-brand">
                        {item.category}
                      </span>
                      <span className="mt-0.5 block text-sm font-semibold text-ink">{item.question}</span>
                    </span>
                    <span aria-hidden="true" className="shrink-0 text-lg font-semibold text-muted">
                      {open ? '−' : '+'}
                    </span>
                  </button>
                  {open && (
                    <div id={panelId} className="border-t border-line-soft bg-canvas/60 px-4 py-3.5 text-sm leading-6 text-muted">
                      {item.answer}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card className="space-y-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-soft-blue text-brand-strong">
            <HelpIcon className="h-5 w-5" />
          </span>
          <SectionTitle
            title="Reporting a payment issue"
            description="Have a receipt reference ready before you contact the operator."
          />
          <ol className="space-y-2 text-sm leading-6 text-muted">
            <li>
              <span className="font-semibold text-ink">1.</span> Open Activity and find the payment.
            </li>
            <li>
              <span className="font-semibold text-ink">2.</span> Expand “View receipt” and copy the receipt reference.
            </li>
            <li>
              <span className="font-semibold text-ink">3.</span> Note what happened — for example, pending, failed, or
              unexpected recipient.
            </li>
            <li>
              <span className="font-semibold text-ink">4.</span> Share the reference with the demo operator. Never share
              your password.
            </li>
          </ol>
          <div className="flex flex-wrap gap-2 pt-1">
            <button type="button" onClick={() => onNavigate('activity')} className={secondaryButtonClass}>
              Open my activity
            </button>
            <button type="button" onClick={() => onNavigate('alerts')} className={secondaryButtonClass}>
              View notifications
            </button>
          </div>
        </Card>

        <Card className="space-y-3">
          <SectionTitle title="Quick links" description="Common tasks in your customer workspace." />
          <div className="grid gap-2 sm:grid-cols-2">
            <button type="button" onClick={() => onNavigate('receive')} className={secondaryButtonClass}>
              Receive money / QR
            </button>
            <button type="button" onClick={() => onNavigate('security')} className={secondaryButtonClass}>
              Security centre
            </button>
          </div>
          <Alert tone="info">
            Signed in as {me.profile.full_name} ({me.profile.facepay_id ?? 'FacePay ID unavailable'}). Simulated FPC —
            no cash value. No real money, banks, cards, or UPI are connected.
          </Alert>
          <div className="rounded-xl border border-line bg-canvas p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted">Account recovery</p>
            <p className="mt-1 text-xs leading-5 text-muted">
              Forgot your password? Request a reset link on the recovery page. Email delivery depends on the Supabase
              project&apos;s SMTP settings.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Link href="/forgot-password" className={secondaryButtonClass}>
                Reset password
              </Link>
              <Link href="/enroll-face" className={secondaryButtonClass}>
                Biometric setup
              </Link>
            </div>
          </div>
        </Card>
      </div>

      <Card className="space-y-3">
        <SectionTitle
          title="Copy a support reference"
          description="Your account identifiers, safe to include with a support message."
        />
        <div className="flex flex-wrap gap-2">
          <CopyButton value={me.profile.facepay_id ?? ''} label="Copy FacePay ID" />
          <CopyButton value={me.profile.email} label="Copy account email" />
          <CopyButton
            value={`FacePay demo support\nName: ${me.profile.full_name}\nFacePay ID: ${me.profile.facepay_id ?? 'n/a'}\nRole: ${me.profile.role}`}
            label="Copy support summary"
          />
        </div>
      </Card>
    </div>
  );
}
