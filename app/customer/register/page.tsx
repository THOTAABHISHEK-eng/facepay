
"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createBrowserSupa } from "@/lib/supabase";

export default function CustomerRegister() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleRegister(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    setError("");

    try {
      const supabase = createBrowserSupa();

      const { data, error: authError } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: {
            full_name: name,
            phone,
            role: "customer",
          },
        },
      });

      if (authError) throw authError;
      if (!data.user) throw new Error("Account creation failed.");

      setError(
        "Account created. Complete any required email verification before logging in."
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Registration failed.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen bg-slate-950 flex items-center justify-center p-6">
      <form
        onSubmit={handleRegister}
        className="w-full max-w-md rounded-2xl border border-cyan-900 bg-slate-900 p-8 space-y-5"
      >
        <h1 className="text-3xl font-bold text-white">Create Customer Account</h1>
        <p className="text-slate-400">Join FacePay and get started with FPC.</p>

        <input
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Full name"
          className="w-full rounded-lg bg-slate-800 p-3 text-white"
        />

        <input
          required
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="Email address"
          className="w-full rounded-lg bg-slate-800 p-3 text-white"
        />

        <input
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          placeholder="Phone number"
          className="w-full rounded-lg bg-slate-800 p-3 text-white"
        />

        <input
          required
          minLength={6}
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Password (minimum 6 characters)"
          className="w-full rounded-lg bg-slate-800 p-3 text-white"
        />

        {error && <p className="text-sm text-cyan-300">{error}</p>}

        <button
          disabled={loading}
          className="w-full rounded-lg bg-cyan-500 p-3 font-bold text-slate-950 disabled:opacity-50"
        >
          {loading ? "Creating account..." : "Register"}
        </button>

        <p className="text-center text-sm text-slate-400">
          Already registered?{" "}
          <Link href="/customer/login" className="text-cyan-400">
            Sign in
          </Link>
        </p>
      </form>
    </main>
  );
}
