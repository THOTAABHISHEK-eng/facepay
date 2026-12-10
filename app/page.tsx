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

function UserIcon({ className = "h-6 w-6" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" />
      <circle cx="12" cy="7" r="4" />
    </svg>
  );
}

function StoreIcon({ className = "h-6 w-6" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="m2 7 4.41-4.41A2 2 0 0 1 7.83 2h8.34a2 2 0 0 1 1.42.59L22 7" />
      <path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8" />
      <path d="M15 22v-4a2 2 0 0 0-2-2h-2a2 2 0 0 0-2 2v4" />
      <path d="M2 7h20" />
      <path d="M22 7v3a2 2 0 0 1-2 2a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 16 12a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 12 12a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 8 12a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 4 12a2 2 0 0 1-2-2V7" />
    </svg>
  );
}

function ShieldIcon({ className = "h-6 w-6" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z" />
      <path d="m9 12 2 2 4-4" />
    </svg>
  );
}

const sections = [
  {
    title: "Customer",
    description: "Send money, pay merchants, manage your wallet and view transactions.",
    icon: UserIcon,
    color: "from-cyan-500 to-blue-600",
    links: [
      { label: "Create Account", href: "/customer/register", primary: true },
      { label: "Sign In", href: "/login" },
      { label: "Dashboard", href: "/customer/dashboard" },
    ],
  },
  {
    title: "Merchant",
    description: "Accept payments, manage your business wallet and track live settlements.",
    icon: StoreIcon,
    color: "from-emerald-500 to-teal-600",
    links: [
      { label: "Register Business", href: "/merchant/register", primary: true },
      { label: "Sign In", href: "/login" },
      { label: "Dashboard", href: "/merchant/dashboard" },
    ],
  },
  {
    title: "Admin",
    description: "Monitor users, merchants, transactions and platform ledger integrity.",
    icon: ShieldIcon,
    color: "from-violet-500 to-indigo-600",
    links: [
      { label: "Admin Sign In", href: "/login", primary: true },
      { label: "Admin Dashboard", href: "/admin/dashboard" },
    ],
  },
];

export default function Home() {
  return (
    <main className="min-h-screen bg-slate-950 text-white">
      <nav className="mx-auto flex max-w-7xl items-center justify-between px-6 py-6">
        <Link href="/" className="flex items-center gap-2.5 text-2xl font-extrabold tracking-tight">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-400 to-blue-600 text-slate-950">
            <FaceScanIcon className="h-5 w-5" />
          </span>
          <span>
            Face<span className="text-cyan-400">Pay</span>
          </span>
        </Link>
        <div className="flex items-center gap-3">
          <span className="hidden rounded-full border border-slate-800 bg-slate-900 px-3.5 py-1.5 text-xs font-medium text-slate-400 sm:inline-block">
            HACKATHON DEMO
          </span>
          <Link
            href="/login"
            className="rounded-xl bg-cyan-500 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-cyan-400"
          >
            Sign In
          </Link>
        </div>
      </nav>

      <section className="mx-auto max-w-7xl px-6 pb-16 pt-16 text-center">
        <div className="mx-auto mb-8 flex h-20 w-20 items-center justify-center rounded-3xl border border-cyan-400/20 bg-gradient-to-br from-cyan-500/20 to-blue-600/20 text-cyan-400 shadow-lg shadow-cyan-500/10">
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
          A digital payment ecosystem combining facial recognition, secure ledger
          transfers, and instant merchant settlements.
        </p>

        <div className="mt-8 flex flex-wrap justify-center gap-3">
          {["Face Recognition", "Atomic Ledger", "Instant Wallet"].map((feature) => (
            <span
              key={feature}
              className="rounded-full border border-slate-800 bg-slate-900/80 px-4 py-2 text-sm text-slate-300"
            >
              {feature}
            </span>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-6 pb-24">
        <div className="mb-10 text-center">
          <h2 className="text-3xl font-bold">Explore FacePay</h2>
          <p className="mt-3 text-slate-400">
            Register a new account or sign in to access your role dashboard.
          </p>
        </div>

        <div className="grid gap-6 md:grid-cols-3">
          {sections.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className="flex flex-col rounded-2xl border border-slate-800 bg-slate-900/70 p-7 transition duration-300 hover:-translate-y-1 hover:border-cyan-500/60"
              >
                <div
                  className={`mb-6 flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br ${item.color} text-white shadow-lg`}
                >
                  <Icon className="h-6 w-6" />
                </div>

                <h3 className="text-xl font-bold">{item.title}</h3>
                <p className="mt-3 flex-1 leading-7 text-slate-400">
                  {item.description}
                </p>

                <div className="mt-7 flex flex-col gap-3">
                  {item.links.map((link) => (
                    <Link
                      key={link.label}
                      href={link.href}
                      className={`rounded-xl px-4 py-3 text-center text-sm font-semibold transition ${
                        link.primary
                          ? "bg-cyan-500 text-slate-950 hover:bg-cyan-400"
                          : "border border-slate-700 text-slate-200 hover:border-cyan-500 hover:text-cyan-400"
                      }`}
                    >
                      {link.label}
                    </Link>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <footer className="border-t border-slate-800 px-6 py-8 text-center">
        <p className="text-sm text-slate-400">
          FacePay Coins (FPC) are demo-only currency. New accounts start with 1,000 FPC for testing.
        </p>
        <p className="mt-2 text-xs text-slate-600">
          FacePay Prototype
        </p>
      </footer>
    </main>
  );
}
