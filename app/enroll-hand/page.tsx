'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import HandBiometricCapture, { HAND_GESTURES, type HandCapture } from '@/components/HandBiometricCapture';
import { createBrowserSupa } from '@/lib/supabase';

export default function EnrollHandPage() {
  const router = useRouter();
  const [checking, setChecking] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string[]>([]);
  const samplesRef = useRef<Record<string, number[][]>>({});
  const [sampleCounts, setSampleCounts] = useState<Record<string, number>>({});

  useEffect(() => {
    let mounted = true;
    void (async () => {
      const supabase = createBrowserSupa();
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { router.push('/login'); return; }
      const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).single();
      if (profile?.role !== 'customer') { router.push(profile?.role === 'merchant' ? '/merchant/dashboard' : '/login'); return; }
      const { data } = await supabase.rpc('get_my_hand_pose_status');
      if (mounted && Array.isArray(data)) setSaved(data as string[]);
      if (mounted) setChecking(false);
    })().catch((cause) => { if (mounted) { setError(cause instanceof Error ? cause.message : 'Could not load hand enrollment.'); setChecking(false); } });
    return () => { mounted = false; };
  }, [router]);

  const saveCapture = async ({ gesture, embedding }: HandCapture) => {
    const samples = [...(samplesRef.current[gesture] || []), embedding];
    samplesRef.current[gesture] = samples;
    setSampleCounts((current) => ({ ...current, [gesture]: Math.min(samples.length, 3) }));
    if (samples.length < 3) return;
    setSaving(true); setError(null);
    try {
      const average = embedding.map((_, index) => samples.reduce((sum, sample) => sum + sample[index], 0) / samples.length);
      const supabase = createBrowserSupa();
      const { data, error: rpcError } = await supabase.rpc('enroll_my_hand_pose', { p_gesture: gesture, p_embedding: average, p_model_version: 1 });
      if (rpcError) throw rpcError;
      if (data?.status !== 'success') throw new Error(data?.message || 'Could not save hand pose.');
      setSaved((current) => current.includes(gesture) ? current : [...current, gesture]);
      samplesRef.current[gesture] = [];
      setSampleCounts((current) => ({ ...current, [gesture]: 0 }));
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not save hand pose.'); throw cause; }
    finally { setSaving(false); }
  };

  if (checking) return <main className="flex min-h-screen items-center justify-center bg-slate-950 text-slate-300">Loading…</main>;
  return (
    <main className="min-h-screen bg-slate-950 px-5 py-10 text-white">
      <div className="mx-auto max-w-2xl space-y-6">
        <Link href="/customer/dashboard" className="text-sm text-cyan-300 hover:underline">← Back to dashboard</Link>
        <header><p className="text-sm font-semibold uppercase tracking-widest text-emerald-300">Hand pose setup</p><h1 className="mt-2 text-3xl font-bold">Register your hand gestures</h1><p className="mt-3 text-sm leading-6 text-slate-400">Capture the four poses below. The app stores normalized hand-landmark vectors, not camera images. This is an experimental pose comparison and is not equivalent to face recognition or a secure identity biometric.</p></header>
        {error && <div className="rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-sm text-red-300">{error}</div>}
        <div className="grid gap-4 sm:grid-cols-2">
          {HAND_GESTURES.map((item) => { const count = sampleCounts[item.id] || 0; return <section key={item.id} className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900 p-4"><div className="flex items-center justify-between"><h2 className="font-semibold">{item.label}</h2><span className={saved.includes(item.id) ? 'text-xs text-emerald-300' : 'text-xs text-slate-500'}>{saved.includes(item.id) ? 'Saved' : 'Not enrolled'}</span></div><p className="text-xs text-slate-400">Capture 3 samples: {count}/3</p><HandBiometricCapture onCapture={saveCapture} disabled={saving} buttonLabel={count < 2 ? `Capture sample ${count + 1}/3` : 'Capture & save pose'} /></section>; })}
        </div>
        {saved.length === HAND_GESTURES.length && <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm text-emerald-200">All four hand poses are enrolled. Return to your dashboard to try them during a payment review.</div>}
        <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-4 text-xs leading-5 text-amber-100/80">Do not rely on this demo as the sole protection for real-money payments. A browser-based landmark model tracks poses and is not a validated hand-identity or anti-spoofing system.</div>
      </div>
    </main>
  );
}
