'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createBrowserSupa } from '@/lib/supabase';
import type { PaymentFinishGesture } from '@/lib/fpc';
import {
  Alert,
  ArrowRightIcon,
  FacePayLogo,
  SimulationBadge,
  StoreIcon,
  WalletIcon,
  inputClass,
  labelClass,
  primaryButtonClass,
  secondaryButtonClass,
} from '@/components/ui';

type AccountRole = 'customer' | 'merchant';

const GESTURE_OPTIONS: ReadonlyArray<{ value: PaymentFinishGesture; label: string; description: string }> = [
  { value: 'hold_still', label: 'Hold hand still', description: 'Pause for one second after writing' },
  { value: 'thumbs_up', label: 'Thumbs-up', description: 'Raise your thumb after writing' },
  { value: 'closed_fist', label: 'Closed fist', description: 'Close your hand after writing' },
];

export default function RegisterPage() {
  const router = useRouter();
  const [step, setStep] = useState<'role' | 'details'>('role');
  const [role, setRole] = useState<AccountRole>('customer');

  const [fullName, setFullName] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [businessCategory, setBusinessCategory] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [paymentFinishGesture, setPaymentFinishGesture] = useState<PaymentFinishGesture>('hold_still');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const handleRegister = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    if (password.length < 8) {
      setError('Use a password with at least 8 characters.');
      return;
    }
    if (!fullName.trim()) {
      setError('Enter your full name.');
      return;
    }
    if (role === 'merchant' && (!businessName.trim() || !businessCategory.trim())) {
      setError('Enter your business name and category.');
      return;
    }

    setLoading(true);
    try {
      const supabase = createBrowserSupa();
      const metadata =
        role === 'customer'
          ? {
              role: 'customer',
              full_name: fullName.trim(),
              phone: phone.trim() || null,
              payment_finish_gesture: paymentFinishGesture,
            }
          : {
              role: 'merchant',
              full_name: fullName.trim(),
              business_name: businessName.trim(),
              business_category: businessCategory.trim(),
              phone: phone.trim() || null,
            };

      const { data, error: authError } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: { data: metadata },
      });

      if (authError) {
        if (/already registered|already exists/i.test(authError.message)) {
          setError('An account with this email may already exist. Try signing in or resetting your password.');
        } else if (/rate limit|too many/i.test(authError.message)) {
          setError('Too many attempts. Wait a moment and try again.');
        } else if (/password/i.test(authError.message)) {
          setError(authError.message);
        } else {
          setError(authError.message || 'Registration failed. Try again.');
        }
        return;
      }
      if (!data.user) {
        setError('Account creation did not return a user. Try again.');
        return;
      }

      if (data.session) {
        router.replace(role === 'customer' ? '/customer/dashboard' : '/merchant/dashboard');
        router.refresh();
        return;
      }

      setNotice(
        'Account created. Check your email for a confirmation link, then sign in. If email confirmation is turned off in this project, you can sign in right away.'
      );
    } catch {
      setError('Could not create the account right now. Check your connection and try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <main id="main-content" className="flex flex-1 items-center justify-center px-4 py-10 sm:px-6">
      <div className="w-full max-w-xl overflow-hidden rounded-3xl border border-line bg-surface card-shadow">
        <div className="flex items-center justify-between gap-3 border-b border-line bg-canvas/60 px-6 py-5 sm:px-8">
          <FacePayLogo />
          <span className="rounded-full border border-line bg-surface px-3 py-1 text-xs font-semibold text-muted">
            {step === 'role' ? 'Step 1 of 2' : 'Step 2 of 2'}
          </span>
        </div>

        <div className="p-6 sm:p-8">
          {step === 'role' ? (
            <div className="space-y-6">
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-ink">Choose account type</h1>
                <p className="mt-1.5 text-sm leading-6 text-muted">Select how you want to use the FacePay demo.</p>
              </div>

              <SimulationBadge />

              <div className="space-y-3">
                <button
                  type="button"
                  onClick={() => {
                    setRole('customer');
                    setStep('details');
                  }}
                  className="group flex w-full items-start gap-4 rounded-2xl border border-line bg-surface p-5 text-left transition hover:border-brand/40 hover:bg-soft-blue/50"
                >
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-soft-blue text-brand-strong">
                    <WalletIcon className="h-5 w-5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center justify-between gap-2">
                      <span className="font-bold text-ink">Customer account</span>
                      <ArrowRightIcon className="h-4 w-4 text-muted transition group-hover:translate-x-0.5 group-hover:text-brand" />
                    </span>
                    <span className="mt-1 block text-xs leading-5 text-muted">
                      Start with 1,000 simulated FPC, pay people and merchants by FacePay ID or request link, and
                      complete face and palm setup before your first payment.
                    </span>
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setRole('merchant');
                    setStep('details');
                  }}
                  className="group flex w-full items-start gap-4 rounded-2xl border border-line bg-surface p-5 text-left transition hover:border-teal/40 hover:bg-soft-teal/60"
                >
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-soft-teal text-teal-strong">
                    <StoreIcon className="h-5 w-5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center justify-between gap-2">
                      <span className="font-bold text-ink">Merchant account</span>
                      <ArrowRightIcon className="h-4 w-4 text-muted transition group-hover:translate-x-0.5 group-hover:text-teal" />
                    </span>
                    <span className="mt-1 block text-xs leading-5 text-muted">
                      Create payment requests with a fixed amount and expiry, share a link or QR code, and track which
                      requests are paid. Merchant accounts receive FPC and need no biometric enrollment.
                    </span>
                  </span>
                </button>
              </div>

              <p className="text-center text-sm text-muted">
                Already have an account?{' '}
                <Link href="/login" className="font-semibold text-brand hover:underline">
                  Sign in
                </Link>
              </p>
              <p className="text-center text-xs leading-5 text-muted">
                Administrator accounts are provisioned by the operator only.
              </p>
            </div>
          ) : (
            <form onSubmit={handleRegister} className="space-y-4" noValidate>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h1 className="text-2xl font-bold tracking-tight text-ink">
                    {role === 'customer' ? 'Customer details' : 'Merchant details'}
                  </h1>
                  <p className="mt-1 text-xs leading-5 text-muted">
                    {role === 'customer'
                      ? 'Create your wallet with 1,000 simulated FPC. After signing in, complete face and palm setup before making a payment.'
                      : 'Create your business account with 1,000 simulated FPC for receiving demo payments.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setStep('role');
                    setError(null);
                    setNotice(null);
                  }}
                  className="shrink-0 text-xs font-semibold text-muted hover:text-ink hover:underline"
                >
                  Change type
                </button>
              </div>

              {error && <Alert tone="error">{error}</Alert>}
              {notice && (
                <Alert tone="success">
                  {notice}{' '}
                  <Link href="/login" className="font-semibold underline">
                    Go to sign in
                  </Link>
                </Alert>
              )}

              {role === 'merchant' && (
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="register-business-name" className={labelClass}>
                      Business name
                    </label>
                    <input
                      id="register-business-name"
                      required
                      value={businessName}
                      onChange={(e) => setBusinessName(e.target.value)}
                      placeholder="e.g. Test Cafe"
                      maxLength={120}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label htmlFor="register-business-category" className={labelClass}>
                      Business category
                    </label>
                    <input
                      id="register-business-category"
                      required
                      value={businessCategory}
                      onChange={(e) => setBusinessCategory(e.target.value)}
                      placeholder="e.g. Cafe"
                      maxLength={80}
                      className={inputClass}
                    />
                  </div>
                </div>
              )}

              <div>
                <label htmlFor="register-full-name" className={labelClass}>
                  {role === 'merchant' ? 'Owner’s full name' : 'Full name'}
                </label>
                <input
                  id="register-full-name"
                  required
                  autoComplete="name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder={role === 'merchant' ? 'Owner name' : 'Your name'}
                  maxLength={120}
                  className={inputClass}
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="register-email" className={labelClass}>
                    Email
                  </label>
                  <input
                    id="register-email"
                    required
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label htmlFor="register-phone" className={labelClass}>
                    Phone <span className="font-normal text-muted">(optional)</span>
                  </label>
                  <input
                    id="register-phone"
                    type="tel"
                    autoComplete="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="Phone number"
                    maxLength={40}
                    className={inputClass}
                  />
                </div>
              </div>

              {role === 'customer' && (
                <fieldset className="rounded-xl border border-line bg-canvas/60 p-4">
                  <legend className="px-1 text-sm font-semibold text-ink">
                    Optional air-writing finish preference
                  </legend>
                  <p className="mt-1 text-xs leading-5 text-muted">
                    Only used by the optional air-writing helper that fills the amount field. You can always type the
                    amount instead. Every payment still requires face, palm, and confirmation-gesture verification.
                  </p>
                  <div className="mt-3 grid gap-2">
                    {GESTURE_OPTIONS.map((option) => {
                      const selected = paymentFinishGesture === option.value;
                      return (
                        <label
                          key={option.value}
                          className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition ${
                            selected
                              ? 'border-brand/40 bg-soft-blue'
                              : 'border-line bg-surface hover:border-brand/25'
                          }`}
                        >
                          <input
                            type="radio"
                            name="payment_finish_gesture"
                            value={option.value}
                            checked={selected}
                            onChange={() => setPaymentFinishGesture(option.value)}
                            className="mt-1 h-4 w-4 accent-[#2563EB]"
                          />
                          <span>
                            <span className="block text-sm font-semibold text-ink">{option.label}</span>
                            <span className="mt-0.5 block text-xs text-muted">{option.description}</span>
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </fieldset>
              )}

              <div>
                <label htmlFor="register-password" className={labelClass}>
                  Password
                </label>
                <div className="relative">
                  <input
                    id="register-password"
                    required
                    minLength={8}
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="At least 8 characters"
                    aria-describedby="register-password-hint"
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
                <p id="register-password-hint" className="mt-1.5 text-xs text-muted">
                  Use at least 8 characters. Never reuse a password from another site.
                </p>
              </div>

              <button type="submit" disabled={loading} className={`${primaryButtonClass} w-full`}>
                {loading
                  ? 'Creating account…'
                  : role === 'customer'
                    ? 'Create customer account'
                    : 'Create merchant account'}
              </button>

              <button
                type="button"
                onClick={() => {
                  setRole(role === 'customer' ? 'merchant' : 'customer');
                  setError(null);
                  setNotice(null);
                }}
                className={`${secondaryButtonClass} w-full`}
              >
                {role === 'customer' ? 'Register a business instead' : 'Register as a customer instead'}
              </button>

              <p className="text-center text-sm text-muted">
                Already registered?{' '}
                <Link href="/login" className="font-semibold text-brand hover:underline">
                  Sign in
                </Link>
              </p>
            </form>
          )}
        </div>
      </div>
    </main>
  );
}
