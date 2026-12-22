'use client';

// One-shot, best-effort setup notice. Asks /api/health whether the Supabase
// schema is ready and, if the migration has not been applied, renders a clear
// actionable banner instead of letting every screen fail with generic errors.

import { useEffect, useState } from 'react';
import { SETUP_MIGRATION_FILE } from '@/lib/fpc';

type SetupState = { required: boolean; hint: string };

export function SetupNotice() {
  const [state, setState] = useState<SetupState | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const response = await fetch('/api/health', { cache: 'no-store' });
        if (!response.ok) return;
        const body: unknown = await response.json();
        if (cancelled || typeof body !== 'object' || body === null) return;
        const record = body as Record<string, unknown>;
        if (record.setup_required === true) {
          setState({
            required: true,
            hint: typeof record.setup_hint === 'string' ? record.setup_hint : '',
          });
        }
      } catch {
        // Health is best-effort; never block the page on it.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  if (!state?.required) return null;

  return (
    <div role="alert" className="border-b border-error/25 bg-red-50 px-4 py-3 text-sm text-error">
      <div className="mx-auto max-w-6xl">
        <p className="font-semibold">Database setup incomplete — accounts and payments cannot load yet.</p>
        <p className="mt-1 text-error/90">
          {state.hint ||
            `Apply ${SETUP_MIGRATION_FILE} in the Supabase SQL editor, then reload this page.`}
        </p>
      </div>
    </div>
  );
}
