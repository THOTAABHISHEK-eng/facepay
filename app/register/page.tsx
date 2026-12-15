'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createBrowserSupa } from '@/lib/supabase';
import type { FinishGesture } from '@/components/AirWritingScanner';

type AccountRole = 'customer' | 'merchant';

export default function UnifiedRegister() {
  const router = useRouter();
  const [step, setStep] = useState<'role' | 'details'>('role');
  const [role, setRole] = useState<AccountRole>('customer');

  const [fullName, setFullName] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [businessCategory, setBusinessCategory] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [paymentFinishGesture, setPaymentFinishGesture] = useState<FinishGesture>('hold_still');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const handleRegister = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setNotice(null);

    try {
      const supabase = createBrowserSupa();
      const metadata =
        role === 'customer'
          ? {
              role: 'customer',
              full_name: fullName,
              phone,
              payment_finish_gesture: paymentFinishGesture,
            }
          : {
              role: 'merchant',
              full_name: fullName,
              business_name: businessName,
              business_category: businessCategory,
              phone,
            };

      const { data, error: authError } = await supabase.auth.signUp({
        email,
        password,
        options: { data: metadata },
      });

      if (authError) throw authError;
      if (!data.user) throw new Error('Account creation failed.');

      if (data.session) {
        if (role === 'customer') {
          router.push('/enroll-face');
        } else {
          router.push('/merchant/dashboard');
        }
        return;
      }

      setNotice(
        role === 'customer'
          ? 'Account created! Please verify your email, then sign in to scan and register your face.'
          : 'Merchant account created! Please verify your email, then sign in to open your dashboard.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen bg-slate-950 flex items-center justify-center p-6 text-white">
      <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-8 shadow-2xl">
        <div className="mb-6 flex items-center justify-between">
          <Link href="/" className="text-xl font-extrabold tracking-tight">
            Face<span className="text-cyan-400">Pay</span>
          </Link>
          <span className="rounded-full border border-slate-700 px-3 py-1 text-xs text-slate-400">
            {step === 'role' ? 'Step 1 of 2' : 'Step 2 of 2'}
          </span>
        </div>

        {step === 'role' ? (
          <div className="space-y-6">
            <div>
              <h1 className="text-2xl font-bold">Choose Account Type</h1>
              <p className="mt-1 text-sm text-slate-400">
                Select how you want to use FacePay.
              </p>
            </div>

            <div className="space-y-3">
              <button
                type="button"
                onClick={() => {
                  setRole('customer');
                  setStep('details');
                }}
                className="w-full rounded-xl border border-slate-700 bg-slate-800/70 p-5 text-left transition hover:border-cyan-500"
              >
                <p className="font-bold text-white">Customer Account</p>
                <p className="mt-1 text-xs text-slate-400">
                  Enroll your face, start with 1,000 FPC, and pay anyone face-to-face.
                </p>
              </button>

              <button
                type="button"
                onClick={() => {
                  setRole('merchant');
                  setStep('details');
                }}
                className="w-full rounded-xl border border-slate-700 bg-slate-800/70 p-5 text-left transition hover:border-emerald-500"
              >
                <p className="font-bold text-white">Merchant Account</p>
                <p className="mt-1 text-xs text-slate-400">
                  Accept FPC payments for your business (no face ID required).
                </p>
              </button>
            </div>

            <p className="text-center text-sm text-slate-400">
              Already have an account?{' '}
              <Link href="/login" className="text-cyan-400 hover:underline">
                Login
              </Link>
            </p>
          </div>
        ) : (
          <form onSubmit={handleRegister} className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h1 className="text-2xl font-bold">
                  {role === 'customer' ? 'Customer Details' : 'Merchant Details'}
                </h1>
                <p className="mt-1 text-xs text-slate-400">
                  {role === 'customer'
                    ? 'Next step: scan your face to complete setup.'
                    : 'Create your business account with 1,000 FPC.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setStep('role');
                  setError(null);
                  setNotice(null);
                }}
                className="text-xs text-slate-400 hover:text-white"
              >
                Change type
              </button>
            </div>

            {error && (
              <div className="rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-sm text-red-300">
                {error}
              </div>
            )}
            {notice && (
              <div className="rounded-lg border border-cyan-500/40 bg-cyan-500/10 p-3 text-sm text-cyan-200">
                {notice}
              </div>
            )}

            {role === 'merchant' && (
              <>
                <input
                  required
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                  placeholder="Business name"
                  className="w-full rounded-lg border border-slate-700 bg-slate-800 px-4 py-3 text-white placeholder-slate-500 outline-none focus:border-cyan-400"
                />
                <input
                  required
                  value={businessCategory}
                  onChange={(e) => setBusinessCategory(e.target.value)}
                  placeholder="Business category"
                  className="w-full rounded-lg border border-slate-700 bg-slate-800 px-4 py-3 text-white placeholder-slate-500 outline-none focus:border-cyan-400"
                />
              </>
            )}

            {role === 'customer' && (
              <div className="rounded-xl border border-amber-400/20 bg-amber-400/5 p-4">
                <p className="text-sm font-semibold text-amber-200">Choose your air-writing finish gesture</p>
                <p className="mt-1 text-xs text-slate-400">Write the amount with your index finger, then use this action to finish.</p>
                <div className="mt-3 grid gap-2">
                  {([
                    ['thumbs_up', 'Thumbs-up', 'Raise your thumb after writing'],
                    ['closed_fist', 'Closed fist', 'Close your hand after writing'],
                    ['hold_still', 'Hold hand still', 'Pause for one second after writing'],
                  ] as const).map(([value, label, description]) => (
                    <button key={value} type="button" onClick={() => setPaymentFinishGesture(value)} className={`rounded-lg border p-3 text-left transition ${paymentFinishGesture === value ? 'border-amber-400 bg-amber-400/10' : 'border-slate-700 bg-slate-800/60 hover:border-amber-400/60'}`}>
                      <p className="text-sm font-semibold text-white">{paymentFinishGesture === value ? '● ' : '○ '}{label}</p>
                      <p className="mt-1 text-xs text-slate-400">{description}</p>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <input
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder={role === 'merchant' ? "Owner's full name" : 'Full name'}
              className="w-full rounded-lg border border-slate-700 bg-slate-800 px-4 py-3 text-white placeholder-slate-500 outline-none focus:border-cyan-400"
            />

            <input
              required
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Username / Email"
              className="w-full rounded-lg border border-slate-700 bg-slate-800 px-4 py-3 text-white placeholder-slate-500 outline-none focus:border-cyan-400"
            />

            <input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="Phone number"
              className="w-full rounded-lg border border-slate-700 bg-slate-800 px-4 py-3 text-white placeholder-slate-500 outline-none focus:border-cyan-400"
            />

            <input
              required
              minLength={6}
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Password"
              className="w-full rounded-lg border border-slate-700 bg-slate-800 px-4 py-3 text-white placeholder-slate-500 outline-none focus:border-cyan-400"
            />

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-lg bg-cyan-500 py-3 font-bold text-slate-950 transition hover:bg-cyan-400 disabled:opacity-50"
            >
              {loading
                ? 'Creating account...'
                : role === 'customer'
                ? 'Continue to Face Scan'
                : 'Create Merchant Account'}
            </button>

            <p className="text-center text-sm text-slate-400">
              Already registered?{' '}
              <Link href="/login" className="text-cyan-400 hover:underline">
                Login
              </Link>
            </p>
          </form>
        )}
      </div>
    </main>
  );
}
