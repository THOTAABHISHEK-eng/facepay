import test from 'node:test';
import assert from 'node:assert/strict';
import { SETUP_MIGRATION_FILES } from '../../src/lib/fpc.ts';
import { buildSetupHint, findMissingMigrations } from '../../src/lib/setup-status.ts';

const [HARDENING, BIOMETRIC] = SETUP_MIGRATION_FILES;
const ok = { code: '42501', message: 'permission denied for table x' };
const missingTable = { code: 'PGRST205', message: "Could not find the table 'public.palm_enrollments' in the schema cache" };
const missingColumn = { code: '42703', message: 'column profiles.palm_enrolled does not exist' };

test('findMissingMigrations returns only migrations with schema-missing probes, in order', () => {
  assert.deepEqual(
    findMissingMigrations([
      { migration: HARDENING, error: null },
      { migration: BIOMETRIC, error: null },
    ]),
    []
  );
  assert.deepEqual(
    findMissingMigrations([
      { migration: HARDENING, error: ok },
      { migration: BIOMETRIC, error: missingColumn },
      { migration: BIOMETRIC, error: missingTable },
      { migration: BIOMETRIC, error: ok },
    ]),
    [BIOMETRIC]
  );
  assert.deepEqual(
    findMissingMigrations([
      { migration: BIOMETRIC, error: missingTable },
      { migration: HARDENING, error: missingTable },
    ]),
    [HARDENING, BIOMETRIC]
  );
  // Permission-denied on an existing object is not a missing migration.
  assert.deepEqual(findMissingMigrations([{ migration: BIOMETRIC, error: ok }]), []);
});

test('buildSetupHint names only the missing migration(s)', () => {
  assert.equal(buildSetupHint([]), '');
  const one = buildSetupHint([BIOMETRIC]);
  assert.match(one, /20261221_mandatory_biometric_payments\.sql/);
  assert.doesNotMatch(one, /20261220_security_hardening/);
  assert.match(one, /Apply it in the Supabase SQL editor/);
  const two = buildSetupHint([HARDENING, BIOMETRIC]);
  assert.match(two, /20261220_security_hardening_and_collections\.sql/);
  assert.match(two, /20261221_mandatory_biometric_payments\.sql/);
  assert.match(two, /Apply them in the Supabase SQL editor/);
});
