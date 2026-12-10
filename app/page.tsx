import Link from "next/link";

function FaceScanIcon({ className = "h-10 w-10" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="M3 7V5a2 2 0 0 1 2-2h2" />
      <path d="M17 3h2a2 2 0 0 1 2 2v2" />
      <path d="M21 17v2a2 2 0 0 1-2 2h-2" />
      <path d="M7 21H5a2 2 0 0 1-2-2v-2" />
      <path d="M8 14s1.5 2 4 2 4-2 4-2" />
      <path d="M9 9h.01" />
      <path d="M15 9h.01" />
    </svg>
  );
}

function WalletIcon({ className = "h-6 w-6" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1" />
      <path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4" />
    </svg>
  );
}

function LockIcon({ className = "h-6 w-6" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" className={className}>
      <rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
    </svg>
  );
}

const features = [
  {
    title: "Biometric Face Pay",
    description: "Customers enroll their face once so senders can recognize and pay them in seconds.",
    icon: FaceScanIcon,
  },
  {
    title: "Instant FPC Wallet",
    description: "Every new account starts with 1,000 FacePay Coins for fast peer-to-peer and merchant transfers.",
    icon: WalletIcon,
  },
  {
    title: "Atomic Ledger",
    description: "Every transfer records paired debit and credit entries with row-level locking.",
    icon: LockIcon,
  },
];

export default function Home() {
  return (
    <main className="min-h-screen bg-slate-950 text-white flex flex-col">
      <nav className="mx-auto flex w-full max-w-6xl items-center justify-between px-6 py-6">
        <Link href="/" className="flex items-center gap-2.5 text-2xl font-extrabold tracking-tight">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-400 to-blue-600 text-slate-950">
            <FaceScanIcon className="h-5 w-5" />
          </span>
          <span>
            Face<span className="text-cyan-400">Pay</span>
          </span>
        </Link>
        <div className="flex items-center gap-3">
          <Link
            href="/login"
            className="rounded-xl border border-slate-700 px-4 py-2 text-sm font-semibold text-slate-200 transition hover:border-cyan-500 hover:text-cyan-400"
          >
            Login
          </Link>
          <Link
            href="/register"
            className="rounded-xl bg-cyan-500 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-cyan-400"
          >
            Register
          </Link>
        </div>
      </nav>

      <section className="mx-auto flex max-w-5xl flex-1 flex-col items-center justify-center px-6 py-16 text-center">
        <div className="mb-8 flex h-20 w-20 items-center justify-center rounded-3xl border border-cyan-400/20 bg-gradient-to-br from-cyan-500/20 to-blue-600/20 text-cyan-400 shadow-lg shadow-cyan-500/10">
          <FaceScanIcon className="h-10 w-10" />
        </div>

        <p className="mb-4 text-xs font-semibold uppercase tracking-[0.3em] text-cyan-400">
          Biometric Digital Payments
        </p>

        <h1 className="text-5xl font-extrabold tracking-tight sm:text-7xl">
          Payments, made
          <span className="block bg-gradient-to-r from-cyan-400 to-blue-500 bg-clip-text text-transparent">
            face to face.
          </span>
        </h1>

        <p className="mx-auto mt-6 max-w-2xl text-lg leading-8 text-slate-400">
          Scan a face, confirm the account, and transfer FacePay Coins instantly with
          atomic debit and credit settlement.
        </p>

        <div className="mt-10 flex flex-wrap items-center justify-center gap-4">
          <Link
            href="/register"
            className="rounded-xl bg-cyan-500 px-8 py-3.5 text-base font-bold text-slate-950 transition hover:bg-cyan-400"
          >
            Register
          </Link>
          <Link
            href="/login"
            className="rounded-xl border border-slate-700 bg-slate-900 px-8 py-3.5 text-base font-semibold text-white transition hover:border-cyan-500 hover:text-cyan-400"
          >
            Login
          </Link>
        </div>

        <div className="mt-20 grid w-full gap-6 text-left md:grid-cols-3">
          {features.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6"
              >
                <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-cyan-500/10 text-cyan-400">
                  <Icon className="h-5 w-5" />
                </div>
                <h2 className="text-lg font-bold">{item.title}</h2>
                <p className="mt-2 text-sm leading-6 text-slate-400">{item.description}</p>
              </div>
            );
          })}
        </div>
      </section>

      <footer className="border-t border-slate-800 px-6 py-6 text-center text-xs text-slate-500">
        FacePay Coins (FPC) are demo-only currency. New accounts start with 1,000 FPC.
      </footer>
    </main>
  );
}
