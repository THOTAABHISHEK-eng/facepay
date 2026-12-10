"use client";

import { useState } from "react";
import Link from "next/link";
import { createBrowserSupa } from "@/lib/supabase";
import { useRouter } from "next/navigation";

export default function MerchantRegister() {
  const [businessName, setBusinessName] = useState("");
  const [ownerName, setOwnerName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [category, setCategory] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [merchantId, setMerchantId] = useState<string | null>(null);

  async function handleRegister(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    setMessage("");

    try {
      const supabase = createBrowserSupa();

      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: {
            role: "merchant",
            business_name: businessName,
            full_name: ownerName,
            phone,
            business_category: category,
          },
        },
      });

      if (error) throw error;
      if (!data.user) throw new Error("Account creation failed.");

      // Generate and set merchant ID for the new merchant
      if (data.user) {
        const { data: profileData } = await supabase
          .from("profiles")
          .select("merchant_id")
          .eq("id", data.user.id)
          .single();

        if (!profileData?.merchant_id) {
          // Call the RPC function to generate merchant ID
          const { error: rpcError } = await supabase.rpc("set_merchant_id_on_signup");

          if (rpcError) {
            // Fallback: generate ID directly
            const generatedId = "MER-" + Math.random().toString(36).substring(2, 10).toUpperCase();
            await supabase
              .from("profiles")
              .update({ merchant_id: generatedId })
              .eq("id", data.user.id);
            setMerchantId(generatedId);
          } else {
            // Fetch the generated ID
            const { data: updatedProfile } = await supabase
              .from("profiles")
              .select("merchant_id")
              .eq("id", data.user.id)
              .single();
            setMerchantId(updatedProfile?.merchant_id || null);
          }
        } else {
          setMerchantId(profileData.merchant_id);
        }
      }

      setMessage(
        "Merchant account created. Complete any required email verification before logging in."
      );
    } catch (err) {
      setMessage(
        err instanceof Error ? err.message : "Registration failed."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen bg-slate-950 flex items-center justify-center p-6">
      <form
        onSubmit={handleRegister}
        className="w-full max-w-lg rounded-2xl border border-cyan-900 bg-slate-900 p-8 space-y-4"
      >
        <h1 className="text-3xl font-bold text-white">Merchant Registration</h1>
        <p className="text-slate-400">Create your FacePay business account.</p>

        <input
          required
          value={businessName}
          onChange={(e) => setBusinessName(e.target.value)}
          placeholder="Business name"
          className="w-full rounded-lg bg-slate-800 p-3 text-white"
        />

        <input
          required
          value={ownerName}
          onChange={(e) => setOwnerName(e.target.value)}
          placeholder="Owner's full name"
          className="w-full rounded-lg bg-slate-800 p-3 text-white"
        />

        <input
          required
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="Business email"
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
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          placeholder="Business category"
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

        {merchantId && (
          <div className="mt-4 p-3 bg-slate-800 rounded border border-cyan-500/30">
            <p className="text-sm text-cyan-300">Your Merchant ID</p>
            <p className="mt-1 font-medium text-white">{merchantId}</p>
            <button
              type="button"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(merchantId);
                  setMessage("Merchant ID copied!");
                } catch {
                  setMessage("Failed to copy Merchant ID");
                }
              }}
              className="mt-2 text-xs text-cyan-400 underline cursor-pointer"
            >
              Copy
            </button>
          </div>
        )}

        {message && <p className="text-sm text-cyan-300">{message}</p>}

        <button
          disabled={loading}
          className="w-full rounded-lg bg-cyan-500 p-3 font-bold text-slate-950 disabled:opacity-50"
        >
          {loading ? "Creating account..." : "Register Business"}
        </button>

        <p className="text-center text-sm text-slate-400">
          Already registered?{" "}
          <Link href="/merchant/login" className="text-cyan-400">Sign in</Link>
        </p>
      </form>
    </main>
  );
}