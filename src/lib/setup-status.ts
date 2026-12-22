// Pure helpers for reporting which Supabase migrations are missing.
//
// /api/health probes schema objects introduced by each migration. A missing
// table/column/RPC is classified by db-errors.ts and mapped back to the
// migration that adds it, so the setup banner names the exact file(s) still
// required (for example only 20261221 when 20261220 is already applied).

import { isSchemaNotReadyError } from './db-errors.ts';
import { SETUP_MIGRATION_FILES } from './fpc.ts';

export type SetupMigration = (typeof SETUP_MIGRATION_FILES)[number];

export type SetupProbe = {
  migration: SetupMigration;
  error: unknown;
};

/** Missing migrations in canonical application order, without duplicates. */
export function findMissingMigrations(probes: readonly SetupProbe[]): SetupMigration[] {
  const missing = new Set<SetupMigration>();
  for (const probe of probes) {
    if (isSchemaNotReadyError(probe.error)) missing.add(probe.migration);
  }
  return SETUP_MIGRATION_FILES.filter((migration) => missing.has(migration));
}

/** Human-readable setup hint naming only the migrations that are missing. */
export function buildSetupHint(missing: readonly SetupMigration[]): string {
  if (missing.length === 0) return '';
  const list = missing.join(' and ');
  return `FacePay's Supabase database is missing required migration${
    missing.length === 1 ? '' : 's'
  } (${list}). Apply ${missing.length === 1 ? 'it' : 'them'} in the Supabase SQL editor, then reload. Accounts and payments cannot load until then.`;
}
