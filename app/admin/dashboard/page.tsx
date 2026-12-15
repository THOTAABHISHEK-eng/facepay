"use client";

import Link from "next/link";
import { useState, useEffect, useCallback } from "react";
import { createBrowserSupa } from "@/lib/supabase";

export default function AdminDashboard() {
  const [users, setUsers] = useState<Profile[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("All");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Define functions before useEffects
  const formatDate = (dateString: string | null | undefined) => {
    if (!dateString) return "N/A";
    return new Date(dateString).toLocaleDateString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const fetchAdminData = useCallback(async () => {
    const supabase = createBrowserSupa();
    const { data: { user} } = await supabase.auth.getUser();

    if (!user) return;

    try {
      const { data: profiles } = await supabase
        .from("profiles")
        .select("*");

      const { data: txData } = await supabase
        .from("transactions")
        .select("*");

      setUsers(profiles as Profile[] || []);
      setTransactions(txData as Transaction[] || []);
      setLoading(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown error occurred");
      setLoading(false);
    }
  }, []);

  const filteredUsers = users.filter((user) => {
    const matchesSearch =
      (user.full_name?.toLowerCase().includes(search.toLowerCase()) ||
        "") ||
      (user.email?.toLowerCase() || "").includes(search.toLowerCase());

    const matchesFilter = filter === "All" || user.role.toLowerCase() === filter.toLowerCase();
    return matchesSearch && matchesFilter;
  });

  useEffect(() => {
    async function verifyAdmin() {
      const supabase = createBrowserSupa();
      const { data: { user} } = await supabase.auth.getUser();

      if (!user) {
        setNotice("Not authenticated. Access denied.");
        setLoading(false);
        return;
      }

      const { data: profile } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", user.id)
        .single();

      if (!profile || profile.role !== "admin") {
        setNotice("Admin access required. You don't have admin privileges.");
        setLoading(false);
        return;
      }

      await fetchAdminData();
    }

    verifyAdmin();
  }, [fetchAdminData]);

  const userNameMap = new Map(
    users.map((u) => [u.id, u.business_name || u.full_name || u.email || u.id])
  );

  interface Profile {
  id: string;
  full_name: string | null;
  business_name?: string | null;
  email: string | null;
  phone: string | null;
  role: "customer" | "merchant" | "admin";
  merchant_id: string | null;
  created_at: string;
}

interface Transaction {
  id: string;
  from_user_id: string | null;
  to_user_id: string | null;
  merchant_id: string | null;
  amount: number;
  status: "pending" | "success" | "failed";
  created_at: string;
}

return (
    <main className="min-h-screen bg-[#070d1b] text-white">
      <nav className="border-b border-slate-800 bg-[#0c1426]">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-5">
          <Link href="/" className="text-2xl font-black">
            Face<span className="text-cyan-400">Pay</span>
          </Link>
          <div className="flex items-center gap-4">
            <span className="hidden text-sm text-slate-400 sm:block">Administration Portal</span>
            <Link href="/" className="rounded-lg border border-slate-700 px-4 py-2 text-sm hover:bg-slate-800">
              Home
            </Link>
          </div>
        </div>
      </nav>

      <div className="mx-auto max-w-7xl px-6 py-10">
        <div className="mb-9 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-sm font-semibold uppercase tracking-widest text-cyan-400">
              Platform control center
            </p>
            <h1 className="mt-2 text-3xl font-bold sm:text-4xl">Admin Dashboard</h1>
            <p className="mt-2 text-slate-400">Monitor and manage the FacePay ecosystem.</p>
          </div>
          <span className="rounded-full border border-violet-500/30 bg-violet-500/10 px-4 py-2 text-sm text-violet-300">
            • Administrator
          </span>
        </div>

        {notice && <div role="alert" className="mb-6 rounded-lg border border-amber-500/40 bg-amber-500/10 p-4 text-sm text-amber-200">{notice}</div>}
        {loading && <p className="mb-6 text-sm text-slate-400">Loading admin data…</p>}

        <section className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-2xl border border-slate-800 bg-[#101a2e] p-6">
            <div className="flex items-center justify-between">
              <p className="text-sm text-slate-400">Total Users</p>
              <span className="text-2xl text-cyan-400">•</span>
            </div>
            <p className="mt-4 text-3xl font-bold">{users.length}</p>
            <p className="mt-2 text-xs text-slate-500">Total registered accounts</p>
          </div>
          <div className="rounded-2xl border border-slate-800 bg-[#101a2e] p-6">
            <div className="flex items-center justify-between">
              <p className="text-sm text-slate-400">Customers</p>
              <span className="text-2xl text-cyan-400">•</span>
            </div>
            <p className="mt-4 text-3xl font-bold">
              {users.filter((u) => u.role === "customer").length}
            </p>
            <p className="mt-2 text-xs text-slate-500">Active customer accounts</p>
          </div>
          <div className="rounded-2xl border border-slate-800 bg-[#101a2e] p-6">
            <div className="flex items-center justify-between">
              <p className="text-sm text-slate-400">Merchants</p>
              <span className="text-2xl text-emerald-400">▣</span>
            </div>
            <p className="mt-4 text-3xl font-bold">
              {users.filter((u) => u.role === "merchant").length}
            </p>
            <p className="mt-2 text-xs text-slate-500">Registered merchant accounts</p>
          </div>
          <div className="rounded-2xl border border-slate-800 bg-[#101a2e] p-6">
            <div className="flex items-center justify-between">
              <p className="text-sm text-slate-400">Transactions</p>
              <span className="text-2xl text-violet-400">⇄</span>
            </div>
            <p className="mt-4 text-3xl font-bold">{transactions.length}</p>
            <p className="mt-2 text-xs text-slate-500">Total platform transactions</p>
          </div>
        </section>

        <section className="mt-8 overflow-hidden rounded-2xl border border-slate-800 bg-[#101a2e]">
          <div className="border-b border-slate-800 p-6">
            <h2 className="text-xl font-bold">User management</h2>
            <p className="mt-1 text-sm text-slate-400">Search and filter registered accounts.</p>
          </div>

          <div className="flex flex-col gap-3 p-6 sm:flex-row">
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search by name or email..."
              className="min-w-0 flex-1 rounded-xl border border-slate-700 bg-[#080f1e] px-4 py-3 text-sm text-white outline-none focus:border-cyan-400"
            />
            <select
              value={filter}
              onChange={(event) => setFilter(event.target.value)}
              className="rounded-xl border border-slate-700 bg-[#080f1e] px-4 py-3 text-sm text-white outline-none focus-border-cyan-400"
            >
              <option>All</option>
              <option>Customer</option>
              <option>Merchant</option>
            </select>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px] text-left text-sm">
              <thead className="bg-[#080f1e] text-slate-400">
                <tr>
                  <th className="px-6 py-4">Name</th>
                  <th className="px-6 py-4">Email</th>
                  <th className="px-6 py-4">Role</th>
                  <th className="px-6 py-4">Merchant ID</th>
                  <th className="px-6 py-4">Registration Date</th>
                </tr>
              </thead>
              <tbody>
                {filteredUsers.length > 0 ? (
                  filteredUsers.map((user) => (
                    <tr key={user.email} className="border-t border-slate-800">
                      <td className="px-6 py-4 font-semibold">
                        {user.full_name || "Unknown"}
                      </td>
                      <td className="px-6 py-4 text-slate-400">{user.email}</td>
                      <td className="px-6 py-4 text-slate-300">{user.role}</td>
                      <td className="px-6 py-4 text-slate-300">
                        {user.merchant_id || "N/A"}
                      </td>
                      <td className="px-6 py-4 text-slate-300">
                        {formatDate(user.created_at)}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={5} className="px-6 py-8 text-center text-slate-500">
                      No registered accounts yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        <section className="mt-8 overflow-hidden rounded-2xl border border-slate-800 bg-[#101a2e]">
          <div className="border-b border-slate-800 p-6">
            <h2 className="text-xl font-bold">Transaction monitoring</h2>
            <p className="mt-1 text-sm text-slate-400">Real platform transactions.</p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[650px] text-left text-sm">
              <thead className="bg-[#080f1e] text-slate-400">
                <tr>
                  <th className="px-6 py-4">Transaction ID</th>
                  <th className="px-6 py-4">Sender</th>
                  <th className="px-6 py-4">Recipient</th>
                  <th className="px-6 py-4">Amount</th>
                  <th className="px-6 py-4">Status</th>
                  <th className="px-6 py-4">Date</th>
                </tr>
              </thead>
              <tbody>
                {transactions.length > 0 ? (
                  transactions.map((tx) => (
                    <tr key={tx.id} className="border-t border-slate-800">
                      <td className="px-6 py-4 font-semibold">
                        {tx.id}
                      </td>
                      <td className="px-6 py-4 text-slate-300">
                        {tx.from_user_id ? (userNameMap.get(tx.from_user_id) || tx.from_user_id) : "System"}
                      </td>
                      <td className="px-6 py-4 text-slate-300">
                        {tx.to_user_id ? (userNameMap.get(tx.to_user_id) || tx.to_user_id) : "N/A"}
                      </td>
                      <td className="px-6 py-4 font-bold">
                        {tx.amount} FPC
                      </td>
                      <td className="px-6 py-4">
                        <span
                          className={
                            tx.status === "success"
                              ? "rounded-full bg-emerald-500/10 text-emerald-400"
                              : tx.status === "pending"
                              ? "rounded-full bg-amber-500/10 text-amber-300"
                              : "rounded-full bg-red-500/10 text-red-400"
                        }>
                          {tx.status}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-slate-300">
                        {formatDate(tx.created_at)}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={6} className="px-6 py-8 text-center text-slate-500">
                      No transactions yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        {error && (
          <div className="mt-8 rounded-2xl border border-red-500/30 bg-red-500/10 p-6 text-red-300">
            <h3 className="font-bold mb-2">Error</h3>
            <p>{error}</p>
          </div>
        )}
      </div>
    </main>
  );
}
