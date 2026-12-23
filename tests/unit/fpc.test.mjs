import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FPC_SYMBOL,
  SIMULATION_NOTICE,
  SETUP_MIGRATION_FILES,
  STARTING_BALANCE,
  MIN_AMOUNT,
  MAX_AMOUNT,
  MAX_NOTE_LENGTH,
  PAYMENT_FINISH_GESTURES,
  parseFpcAmount,
  formatFpc,
  formatSignedFpc,
  normalizeFacePayId,
  isUuid,
  normalizeRequestToken,
  sanitizeText,
  sanitizeNote,
  isPaymentFinishGesture,
  parseRecognizedAmount,
  generateUuid,
} from '../../src/lib/fpc.ts';

test('fpc constants describe a simulated demo currency', () => {
  assert.equal(FPC_SYMBOL, 'FPC');
  assert.equal(SIMULATION_NOTICE, 'Simulated FPC — no cash value');
  assert.equal(STARTING_BALANCE, 1000);
  assert.equal(MIN_AMOUNT, 1);
  assert.equal(MAX_AMOUNT, 2147483647);
  assert.equal(MAX_NOTE_LENGTH, 120);
  assert.deepEqual([...PAYMENT_FINISH_GESTURES], ['thumbs_up', 'closed_fist', 'hold_still']);
  assert.deepEqual([...SETUP_MIGRATION_FILES], [
    'supabase/migrations/20261220_security_hardening_and_collections.sql',
    'supabase/migrations/20261221_mandatory_biometric_payments.sql',
    'supabase/migrations/20261222_privacy_gesture_onboarding_and_security.sql',
  ]);
});

test('parseFpcAmount accepts positive whole numbers as string or number', () => {
  assert.deepEqual(parseFpcAmount('1'), { ok: true, value: 1 });
  assert.deepEqual(parseFpcAmount(' 200 '), { ok: true, value: 200 });
  assert.deepEqual(parseFpcAmount('0200'), { ok: true, value: 200 });
  assert.deepEqual(parseFpcAmount(1000), { ok: true, value: 1000 });
  assert.deepEqual(parseFpcAmount(MAX_AMOUNT), { ok: true, value: MAX_AMOUNT });
});

test('parseFpcAmount rejects zero, negatives, decimals, signs, and junk', () => {
  for (const bad of [
    '',
    '   ',
    '0',
    0,
    '-1',
    -5,
    '+5',
    '1.5',
    1.5,
    '1e3',
    '0x10',
    '1,000',
    '12abc',
    'abc',
    null,
    undefined,
    true,
    {},
    [],
    NaN,
    Infinity,
    '2147483648',
    MAX_AMOUNT + 1,
  ]) {
    const result = parseFpcAmount(bad);
    assert.equal(result.ok, false, `expected rejection for ${JSON.stringify(bad)}`);
    assert.equal(result.code, 'INVALID_AMOUNT');
    assert.ok(result.message.length > 0);
  }
});

test('formatFpc adds thousands separators and FPC suffix', () => {
  assert.equal(formatFpc(0), '0 FPC');
  assert.equal(formatFpc(1000), '1,000 FPC');
  assert.equal(formatFpc(1250), '1,250 FPC');
  assert.equal(formatFpc(1234567), '1,234,567 FPC');
  assert.equal(formatFpc(-200), '-200 FPC');
  assert.equal(formatFpc(NaN), '0 FPC');
  assert.equal(formatFpc(Infinity), '0 FPC');
});

test('formatSignedFpc signs debits and credits', () => {
  assert.equal(formatSignedFpc(200, 'debit'), '-200 FPC');
  assert.equal(formatSignedFpc(1000, 'credit'), '+1,000 FPC');
  assert.equal(formatSignedFpc(-50, 'debit'), '-50 FPC');
  assert.equal(formatSignedFpc(50, 'anything-else'), '+50 FPC');
  assert.equal(formatSignedFpc(NaN, 'debit'), '-0 FPC');
});

test('normalizeFacePayId canonicalises FP-XXXXXXXX or rejects', () => {
  assert.equal(normalizeFacePayId('fp-ab12cd34'), 'FP-AB12CD34');
  assert.equal(normalizeFacePayId('  FP-00000000 '), 'FP-00000000');
  for (const bad of ['FP-1234567', 'FP-123456789', 'FP_12345678', 'AB-12345678', 'FP-1234-678', '', null, 42, 'FP-ABCDEFGH ']) {
    if (bad === 'FP-ABCDEFGH ') {
      assert.equal(normalizeFacePayId(bad), 'FP-ABCDEFGH');
      continue;
    }
    assert.equal(normalizeFacePayId(bad), null, `expected null for ${JSON.stringify(bad)}`);
  }
});

test('isUuid validates RFC 4122 version/variant UUIDs', () => {
  assert.equal(isUuid('123e4567-e89b-42d3-a456-426614174000'), true);
  assert.equal(isUuid(generateUuid()), true);
  for (const bad of [
    '123e4567-e89b-12d3-a456-426614174000'.replace('12d3', '02d3'),
    '123e4567-e89b-42d3-7456-426614174000',
    'not-a-uuid',
    '',
    null,
    123,
    '123e4567e89b42d3a456426614174000',
  ]) {
    assert.equal(isUuid(bad), false, `expected false for ${JSON.stringify(bad)}`);
  }
});

test('normalizeRequestToken accepts only 64 hex characters', () => {
  const token = 'a'.repeat(64);
  assert.equal(normalizeRequestToken(token), token);
  assert.equal(normalizeRequestToken(`  ${'ABCDEF0123'.repeat(6)}ABCD `), 'abcdef0123'.repeat(6) + 'abcd');
  for (const bad of ['a'.repeat(63), 'a'.repeat(65), 'g'.repeat(64), '', null, 123, 'a'.repeat(32)]) {
    assert.equal(normalizeRequestToken(bad), null);
  }
});

test('sanitizeText and sanitizeNote strip control characters and cap length', () => {
  assert.equal(sanitizeText('  Lunch\u0000\u001f  with \t team \n', 120), 'Lunch with team');
  assert.equal(sanitizeText('   ', 120), null);
  assert.equal(sanitizeText(null, 120), null);
  assert.equal(sanitizeText(123, 120), null);
  assert.equal(sanitizeText('abcdefghij', 5), 'abcde');
  assert.equal(sanitizeNote('x'.repeat(200)).length, MAX_NOTE_LENGTH);
  assert.equal(sanitizeText('abc\u007fdef', 120), 'abc def');
});

test('isPaymentFinishGesture accepts only supported gestures', () => {
  for (const value of PAYMENT_FINISH_GESTURES) assert.equal(isPaymentFinishGesture(value), true);
  for (const bad of ['THUMBS_UP', 'thumbsup', '', null, undefined, 1, 'hold']) {
    assert.equal(isPaymentFinishGesture(bad), false);
  }
});

test('parseRecognizedAmount extracts digits and validates them as FPC', () => {
  assert.equal(parseRecognizedAmount('200'), 200);
  assert.equal(parseRecognizedAmount('Amount: 1,250 FPC'), 1250);
  assert.equal(parseRecognizedAmount('  050 '), 50);
  for (const bad of ['', 'abc', '0', '1234567890123', null, undefined, 200]) {
    assert.equal(parseRecognizedAmount(bad), null);
  }
});

test('generateUuid returns unique v4 UUIDs', () => {
  const seen = new Set();
  for (let i = 0; i < 50; i += 1) {
    const id = generateUuid();
    assert.equal(isUuid(id), true);
    assert.equal(id[14], '4');
    assert.ok(['8', '9', 'a', 'b'].includes(id[19]));
    seen.add(id);
  }
  assert.equal(seen.size, 50);
});
