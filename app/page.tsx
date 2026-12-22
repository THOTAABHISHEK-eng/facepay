import Link from 'next/link';
import {
  ActivityIcon,
  ArrowRightIcon,
  CheckIcon,
  FaceMarkIcon,
  FacePayLogo,
  LockIcon,
  QrIcon,
  SendIcon,
  ShieldIcon,
  SimulationBadge,
  StoreIcon,
  WalletIcon,
} from '@/components/ui';

const features = [
  {
    title: 'Review before you pay',
    description:
      'Every payment is a short-lived intent created on the server. Check recipient, amount, and note, then confirm once — retries never double-charge.',
    icon: ShieldIcon,
    tone: 'bg-soft-blue text-brand-strong',
  },
  {
    title: 'Simulated FPC wallet',
    description:
      'New accounts start with 1,000 simulated FacePay Coins. FPC has no cash value and cannot be bought, sold, withdrawn, or exchanged.',
    icon: WalletIcon,
    tone: 'bg-soft-teal text-teal-strong',
  },
  {
    title: 'Merchant requests & QR',
    description:
      'Merchants create a fixed-amount request with an expiry, share its link or QR code, and watch it move from open to paid.',
    icon: QrIcon,
    tone: 'bg-indigo-50 text-indigo',
  },
  {
    title: 'Optional face demo',
    description:
      'Customers may opt in to store a face template so others can find their account. It is a helper only — never identity verification and never payment authorization.',
    icon: FaceMarkIcon,
    tone: 'bg-soft-blue text-brand-strong',
  },
];

const steps = [
  { n: '01', title: 'Choose recipient', text: 'Look up a FacePay ID, scan a merchant QR, or open a request link.' },
  { n: '02', title: 'Review the intent', text: 'The server binds recipient, amount, note, and a short expiry.' },
  { n: '03', title: 'Confirm once', text: 'One explicit confirmation moves simulated FPC atomically in the ledger.' },
  { n: '04', title: 'Keep the receipt', text: 'Every payment leaves a participant-scoped receipt in your activity.' },
];

export default function Home() {
  return (
    <main id="main-content" className="flex flex-1 flex-col">
      <header className="sticky top-0 z-30 border-b border-line/80 bg-surface/90 backdrop-blur">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <FacePayLogo />
          <nav aria-label="Account" className="flex items-center gap-2 sm:gap-3">
            <Link
              href="/help"
              className="hidden rounded-xl px-3 py-2 text-sm font-semibold text-muted transition hover:text-ink sm:inline-flex"
            >
              Help
            </Link>
            <Link
              href="/login"
              className="rounded-xl border border-line bg-surface px-4 py-2 text-sm font-semibold text-ink transition hover:border-brand/35 hover:bg-soft-blue"
            >
              Sign in
            </Link>
            <Link
              href="/register"
              className="inline-flex items-center gap-1.5 rounded-xl bg-brand px-4 py-2 text-sm font-bold text-white shadow-sm shadow-brand/20 transition hover:bg-brand-strong"
            >
              Create account
            </Link>
          </nav>
        </div>
      </header>

      <section className="relative overflow-hidden">
        <div className="hero-grid pointer-events-none absolute inset-0" aria-hidden="true" />
        <div className="relative mx-auto grid w-full max-w-6xl items-center gap-12 px-4 pb-16 pt-12 sm:px-6 sm:pt-16 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:pb-20">
          <div>
            <SimulationBadge />
            <h1 className="mt-5 text-4xl font-extrabold leading-[1.08] tracking-tight text-ink sm:text-5xl lg:text-[3.4rem]">
              Payments you review,
              <span className="brand-gradient-text block">then confirm once.</span>
            </h1>
            <p className="mt-5 max-w-xl text-base leading-7 text-muted sm:text-lg sm:leading-8">
              FacePay is a demonstration wallet for simulated FacePay Coins. Send FPC to people and merchants, pay
              request links by QR, and track every movement in a server-authoritative ledger.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link
                href="/register"
                className="inline-flex items-center gap-2 rounded-xl bg-brand px-6 py-3.5 text-sm font-bold text-white shadow-lg shadow-brand/20 transition hover:bg-brand-strong sm:text-base"
              >
                Create an account
                <ArrowRightIcon className="h-4 w-4" />
              </Link>
              <Link
                href="/login"
                className="rounded-xl border border-line bg-surface px-6 py-3.5 text-sm font-semibold text-ink transition hover:border-brand/35 hover:bg-soft-blue sm:text-base"
              >
                Sign in
              </Link>
            </div>

            <ul className="mt-7 flex flex-wrap gap-x-5 gap-y-2 text-xs font-medium text-muted">
              <li className="flex items-center gap-1.5">
                <CheckIcon className="h-3.5 w-3.5 text-teal" /> No camera required
              </li>
              <li className="flex items-center gap-1.5">
                <CheckIcon className="h-3.5 w-3.5 text-teal" /> Atomic double-entry ledger
              </li>
              <li className="flex items-center gap-1.5">
                <CheckIcon className="h-3.5 w-3.5 text-teal" /> Idempotent retries
              </li>
            </ul>
          </div>

          {/* Illustrative product preview */}
          <div className="relative">
            <div className="brand-gradient absolute -inset-4 rounded-[2rem] opacity-10 blur-2xl" aria-hidden="true" />
            <div className="relative rounded-3xl border border-line bg-surface p-5 card-shadow sm:p-6">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-soft-blue text-brand-strong">
                    <SendIcon className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="text-sm font-bold text-ink">Review payment</p>
                    <p className="text-[11px] text-muted">Simulated FPC · no cash value</p>
                  </div>
                </div>
                <span className="rounded-full border border-warning/25 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-warning">
                  Expires in 4:58
                </span>
              </div>

              <div className="mt-5 rounded-2xl border border-line bg-canvas p-4">
                <p className="text-xs font-medium text-muted">Paying</p>
                <p className="mt-1 text-base font-bold text-ink">Test Cafe</p>
                <p className="text-xs text-muted">Merchant · FP-DEMO0001</p>
                <div className="mt-4 flex items-end justify-between gap-3 border-t border-line pt-4">
                  <div>
                    <p className="text-xs font-medium text-muted">Amount</p>
                    <p className="mt-0.5 text-3xl font-extrabold tracking-tight text-ink">300 FPC</p>
                  </div>
                  <span className="rounded-full border border-teal/25 bg-soft-teal px-2.5 py-1 text-xs font-semibold text-teal-strong">
                    Awaiting confirmation
                  </span>
                </div>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
                <div className="rounded-xl border border-line p-3">
                  <p className="text-muted">Balance after</p>
                  <p className="mt-1 text-sm font-bold text-ink">700 FPC</p>
                </div>
                <div className="rounded-xl border border-line p-3">
                  <p className="text-muted">Ledger entries</p>
                  <p className="mt-1 text-sm font-bold text-ink">1 debit · 1 credit</p>
                </div>
              </div>

              <div className="mt-4 flex items-center gap-2 rounded-xl bg-soft-blue px-3 py-2.5 text-xs leading-5 text-info">
                <LockIcon className="h-4 w-4 shrink-0" />
                Nothing moves until you confirm on this screen.
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto w-full max-w-6xl px-4 pb-16 sm:px-6">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand">One prototype, three roles</p>
            <h2 className="mt-1 text-2xl font-bold tracking-tight text-ink">Pick the workspace that fits you</h2>
          </div>
          <p className="max-w-md text-xs leading-5 text-muted">
            Administrator accounts are provisioned by the operator only and cannot be registered from this page.
          </p>
        </div>

        <div className="grid gap-5 md:grid-cols-3">
          <div className="flex flex-col rounded-2xl border border-brand/20 bg-surface p-6 card-shadow">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-soft-blue text-brand-strong">
              <WalletIcon className="h-5 w-5" />
            </span>
            <h3 className="mt-4 text-lg font-bold text-ink">Customer</h3>
            <p className="mt-1.5 flex-1 text-sm leading-6 text-muted">
              Hold simulated FPC, pay people or merchants, receive via FacePay ID QR, and track receipts and insights.
            </p>
            <Link
              href="/register"
              className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-brand hover:underline"
            >
              Create a customer account <ArrowRightIcon className="h-4 w-4" />
            </Link>
          </div>

          <div className="flex flex-col rounded-2xl border border-teal/20 bg-surface p-6 card-shadow">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-soft-teal text-teal-strong">
              <StoreIcon className="h-5 w-5" />
            </span>
            <h3 className="mt-4 text-lg font-bold text-ink">Merchant</h3>
            <p className="mt-1.5 flex-1 text-sm leading-6 text-muted">
              Create fixed-amount requests with expiry, share a link or QR code, watch status live, and review revenue.
            </p>
            <Link
              href="/register"
              className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-teal-strong hover:underline"
            >
              Register a business <ArrowRightIcon className="h-4 w-4" />
            </Link>
          </div>

          <div className="flex flex-col rounded-2xl border border-indigo/20 bg-surface p-6 card-shadow">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-50 text-indigo">
              <ActivityIcon className="h-5 w-5" />
            </span>
            <h3 className="mt-4 text-lg font-bold text-ink">Administrator</h3>
            <p className="mt-1.5 flex-1 text-sm leading-6 text-muted">
              Operator-provisioned, read-only overview of accounts, ledger activity, intents, requests, and audit events.
            </p>
            <Link
              href="/login"
              className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-indigo hover:underline"
            >
              Sign in to admin console <ArrowRightIcon className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>

      <section className="border-y border-line bg-surface">
        <div className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand">Built for clarity</p>
            <h2 className="mt-1 text-2xl font-bold tracking-tight text-ink sm:text-3xl">
              Calm, honest, and camera-optional
            </h2>
            <p className="mt-2 text-sm leading-6 text-muted">
              FacePay keeps the payment path simple and the simulation boundary explicit. Camera features are optional
              demos you can decline or remove at any time.
            </p>
          </div>

          <div className="mt-8 grid gap-5 sm:grid-cols-2">
            {features.map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.title} className="rounded-2xl border border-line bg-canvas/60 p-6">
                  <span className={`flex h-10 w-10 items-center justify-center rounded-xl ${item.tone}`}>
                    <Icon className="h-5 w-5" />
                  </span>
                  <h3 className="mt-4 text-base font-bold text-ink">{item.title}</h3>
                  <p className="mt-1.5 text-sm leading-6 text-muted">{item.description}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <section className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-teal">How it works</p>
          <h2 className="mt-1 text-2xl font-bold tracking-tight text-ink sm:text-3xl">Four steps, one clear record</h2>
        </div>
        <ol className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {steps.map((step) => (
            <li key={step.n} className="rounded-2xl border border-line bg-surface p-5 card-shadow">
              <span className="text-xs font-bold tracking-widest text-brand">{step.n}</span>
              <h3 className="mt-2 text-sm font-bold text-ink">{step.title}</h3>
              <p className="mt-1.5 text-xs leading-5 text-muted">{step.text}</p>
            </li>
          ))}
        </ol>

        <div className="mt-10 flex flex-col items-start justify-between gap-4 rounded-2xl border border-line bg-ink p-6 text-white sm:flex-row sm:items-center sm:p-8">
          <div>
            <h2 className="text-xl font-bold tracking-tight">Try the simulated FPC demo</h2>
            <p className="mt-1.5 max-w-xl text-sm leading-6 text-soft-blue/80">
              Create an account to get 1,000 simulated FPC. No bank, card, UPI, or real money is involved.
            </p>
          </div>
          <Link
            href="/register"
            className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-bold text-ink transition hover:bg-soft-blue"
          >
            Get started <ArrowRightIcon className="h-4 w-4" />
          </Link>
        </div>
      </section>
    </main>
  );
}
