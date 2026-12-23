'use client';

import { useEffect, useLayoutEffect, useState, useSyncExternalStore } from 'react';

export type CustomerExperience = 'mobile' | 'desktop';

/** Tablets and narrower viewports use the mobile experience; 1024px+ uses desktop. */
export const CUSTOMER_EXPERIENCE_MIN_DESKTOP_WIDTH = 1024;
export const CUSTOMER_EXPERIENCE_MEDIA_QUERY = `(min-width: ${CUSTOMER_EXPERIENCE_MIN_DESKTOP_WIDTH}px)`;
export const CUSTOMER_EXPERIENCE_OVERRIDE_STORAGE_KEY = 'facepay-customer-experience-override';

export const CUSTOMER_ROUTE_BY_EXPERIENCE: Record<CustomerExperience, string> = {
  mobile: '/customer/dashboard',
  desktop: '/customer/desktop',
};

const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

const DESKTOP_SECTIONS = new Set([
  'home',
  'send',
  'receive',
  'activity',
  'insights',
  'security',
  'profile',
  'help',
]);

const MOBILE_TABS = new Set([
  'home',
  'wallet',
  'pay',
  'receive',
  'activity',
  'insights',
  'profile',
  'security',
  'alerts',
  'help',
]);

const MOBILE_TAB_TO_DESKTOP_SECTION: Record<string, string> = {
  home: 'home',
  wallet: 'home',
  pay: 'send',
  receive: 'receive',
  activity: 'activity',
  insights: 'insights',
  profile: 'profile',
  security: 'security',
  alerts: 'profile',
  help: 'help',
};

const DESKTOP_SECTION_TO_MOBILE_TAB: Record<string, string> = {
  home: 'home',
  send: 'pay',
  receive: 'receive',
  activity: 'activity',
  insights: 'insights',
  security: 'security',
  profile: 'profile',
  help: 'help',
};

export function customerExperienceForViewportWidth(width: number): CustomerExperience {
  return Number.isFinite(width) && width >= CUSTOMER_EXPERIENCE_MIN_DESKTOP_WIDTH ? 'desktop' : 'mobile';
}

/** Measures the current viewport once mounted, returning null before SSR/hydration. */
export function useCustomerViewportExperience(): CustomerExperience | null {
  const [experience, setExperience] = useState<CustomerExperience | null>(null);

  useIsomorphicLayoutEffect(() => {
    const mediaQuery = window.matchMedia(CUSTOMER_EXPERIENCE_MEDIA_QUERY);
    const update = () => setExperience(mediaQuery.matches ? 'desktop' : 'mobile');
    update();
    if (typeof mediaQuery.addEventListener === 'function') {
      mediaQuery.addEventListener('change', update);
      return () => mediaQuery.removeEventListener('change', update);
    }
    mediaQuery.addListener(update);
    return () => mediaQuery.removeListener(update);
  }, []);

  return experience;
}

// ---------------------------------------------------------------------------
// Desktop "Mobile view" override
// ---------------------------------------------------------------------------
// Normally the viewport selects the experience. From the desktop workspace a
// customer can explicitly switch the whole app to the mobile experience on a
// laptop; that preference is kept for the current browser session tab until
// they switch back to desktop.

let cachedOverride: CustomerExperience | null | undefined;
const overrideListeners = new Set<() => void>();

function readStoredOverride(): CustomerExperience | null {
  if (typeof window === 'undefined') return null;
  try {
    const stored = window.sessionStorage.getItem(CUSTOMER_EXPERIENCE_OVERRIDE_STORAGE_KEY);
    return stored === 'mobile' || stored === 'desktop' ? stored : null;
  } catch {
    return null;
  }
}

function getOverrideSnapshot(): CustomerExperience | null {
  if (cachedOverride !== undefined) return cachedOverride;
  if (typeof window === 'undefined') return null;
  cachedOverride = readStoredOverride();
  return cachedOverride;
}

function notifyOverrideListeners(): void {
  overrideListeners.forEach((listener) => {
    try {
      listener();
    } catch {
      // A listener failure must not break experience switching.
    }
  });
}

export function getCustomerExperienceOverride(): CustomerExperience | null {
  return getOverrideSnapshot();
}

export function setCustomerExperienceOverride(override: CustomerExperience | null): void {
  cachedOverride = override;
  if (typeof window !== 'undefined') {
    try {
      if (override === null) {
        window.sessionStorage.removeItem(CUSTOMER_EXPERIENCE_OVERRIDE_STORAGE_KEY);
      } else {
        window.sessionStorage.setItem(CUSTOMER_EXPERIENCE_OVERRIDE_STORAGE_KEY, override);
      }
    } catch {
      // Ignore storage errors; the in-memory preference still applies.
    }
  }
  notifyOverrideListeners();
}

function subscribeOverride(listener: () => void): () => void {
  overrideListeners.add(listener);
  return () => {
    overrideListeners.delete(listener);
  };
}

const serverOverrideSnapshot = (): CustomerExperience | null => null;

export function useCustomerExperienceOverride(): CustomerExperience | null {
  return useSyncExternalStore(subscribeOverride, getOverrideSnapshot, serverOverrideSnapshot);
}

/**
 * Builds the destination customer workspace URL while preserving query
 * parameters and hash. When moving between routes, the target route's
 * equivalent deep-link parameter is added (mobile `tab` <-> desktop `section`)
 * without stripping unknown parameters or the original ones.
 */
export function buildCustomerExperienceUrl(
  target: CustomerExperience,
  search: string,
  hash = ''
): string {
  const path = CUSTOMER_ROUTE_BY_EXPERIENCE[target];
  const rawSearch = search || '';
  const rawQuery = rawSearch.startsWith('?') ? rawSearch.slice(1) : rawSearch;
  const params = new URLSearchParams(rawQuery);
  const before = params.toString();

  if (target === 'desktop') {
    const currentSection = params.get('section');
    if (!currentSection || !DESKTOP_SECTIONS.has(currentSection)) {
      const tab = (params.get('tab') ?? '').trim().toLowerCase();
      const mapped = MOBILE_TAB_TO_DESKTOP_SECTION[tab];
      if (mapped) {
        params.set('section', mapped);
      } else if (params.has('to')) {
        params.set('section', 'send');
      }
    }
  } else {
    const currentTab = params.get('tab');
    if (!currentTab || !MOBILE_TABS.has(currentTab)) {
      const section = (params.get('section') ?? '').trim().toLowerCase();
      const mapped = DESKTOP_SECTION_TO_MOBILE_TAB[section];
      if (mapped) params.set('tab', mapped);
    }
  }

  const after = params.toString();
  const query = after === before ? rawSearch : after ? `?${after}` : '';
  const safeHash = hash ? (hash.startsWith('#') ? hash : `#${hash}`) : '';
  return `${path}${query}${safeHash}`;
}

// ---------------------------------------------------------------------------
// Sensitive flow tracking
// ---------------------------------------------------------------------------
// Active payment review, confirmation, and biometric verification register
// here. The experience gate keeps the current workspace mounted while any
// sensitive flow is active and switches only after the flow releases.

const activeSensitiveFlows = new Map<number, string>();
const sensitiveFlowListeners = new Set<() => void>();
let nextSensitiveFlowId = 0;

function notifySensitiveFlowListeners(): void {
  sensitiveFlowListeners.forEach((listener) => {
    try {
      listener();
    } catch {
      // A listener failure must not break flow tracking.
    }
  });
}

export function isCustomerSensitiveFlowActive(): boolean {
  return activeSensitiveFlows.size > 0;
}

export function beginCustomerSensitiveFlow(reason: string): () => void {
  const id = ++nextSensitiveFlowId;
  activeSensitiveFlows.set(id, reason);
  notifySensitiveFlowListeners();
  let released = false;
  return () => {
    if (released) return;
    released = true;
    if (activeSensitiveFlows.delete(id)) notifySensitiveFlowListeners();
  };
}

export function subscribeCustomerSensitiveFlows(listener: () => void): () => void {
  sensitiveFlowListeners.add(listener);
  return () => {
    sensitiveFlowListeners.delete(listener);
  };
}

/** Registers a React component's active sensitive state while `active` is true. */
export function useCustomerSensitiveFlow(active: boolean, reason: string): void {
  useEffect(() => {
    if (!active) return;
    return beginCustomerSensitiveFlow(reason);
  }, [active, reason]);
}

const serverSensitiveFlowSnapshot = () => false;

export function useCustomerSensitiveFlowActive(): boolean {
  return useSyncExternalStore(
    subscribeCustomerSensitiveFlows,
    isCustomerSensitiveFlowActive,
    serverSensitiveFlowSnapshot
  );
}
