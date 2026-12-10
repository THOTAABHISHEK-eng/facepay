
'use client';

import Link from "next/link";

const transactions = [
  { id: "FP-1008", customer: "Rahul Kumar", amount: 250, time: "Today, 10:42 AM", status: "Completed" },
  { id: "FP-1007", customer: "Priya Sharma", amount: 120, time: "Today, 10:18 AM", status: "Completed" },
  { id: "FP-1006", customer: "Arjun Reddy", amount: 500, time: "Yesterday", status: "Completed" },
  { id: "FP-1005", customer: "Sneha Rao", amount: 80, time: "Yesterday", status: "Completed" },
];

export default function MerchantDashboard() {
  return (
    <main className="min-h-screen bg-slate-950 text-white">
      <nav className="border-b border-slate-800 bg-slate-900/80">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-5">
          <Link href="/" className="text-2xl font-extrabold">
            Face<span className="text-cyan-400">Pay</span>
          </Link>
          <div className="flex items-center gap-5">
            <span className="hidden text-sm text-slate-400 sm:block">Merchant Portal</span>
            <Link href="/" className="rounded-lg border border-slate-700 px-4 py-2 text-sm hover:bg-slate-800">
              Home
            </Link>
          </div>
        </div>
      </nav>

      <div className="mx-auto max-w-7xl px-6 py-10">
        <div className="mb-10 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-sm font-semibold uppercase tracking-widest text-cyan-400">Merchant workspace</p>
            <h1 className="mt-2 text-3xl font-bold sm:text-4xl">Welcome, Merchant</h1>
            <p className="mt-2 text-slate-400">Manage your payments and business activity.</p>
          </div>
          <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-4 py-2 text-sm text-emerald-400">
            Demo account
          </span>
        </div>

        <section className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { label: "Available balance", value: "0 FPC", note: "Demo wallet" },
            { label: "Total received", value: "950 FPC", note: "Sample activity" },
            { label: "Transactions", value: "4", note: "Sample records" },
            { label: "Successful payments", value: "100%", note: "Sample records" },
          ].map((item) => (
            <div key={item.label} className="rounded-2xl border border-slate-800 bg-slate-900 p-6">
              <p className="text-sm text-slate-400">{item.label}</p>
              <p className="mt-4 text-3xl font-bold">{item.value}</p>
              <p className="mt-2 text-xs text-slate-500">{item.note}</p>
            </div>
          ))}
        </section>

        <section className="mt-8 grid gap-6 lg:grid-cols-3">
          <div className="rounded-2xl border border-slate-800 bg-slate-900 p-7 lg:col-span-2">
            <p className="text-sm font-semibold text-cyan-400">PAYMENT COLLECTION</p>
            <h2 className="mt-3 text-2xl font-bold">Receive payments with FacePay</h2>
            <p className="mt-3 max-w-xl leading-7 text-slate-400">
              Customers can pay your business using the FacePay demo payment experience.
              A real payment requires a configured merchant account and backend integration.
            </p>
            <div className="mt-7 rounded-xl border border-dashed border-slate-700 bg-slate-950 p-6 text-center">
              <div className="mx-auto flex h-36 w-36 items-center justify-center rounded-xl border border-slate-700 bg-slate-900">
                <span className="text-center text-sm text-slate-500">QR code<br />not generated</span>
              </div>
              <p className="mt-4 font-semibold">Your payment QR</p>
              <p className="mt-1 text-xs text-slate-500">QR generation will be connected to your merchant ID.</p>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-gradient-to-br from-cyan-950 to-slate-900 p-7">
            <p className="text-sm font-semibold text-cyan-300">QUICK ACCESS</p>
            <h2 className="mt-3 text-2xl font-bold">Your business</h2>
            <div className="mt-7 space-y-3">
              <div className="rounded-xl border border-white/10 bg-white/5 p-4">
                <p className="text-sm text-slate-400">Merchant status</p>
                <p className="mt-1 font-semibold">Demo interface</p>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/5 p-4">
                <p className="text-sm text-slate-400">Wallet currency</p>
                <p className="mt-1 font-semibold">FacePay Coins (FPC)</p>
              </div>
              <Link href="/" className="block rounded-xl bg-cyan-500 px-5 py-3 text-center font-bold text-slate-950 hover:bg-cyan-400">
                Back to FacePay
              </Link>
            </div>
          </div>
        </section>

        <section className="mt-8 overflow-hidden rounded-2xl border border-slate-800 bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 p-6">
            <div>
              <h2 className="text-xl font-bold">Recent transactions</h2>
              <p className="mt-1 text-sm text-slate-400">Illustrative demo records, not live payments.</p>
            </div>
            <span className="rounded-lg bg-slate-800 px-3 py-2 text-xs text-slate-300">4 records</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] text-left text-sm">
              <thead className="bg-slate-950 text-slate-400">
                <tr>
                  <th className="px-6 py-4 font-medium">Transaction</th>
                  <th className="px-6 py-4 font-medium">Customer</th>
                  <th className="px-6 py-4 font-medium">Date</th>
                  <th className="px-6 py-4 font-medium">Amount</th>
                  <th className="px-6 py-4 font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                {transactions.map((tx) => (
                  <tr key={tx.id} className="border-t border-slate-800">
                    <td className="px-6 py-4 font-medium">{tx.id}</td>
                    <td className="px-6 py-4 text-slate-300">{tx.customer}</td>
                    <td className="px-6 py-4 text-slate-400">{tx.time}</td>
                    <td className="px-6 py-4 font-semibold">{tx.amount} FPC</td>
                    <td className="px-6 py-4">
                      <span className="rounded-full bg-emerald-500/10 px-3 py-1 text-xs text-emerald-400">
                        {tx.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <p className="mt-8 text-center text-xs text-slate-600">
          FacePay hackathon prototype · FPC is demo-only currency. No real money is transferred.
        </p>
      </div>
    </main>
  );
}
