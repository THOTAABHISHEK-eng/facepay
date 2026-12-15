'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { createBrowserSupa } from '@/lib/supabase';
import FaceScanner from '@/components/FaceScanner';

function EnrollFaceContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const isUpdate = searchParams.get('mode') === 'update';

  const [checking, setChecking] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function verifyCustomer() {
      try {
        const supabase = createBrowserSupa();
        const {
          data: { user },
        } = await supabase.auth.getUser();

        if (!user) {
          router.push('/login');
          return;
        }

        const { data: profile } = await supabase
          .from('profiles')
          .select('role')
          .eq('id', user.id)
          .single();

        if (!profile) {
          router.push('/login');
          return;
        }

        if (profile.role === 'merchant') {
          router.push('/merchant/dashboard');
          return;
        }
        if (profile.role === 'admin') {
          router.push('/admin/dashboard');
          return;
        }
      } finally {
        setChecking(false);
      }
    }

    verifyCustomer();
  }, [router]);

  const handleCapture = async (embedding: number[]) => {
    setSaving(true);
    setError(null);
    try {
      const supabase = createBrowserSupa();
      const { data: authData } = await supabase.auth.getUser();
      const { data, error: rpcError } = await supabase.rpc('enroll_face', {
        p_embedding: embedding,
        p_model_version: 1,
        p_sample_count: 3,
      });

      if (rpcError) throw rpcError;
      if (data?.status !== 'success') {
        throw new Error(data?.message || 'Face enrollment failed.');
      }

      const selectedGesture = authData.user?.user_metadata?.payment_finish_gesture;
      if (selectedGesture === 'thumbs_up' || selectedGesture === 'closed_fist' || selectedGesture === 'hold_still') {
        const { error: preferenceError } = await supabase
          .from('profiles')
          .update({ payment_finish_gesture: selectedGesture })
          .eq('id', authData.user?.id);
        if (preferenceError) throw preferenceError;
      }

      router.push('/customer/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save face enrollment.');
      setSaving(false);
    }
  };

  if (checking) {
    return (
      <main className="min-h-screen bg-slate-950 flex items-center justify-center text-slate-300">
        Loading...
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-slate-950 flex items-center justify-center p-6 text-white">
      <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-8 space-y-6">
        <div className="flex items-center justify-between">
          <Link href="/" className="text-xl font-extrabold tracking-tight">
            Face<span className="text-cyan-400">Pay</span>
          </Link>
          {isUpdate && (
            <Link href="/customer/dashboard" className="text-xs text-slate-400 hover:text-white">
              Back to Dashboard
            </Link>
          )}
        </div>

        <div>
          <h1 className="text-2xl font-bold">
            {isUpdate ? 'Update Your Face' : 'Register Your Face'}
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Position your face inside the frame so others can recognize your account when paying you.
          </p>
        </div>

        {error && (
          <div className="rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-sm text-red-300">
            {error}
          </div>
        )}

        <FaceScanner
          autoStart
          samples={3}
          disabled={saving}
          buttonLabel={saving ? 'Saving...' : isUpdate ? 'Capture & Update Face' : 'Capture & Register Face'}
          onCapture={handleCapture}
        />

        <div className="text-center">
          <Link href="/customer/dashboard" className="text-xs text-slate-400 hover:underline">
            Skip for now
          </Link>
        </div>
      </div>
    </main>
  );
}

export default function EnrollFacePage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-slate-950 flex items-center justify-center text-slate-300">
          Loading...
        </main>
      }
    >
      <EnrollFaceContent />
    </Suspense>
  );
}
