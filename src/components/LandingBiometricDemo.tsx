'use client';

import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { CheckCircle2, Hand, Lock, ScanFace, ThumbsUp } from 'lucide-react';

type DemoStage = 'face' | 'palm' | 'gesture' | 'verified';

const STAGES: DemoStage[] = ['face', 'palm', 'gesture', 'verified'];

const STAGE_META: Record<DemoStage, { label: string; sub: string; color: string; glow: string }> = {
  face: { label: 'Step 1 · Face Match', sub: '128-d embedding verified', color: '#4f8cff', glow: 'rgba(79,140,255,0.28)' },
  palm: { label: 'Step 2 · Palm Geometry', sub: '21 hand landmarks matched', color: '#818cf8', glow: 'rgba(129,140,248,0.28)' },
  gesture: { label: 'Step 3 · Gesture Proof', sub: 'Intent-bound thumbs-up', color: '#38bdf8', glow: 'rgba(56,189,248,0.28)' },
  verified: { label: 'Payment Authorized', sub: 'Atomic ledger · private balance', color: '#2dd4bf', glow: 'rgba(45,212,191,0.32)' },
};

export function LandingBiometricDemo() {
  const [index, setIndex] = useState(0);
  const stage = STAGES[index];
  const meta = STAGE_META[stage];

  useEffect(() => {
    const timer = window.setInterval(() => {
      setIndex((prev) => (prev + 1) % STAGES.length);
    }, 2200);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <div className="relative">
      {/* Ambient shifting halo */}
      <motion.div
        aria-hidden="true"
        animate={{ backgroundColor: meta.glow }}
        transition={{ duration: 0.7 }}
        className="pointer-events-none absolute -inset-4 rounded-[2.5rem] blur-3xl"
      />

      <div className="relative overflow-hidden rounded-3xl border border-line bg-surface/90 p-6 card-shadow backdrop-blur-xl sm:p-7">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">Live verification preview</p>
            <p className="mt-0.5 text-sm font-bold text-ink">300 FPC → Test Cafe</p>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full border border-line bg-canvas px-2.5 py-1 text-[11px] font-semibold text-muted">
            <Lock className="h-3 w-3 text-teal" /> Private balance
          </span>
        </div>

        {/* Interactive Biometric Reticle */}
        <div className="relative mx-auto my-6 flex h-52 w-52 items-center justify-center">
          <svg className="absolute inset-0 h-full w-full" viewBox="0 0 200 200">
            <motion.circle
              cx="100"
              cy="100"
              r="86"
              fill="none"
              stroke={meta.color}
              strokeWidth="2"
              strokeDasharray="7 8"
              animate={{ rotate: stage === 'verified' ? 0 : 360 }}
              transition={
                stage === 'verified'
                  ? { duration: 0.5 }
                  : { repeat: Infinity, duration: 8, ease: 'linear' }
              }
              style={{ originX: '100px', originY: '100px' }}
            />
            <motion.circle
              cx="100"
              cy="100"
              r="72"
              fill="none"
              stroke={meta.color}
              strokeWidth="1"
              opacity={0.3}
            />
          </svg>

          {stage !== 'verified' && (
            <div
              className="animate-laser pointer-events-none absolute inset-x-10 top-6 h-40"
              style={{
                background: `linear-gradient(to bottom, transparent 42%, ${meta.color}33 49%, ${meta.color} 50%, ${meta.color}33 51%, transparent 58%)`,
              }}
            />
          )}

          <div className="relative flex h-28 w-28 items-center justify-center rounded-full border border-line bg-canvas/80 shadow-inner">
            <AnimatePresence mode="wait">
              <motion.div
                key={stage}
                initial={{ opacity: 0, scale: 0.65, rotate: -10 }}
                animate={{ opacity: 1, scale: 1, rotate: 0 }}
                exit={{ opacity: 0, scale: 0.65, rotate: 10 }}
                transition={{ type: 'spring', stiffness: 360, damping: 24 }}
                className="flex flex-col items-center gap-1"
                style={{ color: meta.color }}
              >
                {stage === 'face' && <ScanFace className="h-12 w-12" />}
                {stage === 'palm' && <Hand className="h-12 w-12" />}
                {stage === 'gesture' && <ThumbsUp className="h-11 w-11" />}
                {stage === 'verified' && <CheckCircle2 className="h-12 w-12" />}
              </motion.div>
            </AnimatePresence>
          </div>
        </div>

        <div className="text-center">
          <p className="text-sm font-bold text-ink">{meta.label}</p>
          <p className="mt-0.5 text-xs text-muted">{meta.sub}</p>
        </div>

        {/* Clickable progress pills */}
        <div className="mt-5 grid grid-cols-4 gap-1.5">
          {STAGES.map((s, i) => {
            const active = i <= index;
            return (
              <button
                key={s}
                type="button"
                onClick={() => setIndex(i)}
                aria-label={`Preview ${s} stage`}
                className="h-1.5 overflow-hidden rounded-full bg-canvas"
              >
                <motion.div
                  className="h-full rounded-full"
                  animate={{
                    width: active ? '100%' : '0%',
                    backgroundColor: active ? meta.color : 'transparent',
                  }}
                  transition={{ duration: 0.3 }}
                />
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
