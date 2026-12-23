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

const ME_CACHE_TTL_MS = 15_000;
let cachedMe: { data: MeResponse; fetchedAt: number } | null = null;
let inflightMe: Promise<Awaited<ReturnType<typeof apiGet<MeResponse>>>> | null = null;

export function clearMeCache(): void {
  cachedMe = null;
  inflightMe = null;
}

async function fetchMeCached(force: boolean) {
  if (!force && cachedMe && Date.now() - cachedMe.fetchedAt < ME_CACHE_TTL_MS) {
    return { ok: true as const, data: cachedMe.data };
  }
  if (!force && inflightMe) {
    return inflightMe;
  }
  const request = apiGet<MeResponse>('/api/me').then((result) => {
    if (result.ok) {
      cachedMe = { data: result.data, fetchedAt: Date.now() };
    }
    return result;
  });
  inflightMe = request;
  try {
    return await request;
  } finally {
    if (inflightMe === request) inflightMe = null;
  }
}

/**
 * Loads the signed-in account from /api/me for a protected page. Redirects to
 * /login when the session is missing and to the caller's own dashboard when
 * the role does not match the page. Never trusts client-side role state.
 * Deduplicates concurrent requests and uses a short in-memory cache across
 * immediate route transitions; calling `refresh()` always bypasses cache.
 */
export function useMe(requiredRole?: Role) {
  const router = useRouter();
  const [me, setMe] = useState<MeResponse | null>(() =>
    cachedMe && Date.now() - cachedMe.fetchedAt < ME_CACHE_TTL_MS && (!requiredRole || cachedMe.data.profile.role === requiredRole)
      ? cachedMe.data
      : null
  );
  const [loading, setLoading] = useState<boolean>(() => !me);
  const [error, setError] = useState<string | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const redirectToLogin = useCallback(() => {
    clearMeCache();
    try {
      window.dispatchEvent(new Event('facepay:privacy-hide'));
    } catch {
      // Ignore environments without window events.
    }
    const path = `${window.location.pathname}${window.location.search}`;
    router.replace(`/login?next=${encodeURIComponent(path)}`);
  }, [router]);

  const load = useCallback(
    async (force: boolean): Promise<MeResponse | null> => {
      const result = await fetchMeCached(force);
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
    },
    [redirectToLogin, requiredRole, router]
  );

  const refresh = useCallback(() => load(true), [load]);

  useEffect(() => {
    let active = true;
    (async () => {
      await load(false);
      if (active) setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, [load]);

  const signOut = useCallback(async () => {
    clearMeCache();
    try {
      window.dispatchEvent(new Event('facepay:privacy-hide'));
    } catch {
      // Ignore environments without window events.
    }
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
