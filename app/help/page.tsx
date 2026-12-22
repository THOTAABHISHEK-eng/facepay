import Link from 'next/link';
import type { Metadata } from 'next';
import { FacePayLogo, SimulationBadge, secondaryButtonClass } from '@/components/ui';

export const metadata: Metadata = {
  title: 'Help & support — FacePay demo',
  description:
    'Answers about simulated FPC payments, merchant requests, mandatory face, palm, and gesture verification, and account security.',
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
        a: 'Only after you complete face, palm, and confirmation-gesture verification on the review screen and press confirm. Creating a review creates a short-lived server-side intent bound to the recipient, amount, and note. The server records one-time biometric proofs in order and moves FPC only when all three pass and you confirm once.',
      },
      {
        q: 'What if my connection drops during confirmation?',
        a: 'FacePay checks the payment status with the server before suggesting a retry. Retrying reuses the same request key, so the same review cannot pay twice.',
      },
      {
        q: 'How do I receive simulated FPC?',
        a: 'Sign in as a customer and open the Receive tab to copy your FacePay ID or share a receive link / QR code. Receiving does not require biometric setup or a camera. The sender enters the amount, completes face, palm, and gesture verification on their own account, and confirms.',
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
    title: 'Mandatory biometrics & air-writing',
    items: [
      {
        q: 'Is biometric setup required?',
        a: 'Yes, before making a payment. Record biometric consent and enroll a face template and a palm template from Biometric setup. Every payment then requires face, palm, and confirmation-gesture verification in order. Receiving FPC with your FacePay ID, receive link, or QR code does not require setup. You can delete templates and withdraw consent at any time from Profile.',
      },
      {
        q: 'Does FacePay verify identity or liveness?',
        a: 'No. Face setup stores one numeric 128-value embedding that is compared server-side during payment verification. The blink cue in the scanner is a visual capture cue only — not certified liveness detection or identity verification. Matching can fail or be fooled; this is a prototype.',
      },
      {
        q: 'How does palm verification work?',
        a: 'Show a clearly open palm with all fingers extended. The browser sends 21 MediaPipe hand landmarks to the server, which checks open-palm geometry and compares a rotation/scale-normalised 42-value geometry descriptor with your enrolled template. This is hand-landmark geometry — not palmprint or palm-vein recognition. Camera images are not uploaded or stored.',
      },
      {
        q: 'What confirmation gesture is required?',
        a: 'Every payment ends with a deliberate thumbs-up or open-palm gesture. The browser sends 21 hand landmarks and the server classifies the gesture as the final one-time proof. Face, then palm, then gesture must all pass in order before the payment can be confirmed once.',
      },
      {
        q: 'What is the air-writing helper?',
        a: 'An optional experimental helper that traces digits in the air and uses OCR to suggest an amount. Recognition can misread digits; you must check the digits and confirm the payment on the review screen. Typing the amount manually always works.',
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
            Answers about simulated FPC payments, merchant requests, mandatory face, palm, and gesture verification, and
            account security. This demo does not send support emails or create tickets. Signed-in customers also have an
            interactive Help tab inside their dashboard.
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
