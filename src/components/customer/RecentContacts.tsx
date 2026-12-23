'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowUpRight, RefreshCw } from 'lucide-react';
import { apiGet } from '@/lib/client-api';
import type { ActivityItem, TransactionsResponse } from '@/lib/types';

type RecentCounterpart = {
  key: string;
  facepayId: string | null;
  name: string;
  role: string | null;
  isMerchant: boolean;
  count: number;
};

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean).slice(0, 2);
  if (parts.length === 0) return '?';
  return parts.map((part) => part[0]?.toUpperCase() ?? '').join('');
}

/**
 * Recent contacts and merchants derived exclusively from the customer's own
 * server-returned transaction history. Tapping a row starts a Pay lookup for
 * that FacePay ID — nothing is hard-coded and no lookup happens client-side.
 */
export default function RecentContacts({
  refreshToken = 0,
  onPick,
}: {
  refreshToken?: number;
  onPick: (facepayId: string) => void;
}) {
  const [items, setItems] = useState<ActivityItem[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const result = await apiGet<TransactionsResponse>('/api/transactions?limit=20');
    if (!result.ok) {
      setError(result.message);
      setItems(null);
    } else {
      setItems(Array.isArray(result.data.transactions) ? result.data.transactions : []);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load, refreshToken]);

  const recent = useMemo<RecentCounterpart[]>(() => {
    if (!items) return [];
    const seen = new Map<string, RecentCounterpart>();
    for (const item of items) {
      const key = item.counterpart_facepay_id ?? `name:${item.counterpart_name.toLowerCase()}`;
      const existing = seen.get(key);
      if (existing) {
        existing.count += 1;
        continue;
      }
      seen.set(key, {
        key,
        facepayId: item.counterpart_facepay_id,
        name: item.counterpart_name,
        role: item.counterpart_role,
        isMerchant: item.counterpart_role === 'merchant' || item.is_merchant_payment,
        count: 1,
      });
    }
    return Array.from(seen.values()).slice(0, 6);
  }, [items]);

  return (
    <section aria-labelledby="recent-contacts-heading" className="space-y-2.5">
      <div className="flex items-center justify-between gap-2 px-0.5">
        <div>
          <h2 id="recent-contacts-heading" className="text-sm font-bold text-ink">
            Recent contacts &amp; merchants
          </h2>
          <p className="text-[11px] text-muted">From your real payment history — tap to pay again.</p>
        </div>
        {error && (
          <button
            type="button"
            onClick={() => void load()}
            className="inline-flex items-center gap-1 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-[11px] font-semibold text-muted transition hover:text-ink"
          >
            <RefreshCw className="h-3 w-3" /> Retry
          </button>
        )}
      </div>

      {loading && items === null && (
        <div className="flex gap-3 overflow-hidden" aria-label="Loading recent contacts">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="skeleton h-[76px] w-[88px] shrink-0 rounded-2xl" />
          ))}
        </div>
      )}

      {error && items === null && (
        <p className="rounded-xl border border-line bg-canvas px-3 py-2.5 text-xs text-muted">
          Could not load recent contacts: {error}
        </p>
      )}

      {items !== null && recent.length === 0 && (
        <p className="rounded-xl border border-dashed border-line bg-canvas/60 px-4 py-4 text-xs text-muted">
          No recent contacts yet. Pay someone once and they will appear here.
        </p>
      )}

      {recent.length > 0 && (
        <ul className="thin-scrollbar flex gap-2.5 overflow-x-auto pb-1" aria-label="Recent contacts and merchants">
          {recent.map((person, index) => {
            const canPay = Boolean(person.facepayId);
            return (
              <motion.li
                key={person.key}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.22, delay: Math.min(index * 0.04, 0.2) }}
                className="shrink-0"
              >
                <button
                  type="button"
                  disabled={!canPay}
                  onClick={() => person.facepayId && onPick(person.facepayId)}
                  title={canPay ? `Pay ${person.name}` : 'No FacePay ID on record'}
                  className="flex w-[92px] flex-col items-center gap-1.5 rounded-2xl border border-line bg-surface/80 px-2 py-3 text-center transition hover:border-brand/40 hover:bg-surface-elevated disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <span
                    className={`flex h-10 w-10 items-center justify-center rounded-full text-xs font-extrabold ${
                      person.isMerchant
                        ? 'bg-soft-teal text-teal-strong'
                        : 'bg-soft-blue text-brand-strong'
                    }`}
                    aria-hidden="true"
                  >
                    {initials(person.name)}
                  </span>
                  <span className="w-full truncate text-[11px] font-semibold text-ink">{person.name}</span>
                  <span className="flex items-center gap-1 text-[9px] font-semibold uppercase tracking-wide text-muted">
                    {person.isMerchant ? 'Merchant' : 'Customer'}
                    {canPay && <ArrowUpRight className="h-2.5 w-2.5" />}
                  </span>
                </button>
              </motion.li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
