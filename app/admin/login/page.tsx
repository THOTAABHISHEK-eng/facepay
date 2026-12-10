'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createBrowserSupa } from '@/lib/supabase';

export default function AdminLogin() {
  const supabase = createBrowserSupa();
  const router = useRouter();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const { data, error: loginError } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (loginError) throw loginError;

      if (!data.user) {
        throw new Error('Unable to identify authenticated user.');
      }

      const { data: profile, error: profileError } = await supabase.from('profiles').select('role').eq('id', data.user.id).single();

      if (profileError || !profile) {
        await supabase.auth.signOut();
        throw new Error('User profile not found.');
      }

      if (profile.role !== 'admin') {
        await supabase.auth.signOut();
        throw new Error('Access denied. Admin privileges required.');
      }

      router.push('/admin/dashboard');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Login failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-navy-900 to-navy-800 py-12 px-4">
      <div className="max-w-md mx-auto bg-white/5 backdrop-blur-xl rounded-3xl p-8">
        <h2 className="text-2xl font-bold text-white mb-6">Admin Login</h2>

        {error && (
          <div className="mb-4 p-3 bg-red-100/20 rounded border border-red-200/50 text-red-300">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-white mb-2">Email</label>
            <input value={email} onChange={(e) => setEmail(e.target.value)} type="email" required autoComplete="username" className="w-full bg-white/5 border border-white/10 rounded px-4 py-3 text-white placeholder-white/40" />
          </div>

          <div>
            <label className="block text-sm font-medium text-white mb-2">Password</label>
            <input value={password} onChange={(e) => setPassword(e.target.value)} type="password" required autoComplete="current-password" className="w-full bg-white/5 border border-white/10 rounded px-4 py-3 text-white placeholder-white/40" />
          </div>

          <button type="submit" disabled={loading} className="w-full bg-primary py-3 rounded-md text-lg font-medium text-white hover:bg-primary/90 transition-colors disabled:opacity-50">
            {loading ? 'Logging In...' : 'Login'}
          </button>
        </form>

        <p className="mt-6 text-sm text-slate-400">
          Admin accounts are provisioned manually. Contact the system administrator if you need access.
        </p>
      </div>
    </div>
  );
}