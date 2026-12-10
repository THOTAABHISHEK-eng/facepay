import Link from "next/link";

const sections = [
  {
    title: "Customer",
    description: "Send money, pay merchants, manage your wallet and view transactions.",
    icon: "👤",
    color: "from-blue-500 to-indigo-600",
    links: [
      { label: "Create Account", href: "/customer/register", primary: true },
      { label: "Login", href: "/customer/login" },
      { label: "Dashboard", href: "/customer/dashboard" },
    ],
  },
  {
    title: "Merchant",
    description: "Accept payments, generate QR codes and manage your business.",
    icon: "🏪",
    color: "from-emerald-500 to-teal-600",
    links: [
      { label: "Register Business", href: "/merchant/register", primary: true },
      { label: "Login", href: "/merchant/login" },
      { label: "Dashboard", href: "/merchant/dashboard" },
    ],
  },
  {
    title: "Admin",
    description: "Monitor users, merchants, transactions and the FacePay ecosystem.",
    icon: "🛡️",
    color: "from-violet-500 to-purple-600",
    links: [
      { label: "Admin Login", href: "/admin/login", primary: true },
      { label: "Admin Dashboard", href: "/admin/dashboard" },
    ],
  },
];

export default function Home() {
  return (
    <main className="min-h-screen bg-slate-950 text-white">
      <nav className="mx-auto flex max-w-7xl items-center justify-between px-6 py-6">
        <Link href="/" className="text-2xl font-extrabold tracking-tight">
          Face<span className="text-cyan-400">Pay</span>
        </Link>
        <span className="rounded-full border border-slate-700 px-4 py-2 text-xs text-slate-300">
          HACKATHON DEMO
        </span>
      </nav>

      <section className="mx-auto max-w-7xl px-6 pb-16 pt-20 text-center">
        <div className="mx-auto mb-8 flex h-20 w-20 items-center justify-center rounded-3xl bg-gradient-to-br from-cyan-400 to-blue-600 text-4xl shadow-lg shadow-cyan-500/20">
          👁️
        </div>

        <p className="mb-5 text-sm font-semibold uppercase tracking-[0.3em] text-cyan-400">
          The future of payments
        </p>

        <h1 className="text-5xl font-extrabold tracking-tight sm:text-7xl">
          Payments, made
          <span className="block bg-gradient-to-r from-cyan-400 to-blue-500 bg-clip-text text-transparent">
            face to face.
          </span>
        </h1>

        <p className="mx-auto mt-7 max-w-2xl text-lg leading-8 text-slate-400">
          A digital payment ecosystem that combines facial recognition and
          hand gestures to create a simple, interactive payment experience.
        </p>

        <div className="mt-8 flex flex-wrap justify-center gap-3">
          {["Face Recognition", "Gesture Confirmation", "Digital Wallet"].map((feature) => (
            <span key={feature} className="rounded-full border border-slate-700 bg-slate-900 px-4 py-2 text-sm text-slate-300">
              {feature}
            </span>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-6 pb-24">
        <div className="mb-10 text-center">
          <h2 className="text-3xl font-bold">Explore FacePay</h2>
          <p className="mt-3 text-slate-400">
            Register, log in or access your dashboard.
          </p>
        </div>

        <div className="grid gap-6 md:grid-cols-3">
          {sections.map((item) => (
            <div key={item.title} className="rounded-2xl border border-slate-800 bg-slate-900/70 p-7 transition duration-300 hover:-translate-y-1 hover:border-cyan-500/60">
              <div className={`mb-6 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br ${item.color} text-2xl`}>
                {item.icon}
              </div>

              <h3 className="text-xl font-bold">{item.title}</h3>
              <p className="mt-3 min-h-16 leading-7 text-slate-400">
                {item.description}
              </p>

              <div className="mt-7 flex flex-col gap-3">
                {item.links.map((link) => (
                  <Link
                    key={link.href}
                    href={link.href}
                    className={`rounded-xl px-4 py-3 text-center text-sm font-semibold transition ${
                      link.primary
                        ? "bg-cyan-500 text-slate-950 hover:bg-cyan-400"
                        : "border border-slate-700 text-slate-200 hover:border-cyan-500 hover:text-cyan-400"
                    }`}
                  >
                    {link.label} →
                  </Link>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>

      <footer className="border-t border-slate-800 px-6 py-8 text-center">
        <p className="text-sm text-slate-400">
          FacePay Coins (FPC) are demo-only currency. No real bank or UPI
          transactions occur. All balances and transfers are simulated internally.
        </p>
        <p className="mt-3 text-xs text-slate-600">
          © 2026 FacePay Hackathon Prototype
        </p>
      </footer>
    </main>
  );
}