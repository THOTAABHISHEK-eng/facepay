'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createBrowserSupa } from '@/lib/supabase';
import { Alert, FacePayLogo, inputClass, labelClass, primaryButtonClass } from '@/components/ui';

type SessionState = 'checking' | 'ready' | 'missing';

export default function ResetPasswordPage() {
  const router = useRouter();
  const [sessionState, setSessionState] = useState<SessionState>('checking');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const supabase = createBrowserSupa();
        const { data } = await supabase.auth.getSession();
        if (!active) return;
        setSessionState(data.session ? 'ready' : 'missing');
      } catch {
        if (active) setSessionState('missing');
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);

    if (password.length < 8) {
      setError('Use a password with at least 8 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('The two passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      const supabase = createBrowserSupa();
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) {
        if (/same password|different from/i.test(updateError.message)) {
          setError('Choose a password that is different from your current one.');
        } else if (/rate limit|too many/i.test(updateError.message)) {
          setError('Too many attempts. Wait a moment and try again.');
        } else {
          setError(updateError.message || 'Could not update your password. Request a new reset link and try again.');
        }
        return;
      }

      setDone(true);
      try {
        await supabase.auth.signOut();
      } catch {
        // The user can still sign in again with the new password.
      }
      router.replace('/login?reset=1');
      router.refresh();
    } catch {
      setError('Could not update your password right now. Check your connection and try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <main id="main-content" className="flex flex-1 items-center justify-center px-4 py-10 sm:px-6">
      <div className="w-full max-w-md rounded-3xl border border-line bg-surface p-6 card-shadow sm:p-8">
        <div className="mb-6 flex items-center justify-between gap-3">
          <FacePayLogo />
          <span className="rounded-full border border-line bg-canvas px-3 py-1 text-xs font-semibold text-muted">
            New password
          </span>
        </div>

        <h1 className="text-2xl font-bold tracking-tight text-ink">Choose a new password</h1>

        {sessionState === 'checking' && (
          <p role="status" className="mt-4 text-sm text-muted">
            Checking your recovery link…
          </p>
        )}

        {sessionState === 'missing' && (
          <div className="mt-5 space-y-4">
            <Alert tone="error">
              This recovery link is invalid or has expired. Request a new reset link and open it in the same browser.
            </Alert>
            <Link href="/forgot-password" className={`${primaryButtonClass} w-full`}>
              Request a new reset link
            </Link>
            <p className="text-center text-sm text-muted">
              <Link href="/login" className="font-semibold text-brand hover:underline">
                Back to sign in
              </Link>
            </p>
          </div>
        )}

        {sessionState === 'ready' && !done && (
          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <p className="text-sm leading-6 text-muted">
              Pick a password you do not use anywhere else. You will be asked to sign in again afterwards.
            </p>
            {error && <Alert tone="error">{error}</Alert>}
            <div>
              <label htmlFor="reset-password" className={labelClass}>
                New password
              </label>
              <input
                id="reset-password"
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 8 characters"
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="reset-confirm" className={labelClass}>
                Confirm new password
              </label>
              <input
                id="reset-confirm"
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Type it again"
                className={inputClass}
              />
            </div>
            <button type="submit" disabled={loading} className={`${primaryButtonClass} w-full`}>
              {loading ? 'Updating password…' : 'Update password'}
            </button>
          </form>
        )}

        {done && (
          <div className="mt-5 space-y-4">
            <Alert tone="success">Password updated. Redirecting you to sign in…</Alert>
            <Link href="/login?reset=1" className={`${primaryButtonClass} w-full`}>
              Go to sign in
            </Link>
          </div>
        )}
      </div>
    </main>
  );
}
