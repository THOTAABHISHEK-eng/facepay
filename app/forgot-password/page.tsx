'use client';

import { useState } from 'react';
import Link from 'next/link';
import { createBrowserSupa } from '@/lib/supabase';
import { Alert, FacePayLogo, inputClass, labelClass, primaryButtonClass, secondaryButtonClass } from '@/components/ui';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const supabase = createBrowserSupa();
      const redirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent('/reset-password')}`;
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo });

      if (resetError && /rate limit|too many|security purposes/i.test(resetError.message)) {
        setError('Too many reset requests. Wait a few minutes and try again.');
        return;
      }

      // Show the same confirmation whether or not an account exists, so this
      // page cannot be used to discover registered email addresses.
      setSent(true);
    } catch {
      setError('Could not request a password reset right now. Check your connection and try again.');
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
            Password help
          </span>
        </div>

        <h1 className="text-2xl font-bold tracking-tight text-ink">Reset your password</h1>
        <p className="mt-1.5 text-sm leading-6 text-muted">
          Enter the email address for your FacePay account. If an account exists, we will send a link to choose a new
          password.
        </p>

        {sent ? (
          <div className="mt-6 space-y-4">
            <Alert tone="success">
              If an account exists for that email, a password reset link is on its way. Open the link in the same
              browser, then choose a new password.
            </Alert>
            <p className="text-xs leading-5 text-muted">
              Nothing arrived? Check spam, confirm the email address is spelled correctly, or wait a few minutes before
              requesting another link. Email delivery depends on the Supabase project’s SMTP settings.
            </p>
            <div className="flex flex-wrap gap-3">
              <Link href="/login" className={`${primaryButtonClass} flex-1`}>
                Back to sign in
              </Link>
              <button
                type="button"
                onClick={() => {
                  setSent(false);
                  setError(null);
                }}
                className={secondaryButtonClass}
              >
                Use a different email
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            {error && <Alert tone="error">{error}</Alert>}
            <div>
              <label htmlFor="forgot-email" className={labelClass}>
                Email
              </label>
              <input
                id="forgot-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className={inputClass}
              />
            </div>
            <button type="submit" disabled={loading} className={`${primaryButtonClass} w-full`}>
              {loading ? 'Sending reset link…' : 'Send reset link'}
            </button>
            <p className="text-center text-sm text-muted">
              Remembered it?{' '}
              <Link href="/login" className="font-semibold text-brand hover:underline">
                Back to sign in
              </Link>
            </p>
          </form>
        )}
      </div>
    </main>
  );
}
