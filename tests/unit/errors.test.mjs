import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ERROR_CODES,
  isKnownErrorCode,
  errorHttpStatus,
  defaultMessageForError,
  normalizeErrorCode,
} from '../../src/lib/errors.ts';

test('error codes cover every stable server/API error', () => {
  assert.deepEqual(
    [...ERROR_CODES],
    [
      'AUTH_REQUIRED',
      'FORBIDDEN_ROLE',
      'NOT_FOUND',
      'INVALID_REQUEST',
      'INVALID_AMOUNT',
      'INSUFFICIENT_BALANCE',
      'CONSENT_REQUIRED',
      'BIOMETRIC_REQUIRED',
      'BIOMETRIC_FAILED',
      'BIOMETRIC_SEQUENCE',
      'BIOMETRIC_REPLAY',
      'BIOMETRIC_EXPIRED',
      'BIOMETRIC_LOCKED',
      'CHALLENGE_INVALID',
      'CHALLENGE_EXPIRED',
      'INTENT_EXPIRED',
      'INTENT_STALE',
      'INTENT_ALREADY_USED',
      'DUPLICATE_REQUEST',
      'REQUEST_EXPIRED',
      'REQUEST_CANCELLED',
      'RATE_LIMITED',
      'STATUS_UNKNOWN',
      'CAMERA_OPTIONAL_FAILURE',
      'SETUP_REQUIRED',
      'INTERNAL_ERROR',
    ]
  );
  assert.equal(new Set(ERROR_CODES).size, ERROR_CODES.length);
});

test('errorHttpStatus maps known codes to explicit HTTP statuses', () => {
  const expected = {
    AUTH_REQUIRED: 401,
    FORBIDDEN_ROLE: 403,
    NOT_FOUND: 404,
    INVALID_REQUEST: 400,
    INVALID_AMOUNT: 400,
    INSUFFICIENT_BALANCE: 422,
    CONSENT_REQUIRED: 409,
    BIOMETRIC_REQUIRED: 409,
    BIOMETRIC_FAILED: 422,
    BIOMETRIC_SEQUENCE: 409,
    BIOMETRIC_REPLAY: 409,
    BIOMETRIC_EXPIRED: 410,
    BIOMETRIC_LOCKED: 429,
    CHALLENGE_INVALID: 409,
    CHALLENGE_EXPIRED: 410,
    INTENT_EXPIRED: 410,
    INTENT_STALE: 409,
    INTENT_ALREADY_USED: 409,
    DUPLICATE_REQUEST: 409,
    REQUEST_EXPIRED: 410,
    REQUEST_CANCELLED: 409,
    RATE_LIMITED: 429,
    STATUS_UNKNOWN: 503,
    CAMERA_OPTIONAL_FAILURE: 422,
    SETUP_REQUIRED: 503,
    INTERNAL_ERROR: 500,
  };
  for (const code of ERROR_CODES) {
    assert.equal(errorHttpStatus(code), expected[code], code);
  }
});

test('unknown or missing error codes become 500 INTERNAL_ERROR', () => {
  for (const code of ['SOMETHING_ELSE', '', null, undefined, 'ok', 42]) {
    assert.equal(errorHttpStatus(code), 500);
    assert.equal(isKnownErrorCode(code), false);
    assert.equal(normalizeErrorCode(code), 'INTERNAL_ERROR');
  }
});

test('every error code has an honest default message', () => {
  for (const code of ERROR_CODES) {
    assert.equal(isKnownErrorCode(code), true);
    assert.equal(normalizeErrorCode(code), code);
    const message = defaultMessageForError(code);
    assert.equal(typeof message, 'string');
    assert.ok(message.length > 5, code);
    assert.doesNotMatch(message, /undefined|null/i, code);
  }
  assert.equal(defaultMessageForError('UNKNOWN'), defaultMessageForError('INTERNAL_ERROR'));
  assert.match(defaultMessageForError('INSUFFICIENT_BALANCE'), /simulated FPC/i);
});
