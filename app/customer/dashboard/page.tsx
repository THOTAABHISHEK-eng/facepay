'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createBrowserSupa, type Profile, type TransactionSummary, type Wallet } from '@/lib/supabase';

type FaceMatch = {
  user_id: string;
  full_name: string;
  role: string;
  facepay_id: string;
  merchant_id: string | null;
  business_name: string | null;
  similarity: number;
};

type LedgerEntry = {
  id: string;
  transaction_id: string;
  entry_type: 'debit' | 'credit';
  amount: number;
  description: string | null;
  created_at: string;
};

function makeBasisEmbedding(activeIndex: number): number[] {
  return Array.from({ length: 128 }, (_, i) => (i === activeIndex ? 1.0 : 0.0));
}

export default function CustomerDashboard() {
  const router = useRouter();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [transactions, setTransactions] = useState<TransactionSummary[]>([]);
  const [ledger, setLedger] = useState<LedgerEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const [recipientFacepayId, setRecipientFacepayId] = useState('');
  const [amount, setAmount] = useState('');
  const [sending, setSending] = useState(false);

  const [faceMatches, setFaceMatches] = useState<FaceMatch[]>([]);
  const [matchingFace, setMatchingFace] = useState(false);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const supabase = createBrowserSupa();
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        router.push('/customer/login');
        return;
      }

      const [profileRes, walletRes, txRes, ledgerRes] = await Promise.all([
        supabase.from('profiles').select('*').eq('id', user.id).single(),
        supabase.from('wallets').select('*').eq('user_id', user.id).single(),
        supabase
          .from('transactions')
          .select('*')
          .or(`from_user_id.eq.${user.id},to_user_id.eq.${user.id}`)
          .order('created_at', { ascending: false })
          .limit(20),
        supabase
          .from('ledger_entries')
          .select('*')
          .eq('user_id', user.id)
          .order('created_at', { ascending: false })
          .limit(20),
      ]);

      if (profileRes.error || !profileRes.data) {
        throw new Error('Customer profile not found.');
      }

      setProfile(profileRes.data as Profile);
      if (walletRes.data) setWallet(walletRes.data as Wallet);
      if (txRes.data) setTransactions(txRes.data as TransactionSummary[]);
      if (ledgerRes.data) setLedger(ledgerRes.data as LedgerEntry[]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load dashboard.');
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const handleTransfer = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSending(true);
    setError(null);
    setStatusMsg(null);

    try {
      const parsedAmount = Number.parseInt(amount, 10);
      if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
        throw new Error('Enter a valid positive integer amount.');
      }

      const supabase = createBrowserSupa();
      const idempotencyKey = crypto.randomUUID();

      const { data, error: rpcError } = await supabase.rpc('transfer_fpc', {
        recipient_facepay_id: recipientFacepayId.trim(),
        amount: parsedAmount,
        idempotency_key: idempotencyKey,
      });

      if (rpcError) throw rpcError;
      if (!data || data.status !== 'success') {
        throw new Error(data?.message || 'Transfer failed.');
      }

      setStatusMsg(
        `Sent ${data.amount} FPC to ${data.recipient_facepay_id}. New balance: ${data.sender_balance} FPC.`
      );
      setAmount('');
      await loadDashboard();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Transfer failed.');
    } finally {
      setSending(false);
    }
  };

  const handleDemoFaceScan = async (basisIndex: number) => {
    setMatchingFace(true);
    setError(null);
    setStatusMsg(null);
    try {
      const supabase = createBrowserSupa();
      const embedding = makeBasisEmbedding(basisIndex);
      const { data, error: rpcError } = await supabase.rpc('match_face_embedding', {
        p_embedding: embedding,
        p_threshold: 0.65,
        p_limit: 3,
      });

      if (rpcError) throw rpcError;
      const matches = (data || []) as FaceMatch[];
      setFaceMatches(matches);

      if (matches.length > 0) {
        setRecipientFacepayId(matches[0].facepay_id);
        setStatusMsg(
          `Face recognized: ${matches[0].business_name || matches[0].full_name} (${matches[0].facepay_id}) — ${(matches[0].similarity * 100).toFixed(0)}% match.`
        );
      } else {
        setStatusMsg('No matching face found above threshold.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Face matching failed.');
    } finally {
      setMatchingFace(false);
    }
  };

  const handleEnrollDemoFace = async () => {
    setError(null);
    setStatusMsg(null);
    try {
      const supabase = createBrowserSupa();
      const randomAxis = Math.floor(Math.random() * 120) + 6;
      const { data, error: rpcError } = await supabase.rpc('enroll_face', {
        p_embedding: makeBasisEmbedding(randomAxis),
        p_model_version: 1,
        p_sample_count: 3,
      });
      if (rpcError) throw rpcError;
      if (data?.status !== 'success') throw new Error(data?.message || 'Enrollment failed.');
      setStatusMsg('Face embedding enrolled successfully.');
      await loadDashboard();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Face enrollment failed.');
    }
  };

  const handleSignOut = async () => {
    const supabase = createBrowserSupa();
    await supabase.auth.signOut();
    router.push('/customer/login');
  };

  if (loading) {
    return (
      <main className="min-h-screen bg-slate-950 flex items-center justify-center text-slate-300">
        Loading customer dashboard...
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
            <span className="hidden text-sm text-slate-400 sm:block">Customer Portal</span>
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

      <div className="mx-auto max-w-7xl px-6 py-10 space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-sm font-semibold uppercase tracking-widest text-cyan-400">
              Customer Wallet
            </p>
            <h1 className="mt-2 text-3xl font-bold sm:text-4xl">
              Welcome, {profile?.full_name || 'Customer'}
            </h1>
            <p className="mt-2 text-sm text-slate-400">
              FacePay ID: <span className="font-mono text-cyan-300">{profile?.facepay_id ?? 'N/A'}</span>
              {' · '}
              {profile?.email}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <span className="rounded-full border border-cyan-500/30 bg-cyan-500/10 px-4 py-2 text-sm text-cyan-300">
              {profile?.face_enrolled ? 'Face Enrolled' : 'Face Not Enrolled'}
            </span>
            <button
              onClick={handleEnrollDemoFace}
              className="rounded-lg border border-slate-700 px-4 py-2 text-sm hover:bg-slate-800"
            >
              Enroll Demo Face
            </button>
          </div>
        </div>

        {error && (
          <div className="rounded-xl border border-red-500/40 bg-red-500/10 p-4 text-sm text-red-300">
            {error}
          </div>
        )}
        {statusMsg && (
          <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-4 text-sm text-emerald-300">
            {statusMsg}
          </div>
        )}

        <section className="grid gap-5 sm:grid-cols-3">
          <div className="rounded-2xl border border-slate-800 bg-slate-900 p-6">
            <p className="text-sm text-slate-400">Available Balance</p>
            <p className="mt-3 text-3xl font-bold text-cyan-400">{wallet?.balance ?? 0} FPC</p>
          </div>
          <div className="rounded-2xl border border-slate-800 bg-slate-900 p-6">
            <p className="text-sm text-slate-400">Total Credited</p>
            <p className="mt-3 text-3xl font-bold text-emerald-400">{wallet?.total_earned ?? 0} FPC</p>
          </div>
          <div className="rounded-2xl border border-slate-800 bg-slate-900 p-6">
            <p className="text-sm text-slate-400">Total Debited</p>
            <p className="mt-3 text-3xl font-bold text-amber-400">{wallet?.total_spent ?? 0} FPC</p>
          </div>
        </section>

        <section className="grid gap-6 lg:grid-cols-2">
          <form
            onSubmit={handleTransfer}
            className="rounded-2xl border border-slate-800 bg-slate-900 p-6 space-y-4"
          >
            <h2 className="text-xl font-bold">Send FPC</h2>
            <p className="text-sm text-slate-400">
              Send FacePay Coins by FacePay ID (or use Face Recognition on the right to auto-fill).
            </p>

            <div>
              <label className="mb-2 block text-sm text-slate-300">Recipient FacePay ID</label>
              <input
                required
                value={recipientFacepayId}
                onChange={(e) => setRecipientFacepayId(e.target.value)}
                placeholder="e.g. FP-BOB00002 or FP-COFFEE01"
                className="w-full rounded-lg border border-slate-700 bg-slate-800 px-4 py-3 text-white placeholder-slate-500"
              />
            </div>

            <div>
              <label className="mb-2 block text-sm text-slate-300">Amount (FPC)</label>
              <input
                required
                type="number"
                min={1}
                step={1}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="50"
                className="w-full rounded-lg border border-slate-700 bg-slate-800 px-4 py-3 text-white placeholder-slate-500"
              />
            </div>

            <button
              type="submit"
              disabled={sending}
              className="w-full rounded-lg bg-cyan-500 py-3 font-bold text-slate-950 transition hover:bg-cyan-400 disabled:opacity-50"
            >
              {sending ? 'Sending...' : 'Send FPC'}
            </button>
          </form>

          <div className="rounded-2xl border border-slate-800 bg-slate-900 p-6 space-y-4">
            <h2 className="text-xl font-bold">Recognize Recipient by Face</h2>
            <p className="text-sm text-slate-400">
              Simulate a face scan using the seeded 128-dim embeddings in <code>face_enrollments</code>.
            </p>
            <div className="grid grid-cols-2 gap-3">
              {[
                { label: 'Scan Bob', axis: 1 },
                { label: 'Scan Charlie', axis: 2 },
                { label: 'Scan Brew & Bean', axis: 3 },
                { label: 'Scan PageTurner', axis: 4 },
              ].map((item) => (
                <button
                  key={item.axis}
                  type="button"
                  disabled={matchingFace}
                  onClick={() => handleDemoFaceScan(item.axis)}
                  className="rounded-lg border border-slate-700 bg-slate-800 px-4 py-3 text-sm font-medium hover:border-cyan-500 disabled:opacity-50"
                >
                  {item.label}
                </button>
              ))}
            </div>

            {faceMatches.length > 0 && (
              <div className="mt-4 space-y-2">
                {faceMatches.map((m) => (
                  <div
                    key={m.user_id}
                    className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950 px-4 py-3 text-sm"
                  >
                    <div>
                      <p className="font-semibold">{m.business_name || m.full_name}</p>
                      <p className="font-mono text-xs text-cyan-400">{m.facepay_id}</p>
                    </div>
                    <span className="text-xs text-emerald-400">
                      {(m.similarity * 100).toFixed(1)}% match
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        <section className="grid gap-6 lg:grid-cols-2">
          <div className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900">
            <div className="border-b border-slate-800 p-5">
              <h2 className="text-lg font-bold">Recent Transactions</h2>
            </div>
            <div className="divide-y divide-slate-800">
              {transactions.length === 0 ? (
                <p className="p-5 text-sm text-slate-500">No transactions yet.</p>
              ) : (
                transactions.map((tx) => {
                  const isDebit = tx.from_user_id === profile?.id;
                  return (
                    <div key={tx.id} className="flex items-center justify-between p-4 text-sm">
                      <div>
                        <p className="font-medium">{isDebit ? 'Sent FPC' : 'Received FPC'}</p>
                        <p className="font-mono text-xs text-slate-500">{tx.id}</p>
                      </div>
                      <div className="text-right">
                        <p className={isDebit ? 'font-bold text-amber-400' : 'font-bold text-emerald-400'}>
                          {isDebit ? `-${tx.amount}` : `+${tx.amount}`} FPC
                        </p>
                        <p className="text-xs text-slate-400">{tx.status}</p>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          <div className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900">
            <div className="border-b border-slate-800 p-5">
              <h2 className="text-lg font-bold">Ledger Entries</h2>
            </div>
            <div className="divide-y divide-slate-800">
              {ledger.length === 0 ? (
                <p className="p-5 text-sm text-slate-500">No ledger entries yet.</p>
              ) : (
                ledger.map((entry) => (
                  <div key={entry.id} className="flex items-center justify-between p-4 text-sm">
                    <div>
                      <p className="font-medium capitalize">{entry.entry_type}</p>
                      <p className="text-xs text-slate-400">{entry.description || entry.transaction_id}</p>
                    </div>
                    <p
                      className={
                        entry.entry_type === 'debit'
                          ? 'font-bold text-amber-400'
                          : 'font-bold text-emerald-400'
                      }
                    >
                      {entry.entry_type === 'debit' ? `-${entry.amount}` : `+${entry.amount}`} FPC
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
