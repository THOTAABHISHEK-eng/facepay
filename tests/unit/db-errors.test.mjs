import test from 'node:test';
import assert from 'node:assert/strict';
import { SCHEMA_NOT_READY_CODES, isSchemaNotReadyError } from '../../src/lib/db-errors.ts';
import { defaultMessageForError, errorHttpStatus } from '../../src/lib/errors.ts';

test('classifies PostgREST/PostgreSQL missing-schema error codes', () => {
  for (const code of SCHEMA_NOT_READY_CODES) {
    assert.equal(isSchemaNotReadyError({ code }), true, code);
  }
  assert.equal(isSchemaNotReadyError({ code: '42703', message: 'column does not exist' }), true);
  assert.equal(isSchemaNotReadyError({ code: 'PGRST205' }), true);
  assert.equal(isSchemaNotReadyError({ code: 'PGRST202' }), true);
});

test('classifies missing-schema messages even without a code', () => {
  const messages = [
    "Could not find the function public.get_payment_intent(p_intent_id) in the schema cache",
    "Could not find the table 'public.audit_events' in the schema cache",
    'column profiles.biometric_consent_at does not exist',
    'relation "audit_events" does not exist',
    'function public.confirm_payment_intent(uuid, text, uuid) does not exist',
    'Could not find a relationship between profiles and wallets in the schema cache',
  ];
  for (const message of messages) {
    assert.equal(isSchemaNotReadyError({ message }), true, message);
    assert.equal(isSchemaNotReadyError(new Error(message)), true, message);
  }
});

test('does not misclassify ordinary failures as schema-not-ready', () => {
  const ordinary = [
    null,
    undefined,
    false,
    '',
    {},
    { code: '42501', message: 'permission denied for table payment_intents' },
    { code: '23505', message: 'duplicate key value violates unique constraint' },
    { code: 'PGRST301', message: 'JWT expired' },
    { message: 'TypeError: fetch failed' },
    new Error('network down'),
  ];
  for (const error of ordinary) {
    assert.equal(isSchemaNotReadyError(error), false, JSON.stringify(error));
  }
});

test('SETUP_REQUIRED is a 503 with both migration filenames in its default message', () => {
  assert.equal(errorHttpStatus('SETUP_REQUIRED'), 503);
  const message = defaultMessageForError('SETUP_REQUIRED');
  assert.match(message, /20261220_security_hardening_and_collections\.sql/);
  assert.match(message, /20261221_mandatory_biometric_payments\.sql/);
  assert.match(message, /No payment was made/i);
});
