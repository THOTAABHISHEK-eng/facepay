'use client';

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';

type Theme = 'dark' | 'light';

type ToastItem = {
  id: string;
  message: string;
  tone: 'success' | 'error' | 'info';
};

export type BalanceRevealMethod = 'biometric' | 'tap';

const BALANCE_REVEAL_DURATION_MS = 10_000;

const ThemeContext = createContext<{
  theme: Theme;
  toggleTheme: () => void;
}>({
  theme: 'dark',
  toggleTheme: () => {},
});

const ToastContext = createContext<{
  toast: (message: string, tone?: ToastItem['tone']) => void;
}>({
  toast: () => {},
});

const BalancePrivacyContext = createContext<{
  revealed: boolean;
  secondsLeft: number;
  reveal: (method?: BalanceRevealMethod) => void;
  hide: () => void;
}>({
  revealed: false,
  secondsLeft: 0,
  reveal: () => {},
  hide: () => {},
});

export function useTheme() {
  return useContext(ThemeContext);
}

export function useToast() {
  return useContext(ToastContext);
}

/**
 * Single shared balance-privacy state. Balances stay masked by default and
 * auto-hide after 10 seconds, when the tab is hidden, on navigation, on logout
 * and on manual hide. Consumers must not render masked balance values in the
 * DOM or accessibility labels while `revealed` is false.
 */
export function useBalancePrivacy() {
  return useContext(BalancePrivacyContext);
}

export function AppProviders({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<Theme>('dark');
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [revealDeadline, setRevealDeadline] = useState<number | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const pathname = usePathname();
  const previousPathRef = useRef(pathname);

  const revealed = revealDeadline !== null;

  const hide = useCallback(() => {
    setRevealDeadline(null);
    setSecondsLeft(0);
  }, []);

  const reveal = useCallback((_method: BalanceRevealMethod = 'tap') => {
    setRevealDeadline(Date.now() + BALANCE_REVEAL_DURATION_MS);
    setSecondsLeft(Math.ceil(BALANCE_REVEAL_DURATION_MS / 1000));
  }, []);

  useEffect(() => {
    if (revealDeadline === null) return;
    const tick = () => {
      const remaining = revealDeadline - Date.now();
      if (remaining <= 0) {
        setRevealDeadline(null);
        setSecondsLeft(0);
        return;
      }
      setSecondsLeft(Math.ceil(remaining / 1000));
    };
    tick();
    const timer = window.setInterval(tick, 250);
    const onVisibility = () => {
      if (document.hidden) hide();
    };
    const onPrivacyHide = () => hide();
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('facepay:privacy-hide', onPrivacyHide);
    window.addEventListener('pagehide', onPrivacyHide);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('facepay:privacy-hide', onPrivacyHide);
      window.removeEventListener('pagehide', onPrivacyHide);
    };
  }, [revealDeadline, hide]);

  useEffect(() => {
    if (previousPathRef.current === pathname) return;
    previousPathRef.current = pathname;
    hide();
  }, [pathname, hide]);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem('facepay-theme');
      const initial: Theme = saved === 'light' || saved === 'dark' ? saved : 'dark';
      setTheme(initial);
      document.documentElement.setAttribute('data-theme', initial);
    } catch {
      document.documentElement.setAttribute('data-theme', 'dark');
    }
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next: Theme = prev === 'dark' ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', next);
      try {
        window.localStorage.setItem('facepay-theme', next);
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);

  const toast = useCallback((message: string, tone: ToastItem['tone'] = 'info') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-3), { id, message, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 3400);
  }, []);

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  return (
    <MotionConfig reducedMotion="user">
      <ThemeContext.Provider value={{ theme, toggleTheme }}>
        <ToastContext.Provider value={{ toast }}>
          <BalancePrivacyContext.Provider value={{ revealed, secondsLeft, reveal, hide }}>
            {children}
            <div
              aria-live="polite"
              className="pointer-events-none fixed bottom-5 right-5 z-[100] flex w-[min(92vw,360px)] flex-col gap-2"
            >
              <AnimatePresence initial={false}>
                {toasts.map((item) => (
                  <motion.div
                    key={item.id}
                    layout
                    initial={{ opacity: 0, y: 18, scale: 0.94 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, x: 24, scale: 0.94 }}
                    transition={{ type: 'spring', stiffness: 420, damping: 28 }}
                    className={`pointer-events-auto flex items-start gap-2.5 rounded-2xl border px-4 py-3 text-sm font-medium shadow-2xl backdrop-blur-xl ${
                      item.tone === 'success'
                        ? 'border-teal/35 bg-surface/95 text-teal-strong'
                        : item.tone === 'error'
                          ? 'border-error/35 bg-surface/95 text-error'
                          : 'border-brand/30 bg-surface/95 text-ink'
                    }`}
                  >
                    {item.tone === 'success' ? (
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                    ) : item.tone === 'error' ? (
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    ) : (
                      <Info className="mt-0.5 h-4 w-4 shrink-0 text-brand" />
                    )}
                    <span className="flex-1 leading-5">{item.message}</span>
                    <button
                      type="button"
                      onClick={() => dismiss(item.id)}
                      aria-label="Dismiss notification"
                      className="rounded-md p-0.5 opacity-70 transition hover:opacity-100"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </motion.div>
                ))}
              </AnimatePresence>
            </div>
          </BalancePrivacyContext.Provider>
        </ToastContext.Provider>
      </ThemeContext.Provider>
    </MotionConfig>
  );
}
