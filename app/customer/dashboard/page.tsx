'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createBrowserSupa, type Profile, type TransactionSummary, type Wallet } from '@/lib/supabase';
import FaceScanner from '@/components/FaceScanner';
import AirWritingScanner, { type FinishGesture } from '@/components/AirWritingScanner';
import PalmVerificationScanner from '@/components/PalmVerificationScanner';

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

export default function CustomerDashboard() {
  const router = useRouter();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [transactions, setTransactions] = useState<TransactionSummary[]>([]);
  const [ledger, setLedger] = useState<LedgerEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const [recipientFacepayId, setRecipientFacepayId] = useState('FP-');
  const [amount, setAmount] = useState('');
  const [gestureMode, setGestureMode] = useState(false);
  const [gestureVerified, setGestureVerified] = useState(false);
  const [palmVerified, setPalmVerified] = useState(false);
  const [updatingFinishGesture, setUpdatingFinishGesture] = useState(false);
  const [sending, setSending] = useState(false);

  const [pendingPayment, setPendingPayment] = useState<{
    recipientId: string;
    amount: number;
    gestureVerified: boolean;
  } | null>(null);
  const [approvingFace, setApprovingFace] = useState(false);
  const [approvalAttempts, setApprovalAttempts] = useState(0);
  const [cooldownUntil, setCooldownUntil] = useState<number | null>(null);
  const [cooldownRemainingSec, setCooldownRemainingSec] = useState(0);

  const [faceMatches, setFaceMatches] = useState<FaceMatch[]>([]);
  const [faceMatchConfidence, setFaceMatchConfidence] = useState<number | null>(null);
  const [matchingFace, setMatchingFace] = useState(false);

  const handleAirAmount = useCallback((recognizedAmount: string) => {
    if (!gestureMode) return;
    setAmount(recognizedAmount);
    setGestureVerified(true);
  }, [gestureMode]);

  const updateFinishGesture = async (value: FinishGesture) => {
    if (!profile) return;
    setUpdatingFinishGesture(true);
    setError(null);
    try {
      const supabase = createBrowserSupa();
      const { data, error: updateError } = await supabase.from('profiles').update({ payment_finish_gesture: value }).eq('id', profile.id).select('*').single();
      if (updateError) throw updateError;
      setProfile(data as Profile);
      setStatusMsg(`Air-writing finish gesture changed to ${value.replace('_', ' ')}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update finish gesture.');
    } finally {
      setUpdatingFinishGesture(false);
    }
  };

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const supabase = createBrowserSupa();
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        router.push('/login');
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

  useEffect(() => {
    if (!profile?.id) return;
    const saved = localStorage.getItem(`facepay_cooldown_${profile.id}`);
    if (saved) {
      const ts = Number(saved);
      if (Number.isFinite(ts) && ts > Date.now()) {
        setCooldownUntil(ts);
      } else {
        localStorage.removeItem(`facepay_cooldown_${profile.id}`);
      }
    }
  }, [profile?.id]);

  useEffect(() => {
    if (!cooldownUntil) {
      setCooldownRemainingSec(0);
      return;
    }
    const update = () => {
      const diff = Math.ceil((cooldownUntil - Date.now()) / 1000);
      if (diff <= 0) {
        setCooldownUntil(null);
        setCooldownRemainingSec(0);
        if (profile?.id) {
          localStorage.removeItem(`facepay_cooldown_${profile.id}`);
        }
      } else {
        setCooldownRemainingSec(diff);
      }
    };
    update();
    const id = setInterval(update, 1000);
    return () => clearInterval(id);
  }, [cooldownUntil, profile?.id]);

  const handleTransfer = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    setStatusMsg(null);

    if (cooldownUntil && cooldownUntil > Date.now()) {
      const mins = Math.floor(cooldownRemainingSec / 60);
      const secs = String(cooldownRemainingSec % 60).padStart(2, '0');
      setError(`Too many failed face approvals. Try again in ${mins}:${secs}.`);
      return;
    }

    if (!profile?.face_enrolled) {
      setError('You must register your face before approving payments. Click "Register Face" above.');
      return;
    }

    const trimmedId = recipientFacepayId.trim().toUpperCase();
    if (!trimmedId || trimmedId === 'FP-' || trimmedId.length <= 3) {
      setError('Enter a valid recipient FacePay ID (e.g. FP-XXXXXXXX).');
      return;
    }

    const parsedAmount = Number.parseInt(amount, 10);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setError('Enter a valid positive integer amount.');
      return;
    }

    if (!gestureMode || !gestureVerified) {
      setError('Turn on air-writing, write the amount, and finish it with your selected hand gesture.');
      return;
    }

    setPalmVerified(false);
    setPendingPayment({ recipientId: trimmedId, amount: parsedAmount, gestureVerified: true });
  };

  const handleApprovePaymentWithFace = async (embedding: number[]) => {
    if (!pendingPayment || !profile) return;
    if (!palmVerified) {
      setError('Verify your open palm and all 8 palm points before face approval.');
      return;
    }
    setApprovingFace(true);
    setSending(true);
    setError(null);
    setStatusMsg(null);

    try {
      const supabase = createBrowserSupa();
      const { data: verifyData, error: verifyError } = await supabase.rpc('verify_my_face', {
        p_embedding: embedding,
        p_threshold: 0.92,
      });

      if (verifyError) throw verifyError;

      if (!verifyData?.matched) {
        const pct = (Number(verifyData?.similarity ?? 0) * 100).toFixed(1);
        const nextAttempts = approvalAttempts + 1;
        if (nextAttempts >= 3) {
          const until = Date.now() + 5 * 60 * 1000;
          setCooldownUntil(until);
          setApprovalAttempts(0);
          localStorage.setItem(`facepay_cooldown_${profile.id}`, String(until));
          setPendingPayment(null);
          throw new Error(`Face does not match (${pct}%). 3 failed attempts — 5 minute cooldown started.`);
        }
        setApprovalAttempts(nextAttempts);
        throw new Error(`Face does not match (${pct}% — ${3 - nextAttempts} attempt${3 - nextAttempts === 1 ? '' : 's'} left).`);
      }

      setApprovalAttempts(0);
      const similarity = Number(verifyData.similarity ?? 1);

      const idempotencyKey = crypto.randomUUID();
      const { data, error: rpcError } = await supabase.rpc('transfer_fpc', {
        recipient_facepay_id: pendingPayment.recipientId,
        amount: pendingPayment.amount,
        idempotency_key: idempotencyKey,
        face_match_confidence: faceMatchConfidence ?? similarity,
        gesture_verified: pendingPayment.gestureVerified,
      });

      if (rpcError) throw rpcError;
      if (!data || data.status !== 'success') {
        throw new Error(data?.message || 'Transfer failed.');
      }

      setStatusMsg(
        `Approved by gesture + palm (8 points) + face (${(similarity * 100).toFixed(0)}% match). Sent ${data.amount} FPC to ${data.recipient_facepay_id}. New balance: ${data.sender_balance} FPC.`
      );
      setPendingPayment(null);
      setRecipientFacepayId('FP-');
      setAmount('');
      setFaceMatchConfidence(null);
      setGestureVerified(false);
      setPalmVerified(false);
      await loadDashboard();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Face approval failed.');
    } finally {
      setApprovingFace(false);
      setSending(false);
    }
  };

  const handleFaceScan = async (embedding: number[]) => {
    setMatchingFace(true);
    setError(null);
    setStatusMsg(null);
    try {
      const supabase = createBrowserSupa();
      const { data, error: rpcError } = await supabase.rpc('match_face_embedding', {
        p_embedding: embedding,
        p_threshold: 0.92,
        p_limit: 3,
      });

      if (rpcError) throw rpcError;
      const matches = ((data || []) as FaceMatch[]).filter((m) => m.user_id !== profile?.id);
      setFaceMatches(matches);

      if (matches.length > 0) {
        setRecipientFacepayId(matches[0].facepay_id);
        setFaceMatchConfidence(matches[0].similarity);
        setStatusMsg(
          `Face recognized: ${matches[0].full_name} (${matches[0].facepay_id}) — ${(matches[0].similarity * 100).toFixed(0)}% match.`
        );
      } else {
        setFaceMatchConfidence(null);
        setError('User not recognized');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Face matching failed.');
    } finally {
      setMatchingFace(false);
    }
  };

  const handleSignOut = async () => {
    const supabase = createBrowserSupa();
    await supabase.auth.signOut();
    router.push('/login');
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
            <Link
              href="/enroll-face?mode=update"
              className="rounded-lg border border-slate-700 px-4 py-2 text-sm font-semibold hover:border-cyan-500 hover:text-cyan-400"
            >
              {profile?.face_enrolled ? 'Update Face' : 'Register Face'}
            </Link>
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
              Enter a FacePay ID (customer or merchant) or scan a customer&apos;s face to auto-fill.
            </p>

            <div>
              <label className="mb-2 block text-sm text-slate-300">Recipient FacePay ID</label>
              <input
                required
                value={recipientFacepayId}
                onChange={(e) => {
                  const raw = e.target.value.toUpperCase();
                  const normalized = raw.startsWith('FP-')
                    ? raw
                    : 'FP-' + raw.replace(/^FP-?/i, '');
                  setRecipientFacepayId(normalized);
                  setFaceMatchConfidence(null);
                }}
                placeholder="FP-XXXXXXXX"
                className="w-full rounded-lg border border-slate-700 bg-slate-800 px-4 py-3 font-mono text-white placeholder-slate-500"
              />
            </div>

            <div>
              <div className="mb-2 flex items-center justify-between gap-3">
                <label className="block text-sm text-slate-300">Amount (FPC)</label>
                <button
                  type="button"
                  onClick={() => {
                    setGestureMode((enabled) => !enabled);
                    setGestureVerified(false);
                    if (!gestureMode) setAmount('');
                  }}
                  className={`rounded-full border px-3 py-1 text-xs font-semibold transition ${gestureMode ? 'border-emerald-400/50 bg-emerald-400/10 text-emerald-300' : 'border-slate-700 text-slate-400 hover:border-emerald-400'}`}
                >
                  {gestureMode ? 'Air-writing ON' : 'Use air-writing'}
                </button>
              </div>
              <input
                required
                type="number"
                min={1}
                step={1}
                value={amount}
                onChange={(e) => {
                  if (!gestureMode) setAmount(e.target.value);
                }}
                readOnly={gestureMode}
                placeholder={gestureMode ? 'Write digits in the camera' : 'Amount'}
                className={`w-full rounded-lg border border-slate-700 bg-slate-800 px-4 py-3 text-white placeholder-slate-500 ${gestureMode ? 'cursor-not-allowed text-emerald-300' : ''}`}
              />
              {gestureMode && <p className="mt-2 text-xs text-amber-300">Write digits such as <strong>100</strong>, then finish with your selected gesture. The detected amount will appear here.</p>}
            </div>

            <button
              type="submit"
              disabled={sending || cooldownRemainingSec > 0}
              className="w-full rounded-lg bg-cyan-500 py-3 font-bold text-slate-950 transition hover:bg-cyan-400 disabled:opacity-50"
            >
              {cooldownRemainingSec > 0
                ? `Cooldown (${Math.floor(cooldownRemainingSec / 60)}:${String(cooldownRemainingSec % 60).padStart(2, '0')})`
                : sending
                ? 'Processing...'
                : 'Review & Approve with Face'}
            </button>
          </form>

          <div className="rounded-2xl border border-slate-800 bg-slate-900 p-6 space-y-4">
            <h2 className="text-xl font-bold">Recognize Recipient by Face</h2>
            <p className="text-sm text-slate-400">
              Scan the recipient&apos;s face with your camera to look up their FacePay account.
            </p>

            <FaceScanner
              disabled={matchingFace}
              buttonLabel={matchingFace ? 'Matching...' : 'Scan Recipient Face'}
              onCapture={handleFaceScan}
            />

            {faceMatches.length > 0 && (
              <div className="mt-4 space-y-2">
                {faceMatches.map((m) => (
                  <button
                    key={m.user_id}
                    type="button"
                    onClick={() => {
                      setRecipientFacepayId(m.facepay_id);
                      setFaceMatchConfidence(m.similarity);
                    }}
                    className="flex w-full items-center justify-between rounded-lg border border-slate-800 bg-slate-950 px-4 py-3 text-left text-sm hover:border-cyan-500"
                  >
                    <div>
                      <p className="font-semibold">{m.full_name}</p>
                      <p className="font-mono text-xs text-cyan-400">{m.facepay_id}</p>
                    </div>
                    <span className="text-xs text-emerald-400">
                      {(m.similarity * 100).toFixed(1)}% match
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </section>

        <section className="rounded-2xl border border-amber-500/20 bg-slate-900 p-6">
          <div className="mb-5 flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-widest text-amber-300">Air-writing payments</p>
              <h2 className="mt-1 text-xl font-bold">Write the amount in the air</h2>
              <p className="mt-1 max-w-2xl text-sm text-slate-400">Use your index finger to write digits such as 100. Your selected finish gesture completes recognition; the amount is shown before face approval.</p>
            </div>
            <div className="flex items-center gap-2">
              <label className="text-xs text-slate-400" htmlFor="finish-gesture">Finish with</label>
              <select id="finish-gesture" value={profile?.payment_finish_gesture ?? 'hold_still'} disabled={updatingFinishGesture} onChange={(e) => updateFinishGesture(e.target.value as FinishGesture)} className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-xs text-white">
                <option value="thumbs_up">Thumbs-up</option>
                <option value="closed_fist">Closed fist</option>
                <option value="hold_still">Hold hand still</option>
              </select>
            </div>
          </div>
          <AirWritingScanner finishGesture={profile?.payment_finish_gesture ?? 'hold_still'} onAmountRecognized={handleAirAmount} disabled={sending || !gestureMode} />
          {!gestureMode && <p className="mt-3 text-xs text-amber-300">Turn on “Use air-writing” in the payment form to connect the recognized amount to your next payment.</p>}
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

      {pendingPayment && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-slate-700 bg-slate-900 p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-xl font-bold">Approve Payment with Palm + Face</h3>
              <button
                type="button"
                disabled={approvingFace}
                onClick={() => setPendingPayment(null)}
                className="text-sm text-slate-400 hover:text-white"
              >
                Cancel
              </button>
            </div>
            <p className="text-sm text-slate-300">
              Sending <span className="font-bold text-cyan-400">{pendingPayment.amount} FPC</span> to{' '}
              <span className="font-mono text-white">{pendingPayment.recipientId}</span>. Complete the
              selected hand gesture, verify your open palm (8 points), then scan your face and blink.
            </p>
            {error && (
              <div className="rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-sm text-red-300">
                {error}
              </div>
            )}
            {!palmVerified ? (
              <PalmVerificationScanner onVerified={() => setPalmVerified(true)} disabled={approvingFace} />
            ) : (
              <FaceScanner
                autoStart
                disabled={approvingFace}
                buttonLabel={approvingFace ? 'Verifying & Sending...' : 'Verify Face & Send FPC'}
                onCapture={handleApprovePaymentWithFace}
              />
            )}
          </div>
        </div>
      )}
    </main>
  );
}
