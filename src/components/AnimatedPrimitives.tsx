'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { motion, useMotionValue, useSpring, useTransform } from 'framer-motion';
import { EyeOff, Lock, ScanFace, Sparkles, Wifi } from 'lucide-react';
import { CheckBalanceModal } from '@/components/CheckBalanceModal';
import { useBalancePrivacy } from '@/components/AppProviders';
import CopyButton from '@/components/CopyButton';

/** Smooth rolling spring number counter for balances and metrics. */
export function AnimatedNumber({
  value,
  suffix = '',
  className = '',
}: {
  value: number;
  suffix?: string;
  className?: string;
}) {
  const spring = useSpring(value, { stiffness: 90, damping: 20, mass: 0.8 });
  const [display, setDisplay] = useState(value);

  useEffect(() => {
    spring.set(value);
  }, [spring, value]);

  useEffect(() => {
    return spring.on('change', (latest) => {
      setDisplay(Math.round(latest));
    });
  }, [spring]);

  return (
    <span className={`tabular-nums ${className}`}>
      {display.toLocaleString()}
      {suffix ? ` ${suffix}` : ''}
    </span>
  );
}

/** Interactive 3D metallic FacePay Wallet Card with hidden-by-default balance & biometric/tap Check Balance. */
export function WalletCard3D({
  name,
  balance,
  totalEarned,
  totalSpent,
  facepayId,
  faceEnrolled = false,
  palmEnrolled = false,
  gestureEnrolled = false,
  gestureType = null,
  actions,
}: {
  name: string;
  balance: number;
  totalEarned: number;
  totalSpent: number;
  facepayId: string | null;
  faceEnrolled?: boolean;
  palmEnrolled?: boolean;
  gestureEnrolled?: boolean;
  gestureType?: 'thumbs_up' | 'open_palm' | null;
  actions?: ReactNode;
}) {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const { revealed, secondsLeft, reveal, hide } = useBalancePrivacy();
  const [modalOpen, setModalOpen] = useState(false);

  const handleHide = () => {
    hide();
  };

  const mouseX = useMotionValue(0.5);
  const mouseY = useMotionValue(0.5);

  const rotateX = useSpring(useTransform(mouseY, [0, 1], [5, -5]), { stiffness: 220, damping: 24 });
  const rotateY = useSpring(useTransform(mouseX, [0, 1], [-5, 5]), { stiffness: 220, damping: 24 });
  const sheenX = useTransform(mouseX, [0, 1], ['0%', '100%']);
  const sheenY = useTransform(mouseY, [0, 1], ['0%', '100%']);

  const handleMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = cardRef.current?.getBoundingClientRect();
    if (!rect) return;
    mouseX.set((e.clientX - rect.left) / rect.width);
    mouseY.set((e.clientY - rect.top) / rect.height);
  };

  const handleLeave = () => {
    mouseX.set(0.5);
    mouseY.set(0.5);
  };

  return (
    <div style={{ perspective: 1200 }} className="relative">
      <CheckBalanceModal
        open={modalOpen}
        faceEnrolled={faceEnrolled}
        palmEnrolled={palmEnrolled}
        gestureEnrolled={gestureEnrolled}
        gestureType={gestureType}
        onClose={() => setModalOpen(false)}
        onReveal={(method) => reveal(method)}
      />

      {/* Ambient background glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-2 rounded-[2rem] bg-gradient-to-r from-indigo-500/25 via-blue-500/20 to-teal-400/25 blur-2xl"
      />
      <motion.div
        ref={cardRef}
        onMouseMove={handleMove}
        onMouseLeave={handleLeave}
        style={{ rotateX, rotateY, transformStyle: 'preserve-3d' }}
        className="relative overflow-hidden rounded-3xl border border-white/15 bg-gradient-to-br from-[#0f1c3d] via-[#132550] to-[#0a2f3a] p-5 text-white shadow-2xl sm:p-6"
      >
        {/* Holographic specular sheen */}
        <motion.div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-40"
          style={{
            background: useTransform(
              [sheenX, sheenY],
              ([x, y]) =>
                `radial-gradient(420px circle at ${x} ${y}, rgba(111,163,255,0.38), rgba(45,212,191,0.12) 40%, transparent 70%)`
            ),
          }}
        />

        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-15"
          style={{
            backgroundImage:
              'linear-gradient(to right, rgba(255,255,255,0.08) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.08) 1px, transparent 1px)',
            backgroundSize: '36px 36px',
          }}
        />

        <div className="relative z-10 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/20 bg-white/10 backdrop-blur">
              <ScanFace className="h-4 w-4 text-cyan-300" />
            </div>
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-blue-200/80">
                FacePay Wallet
              </p>
              <p className="text-sm font-semibold text-white">{name}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-full border border-teal-300/30 bg-teal-400/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-teal-200">
              <Sparkles className="h-2.5 w-2.5" /> FPC
            </span>
            <Wifi className="h-4 w-4 rotate-90 text-white/60" />
          </div>
        </div>

        <div className="relative z-10 mt-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[11px] font-medium text-blue-200/80">Wallet balance</p>

            {revealed ? (
              <div className="mt-1 flex flex-wrap items-center gap-3">
                <div className="text-3xl font-extrabold tracking-tight sm:text-4xl">
                  <AnimatedNumber value={balance} suffix="FPC" />
                </div>
                <button
                  type="button"
                  onClick={handleHide}
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur transition hover:bg-white/20"
                >
                  <EyeOff className="h-3 w-3" /> Hide · {secondsLeft}s
                </button>
              </div>
            ) : (
              <div className="mt-1.5 flex flex-wrap items-center gap-3">
                <span className="font-mono text-3xl font-extrabold tracking-[0.18em] text-white/90 sm:text-4xl">
                  •••• FPC
                </span>
                <button
                  type="button"
                  onClick={() => setModalOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-cyan-300/40 bg-cyan-400/15 px-3.5 py-1.5 text-xs font-bold text-cyan-100 backdrop-blur transition hover:bg-cyan-400/25"
                >
                  <Lock className="h-3 w-3" /> Check balance
                </button>
              </div>
            )}

            <div className="mt-3 flex flex-wrap gap-4 text-[11px] text-blue-100/80">
              <span>
                Total received{' '}
                <strong className="font-semibold text-teal-300">
                  {revealed ? <AnimatedNumber value={totalEarned} suffix="FPC" /> : '••••'}
                </strong>
              </span>
              <span>
                Total sent{' '}
                <strong className="font-semibold text-white">
                  {revealed ? <AnimatedNumber value={totalSpent} suffix="FPC" /> : '••••'}
                </strong>
              </span>
            </div>
          </div>

          {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
        </div>

        {facepayId && (
          <div className="relative z-10 mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-white/15 pt-3.5">
            <div className="flex items-center gap-2">
              <span className="h-4 w-6 rounded-sm border border-amber-200/40 bg-gradient-to-br from-amber-200/50 to-amber-500/30" />
              <span className="font-mono text-xs font-bold tracking-wider text-white">{facepayId}</span>
            </div>
            <CopyButton value={facepayId} label="Copy ID" />
          </div>
        )}
      </motion.div>
    </div>
  );
}

/** Smooth physics sliding segmented tab bar (`layoutId`). */
export function SlidingTabs<T extends string>({
  layoutId,
  options,
  value,
  onChange,
  label,
}: {
  layoutId: string;
  options: ReadonlyArray<{ id: T; label: string; icon?: ReactNode }>;
  value: T;
  onChange: (next: T) => void;
  label: string;
}) {
  return (
    <div
      role="tablist"
      aria-label={label}
      className="inline-flex rounded-2xl border border-line bg-surface p-1 shadow-sm"
    >
      {options.map((option) => {
        const active = value === option.id;
        return (
          <button
            key={option.id}
            role="tab"
            type="button"
            aria-selected={active}
            onClick={() => onChange(option.id)}
            className={`relative z-10 inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition-colors ${
              active ? 'text-white' : 'text-muted hover:text-ink'
            }`}
          >
            {active && (
              <motion.span
                layoutId={layoutId}
                transition={{ type: 'spring', stiffness: 460, damping: 32 }}
                className="brand-gradient absolute inset-0 -z-10 rounded-xl shadow-md shadow-brand/25"
              />
            )}
            {option.icon}
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

/** Drawn SVG checkmark with emerald ripple pulse. */
export function AnimatedCheckmark({ size = 56 }: { size?: number }) {
  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <motion.span
        initial={{ scale: 0.6, opacity: 0.7 }}
        animate={{ scale: 1.55, opacity: 0 }}
        transition={{ duration: 0.9, ease: 'easeOut' }}
        className="absolute inset-0 rounded-full bg-teal/35"
      />
      <motion.svg
        width={size}
        height={size}
        viewBox="0 0 56 56"
        fill="none"
        initial={{ scale: 0.7, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 320, damping: 20 }}
      >
        <circle cx="28" cy="28" r="26" fill="rgba(20, 184, 166, 0.16)" stroke="#14b8a6" strokeWidth="2.5" />
        <motion.path
          d="M17 29.5L24.5 37L39.5 21"
          stroke="#2dd4bf"
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 0.45, delay: 0.12, ease: 'easeOut' }}
        />
      </motion.svg>
    </div>
  );
}

/** Futuristic rotating SVG reticle + laser sweep overlay for camera scanners. */
export function ScannerHudOverlay({
  active,
  detected,
  scanning,
  hasError = false,
}: {
  active: boolean;
  detected: boolean;
  scanning: boolean;
  hasError?: boolean;
}) {
  if (!active) return null;

  const strokeColor = hasError
    ? '#f87171'
    : detected || scanning
      ? '#2dd4bf'
      : '#6fa3ff';

  return (
    <motion.div
      aria-hidden="true"
      animate={hasError ? { x: [0, -8, 8, -5, 5, 0] } : { x: 0 }}
      transition={{ duration: 0.4 }}
      className="pointer-events-none absolute inset-0 overflow-hidden"
    >
      {/* Corner brackets */}
      <svg className="absolute inset-0 h-full w-full p-5" viewBox="0 0 200 150" preserveAspectRatio="none">
        <path
          d="M 18 4 L 4 4 L 4 18 M 182 4 L 196 4 L 196 18 M 4 132 L 4 146 L 18 146 M 196 132 L 196 146 L 182 146"
          fill="none"
          stroke={strokeColor}
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity={0.9}
        />
      </svg>

      {/* Center rotating reticle */}
      <div className="absolute inset-0 flex items-center justify-center">
        <motion.svg
          viewBox="0 0 180 180"
          className="h-52 w-52 opacity-80"
          animate={{ rotate: scanning ? 360 : detected ? 90 : 0, scale: detected ? [1, 1.03, 1] : 1 }}
          transition={
            scanning
              ? { rotate: { repeat: Infinity, duration: 3.5, ease: 'linear' } }
              : { duration: 0.6, ease: 'easeOut' }
          }
        >
          <circle
            cx="90"
            cy="90"
            r="82"
            fill="none"
            stroke={strokeColor}
            strokeWidth="1.5"
            strokeDasharray="6 8"
          />
        </motion.svg>
      </div>

      {/* Laser sweep beam */}
      <div
        className="animate-laser absolute inset-x-8 top-0 h-full"
        style={{
          background: `linear-gradient(to bottom, transparent 42%, ${strokeColor}44 49%, ${strokeColor} 50%, ${strokeColor}44 51%, transparent 58%)`,
        }}
      />
    </motion.div>
  );
}

/** Shimmer skeleton placeholder for dashboard loading state. */
export function SkeletonDashboard() {
  return (
    <div className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6" role="status" aria-label="Loading dashboard">
      <div className="grid gap-6 lg:grid-cols-[232px_minmax(0,1fr)]">
        <div className="hidden space-y-3 lg:block">
          <div className="skeleton h-64 rounded-2xl border border-line" />
          <div className="skeleton h-28 rounded-2xl border border-line" />
        </div>
        <div className="space-y-5">
          <div className="skeleton h-10 w-56 rounded-xl" />
          <div className="skeleton h-52 rounded-3xl border border-line" />
          <div className="skeleton h-28 rounded-2xl border border-line" />
          <div className="skeleton h-64 rounded-2xl border border-line" />
        </div>
      </div>
    </div>
  );
}
