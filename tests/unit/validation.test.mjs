import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isPlainObject,
  isValidEmbedding,
  isValidHandLandmarks,
  parseMatchFacePayload,
  parseEnrollPayload,
  parseVerifyPayload,
  parseHandLandmarksPayload,
  parseEnrollPalmPayload,
  parseConsentPayload,
  parseCreateIntentPayload,
  parseConfirmIntentPayload,
  parseLimitQuery,
  parseRecipientLookupQuery,
  parseCreateRequestPayload,
  parseLookupTokenPayload,
  parseUpdateProfilePayload,
  sanitizeNextPath,
  resolvePostLoginPath,
} from '../../src/lib/validation.ts';

const embedding = (n = 0) => Array.from({ length: 128 }, (_, i) => (i === 0 ? n : i / 1000));
const token = '0f'.repeat(32);
const idem = '123e4567-e89b-42d3-a456-426614174000';
const challenge = 'ab'.repeat(16);

function facepayId(seed = 'ab12cd34') {
  return `FP-${seed.toUpperCase()}`;
}

test('isPlainObject and embedding validation', () => {
  assert.equal(isPlainObject({}), true);
  assert.equal(isPlainObject([]), false);
  assert.equal(isPlainObject(null), false);
  assert.equal(isValidEmbedding(embedding()), true);
  assert.equal(isValidEmbedding(embedding(100)), true);
  assert.equal(isValidEmbedding(embedding(101)), false);
  assert.equal(isValidEmbedding(embedding().slice(0, 127)), false);
  assert.equal(isValidEmbedding([...embedding().slice(0, 127), NaN]), false);
  assert.equal(isValidEmbedding([...embedding().slice(0, 127), '1']), false);
  assert.equal(isValidEmbedding('embedding'), false);
});

test('face payload parsers accept only their allowlisted fields', () => {
  const match = parseMatchFacePayload({ embedding: embedding(5) });
  assert.equal(match.ok, true);
  assert.equal(match.value.embedding.length, 128);
  assert.equal(match.value.embedding[0], 5);
  assert.equal(parseMatchFacePayload({ embedding: embedding(), facepay_id: facepayId() }).ok, false);
  assert.equal(parseMatchFacePayload({ embedding: embedding(), authorize: true }).ok, false);
  assert.equal(parseMatchFacePayload([]).ok, false);
  assert.equal(parseMatchFacePayload(null).ok, false);
  assert.equal(parseVerifyPayload({ embedding: embedding() }).ok, true);

  assert.deepEqual(parseEnrollPayload({ embedding: embedding() }), {
    ok: true,
    value: { embedding: embedding(), model_version: 1, sample_count: 3 },
  });
  assert.deepEqual(parseEnrollPayload({ embedding: embedding(), model_version: 2, sample_count: 5 }).value.model_version, 2);
  assert.equal(parseEnrollPayload({ embedding: embedding(), model_version: 0 }).ok, false);
  assert.equal(parseEnrollPayload({ embedding: embedding(), model_version: 11 }).ok, false);
  assert.equal(parseEnrollPayload({ embedding: embedding(), model_version: 1.5 }).ok, false);
  assert.equal(parseEnrollPayload({ embedding: embedding(), sample_count: 0 }).ok, false);
  assert.equal(parseEnrollPayload({ embedding: embedding(), sample_count: 11 }).ok, false);
  assert.equal(parseEnrollPayload({ embedding: embedding(), threshold: 0.1 }).ok, false);

  assert.deepEqual(parseConsentPayload({}), { ok: true, value: { version: 'v1' } });
  assert.deepEqual(parseConsentPayload({ version: 'v2.1' }), { ok: true, value: { version: 'v2.1' } });
  assert.equal(parseConsentPayload({ version: 'v1; drop table' }).ok, false);
  assert.equal(parseConsentPayload({ version: 'v1', extra: 1 }).ok, false);
});

test('hand landmark parsers accept 21 finite points and reject flags or bad values', () => {
  const landmarks = Array.from({ length: 42 }, (_, i) => (i % 2 === 0 ? 0.25 : -0.5));
  assert.equal(isValidHandLandmarks(landmarks), true);
  assert.equal(isValidHandLandmarks(landmarks.slice(0, 41)), false);
  assert.equal(isValidHandLandmarks([...landmarks.slice(0, 41), NaN]), false);
  assert.equal(isValidHandLandmarks([...landmarks.slice(0, 41), Infinity]), false);
  assert.equal(isValidHandLandmarks([...landmarks.slice(0, 41), 2.01]), false);
  assert.equal(isValidHandLandmarks([...landmarks.slice(0, 41), '1']), false);
  assert.equal(isValidHandLandmarks('landmarks'), false);

  assert.deepEqual(parseHandLandmarksPayload({ landmarks }), { ok: true, value: { landmarks, challenge: null } });
  assert.equal(parseHandLandmarksPayload({ landmarks, verified: true }).ok, false);
  assert.equal(parseHandLandmarksPayload({ landmarks, gesture: 'thumbs_up' }).ok, false);
  assert.equal(parseHandLandmarksPayload({ landmarks: landmarks.slice(0, 40) }).ok, false);
  assert.equal(parseHandLandmarksPayload({}).ok, false);
  assert.equal(parseHandLandmarksPayload([]).ok, false);

  assert.deepEqual(parseEnrollPalmPayload({ landmarks }), {
    ok: true,
    value: { landmarks, model_version: 1, sample_count: 1 },
  });
  assert.equal(parseEnrollPalmPayload({ landmarks, model_version: 2, sample_count: 5 }).value.model_version, 2);
  assert.equal(parseEnrollPalmPayload({ landmarks, model_version: 0 }).ok, false);
  assert.equal(parseEnrollPalmPayload({ landmarks, model_version: 11 }).ok, false);
  assert.equal(parseEnrollPalmPayload({ landmarks, model_version: 1.5 }).ok, false);
  assert.equal(parseEnrollPalmPayload({ landmarks, sample_count: 0 }).ok, false);
  assert.equal(parseEnrollPalmPayload({ landmarks, sample_count: 11 }).ok, false);
  assert.equal(parseEnrollPalmPayload({ landmarks, threshold: 0.1 }).ok, false);
  assert.equal(parseEnrollPalmPayload({ landmarks, open_palm: true }).ok, false);
});

test('create payment intent payload: recipient + amount', () => {
  const ok = parseCreateIntentPayload({ recipient_facepay_id: 'fp-ab12cd34', amount: 200, note: '  Lunch  ' });
  assert.equal(ok.ok, true);
  assert.deepEqual(ok.value, {
    recipient_facepay_id: facepayId(),
    amount: 200,
    note: 'Lunch',
    request_token: null,
  });

  const noNote = parseCreateIntentPayload({ recipient_facepay_id: facepayId(), amount: '50' });
  assert.equal(noNote.ok, true);
  assert.equal(noNote.value.amount, 50);
  assert.equal(noNote.value.note, null);

  const badRecipient = parseCreateIntentPayload({ recipient_facepay_id: 'nope', amount: 10 });
  assert.equal(badRecipient.ok, false);
  assert.equal(badRecipient.code, 'INVALID_REQUEST');

  const badAmount = parseCreateIntentPayload({ recipient_facepay_id: facepayId(), amount: '1.5' });
  assert.equal(badAmount.ok, false);
  assert.equal(badAmount.code, 'INVALID_AMOUNT');

  const extra = parseCreateIntentPayload({ recipient_facepay_id: facepayId(), amount: 10, face_verified: true });
  assert.equal(extra.ok, false);
  assert.match(extra.message, /Unexpected field: face_verified/);
});

test('create payment intent payload: request token sets amount and cannot be overridden', () => {
  const ok = parseCreateIntentPayload({ request_token: token });
  assert.equal(ok.ok, true);
  assert.deepEqual(ok.value, { recipient_facepay_id: null, amount: null, note: null, request_token: token });

  const withNote = parseCreateIntentPayload({ request_token: token.toUpperCase(), note: 'Order 12' });
  assert.equal(withNote.ok, true);
  assert.equal(withNote.value.request_token, token);
  assert.equal(withNote.value.note, 'Order 12');

  const overrideAmount = parseCreateIntentPayload({ request_token: token, amount: 1 });
  assert.equal(overrideAmount.ok, false);
  assert.equal(overrideAmount.code, 'INVALID_REQUEST');

  const overrideRecipient = parseCreateIntentPayload({ request_token: token, recipient_facepay_id: facepayId() });
  assert.equal(overrideRecipient.ok, false);
  assert.equal(overrideRecipient.code, 'INVALID_REQUEST');

  const tampered = parseCreateIntentPayload({ request_token: token, amount: 1, recipient_facepay_id: facepayId() });
  assert.equal(tampered.ok, false);
  assert.equal(tampered.code, 'INVALID_REQUEST');

  const badToken = parseCreateIntentPayload({ request_token: 'f'.repeat(63) });
  assert.equal(badToken.ok, false);
  assert.equal(badToken.code, 'NOT_FOUND');

  const extra = parseCreateIntentPayload({ request_token: token, challenge: challenge });
  assert.equal(extra.ok, false);
});

test('confirm payment intent accepts only challenge + idempotency key', () => {
  assert.deepEqual(parseConfirmIntentPayload({ challenge, idempotency_key: idem }), {
    ok: true,
    value: { challenge, idempotency_key: idem },
  });

  // Client-supplied biometric or gesture flags must never be forwarded.
  for (const extraKey of ['face_verified', 'biometric', 'gesture', 'amount', 'recipient_facepay_id', 'liveness']) {
    const result = parseConfirmIntentPayload({ challenge, idempotency_key: idem, [extraKey]: true });
    assert.equal(result.ok, false, extraKey);
    assert.equal(result.code, 'INVALID_REQUEST');
    assert.match(result.message, new RegExp(extraKey));
  }

  assert.equal(parseConfirmIntentPayload({ challenge: 'short', idempotency_key: idem }).ok, false);
  assert.equal(parseConfirmIntentPayload({ challenge: challenge.replace(/^ab/, 'zz'), idempotency_key: idem }).ok, false);
  assert.equal(parseConfirmIntentPayload({ challenge, idempotency_key: 'not-a-uuid' }).ok, false);
  assert.equal(parseConfirmIntentPayload({ challenge: challenge.toUpperCase(), idempotency_key: idem }).ok, false);
  assert.equal(parseConfirmIntentPayload(null).ok, false);
  assert.equal(parseConfirmIntentPayload([]).ok, false);
});

test('query helpers: limit, recipient lookup, request token lookup', () => {
  assert.deepEqual(parseLimitQuery(null), { ok: true, value: 20 });
  assert.deepEqual(parseLimitQuery(undefined, 10), { ok: true, value: 10 });
  assert.deepEqual(parseLimitQuery(''), { ok: true, value: 20 });
  assert.deepEqual(parseLimitQuery('1'), { ok: true, value: 1 });
  assert.deepEqual(parseLimitQuery('50'), { ok: true, value: 50 });
  for (const bad of ['0', '51', '-1', '1.5', 'abc', '20abc']) {
    assert.equal(parseLimitQuery(bad).ok, false, bad);
  }

  assert.deepEqual(parseRecipientLookupQuery('fp-ab12cd34'), { ok: true, value: facepayId() });
  assert.equal(parseRecipientLookupQuery('bad').ok, false);
  assert.equal(parseRecipientLookupQuery(null).ok, false);

  assert.deepEqual(parseLookupTokenPayload({ token: token.toUpperCase() }), { ok: true, value: { token } });
  assert.equal(parseLookupTokenPayload({ token: 'x' }).code, 'NOT_FOUND');
  assert.equal(parseLookupTokenPayload({ token, extra: 1 }).ok, false);
});

test('merchant collection request payload validation', () => {
  assert.deepEqual(parseCreateRequestPayload({ amount: 300 }), {
    ok: true,
    value: { amount: 300, note: null, expires_minutes: 15 },
  });
  const ok = parseCreateRequestPayload({ amount: '300', note: ' Table 4 ', expires_minutes: 1 });
  assert.deepEqual(ok.value, { amount: 300, note: 'Table 4', expires_minutes: 1 });
  assert.equal(parseCreateRequestPayload({ amount: 300, expires_minutes: 60 }).ok, true);
  assert.equal(parseCreateRequestPayload({ amount: 300, expires_minutes: 0 }).ok, false);
  assert.equal(parseCreateRequestPayload({ amount: 300, expires_minutes: 61 }).ok, false);
  assert.equal(parseCreateRequestPayload({ amount: 300, expires_minutes: 15.5 }).ok, false);
  assert.equal(parseCreateRequestPayload({ amount: 0 }).code, 'INVALID_AMOUNT');
  assert.equal(parseCreateRequestPayload({ amount: 300, token: token }).ok, false);
  assert.equal(parseCreateRequestPayload({ amount: 300, note: 5 }).ok, false);
});

test('profile updates are role-allowlisted; admin profiles are read-only', () => {
  const customer = parseUpdateProfilePayload(
    { full_name: '  Asha Rao ', phone: '  +91 99999 00000 ', payment_finish_gesture: 'closed_fist' },
    'customer'
  );
  assert.deepEqual(customer, {
    ok: true,
    value: {
      full_name: 'Asha Rao',
      phone: '+91 99999 00000',
      payment_finish_gesture: 'closed_fist',
    },
  });
  assert.deepEqual(parseUpdateProfilePayload({ phone: null }, 'customer'), { ok: true, value: { phone: null } });

  // Privilege / role / biometric columns are never accepted from self-service.
  for (const field of ['role', 'facepay_id', 'merchant_id', 'face_enrolled', 'biometric_consent_at', 'email', 'wallet_balance']) {
    const result = parseUpdateProfilePayload({ [field]: 'x' }, 'customer');
    assert.equal(result.ok, false, field);
  }
  assert.equal(parseUpdateProfilePayload({}, 'customer').ok, false);
  assert.equal(parseUpdateProfilePayload({ full_name: '   ' }, 'customer').ok, false);
  assert.equal(parseUpdateProfilePayload({ payment_finish_gesture: 'wave' }, 'customer').ok, false);
  assert.equal(parseUpdateProfilePayload({ full_name: 'A', phone: 42 }, 'customer').ok, false);

  const merchant = parseUpdateProfilePayload(
    { full_name: 'Kiran', phone: null, business_name: ' Cafe ', business_category: ' Food ' },
    'merchant'
  );
  assert.deepEqual(merchant, {
    ok: true,
    value: { full_name: 'Kiran', phone: null, business_name: 'Cafe', business_category: 'Food' },
  });
  // Customer-only preference field is not accepted for merchants.
  assert.equal(parseUpdateProfilePayload({ payment_finish_gesture: 'thumbs_up' }, 'merchant').ok, false);
  assert.equal(parseUpdateProfilePayload({ business_name: '  ' }, 'merchant').ok, false);
  assert.equal(parseUpdateProfilePayload({ business_category: '' }, 'merchant').ok, false);
  assert.equal(parseUpdateProfilePayload({ business_name: 'Cafe' }, 'merchant').value.business_category, undefined);

  const admin = parseUpdateProfilePayload({ full_name: 'Root' }, 'admin');
  assert.equal(admin.ok, false);
  assert.equal(admin.code, 'FORBIDDEN_ROLE');

  for (const role of ['guest', '', null, undefined, 'ADMIN']) {
    const result = parseUpdateProfilePayload({ full_name: 'X' }, role);
    assert.equal(result.ok, false, String(role));
    assert.equal(result.code, 'FORBIDDEN_ROLE', String(role));
  }
});

test('sanitizeNextPath allows only same-origin absolute paths', () => {
  assert.equal(sanitizeNextPath('/customer/dashboard'), '/customer/dashboard');
  assert.equal(sanitizeNextPath('/pay/request/' + token), '/pay/request/' + token);
  assert.equal(sanitizeNextPath('/customer/dashboard?tab=activity#x'), '/customer/dashboard?tab=activity#x');
  assert.equal(sanitizeNextPath('  /login  '), '/login');
  assert.equal(sanitizeNextPath('/customer/../merchant/dashboard'), '/merchant/dashboard');

  for (const bad of [
    'https://evil.example/customer/dashboard',
    '//evil.example/x',
    '/\\evil.example',
    '\\\\evil.example',
    'javascript:alert(1)',
    'customer/dashboard',
    '',
    '   ',
    '/bad\npath',
    '/bad\u0000path',
    null,
    undefined,
    42,
    '/' + 'a'.repeat(600),
  ]) {
    assert.equal(sanitizeNextPath(bad), null, JSON.stringify(bad));
  }
  // Backslash-normalised protocol-relative URLs must not slip through.
  assert.equal(sanitizeNextPath('/..//evil.example'), null);
});

test('resolvePostLoginPath keeps users inside their role area', () => {
  assert.equal(resolvePostLoginPath('customer', null), '/customer/dashboard');
  assert.equal(resolvePostLoginPath('customer', '/customer/dashboard?tab=pay'), '/customer/dashboard?tab=pay');
  assert.equal(resolvePostLoginPath('customer', '/pay/request/' + token), '/pay/request/' + token);
  assert.equal(resolvePostLoginPath('customer', '/pay?to=FP-ABCDEFGH'), '/pay?to=FP-ABCDEFGH');
  assert.equal(resolvePostLoginPath('merchant', '/pay?to=FP-ABCDEFGH'), '/merchant/dashboard');
  assert.equal(resolvePostLoginPath('customer', '/admin/dashboard'), '/customer/dashboard');
  assert.equal(resolvePostLoginPath('customer', '/merchant/dashboard'), '/customer/dashboard');
  assert.equal(resolvePostLoginPath('customer', 'https://evil.example'), '/customer/dashboard');

  assert.equal(resolvePostLoginPath('merchant', null), '/merchant/dashboard');
  assert.equal(resolvePostLoginPath('merchant', '/merchant/dashboard'), '/merchant/dashboard');
  assert.equal(resolvePostLoginPath('merchant', '/pay/request/' + token), '/pay/request/' + token);
  assert.equal(resolvePostLoginPath('merchant', '/customer/dashboard'), '/merchant/dashboard');
  assert.equal(resolvePostLoginPath('merchant', '/admin/overview'), '/merchant/dashboard');

  assert.equal(resolvePostLoginPath('admin', null), '/admin/dashboard');
  assert.equal(resolvePostLoginPath('admin', '/admin/dashboard'), '/admin/dashboard');
  assert.equal(resolvePostLoginPath('admin', '/customer/dashboard'), '/admin/dashboard');
  assert.equal(resolvePostLoginPath('admin', '/adminx'), '/admin/dashboard');

  assert.equal(resolvePostLoginPath('unknown', '/customer/dashboard'), '/login');
  assert.equal(resolvePostLoginPath('unknown', null), '/login');
});
