import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isIntentOpen,
  isIntentTerminal,
  isRequestOpen,
  isRequestPayable,
  secondsUntil,
  normalizeTransactionStatus,
  isTransactionCompleted,
  canConfirmIntent,
  errorRequiresStatusCheck,
  errorEndsReview,
  intentStatusLabel,
  requestStatusLabel,
  transactionStatusLabel,
  statusTone,
  merchantRequestPath,
  gestureLabel,
} from '../../src/lib/payments.ts';

const NOW = Date.parse('2026-12-20T12:00:00.000Z');
const FUTURE = '2026-12-20T12:05:00.000Z';
const PAST = '2026-12-20T11:55:00.000Z';

test('intent open and terminal states match the server state machine', () => {
  assert.equal(isIntentOpen('created'), true);
  assert.equal(isIntentOpen('awaiting_confirmation'), true);
  for (const status of ['processing', 'completed', 'failed', 'cancelled', 'expired', 'unknown', null, undefined]) {
    assert.equal(isIntentOpen(status), false, String(status));
  }
  for (const status of ['completed', 'failed', 'cancelled', 'expired', 'unknown']) {
    assert.equal(isIntentTerminal(status), true, status);
  }
  for (const status of ['created', 'awaiting_confirmation', 'processing', null]) {
    assert.equal(isIntentTerminal(status), false, String(status));
  }
});

test('request payable requires open status and a future expiry', () => {
  assert.equal(isRequestOpen('created'), true);
  assert.equal(isRequestOpen('awaiting_confirmation'), true);
  assert.equal(isRequestOpen('completed'), false);
  assert.equal(isRequestPayable('awaiting_confirmation', FUTURE, NOW), true);
  assert.equal(isRequestPayable('created', FUTURE, NOW), true);
  assert.equal(isRequestPayable('awaiting_confirmation', PAST, NOW), false);
  assert.equal(isRequestPayable('awaiting_confirmation', '2026-12-20T12:00:00.000Z', NOW), false);
  assert.equal(isRequestPayable('completed', FUTURE, NOW), false);
  assert.equal(isRequestPayable('cancelled', FUTURE, NOW), false);
  assert.equal(isRequestPayable('expired', FUTURE, NOW), false);
  assert.equal(isRequestPayable('awaiting_confirmation', null, NOW), false);
  assert.equal(isRequestPayable('awaiting_confirmation', 'not-a-date', NOW), false);
});

test('secondsUntil returns rounded-up remaining seconds or zero', () => {
  assert.equal(secondsUntil('2026-12-20T12:00:05.000Z', NOW), 5);
  assert.equal(secondsUntil('2026-12-20T12:00:05.001Z', NOW), 6);
  assert.equal(secondsUntil(PAST, NOW), 0);
  assert.equal(secondsUntil('2026-12-20T12:00:00.000Z', NOW), 0);
  assert.equal(secondsUntil(null, NOW), 0);
  assert.equal(secondsUntil('garbage', NOW), 0);
});

test('transaction statuses normalise legacy success to completed', () => {
  assert.equal(normalizeTransactionStatus('completed'), 'completed');
  assert.equal(normalizeTransactionStatus('success'), 'completed');
  for (const value of ['pending', 'processing', 'failed', 'cancelled', 'expired']) {
    assert.equal(normalizeTransactionStatus(value), value);
  }
  for (const bad of ['weird', '', null, undefined, 1]) {
    assert.equal(normalizeTransactionStatus(bad), 'unknown');
  }
  assert.equal(isTransactionCompleted('completed'), true);
  assert.equal(isTransactionCompleted('success'), true);
  assert.equal(isTransactionCompleted('pending'), false);
});

test('canConfirmIntent mirrors server gates before a confirm attempt', () => {
  assert.deepEqual(canConfirmIntent({ status: 'awaiting_confirmation', expiresAt: FUTURE }, NOW), { allowed: true });
  assert.deepEqual(canConfirmIntent({ status: 'created', expiresAt: FUTURE }, NOW), { allowed: true });

  assert.equal(canConfirmIntent({ status: 'completed', expiresAt: FUTURE }, NOW).code, 'INTENT_ALREADY_USED');
  assert.equal(canConfirmIntent({ status: 'expired', expiresAt: FUTURE }, NOW).code, 'INTENT_EXPIRED');
  assert.equal(canConfirmIntent({ status: 'failed', expiresAt: FUTURE }, NOW).code, 'INTENT_STALE');
  assert.equal(canConfirmIntent({ status: 'unknown', expiresAt: FUTURE }, NOW).code, 'INTENT_STALE');
  assert.equal(canConfirmIntent({ status: 'cancelled', expiresAt: FUTURE }, NOW).code, 'INTENT_STALE');
  assert.equal(canConfirmIntent({ status: 'processing', expiresAt: FUTURE }, NOW).code, 'INTENT_STALE');
  assert.equal(canConfirmIntent({ status: 'awaiting_confirmation', expiresAt: PAST }, NOW).code, 'INTENT_EXPIRED');
  assert.equal(canConfirmIntent({ status: 'awaiting_confirmation', expiresAt: null }, NOW).code, 'INTENT_EXPIRED');
  assert.equal(canConfirmIntent({ status: 'awaiting_confirmation', expiresAt: 'nope' }, NOW).code, 'INTENT_EXPIRED');
});

test('status-check and dead-review error classifiers', () => {
  for (const code of ['STATUS_UNKNOWN', 'INTERNAL_ERROR', 'NETWORK_ERROR']) {
    assert.equal(errorRequiresStatusCheck(code), true, code);
  }
  for (const code of ['INSUFFICIENT_BALANCE', 'INTENT_EXPIRED', '', null, undefined]) {
    assert.equal(errorRequiresStatusCheck(code), false, String(code));
  }
  for (const code of [
    'INTENT_EXPIRED',
    'INTENT_STALE',
    'INTENT_ALREADY_USED',
    'REQUEST_EXPIRED',
    'REQUEST_CANCELLED',
    'INSUFFICIENT_BALANCE',
    'DUPLICATE_REQUEST',
  ]) {
    assert.equal(errorEndsReview(code), true, code);
  }
  for (const code of ['RATE_LIMITED', 'INVALID_REQUEST', 'STATUS_UNKNOWN', 'INTERNAL_ERROR', '', null]) {
    assert.equal(errorEndsReview(code), false, String(code));
  }
});

test('labels and tones stay human readable', () => {
  assert.equal(intentStatusLabel('awaiting_confirmation'), 'Awaiting your confirmation');
  assert.equal(intentStatusLabel('completed'), 'Completed');
  assert.equal(intentStatusLabel('failed'), 'Did not complete');
  assert.equal(intentStatusLabel('anything'), 'Status unknown');

  assert.equal(requestStatusLabel('awaiting_confirmation'), 'Open — awaiting payment');
  assert.equal(requestStatusLabel('completed'), 'Paid');
  assert.equal(requestStatusLabel('cancelled'), 'Cancelled');
  assert.equal(requestStatusLabel('nope'), 'Status unknown');

  assert.equal(transactionStatusLabel('success'), 'Completed');
  assert.equal(transactionStatusLabel('completed'), 'Completed');
  assert.equal(transactionStatusLabel('failed'), 'Failed');
  assert.equal(transactionStatusLabel('nope'), 'Status unknown');

  assert.equal(statusTone('completed'), 'success');
  assert.equal(statusTone('success'), 'success');
  assert.equal(statusTone('awaiting_confirmation'), 'info');
  assert.equal(statusTone('processing'), 'info');
  assert.equal(statusTone('failed'), 'danger');
  assert.equal(statusTone('cancelled'), 'danger');
  assert.equal(statusTone('expired'), 'warning');
  assert.equal(statusTone('something'), 'neutral');
});

test('route helper encodes the opaque token and gesture labels are stable', () => {
  const token = 'ab'.repeat(32);
  assert.equal(merchantRequestPath(token), `/pay/request/${token}`);
  assert.equal(merchantRequestPath('a/b?c'), `/pay/request/a%2Fb%3Fc`);
  assert.equal(gestureLabel('thumbs_up'), 'Thumbs-up');
  assert.equal(gestureLabel('closed_fist'), 'Closed fist');
  assert.equal(gestureLabel('hold_still'), 'Hold hand still');
  assert.equal(gestureLabel(null), 'Hold hand still');
});
