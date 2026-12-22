'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { apiGet } from './client-api';
import { createBrowserSupa } from './supabase';
import type { MeResponse, Role } from './types';

const DASHBOARD_BY_ROLE: Record<Role, string> = {
  customer: '/customer/dashboard',
  merchant: '/merchant/dashboard',
  admin: '/admin/dashboard',
};

/**
 * Loads the signed-in account from /api/me for a protected page. Redirects to
 * /login when the session is missing and to the caller's own dashboard when
 * the role does not match the page. Never trusts client-side role state.
 */
export function useMe(requiredRole?: Role) {
  const router = useRouter();
  const [me, setMe] = useState<MeResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const redirectToLogin = useCallback(() => {
    const path = `${window.location.pathname}${window.location.search}`;
    router.replace(`/login?next=${encodeURIComponent(path)}`);
  }, [router]);

  const refresh = useCallback(async (): Promise<MeResponse | null> => {
    const result = await apiGet<MeResponse>('/api/me');
    if (!mountedRef.current) return null;

    if (!result.ok) {
      if (result.code === 'AUTH_REQUIRED') {
        redirectToLogin();
        return null;
      }
      setError(result.message);
      return null;
    }

    if (requiredRole && result.data.profile.role !== requiredRole) {
      const role = result.data.profile.role;
      router.replace(role in DASHBOARD_BY_ROLE ? DASHBOARD_BY_ROLE[role] : '/login');
      return null;
    }

    setMe(result.data);
    setError(null);
    return result.data;
  }, [redirectToLogin, requiredRole, router]);

  useEffect(() => {
    let active = true;
    (async () => {
      await refresh();
      if (active) setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, [refresh]);

  const signOut = useCallback(async () => {
    try {
      await createBrowserSupa().auth.signOut();
    } catch {
      // Even if the network sign-out fails, leave the protected page.
    }
    router.replace('/login');
    router.refresh();
  }, [router]);

  return { me, loading, error, refresh, setMe, signOut };
}
