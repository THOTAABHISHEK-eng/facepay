import { createClient } from '@supabase/supabase-js';
import { jsonOk } from '@/lib/api';
import { SETUP_MIGRATION_FILES, SIMULATION_NOTICE } from '@/lib/fpc';
import {
  buildSetupHint,
  findMissingMigrations,
  type SetupMigration,
  type SetupProbe,
} from '@/lib/setup-status';

export const dynamic = 'force-dynamic';

type DatabaseStatus = {
  ready: boolean | null;
  setupRequired: boolean;
  missingMigrations: SetupMigration[];
};

const CACHE_MS = 15_000;
let cachedStatus: { value: DatabaseStatus; at: number } | null = null;

const HARDENING_MIGRATION = SETUP_MIGRATION_FILES[0];
const BIOMETRIC_MIGRATION = SETUP_MIGRATION_FILES[1];
const PRIVACY_GESTURE_MIGRATION = SETUP_MIGRATION_FILES[2];

/**
 * Read-only readiness probe for the public health endpoint. Checks that the
 * tables/columns from BOTH required migrations are visible to PostgREST. A
 * missing schema object means that migration has not been applied yet;
 * permission errors (e.g. anon has no grant on a table that exists) count as
 * "present" because the object exists. Network failures report "unknown"
 * (null) so the app never claims the database is unmigrated when it simply
 * cannot tell.
 */
async function probeDatabase(): Promise<DatabaseStatus> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return { ready: null, setupRequired: false, missingMigrations: [] };

  try {
    const supabase = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const probes: Array<{ migration: SetupMigration; run: () => PromiseLike<{ error: unknown }> }> = [
      // 20261220_security_hardening_and_collections.sql
      {
        migration: HARDENING_MIGRATION,
        run: () => supabase.from('payment_intents').select('id').limit(0),
      },
      {
        migration: HARDENING_MIGRATION,
        run: () => supabase.from('merchant_collection_requests').select('id').limit(0),
      },
      {
        migration: HARDENING_MIGRATION,
        run: () => supabase.from('audit_events').select('id').limit(0),
      },
      {
        migration: HARDENING_MIGRATION,
        run: () => supabase.from('profiles').select('biometric_consent_at').limit(0),
      },
      // 20261221_mandatory_biometric_payments.sql
      {
        migration: BIOMETRIC_MIGRATION,
        run: () => supabase.from('profiles').select('palm_enrolled').limit(0),
      },
      {
        migration: BIOMETRIC_MIGRATION,
        run: () => supabase.from('profiles').select('palm_model_version').limit(0),
      },
      {
        migration: BIOMETRIC_MIGRATION,
        run: () => supabase.from('palm_enrollments').select('id').limit(0),
      },
      {
        migration: BIOMETRIC_MIGRATION,
        run: () => supabase.from('payment_biometric_verifications').select('id').limit(0),
      },
      // 20261222_privacy_gesture_onboarding_and_security.sql
      {
        migration: PRIVACY_GESTURE_MIGRATION,
        run: () => supabase.from('profiles').select('gesture_enrolled').limit(0),
      },
      {
        migration: PRIVACY_GESTURE_MIGRATION,
        run: () => supabase.from('biometric_challenges').select('id').limit(0),
      },
      {
        migration: PRIVACY_GESTURE_MIGRATION,
        run: () => supabase.from('biometric_attempt_state').select('user_id').limit(0),
      },
    ];
    const results = await Promise.all(probes.map((probe) => probe.run()));
    const probesWithMigration: SetupProbe[] = results.map((result, index) => ({
      migration: probes[index].migration,
      error: result.error,
    }));
    const missingMigrations = findMissingMigrations(probesWithMigration);
    return {
      ready: missingMigrations.length === 0,
      setupRequired: missingMigrations.length > 0,
      missingMigrations,
    };
  } catch {
    return { ready: null, setupRequired: false, missingMigrations: [] };
  }
}

async function getDatabaseStatus(): Promise<DatabaseStatus> {
  const now = Date.now();
  if (cachedStatus && now - cachedStatus.at < CACHE_MS) return cachedStatus.value;
  const value = await probeDatabase();
  cachedStatus = { value, at: now };
  return value;
}

export async function GET() {
  const database = await getDatabaseStatus();
  return jsonOk({
    service: 'facepay',
    mode: 'simulation',
    simulation_notice: SIMULATION_NOTICE,
    database_ready: database.ready,
    setup_required: database.setupRequired,
    missing_migrations: database.missingMigrations,
    ...(database.setupRequired
      ? { setup_hint: buildSetupHint(database.missingMigrations) }
      : {}),
    time: new Date().toISOString(),
  });
}
