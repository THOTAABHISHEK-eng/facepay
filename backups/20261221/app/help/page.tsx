import Link from 'next/link';
import type { Metadata } from 'next';
import { FacePayLogo, SimulationBadge, secondaryButtonClass } from '@/components/ui';

export const metadata: Metadata = {
  title: 'Help & support — FacePay demo',
  description: 'Answers about simulated FPC payments, merchant requests, the optional face demo, and account security.',
};

const SECTIONS: ReadonlyArray<{
  title: string;
  items: ReadonlyArray<{ q: string; a: string }>;
}> = [
  {
    title: 'Simulated FPC basics',
    items: [
      {
        q: 'Does FPC have real value?',
        a: 'No. FacePay Coin (FPC) is a simulated demonstration currency with no cash value. It cannot be bought, sold, withdrawn, or exchanged for real money. New accounts start with 1,000 simulated FPC.',
      },
      {
        q: 'When does a payment move FPC?',
        a: 'Only when you confirm on the review screen. Creating a review creates a short-lived server-side intent bound to the recipient, amount, and note. Nothing moves until you confirm once.',
      },
      {
        q: 'What if my connection drops during confirmation?',
        a: 'FacePay checks the payment status with the server before suggesting a retry. Retrying reuses the same request key, so the same review cannot pay twice.',
      },
      {
        q: 'How do I receive simulated FPC?',
        a: 'Sign in as a customer and open the Receive tab to copy your FacePay ID or share a receive link / QR code. The sender enters the amount and confirms from their own account.',
      },
    ],
  },
  {
    title: 'Merchant requests & QR',
    items: [
      {
        q: 'How do merchant payment requests work?',
        a: 'A merchant creates a fixed-amount request with an expiry between 5 and 60 minutes, then shares its link or QR code. A signed-in customer opens the link, reviews the exact amount, and confirms once. Open requests can be cancelled by the merchant.',
      },
      {
        q: 'Why can’t a request be paid more than once?',
        a: 'Each request is one-use and time-limited. Once paid, expired, or cancelled, it cannot be paid again. Ask the merchant to create a new request if needed.',
      },
    ],
  },
  {
    title: 'Optional face demo & air-writing',
    items: [
      {
        q: 'Is face enrollment required?',
        a: 'No. You can pay and get paid with FacePay ID, request links, or QR codes without ever turning on the camera. Face enrollment is an optional demo and can be deleted at any time from your Profile.',
      },
      {
        q: 'Does FacePay verify identity or liveness?',
        a: 'No. The optional face demo stores one numeric template to suggest your account to other signed-in customers. The blink cue is an experimental visual demo only — not certified liveness detection or identity verification. It never authorizes a payment.',
      },
      {
        q: 'What is the air-writing helper?',
        a: 'An optional experimental helper that traces digits in the air and uses OCR to suggest an amount. Recognition can misread digits; you must check the digits and confirm the payment on the review screen. Typing the amount manually always works.',
      },
      {
        q: 'What does the hand-landmark demo do?',
        a: 'It shows an optional open-hand landmark gesture cue. It is a visual demonstration only and is not palmprint, palm-vein, or identity verification. It is not part of authorizing a payment.',
      },
    ],
  },
  {
    title: 'Account & security',
    items: [
      {
        q: 'How do I change my password?',
        a: 'Use Account recovery from the footer or sign-in page. FacePay sends a reset link to your email through Supabase. Email delivery depends on the project’s SMTP settings.',
      },
      {
        q: 'How do I report a payment issue?',
        a: 'Open Activity, expand the payment receipt, and copy the receipt reference. Include it with a short description of the issue when contacting the demo operator. Never share your password or email links.',
      },
      {
        q: 'Can an administrator change my balance or suspend my account?',
        a: 'No. The administrator console in this prototype is read-only and least-data by design. It cannot edit balances, roles, or accounts.',
      },
    ],
  },
];

export default function HelpPage() {
  return (
    <main id="main-content" className="flex flex-1 flex-col">
      <header className="sticky top-0 z-30 border-b border-line bg-surface/95 backdrop-blur">
        <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <FacePayLogo />
          <div className="flex flex-wrap items-center gap-2">
            <Link href="/login" className={secondaryButtonClass}>
              Sign in
            </Link>
            <Link href="/register" className={secondaryButtonClass}>
              Create account
            </Link>
          </div>
        </div>
      </header>

      <div className="mx-auto w-full max-w-5xl flex-1 space-y-8 px-4 py-10 sm:px-6">
        <div>
          <SimulationBadge />
          <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-ink">Help &amp; support</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted">
            Answers about simulated FPC payments, merchant requests, the optional face demo, and account security. This
            demo does not send support emails or create tickets. Signed-in customers also have an interactive Help tab
            inside their dashboard.
          </p>
        </div>

        <div className="space-y-6">
          {SECTIONS.map((section) => (
            <section key={section.title} className="rounded-2xl border border-line bg-surface p-5 card-shadow sm:p-6">
              <h2 className="text-lg font-bold text-ink">{section.title}</h2>
              <div className="mt-4 divide-y divide-line-soft">
                {section.items.map((item) => (
                  <details key={item.q} className="group py-3">
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-sm font-semibold text-ink">
                      {item.q}
                      <span aria-hidden="true" className="text-lg text-muted transition group-open:rotate-45">
                        +
                      </span>
                    </summary>
                    <p className="mt-2 text-sm leading-6 text-muted">{item.a}</p>
                  </details>
                ))}
              </div>
            </section>
          ))}
        </div>

        <div className="rounded-2xl border border-line bg-ink p-6 text-white sm:p-8">
          <h2 className="text-xl font-bold tracking-tight">Ready to try the demo?</h2>
          <p className="mt-1.5 max-w-xl text-sm leading-6 text-soft-blue/80">
            Create a customer or merchant account and start with 1,000 simulated FPC. No bank, card, UPI, or real money
            is involved.
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <Link
              href="/register"
              className="inline-flex items-center justify-center rounded-xl bg-white px-4 py-2.5 text-sm font-bold text-ink transition hover:bg-soft-blue"
            >
              Create an account
            </Link>
            <Link
              href="/login"
              className="inline-flex items-center justify-center rounded-xl border border-white/25 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-white/10"
            >
              Sign in
            </Link>
          </div>
        </div>
      </div>
    </main>
  );
}
