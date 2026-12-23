'use client';

import { motion } from 'framer-motion';
import { Delete, RotateCcw } from 'lucide-react';

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '00', '0', 'BACK'] as const;

/**
 * Tactile Cash App / GPay-style on-screen numeric keypad for entering FPC
 * amounts. FPC payments are whole-number integer amounts, so only digits,
 * double-zero, backspace, clear, and optional quick-add presets are shown.
 */
export function PaymentKeypad({
  value,
  onChange,
  maxLength = 9,
  disabled = false,
  presets = [],
  onPreset,
}: {
  value: string;
  onChange: (next: string) => void;
  maxLength?: number;
  disabled?: boolean;
  presets?: readonly number[];
  onPreset?: (preset: number) => void;
}) {
  const press = (key: (typeof KEYS)[number]) => {
    if (disabled) return;
    if (key === 'BACK') {
      onChange(value.slice(0, -1));
      return;
    }
    const clean = value === '0' ? '' : value;
    const candidate = clean + key;
    if (candidate.length > maxLength) return;
    if (/^0+$/.test(candidate)) {
      onChange('');
      return;
    }
    onChange(candidate);
  };

  const clear = () => {
    if (disabled) return;
    onChange('');
  };

  const showPresets = presets.length > 0 && typeof onPreset === 'function';

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        {showPresets ? (
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Quick amount presets">
            {presets.map((preset) => (
              <motion.button
                key={preset}
                type="button"
                disabled={disabled}
                whileTap={{ scale: 0.93 }}
                onClick={() => onPreset?.(preset)}
                className="rounded-full border border-line bg-surface px-3 py-1 text-xs font-semibold text-ink transition hover:border-brand/40 hover:bg-soft-blue hover:text-brand disabled:cursor-not-allowed disabled:opacity-40"
              >
                +{preset}
              </motion.button>
            ))}
          </div>
        ) : (
          <span />
        )}
        <motion.button
          type="button"
          disabled={disabled || !value}
          whileTap={{ scale: 0.93 }}
          onClick={clear}
          aria-label="Clear amount"
          className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-3 py-1 text-xs font-semibold text-muted transition hover:border-error/35 hover:text-error disabled:cursor-not-allowed disabled:opacity-40"
        >
          <RotateCcw className="h-3 w-3" /> Clear
        </motion.button>
      </div>

      <div className="grid grid-cols-3 gap-2 select-none" role="group" aria-label="Amount keypad">
        {KEYS.map((key) => (
          <motion.button
            key={key}
            type="button"
            disabled={disabled || (key === 'BACK' && !value)}
            whileTap={{ scale: 0.92 }}
            onClick={() => press(key)}
            aria-label={key === 'BACK' ? 'Backspace' : key === '00' ? 'Add two zeros' : `Digit ${key}`}
            className="flex h-12 items-center justify-center rounded-2xl border border-line bg-canvas text-lg font-bold text-ink transition hover:border-brand/35 hover:bg-surface-elevated active:bg-soft-blue disabled:cursor-not-allowed disabled:opacity-40"
          >
            {key === 'BACK' ? <Delete className="h-5 w-5 text-muted" /> : key}
          </motion.button>
        ))}
      </div>
      <p className="text-center text-[10px] font-medium text-muted">
        Whole FPC only · simulated currency, no cash value
      </p>
    </div>
  );
}
