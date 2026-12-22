'use client';

import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { createBrowserSupa } from '@/lib/supabase';
import { apiGet } from '@/lib/client-api';
import { resolvePostLoginPath } from '@/lib/validation';
import type { MeResponse } from '@/lib/types';
import {
  Alert,
  CheckIcon,
  FacePayLogo,
  LockIcon,
  ShieldIcon,
  SimulationBadge,
  inputClass,
  labelClass,
  primaryButtonClass,
  secondaryButtonClass,
} from '@/components/ui';

function LoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const next = searchParams.get('next');
  const linkError = searchParams.get('error') === 'link';
  const justReset = searchParams.get('reset') === '1';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const supabase = createBrowserSupa();
      const { error: authError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (authError) {
        const message = authError.message || '';
        if (/invalid login credentials/i.test(message)) {
          setError('Incorrect email or password.');
        } else if (/email not confirmed/i.test(message)) {
          setError('Confirm your email address using the link we sent, then sign in.');
        } else if (/rate limit|too many/i.test(message)) {
          setError('Too many sign-in attempts. Wait a moment and try again.');
        } else {
          setError(message || 'Sign in failed. Check your details and try again.');
        }
        return;
      }

      const me = await apiGet<MeResponse>('/api/me');
      if (!me.ok) {
        try {
          await supabase.auth.signOut();
        } catch {
          // Session will expire on its own if sign-out cannot reach the server.
        }
        setError(me.message);
        return;
      }

      router.replace(resolvePostLoginPath(me.data.profile.role, next));
      router.refresh();
    } catch {
      setError('Could not sign in right now. Check your connection and try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <main id="main-content" className="flex flex-1 items-center justify-center px-4 py-10 sm:px-6">
      <div className="grid w-full max-w-4xl overflow-hidden rounded-3xl border border-line bg-surface card-shadow lg:grid-cols-[minmax(0,1fr)_minmax(0,0.85fr)]">
        <div className="p-6 sm:p-9">
          <div className="mb-7 flex items-center justify-between gap-3">
            <FacePayLogo />
            <span className="rounded-full border border-line bg-canvas px-3 py-1 text-xs font-semibold text-muted">
              Sign in
            </span>
          </div>

          <h1 className="text-2xl font-bold tracking-tight text-ink">Welcome back</h1>
          <p className="mt-1.5 text-sm leading-6 text-muted">
            One sign-in for customer, merchant, and administrator accounts.
          </p>

          <div className="mt-5 space-y-3">
            {linkError && (
              <Alert tone="error">
                That confirmation or recovery link is invalid or has expired. Request a new link and try again.
              </Alert>
            )}
            {justReset && !linkError && (
              <Alert tone="success">Your password was updated. Sign in with your new password.</Alert>
            )}
            {error && <Alert tone="error">{error}</Alert>}
          </div>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label htmlFor="login-email" className={labelClass}>
                Email
              </label>
              <input
                id="login-email"
                name="email"
                type="email"
                required
                autoComplete="username"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className={inputClass}
              />
            </div>

            <div>
              <div className="flex items-baseline justify-between gap-3">
                <label htmlFor="login-password" className={labelClass}>
                  Password
                </label>
                <Link href="/forgot-password" className="mb-1.5 text-xs font-semibold text-brand hover:underline">
                  Forgot password?
                </Link>
              </div>
              <div className="relative">
                <input
                  id="login-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Your password"
                  className={`${inputClass} pr-20`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((value) => !value)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  aria-pressed={showPassword}
                  className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg px-2 py-1 text-xs font-semibold text-muted hover:bg-canvas hover:text-ink"
                >
                  {showPassword ? 'Hide' : 'Show'}
                </button>
              </div>
            </div>

            <button type="submit" disabled={loading} className={`${primaryButtonClass} w-full`}>
              {loading ? 'Signing in…' : 'Sign in'}
            </button>
          </form>

          <p className="mt-6 text-center text-sm text-muted">
            New to FacePay?{' '}
            <Link href="/register" className="font-semibold text-brand hover:underline">
              Create an account
            </Link>
          </p>
          <p className="mt-3 text-center text-xs leading-5 text-muted">
            Administrator accounts are created by the operator only; they cannot be registered here.
          </p>
        </div>

        <aside className="brand-gradient hidden flex-col justify-between p-8 text-white lg:flex">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold">
              <ShieldIcon className="h-4 w-4" /> Calm, review-first payments
            </span>
            <h2 className="mt-6 text-2xl font-bold leading-snug tracking-tight">
              Every payment is reviewed before a single FPC moves.
            </h2>
            <ul className="mt-6 space-y-3 text-sm leading-6 text-white/90">
              <li className="flex gap-2.5">
                <CheckIcon className="mt-0.5 h-4 w-4 shrink-0" /> Server-created payment intents with one-time challenges
              </li>
              <li className="flex gap-2.5">
                <CheckIcon className="mt-0.5 h-4 w-4 shrink-0" /> Atomic debit and credit ledger entries
              </li>
              <li className="flex gap-2.5">
                <CheckIcon className="mt-0.5 h-4 w-4 shrink-0" /> Face, palm, and gesture verification required for
                every payment
              </li>
            </ul>
          </div>
          <div className="rounded-2xl bg-white/10 p-4 text-xs leading-5 text-white/85">
            <p className="flex items-center gap-2 font-semibold text-white">
              <LockIcon className="h-4 w-4" /> Simulation boundary
            </p>
            <p className="mt-1.5">
              FPC is a demonstration currency with no cash value. No real money, banks, cards, or UPI are connected.
            </p>
          </div>
        </aside>
      </div>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <main id="main-content" className="flex flex-1 items-center justify-center text-muted">
          <p role="status">Loading sign in…</p>
        </main>
      }
    >
      <LoginContent />
    </Suspense>
  );
}
