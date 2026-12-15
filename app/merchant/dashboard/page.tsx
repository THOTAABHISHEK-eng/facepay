'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createBrowserSupa, type Profile, type TransactionSummary, type Wallet } from '@/lib/supabase';

export default function MerchantDashboard() {
  const router = useRouter();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [transactions, setTransactions] = useState<TransactionSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const supabase = createBrowserSupa();
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        router.push('/merchant/login');
        return;
      }

      const [profileRes, walletRes, txRes] = await Promise.all([
        supabase.from('profiles').select('*').eq('id', user.id).single(),
        supabase.from('wallets').select('*').eq('user_id', user.id).single(),
        supabase
          .from('transactions')
          .select('*')
          .or(`to_user_id.eq.${user.id},merchant_id.eq.${user.id},from_user_id.eq.${user.id}`)
          .order('created_at', { ascending: false })
          .limit(20),
      ]);

      if (profileRes.error || !profileRes.data) {
        throw new Error('Merchant profile not found.');
      }
      if (profileRes.data.role !== 'merchant') {
        throw new Error('This portal is for merchant accounts.');
      }

      setProfile(profileRes.data as Profile);
      if (walletRes.data) setWallet(walletRes.data as Wallet);
      if (txRes.data) setTransactions(txRes.data as TransactionSummary[]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load merchant dashboard.');
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    // This starts async Supabase hydration; state updates happen after the network reads.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadDashboard();
  }, [loadDashboard]);

  const handleSignOut = async () => {
    const supabase = createBrowserSupa();
    await supabase.auth.signOut();
    router.push('/merchant/login');
  };

  if (loading) {
    return (
      <main className="min-h-screen bg-slate-950 flex items-center justify-center text-slate-300">
        Loading merchant dashboard...
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-slate-950 text-white">
      <nav className="border-b border-slate-800 bg-slate-900/80">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-5">
          <Link href="/" className="text-2xl font-extrabold">
            Face<span className="text-cyan-400">Pay</span>
          </Link>
          <div className="flex items-center gap-4">
            <span className="hidden text-sm text-slate-400 sm:block">Merchant Portal</span>
            <button
              onClick={loadDashboard}
              className="rounded-lg border border-slate-700 px-3 py-2 text-sm hover:bg-slate-800"
            >
              Refresh
            </button>
            <button
              onClick={handleSignOut}
              className="rounded-lg border border-slate-700 px-3 py-2 text-sm text-slate-300 hover:bg-slate-800"
            >
              Sign Out
            </button>
          </div>
        </div>
      </nav>

      <div className="mx-auto max-w-7xl px-6 py-10">
        {error && (
          <div className="mb-6 rounded-xl border border-red-500/40 bg-red-500/10 p-4 text-sm text-red-300">
            {error}
          </div>
        )}

        <div className="mb-10 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-sm font-semibold uppercase tracking-widest text-cyan-400">
              Merchant workspace
            </p>
            <h1 className="mt-2 text-3xl font-bold sm:text-4xl">
              {profile?.business_name || profile?.full_name || 'Merchant'}
            </h1>
            <p className="mt-2 text-sm text-slate-400">
              FacePay ID: <span className="font-mono text-cyan-300">{profile?.facepay_id ?? 'N/A'}</span>
              {' · '}
              Merchant ID: <span className="font-mono text-emerald-300">{profile?.merchant_id ?? 'N/A'}</span>
            </p>
          </div>
          <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-4 py-2 text-sm text-emerald-400">
            Active Merchant
          </span>
        </div>

        <section className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-slate-800 bg-slate-900 p-6">
            <p className="text-sm text-slate-400">Available balance</p>
            <p className="mt-4 text-3xl font-bold">{wallet?.balance ?? 0} FPC</p>
            <p className="mt-2 text-xs text-slate-500">Live wallet balance</p>
          </div>
          <div className="rounded-2xl border border-slate-800 bg-slate-900 p-6">
            <p className="text-sm text-slate-400">Total received</p>
            <p className="mt-4 text-3xl font-bold text-emerald-400">{wallet?.total_earned ?? 0} FPC</p>
            <p className="mt-2 text-xs text-slate-500">Cumulative credits</p>
          </div>
          <div className="rounded-2xl border border-slate-800 bg-slate-900 p-6">
            <p className="text-sm text-slate-400">Transactions</p>
            <p className="mt-4 text-3xl font-bold">{transactions.length}</p>
            <p className="mt-2 text-xs text-slate-500">Recent records</p>
          </div>
          <div className="rounded-2xl border border-slate-800 bg-slate-900 p-6">
            <p className="text-sm text-slate-400">Category</p>
            <p className="mt-4 text-2xl font-bold">{profile?.business_category || 'General'}</p>
            <p className="mt-2 text-xs text-slate-500">{profile?.email}</p>
          </div>
        </section>

        <section className="mt-8 overflow-hidden rounded-2xl border border-slate-800 bg-slate-900">
          <div className="flex items-center justify-between border-b border-slate-800 p-6">
            <div>
              <h2 className="text-xl font-bold">Recent transactions</h2>
              <p className="mt-1 text-sm text-slate-400">Live records from Supabase.</p>
            </div>
            <span className="rounded-lg bg-slate-800 px-3 py-2 text-xs text-slate-300">
              {transactions.length} records
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] text-left text-sm">
              <thead className="bg-slate-950 text-slate-400">
                <tr>
                  <th className="px-6 py-4 font-medium">Transaction ID</th>
                  <th className="px-6 py-4 font-medium">Amount</th>
                  <th className="px-6 py-4 font-medium">Status</th>
                  <th className="px-6 py-4 font-medium">Created</th>
                </tr>
              </thead>
              <tbody>
                {transactions.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-6 py-8 text-center text-slate-500">
                      No transactions yet. Share your FacePay ID ({profile?.facepay_id}) to receive payments.
                    </td>
                  </tr>
                ) : (
                  transactions.map((tx) => (
                    <tr key={tx.id} className="border-t border-slate-800">
                      <td className="px-6 py-4 font-mono text-xs text-slate-300">{tx.id}</td>
                      <td className="px-6 py-4 font-semibold text-emerald-400">+{tx.amount} FPC</td>
                      <td className="px-6 py-4">
                        <span className="rounded-full bg-emerald-500/10 px-3 py-1 text-xs text-emerald-400">
                          {tx.status}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-slate-400">
                        {new Date(tx.created_at).toLocaleString()}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </main>
  );
}
