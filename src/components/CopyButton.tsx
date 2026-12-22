'use client';

import { useEffect, useRef, useState } from 'react';

/**
 * Copy text to the clipboard with visible feedback. Falls back to a manual
 * selection hint when the Clipboard API is unavailable (e.g. plain HTTP).
 */
export default function CopyButton({
  value,
  label = 'Copy',
  copiedLabel = 'Copied',
  className = '',
  ariaLabel,
}: {
  value: string;
  label?: string;
  copiedLabel?: string;
  className?: string;
  ariaLabel?: string;
}) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    },
    []
  );

  const flash = (next: 'copied' | 'failed') => {
    setState(next);
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setState('idle'), next === 'copied' ? 1800 : 3200);
  };

  const handleCopy = async () => {
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable');
      await navigator.clipboard.writeText(value);
      flash('copied');
    } catch {
      flash('failed');
    }
  };

  return (
    <button
      type="button"
      onClick={handleCopy}
      aria-label={ariaLabel ?? `${label} to clipboard`}
      className={
        className ||
        'inline-flex items-center justify-center rounded-lg border border-line bg-surface px-3 py-2 text-xs font-semibold text-muted transition hover:border-brand/35 hover:text-ink'
      }
    >
      {state === 'copied' ? copiedLabel : state === 'failed' ? 'Copy failed — select and copy manually' : label}
    </button>
  );
}
