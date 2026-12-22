'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import AppShell from '@/components/AppShell';
import { useMe } from '@/lib/use-me';
import { apiGet } from '@/lib/client-api';
import { formatFpc } from '@/lib/fpc';
import {
  intentStatusLabel,
  requestStatusLabel,
  statusTone,
  transactionStatusLabel,
  type StatusTone,
} from '@/lib/payments';
import type { AdminOverviewResponse } from '@/lib/types';
import {
  ActivityIcon,
  Alert,
  BrandHeader,
  Card,
  ChartIcon,
  LayoutIcon,
  QrIcon,
  SearchIcon,
  SectionTitle,
  SimulationBadge,
  StatCard,
  StatusPill,
  UserIcon,
  formatDateTime,
  inputClass,
  primaryButtonClass,
  secondaryButtonClass,
  shortId,
} from '@/components/ui';

type AdminTab = 'overview' | 'accounts' | 'transactions' | 'intents' | 'requests' | 'audit';

function outcomeTone(outcome: string): StatusTone {
  if (outcome === 'success') return 'success';
  if (outcome === 'denied') return 'danger';
  if (outcome === 'error') return 'warning';
  return 'neutral';
}

function roleLabel(role: string | null | undefined): string {
  if (role === 'customer') return 'Customer';
  if (role === 'merchant') return 'Merchant';
  if (role === 'admin') return 'Admin';
  return role || '—';
}

const TH = 'whitespace-nowrap px-3 py-2.5 text-xs font-semibold uppercase tracking-wide text-muted';
const TD = 'whitespace-nowrap px-3 py-2.5 text-sm text-ink';
const TABS: ReadonlyArray<{ id: AdminTab; label: string; icon: React.ReactNode }> = [
  { id: 'overview', label: 'Overview & analytics', icon: <LayoutIcon className="h-4 w-4" /> },
  { id: 'accounts', label: 'Accounts', icon: <UserIcon className="h-4 w-4" /> },
  { id: 'transactions', label: 'Transactions', icon: <ActivityIcon className="h-4 w-4" /> },
  { id: 'intents', label: 'Payment intents', icon: <ChartIcon className="h-4 w-4" /> },
  { id: 'requests', label: 'Requests', icon: <QrIcon className="h-4 w-4" /> },
  { id: 'audit', label: 'Audit events', icon: <LayoutIcon className="h-4 w-4" /> },
];

function countBy<T>(items: T[], pick: (item: T) => string): Record<string, number> {
  const out: Record<string, number> = {};
  for (const item of items) {
    const key = pick(item) || 'unknown';
    out[key] = (out[key] || 0) + 1;
  }
  return out;
}

export default function AdminDashboardPage() {
  const { me, loading, error: meError, refresh: refreshMe, signOut } = useMe('admin');
  const [data, setData] = useState<AdminOverviewResponse | null>(null);
  const [overviewLoading, setOverviewLoading] = useState(true);
  const [overviewError, setOverviewError] = useState<string | null>(null);
  const [tab, setTab] = useState<AdminTab>('overview');
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  const loadOverview = useCallback(async () => {
    setOverviewLoading(true);
    const result = await apiGet<AdminOverviewResponse>('/api/admin/overview');
    setOverviewLoading(false);
    if (!result.ok) {
      if (result.code === 'AUTH_REQUIRED') {
        void refreshMe();
        return;
      }
      setOverviewError(result.message);
      return;
    }
    setOverviewError(null);
    setData(result.data);
  }, [refreshMe]);

  useEffect(() => {
    if (me) void loadOverview();
  }, [me, loadOverview]);

  useEffect(() => {
    setQuery('');
    setStatusFilter('all');
  }, [tab]);

  const analytics = useMemo(() => {
    if (!data) return null;
    const txStatus = countBy(data.transactions, (tx) => tx.status);
    const intentStatus = countBy(data.intents, (intent) => intent.status);
    const requestStatus = countBy(data.requests, (req) => req.status);
    const auditOutcome = countBy(data.audit_events, (event) => event.outcome);

    const completedTx = data.transactions.filter((tx) => tx.status === 'completed' || tx.status === 'success');
    const completedTxVolume = completedTx.reduce((sum, tx) => sum + Number(tx.amount || 0), 0);
    const intentCompleted = intentStatus.completed || 0;
    const intentFailed = (intentStatus.failed || 0) + (intentStatus.expired || 0);
    const intentTotal = data.intents.length;
    const requestPaid = requestStatus.completed || 0;
    const requestTotal = data.requests.length;
    const auditDenied = auditOutcome.denied || 0;
    const auditTotal = data.audit_events.length;

    const pct = (part: number, total: number) => (total > 0 ? Math.round((part / total) * 100) : 0);

    return {
      txStatus,
      intentStatus,
      requestStatus,
      auditOutcome,
      completedTxVolume,
      intentCompleted,
      intentFailed,
      intentTotal,
      requestPaid,
      requestTotal,
      auditDenied,
      auditTotal,
      intentCompletionRate: pct(intentCompleted, intentTotal),
      intentFailureRate: pct(intentFailed, intentTotal),
      requestPaidRate: pct(requestPaid, requestTotal),
      deniedRate: pct(auditDenied, auditTotal),
    };
  }, [data]);

  const filteredAccounts = useMemo(() => {
    if (!data) return [];
    const needle = query.trim().toLowerCase();
    return data.accounts.filter((account) => {
      if (statusFilter !== 'all' && account.role !== statusFilter) return false;
      if (!needle) return true;
      return `${account.full_name} ${account.business_name ?? ''} ${account.facepay_id ?? ''} ${account.merchant_id ?? ''} ${account.id}`
        .toLowerCase()
        .includes(needle);
    });
  }, [data, query, statusFilter]);

  const filteredTransactions = useMemo(() => {
    if (!data) return [];
    const needle = query.trim().toLowerCase();
    return data.transactions.filter((tx) => {
      if (statusFilter !== 'all' && tx.status !== statusFilter) return false;
      if (!needle) return true;
      return `${tx.id} ${tx.intent_id ?? ''} ${tx.from_user_id ?? ''} ${tx.to_user_id ?? ''} ${tx.merchant_id ?? ''} ${tx.amount} ${tx.status}`
        .toLowerCase()
        .includes(needle);
    });
  }, [data, query, statusFilter]);

  const filteredIntents = useMemo(() => {
    if (!data) return [];
    const needle = query.trim().toLowerCase();
    return data.intents.filter((intent) => {
      if (statusFilter !== 'all' && intent.status !== statusFilter) return false;
      if (!needle) return true;
      return `${intent.reference} ${intent.payer_user_id} ${intent.payee_user_id} ${intent.failure_code ?? ''} ${intent.amount} ${intent.status}`
        .toLowerCase()
        .includes(needle);
    });
  }, [data, query, statusFilter]);

  const filteredRequests = useMemo(() => {
    if (!data) return [];
    const needle = query.trim().toLowerCase();
    return data.requests.filter((request) => {
      if (statusFilter !== 'all' && request.status !== statusFilter) return false;
      if (!needle) return true;
      return `${request.id} ${request.merchant_id} ${request.note ?? ''} ${request.amount} ${request.status}`
        .toLowerCase()
        .includes(needle);
    });
  }, [data, query, statusFilter]);

  const filteredAudit = useMemo(() => {
    if (!data) return [];
    const needle = query.trim().toLowerCase();
    return data.audit_events.filter((event) => {
      if (statusFilter !== 'all' && event.outcome !== statusFilter) return false;
      if (!needle) return true;
      return `${event.event_type} ${event.object_type} ${event.actor_role ?? ''} ${event.reason ?? ''} ${event.correlation_id ?? ''} ${event.actor_user_id ?? ''}`
        .toLowerCase()
        .includes(needle);
    });
  }, [data, query, statusFilter]);

  if (loading) {
    return (
      <>
        <BrandHeader roleLabel="Admin" />
        <main id="main-content" className="flex flex-1 items-center justify-center px-4 py-16 text-muted">
          <p role="status">Loading admin console…</p>
        </main>
      </>
    );
  }

  if (!me) {
    return (
      <>
        <BrandHeader roleLabel="Admin" />
        <main id="main-content" className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center gap-4 px-4 py-16 sm:px-6">
          {meError ? (
            <>
              <Alert tone="error">{meError}</Alert>
              <div className="flex flex-wrap gap-3">
                <button type="button" onClick={() => void refreshMe()} className={primaryButtonClass}>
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

  const tabs = TABS.map((item) => ({
    ...item,
    badge:
      !data
        ? null
        : item.id === 'accounts'
          ? data.accounts.length
          : item.id === 'transactions'
            ? data.transactions.length
            : item.id === 'intents'
              ? data.intents.length
              : item.id === 'requests'
                ? data.requests.length
                : item.id === 'audit'
                  ? data.audit_events.length
                  : null,
  }));

  const searchPlaceholder =
    tab === 'accounts'
      ? 'Search name, FacePay ID, business, merchant ID…'
      : tab === 'transactions'
        ? 'Search status, amount, IDs…'
        : tab === 'intents'
          ? 'Search reference, failure code, IDs…'
          : tab === 'requests'
            ? 'Search note, merchant ID, amount…'
            : 'Search event, actor role, reason, correlation ID…';

  const statusOptions =
    tab === 'accounts'
      ? [
          ['all', 'All roles'],
          ['customer', 'Customer'],
          ['merchant', 'Merchant'],
          ['admin', 'Admin'],
        ]
      : tab === 'transactions'
        ? [
            ['all', 'All statuses'],
            ...Object.keys(analytics?.txStatus ?? {}).map((status) => [status, transactionStatusLabel(status)]),
          ]
        : tab === 'intents'
          ? [
              ['all', 'All statuses'],
              ...Object.keys(analytics?.intentStatus ?? {}).map((status) => [status, intentStatusLabel(status)]),
            ]
          : tab === 'requests'
            ? [
                ['all', 'All statuses'],
                ...Object.keys(analytics?.requestStatus ?? {}).map((status) => [status, requestStatusLabel(status)]),
              ]
            : [
                ['all', 'All outcomes'],
                ...Object.keys(analytics?.auditOutcome ?? {}).map((outcome) => [outcome, outcome]),
              ];

  const showFilterBar = tab !== 'overview';

  return (
    <AppShell role="admin" tabs={tabs} active={tab} onSelect={setTab} onSignOut={signOut} helpHref="/help">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-indigo">Admin console</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-ink sm:text-3xl">Operations overview</h1>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-muted">
            Read-only, least-data view of demo accounts, payments, payment intents, merchant requests, and recent audit
            events. No edits, balance changes, refunds, or role changes are possible here.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadOverview()}
          disabled={overviewLoading}
          className={secondaryButtonClass}
        >
          {overviewLoading ? 'Refreshing…' : 'Refresh data'}
        </button>
      </div>

      <div className="mt-4 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <SimulationBadge />
          <StatusPill tone="info">Read-only least-data console</StatusPill>
        </div>
        <Alert tone="info">
          Administrator accounts are provisioned by the operator only. This console never shows emails, phone numbers,
          request tokens, payment challenges, face templates, or wallet IDs. Account suspension, role changes, refunds,
          and balance adjustments are intentionally unavailable in this read-only prototype.
        </Alert>
      </div>

      {overviewError && (
        <div className="mt-4">
          <Alert tone="error">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span>{overviewError}</span>
              <button
                type="button"
                onClick={() => void loadOverview()}
                className="rounded-lg border border-error/30 px-3 py-1.5 text-xs font-semibold text-error hover:bg-red-100"
              >
                Try again
              </button>
            </div>
          </Alert>
        </div>
      )}

      {overviewLoading && !data && (
        <p role="status" className="mt-4 text-sm text-muted">
          Loading operations overview…
        </p>
      )}

      {data && analytics && (
        <div className="mt-5 space-y-5">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              label="Accounts"
              value={String(data.summary.accounts)}
              hint={`${data.summary.customers} customers · ${data.summary.merchants} merchants · ${data.summary.admins} admins`}
              tone="indigo"
              icon={<UserIcon className="h-4 w-4" />}
            />
            <StatCard
              label="Completed volume"
              value={formatFpc(data.summary.completed_volume_fpc)}
              hint={`${data.summary.transactions} recent transactions listed`}
              tone="teal"
              icon={<ActivityIcon className="h-4 w-4" />}
            />
            <StatCard
              label="Simulated FPC in wallets"
              value={formatFpc(data.summary.total_simulated_fpc)}
              hint="No cash value · demo ledger only"
              tone="ink"
              icon={<ChartIcon className="h-4 w-4" />}
            />
            <StatCard
              label="Open work"
              value={`${data.summary.open_intents} / ${data.summary.open_requests}`}
              hint="Open intents / open requests"
              tone="warning"
              icon={<QrIcon className="h-4 w-4" />}
            />
          </div>

          <p className="text-xs text-muted">
            Read-only view generated {formatDateTime(data.generated_at)}. Lists show the most recent rows only; analytics
            below are computed in your browser from this snapshot.
          </p>

          {tab === 'overview' && (
            <div className="space-y-5">
              <div className="grid gap-5 lg:grid-cols-2">
                <Card className="space-y-4">
                  <SectionTitle
                    title="Payment intent outcomes"
                    description="Lifecycle distribution across recent intents in this snapshot."
                  />
                  <dl className="grid gap-3 sm:grid-cols-2">
                    <div className="rounded-xl border border-line bg-canvas p-4">
                      <dt className="text-xs text-muted">Completion rate</dt>
                      <dd className="mt-1 text-2xl font-extrabold text-teal-strong">{analytics.intentCompletionRate}%</dd>
                      <dd className="mt-1 text-xs text-muted">
                        {analytics.intentCompleted} of {analytics.intentTotal} recent intents
                      </dd>
                    </div>
                    <div className="rounded-xl border border-line bg-canvas p-4">
                      <dt className="text-xs text-muted">Failed / expired share</dt>
                      <dd className="mt-1 text-2xl font-extrabold text-warning">{analytics.intentFailureRate}%</dd>
                      <dd className="mt-1 text-xs text-muted">{analytics.intentFailed} ended without payment</dd>
                    </div>
                  </dl>
                  <div className="space-y-2">
                    {Object.entries(analytics.intentStatus)
                      .sort((a, b) => b[1] - a[1])
                      .map(([status, count]) => (
                        <div key={status} className="flex items-center justify-between gap-3 text-sm">
                          <StatusPill tone={statusTone(status)}>{intentStatusLabel(status)}</StatusPill>
                          <span className="font-semibold text-ink tabular-nums">{count}</span>
                        </div>
                      ))}
                    {Object.keys(analytics.intentStatus).length === 0 && (
                      <p className="text-sm text-muted">No payment intents in this snapshot.</p>
                    )}
                  </div>
                </Card>

                <Card className="space-y-4">
                  <SectionTitle
                    title="Merchant requests & audit outcomes"
                    description="Request payment conversion and recent operational event outcomes."
                  />
                  <dl className="grid gap-3 sm:grid-cols-2">
                    <div className="rounded-xl border border-line bg-canvas p-4">
                      <dt className="text-xs text-muted">Requests paid</dt>
                      <dd className="mt-1 text-2xl font-extrabold text-teal-strong">
                        {analytics.requestPaidRate}%
                      </dd>
                      <dd className="mt-1 text-xs text-muted">
                        {analytics.requestPaid} of {analytics.requestTotal} recent requests
                      </dd>
                    </div>
                    <div className="rounded-xl border border-line bg-canvas p-4">
                      <dt className="text-xs text-muted">Denied audit outcomes</dt>
                      <dd className="mt-1 text-2xl font-extrabold text-error">{analytics.deniedRate}%</dd>
                      <dd className="mt-1 text-xs text-muted">
                        {analytics.auditDenied} of {analytics.auditTotal} recent events
                      </dd>
                    </div>
                  </dl>
                  <div className="space-y-2">
                    {Object.entries(analytics.requestStatus)
                      .sort((a, b) => b[1] - a[1])
                      .map(([status, count]) => (
                        <div key={status} className="flex items-center justify-between gap-3 text-sm">
                          <StatusPill tone={statusTone(status)}>{requestStatusLabel(status)}</StatusPill>
                          <span className="font-semibold text-ink tabular-nums">{count}</span>
                        </div>
                      ))}
                    {Object.keys(analytics.requestStatus).length === 0 && (
                      <p className="text-sm text-muted">No merchant requests in this snapshot.</p>
                    )}
                  </div>
                </Card>
              </div>

              <div className="grid gap-5 lg:grid-cols-2">
                <Card className="space-y-4">
                  <SectionTitle
                    title="Account mix"
                    description="Provisioned roles in this demo environment."
                  />
                  <div className="space-y-3">
                    {[
                      ['Customers', data.summary.customers, 'bg-brand'],
                      ['Merchants', data.summary.merchants, 'bg-teal'],
                      ['Admins', data.summary.admins, 'bg-indigo'],
                    ].map(([label, count, color]) => {
                      const numeric = Number(count);
                      const width = data.summary.accounts > 0 ? Math.round((numeric / data.summary.accounts) * 100) : 0;
                      return (
                        <div key={String(label)}>
                          <div className="mb-1 flex items-center justify-between text-xs">
                            <span className="font-semibold text-ink">{label}</span>
                            <span className="text-muted">
                              {numeric} · {width}%
                            </span>
                          </div>
                          <div className="h-2 overflow-hidden rounded-full bg-canvas">
                            <div
                              className={`h-full rounded-full ${String(color)}`}
                              style={{ width: `${numeric > 0 ? Math.max(4, width) : 0}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  <p className="text-xs leading-5 text-muted">
                    Admin accounts are provisioned by the operator only and cannot be registered from the public app.
                  </p>
                </Card>

                <Card className="space-y-4">
                  <SectionTitle
                    title="Ledger status snapshot"
                    description="Recent transaction records and audit event outcomes."
                  />
                  <div className="space-y-2">
                    {Object.entries(analytics.txStatus)
                      .sort((a, b) => b[1] - a[1])
                      .map(([status, count]) => (
                        <div key={status} className="flex items-center justify-between gap-3 text-sm">
                          <StatusPill tone={statusTone(status)}>{transactionStatusLabel(status)}</StatusPill>
                          <span className="font-semibold text-ink tabular-nums">{count}</span>
                        </div>
                      ))}
                    {Object.keys(analytics.txStatus).length === 0 && (
                      <p className="text-sm text-muted">No transactions in this snapshot.</p>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2 border-t border-line pt-3">
                    {Object.entries(analytics.auditOutcome).map(([outcome, count]) => (
                      <StatusPill key={outcome} tone={outcomeTone(outcome)}>
                        {outcome}: {count}
                      </StatusPill>
                    ))}
                  </div>
                  <p className="text-xs leading-5 text-muted">
                    Completed volume in recent listed transactions: {formatFpc(analytics.completedTxVolume)}. Summary
                    volume above reflects the server-side aggregate.
                  </p>
                </Card>
              </div>
            </div>
          )}

          {showFilterBar && (
            <Card className="p-4">
              <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_220px]">
                <div className="relative">
                  <label htmlFor="admin-search" className="sr-only">
                    Search current table
                  </label>
                  <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted">
                    <SearchIcon className="h-4 w-4" />
                  </span>
                  <input
                    id="admin-search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={searchPlaceholder}
                    autoComplete="off"
                    className={`${inputClass} pl-9`}
                  />
                </div>
                <div>
                  <label htmlFor="admin-status-filter" className="sr-only">
                    Filter current table by status
                  </label>
                  <select
                    id="admin-status-filter"
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className={inputClass}
                  >
                    {statusOptions.map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              {(query.trim() || statusFilter !== 'all') && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    setStatusFilter('all');
                  }}
                  className="mt-2 text-xs font-semibold text-brand hover:underline"
                >
                  Clear filters
                </button>
              )}
            </Card>
          )}

          {tab === 'accounts' && (
            <Card>
              <SectionTitle
                title={`Accounts (${filteredAccounts.length} of ${data.accounts.length})`}
                description="Safe display fields only — no emails or phone numbers."
              />
              {data.accounts.length === 0 ? (
                <p className="mt-4 text-sm text-muted">No accounts returned.</p>
              ) : filteredAccounts.length === 0 ? (
                <p className="mt-4 text-sm text-muted">No accounts match your filters.</p>
              ) : (
                <div className="mt-4 overflow-x-auto">
                  <table className="min-w-full text-left">
                    <thead>
                      <tr>
                        <th scope="col" className={TH}>Name</th>
                        <th scope="col" className={TH}>Role</th>
                        <th scope="col" className={TH}>FacePay ID</th>
                        <th scope="col" className={TH}>Business</th>
                        <th scope="col" className={TH}>Face template</th>
                        <th scope="col" className={TH}>Merchant ID</th>
                        <th scope="col" className={TH}>Joined</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredAccounts.map((account) => (
                        <tr key={account.id} className="border-t border-line-soft">
                          <td className={TD}>
                            <span className="font-medium">{account.full_name}</span>
                            <span className="ml-2 font-mono text-[11px] text-muted" title={account.id}>
                              {shortId(account.id)}
                            </span>
                          </td>
                          <td className={TD}>
                            <StatusPill
                              tone={account.role === 'admin' ? 'info' : account.role === 'merchant' ? 'success' : 'neutral'}
                            >
                              {roleLabel(account.role)}
                            </StatusPill>
                          </td>
                          <td className={`${TD} font-mono text-xs`}>{account.facepay_id ?? '—'}</td>
                          <td className={TD}>
                            {account.business_name ?? '—'}
                            {account.business_name && (
                              <span className="block text-xs text-muted">{account.merchant_id ?? ''}</span>
                            )}
                          </td>
                          <td className={TD}>{account.face_enrolled ? 'Enrolled' : 'Not enrolled'}</td>
                          <td className={`${TD} font-mono text-xs`}>{account.merchant_id ?? '—'}</td>
                          <td className={`${TD} text-xs text-muted`}>{formatDateTime(account.created_at)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          )}

          {tab === 'transactions' && (
            <Card>
              <SectionTitle
                title={`Transactions (${filteredTransactions.length} of ${data.transactions.length})`}
                description="Most recent simulated FPC ledger movements."
              />
              {data.transactions.length === 0 ? (
                <p className="mt-4 text-sm text-muted">No transactions returned.</p>
              ) : filteredTransactions.length === 0 ? (
                <p className="mt-4 text-sm text-muted">No transactions match your filters.</p>
              ) : (
                <div className="mt-4 overflow-x-auto">
                  <table className="min-w-full text-left">
                    <thead>
                      <tr>
                        <th scope="col" className={TH}>Created</th>
                        <th scope="col" className={TH}>Status</th>
                        <th scope="col" className={TH}>Amount</th>
                        <th scope="col" className={TH}>From</th>
                        <th scope="col" className={TH}>To</th>
                        <th scope="col" className={TH}>Merchant</th>
                        <th scope="col" className={TH}>Intent</th>
                        <th scope="col" className={TH}>Transaction</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredTransactions.map((tx) => (
                        <tr key={tx.id} className="border-t border-line-soft">
                          <td className={`${TD} text-xs text-muted`}>{formatDateTime(tx.created_at)}</td>
                          <td className={TD}>
                            <StatusPill tone={statusTone(tx.status)}>{transactionStatusLabel(tx.status)}</StatusPill>
                          </td>
                          <td className={`${TD} font-semibold tabular-nums`}>{formatFpc(tx.amount)}</td>
                          <td className={`${TD} font-mono text-xs`} title={tx.from_user_id ?? undefined}>
                            {shortId(tx.from_user_id)}
                          </td>
                          <td className={`${TD} font-mono text-xs`} title={tx.to_user_id ?? undefined}>
                            {shortId(tx.to_user_id)}
                          </td>
                          <td className={`${TD} font-mono text-xs`} title={tx.merchant_id ?? undefined}>
                            {shortId(tx.merchant_id)}
                          </td>
                          <td className={`${TD} font-mono text-xs`} title={tx.intent_id ?? undefined}>
                            {shortId(tx.intent_id)}
                          </td>
                          <td className={`${TD} font-mono text-xs text-muted`} title={tx.id}>
                            {shortId(tx.id)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          )}

          {tab === 'intents' && (
            <Card>
              <SectionTitle
                title={`Payment intents (${filteredIntents.length} of ${data.intents.length})`}
                description="Review records. One-time challenges are never shown in this console."
              />
              {data.intents.length === 0 ? (
                <p className="mt-4 text-sm text-muted">No payment intents returned.</p>
              ) : filteredIntents.length === 0 ? (
                <p className="mt-4 text-sm text-muted">No payment intents match your filters.</p>
              ) : (
                <div className="mt-4 overflow-x-auto">
                  <table className="min-w-full text-left">
                    <thead>
                      <tr>
                        <th scope="col" className={TH}>Created</th>
                        <th scope="col" className={TH}>Reference</th>
                        <th scope="col" className={TH}>Status</th>
                        <th scope="col" className={TH}>Amount</th>
                        <th scope="col" className={TH}>Payer</th>
                        <th scope="col" className={TH}>Payee</th>
                        <th scope="col" className={TH}>Request</th>
                        <th scope="col" className={TH}>Failure</th>
                        <th scope="col" className={TH}>Expires</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredIntents.map((intent) => (
                        <tr key={intent.id} className="border-t border-line-soft">
                          <td className={`${TD} text-xs text-muted`}>{formatDateTime(intent.created_at)}</td>
                          <td className={`${TD} font-mono text-xs`}>{intent.reference}</td>
                          <td className={TD}>
                            <StatusPill tone={statusTone(intent.status)}>{intentStatusLabel(intent.status)}</StatusPill>
                          </td>
                          <td className={`${TD} font-semibold tabular-nums`}>{formatFpc(intent.amount)}</td>
                          <td className={`${TD} font-mono text-xs`} title={intent.payer_user_id}>
                            {shortId(intent.payer_user_id)}
                          </td>
                          <td className={`${TD} font-mono text-xs`} title={intent.payee_user_id}>
                            {shortId(intent.payee_user_id)}
                          </td>
                          <td className={`${TD} font-mono text-xs`} title={intent.request_id ?? undefined}>
                            {shortId(intent.request_id)}
                          </td>
                          <td className={`${TD} text-xs text-muted`}>{intent.failure_code ?? '—'}</td>
                          <td className={`${TD} text-xs text-muted`}>{formatDateTime(intent.expires_at)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          )}

          {tab === 'requests' && (
            <Card>
              <SectionTitle
                title={`Merchant requests (${filteredRequests.length} of ${data.requests.length})`}
                description="Request status without payment tokens. Tokens are never included in admin data."
              />
              {data.requests.length === 0 ? (
                <p className="mt-4 text-sm text-muted">No merchant requests returned.</p>
              ) : filteredRequests.length === 0 ? (
                <p className="mt-4 text-sm text-muted">No merchant requests match your filters.</p>
              ) : (
                <div className="mt-4 overflow-x-auto">
                  <table className="min-w-full text-left">
                    <thead>
                      <tr>
                        <th scope="col" className={TH}>Created</th>
                        <th scope="col" className={TH}>Status</th>
                        <th scope="col" className={TH}>Amount</th>
                        <th scope="col" className={TH}>Note</th>
                        <th scope="col" className={TH}>Merchant</th>
                        <th scope="col" className={TH}>Expires</th>
                        <th scope="col" className={TH}>Completed</th>
                        <th scope="col" className={TH}>Transaction</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredRequests.map((request) => (
                        <tr key={request.id} className="border-t border-line-soft">
                          <td className={`${TD} text-xs text-muted`}>{formatDateTime(request.created_at)}</td>
                          <td className={TD}>
                            <StatusPill tone={statusTone(request.status)}>{requestStatusLabel(request.status)}</StatusPill>
                          </td>
                          <td className={`${TD} font-semibold tabular-nums`}>{formatFpc(request.amount)}</td>
                          <td className={`${TD} max-w-xs truncate`} title={request.note ?? undefined}>
                            {request.note ?? '—'}
                          </td>
                          <td className={`${TD} font-mono text-xs`} title={request.merchant_id}>
                            {shortId(request.merchant_id)}
                          </td>
                          <td className={`${TD} text-xs text-muted`}>{formatDateTime(request.expires_at)}</td>
                          <td className={`${TD} text-xs text-muted`}>{formatDateTime(request.completed_at)}</td>
                          <td
                            className={`${TD} font-mono text-xs`}
                            title={request.completed_transaction_id ?? undefined}
                          >
                            {shortId(request.completed_transaction_id)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          )}

          {tab === 'audit' && (
            <Card>
              <SectionTitle
                title={`Recent audit events (${filteredAudit.length} of ${data.audit_events.length})`}
                description="Operational trail of sign-ins, payment attempts, and privacy actions. Event metadata is omitted."
              />
              {data.audit_events.length === 0 ? (
                <p className="mt-4 text-sm text-muted">No audit events returned.</p>
              ) : filteredAudit.length === 0 ? (
                <p className="mt-4 text-sm text-muted">No audit events match your filters.</p>
              ) : (
                <div className="mt-4 overflow-x-auto">
                  <table className="min-w-full text-left">
                    <thead>
                      <tr>
                        <th scope="col" className={TH}>Created</th>
                        <th scope="col" className={TH}>Event</th>
                        <th scope="col" className={TH}>Outcome</th>
                        <th scope="col" className={TH}>Actor</th>
                        <th scope="col" className={TH}>Object</th>
                        <th scope="col" className={TH}>Reason</th>
                        <th scope="col" className={TH}>Correlation</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredAudit.map((event) => (
                        <tr key={event.id} className="border-t border-line-soft">
                          <td className={`${TD} text-xs text-muted`}>{formatDateTime(event.created_at)}</td>
                          <td className={`${TD} font-mono text-xs`}>{event.event_type}</td>
                          <td className={TD}>
                            <StatusPill tone={outcomeTone(event.outcome)}>{event.outcome}</StatusPill>
                          </td>
                          <td className={TD}>
                            {roleLabel(event.actor_role)}
                            <span
                              className="ml-2 font-mono text-[11px] text-muted"
                              title={event.actor_user_id ?? undefined}
                            >
                              {shortId(event.actor_user_id)}
                            </span>
                          </td>
                          <td className={`${TD} text-xs`}>
                            {event.object_type}
                            <span
                              className="ml-1.5 font-mono text-[11px] text-muted"
                              title={event.object_id ?? undefined}
                            >
                              {shortId(event.object_id)}
                            </span>
                          </td>
                          <td className={`${TD} max-w-xs truncate text-xs text-muted`} title={event.reason ?? undefined}>
                            {event.reason ?? '—'}
                          </td>
                          <td className={`${TD} font-mono text-xs text-muted`}>{event.correlation_id ?? '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          )}
        </div>
      )}
    </AppShell>
  );
}
