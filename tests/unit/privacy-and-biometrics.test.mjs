import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { getBiometricSetupStatus, formatMissingBiometrics } from '../../src/lib/biometrics.ts';
import {
  parseEnrollGesturePayload,
  parseHandLandmarksPayload,
  parseIssueChallengePayload,
  parseVerifyPayload,
} from '../../src/lib/validation.ts';

const VALID_LANDMARKS = Array.from({ length: 42 }, (_, i) => (i % 2 === 0 ? 0.5 : 0.4));
const VALID_EMBEDDING = Array.from({ length: 128 }, (_, i) => (i === 0 ? 1 : 0));
const VALID_CHALLENGE = '0123456789abcdef0123456789abcdef';
const VALID_UUID = '11111111-2222-4333-8444-555555555555';

test('privacy: confirm API allowlist and types do not expose recipient_balance', () => {
  const apiSource = fs.readFileSync(new URL('../../src/lib/api.ts', import.meta.url), 'utf8');
  const typesSource = fs.readFileSync(new URL('../../src/lib/types.ts', import.meta.url), 'utf8');
  const panelSource = fs.readFileSync(new URL('../../src/components/PaymentReviewPanel.tsx', import.meta.url), 'utf8');
  const migrationSource = fs.readFileSync(
    new URL('../../supabase/migrations/20261222_privacy_gesture_onboarding_and_security.sql', import.meta.url),
    'utf8'
  );

  assert.doesNotMatch(apiSource, /'recipient_balance'/);
  assert.doesNotMatch(typesSource, /recipient_balance/);
  assert.doesNotMatch(panelSource, /recipient_balance|recipientBalance|Recipient balance now/);
  assert.doesNotMatch(migrationSource, /'recipient_balance'/);
});

test('biometrics: all three factors (gesture, face, palm) and consent are mandatory', () => {
  const base = {
    biometric_consent_at: '2026-12-22T00:00:00Z',
    biometric_consent_revoked_at: null,
    gesture_enrolled: true,
    face_enrolled: true,
    palm_enrolled: true,
  };

  const full = getBiometricSetupStatus(base);
  assert.equal(full.complete, true);
  assert.equal(full.completedCount, 3);
  assert.deepEqual(full.missing, []);

  // Existing customer with face + palm but missing gesture_enrolled is NOT complete.
  const missingGesture = getBiometricSetupStatus({ ...base, gesture_enrolled: false });
  assert.equal(missingGesture.complete, false);
  assert.equal(missingGesture.completedCount, 2);
  assert.deepEqual(missingGesture.missing, ['gesture']);
  assert.match(formatMissingBiometrics(missingGesture), /gesture/);

  // Missing face
  assert.equal(getBiometricSetupStatus({ ...base, face_enrolled: false }).complete, false);
  // Missing palm
  assert.equal(getBiometricSetupStatus({ ...base, palm_enrolled: false }).complete, false);
  // Revoked consent
  assert.equal(
    getBiometricSetupStatus({ ...base, biometric_consent_revoked_at: '2026-12-22T01:00:00Z' }).complete,
    false
  );
  // Undefined gesture_enrolled (legacy row before migration) defaults to false
  assert.equal(getBiometricSetupStatus({ ...base, gesture_enrolled: undefined }).complete, false);
});

test('validation: enroll gesture payload validates landmarks, challenge and model version', () => {
  const ok = parseEnrollGesturePayload({
    landmarks: VALID_LANDMARKS,
    challenge: VALID_CHALLENGE,
    model_version: 2,
  });
  assert.equal(ok.ok, true);
  if (ok.ok) {
    assert.equal(ok.value.challenge, VALID_CHALLENGE);
    assert.equal(ok.value.model_version, 2);
  }

  assert.equal(parseEnrollGesturePayload({ landmarks: VALID_LANDMARKS, verified: true }).ok, false);
  assert.equal(parseEnrollGesturePayload({ landmarks: VALID_LANDMARKS, challenge: 'bad' }).ok, false);
  assert.equal(parseEnrollGesturePayload({ landmarks: [0.1, 0.2] }).ok, false);
});

test('validation: issue challenge payload checks purpose and intent_id', () => {
  assert.equal(parseIssueChallengePayload({ purpose: 'enroll_gesture' }).ok, true);
  assert.equal(parseIssueChallengePayload({ purpose: 'verify_face', intent_id: VALID_UUID }).ok, true);
  assert.equal(parseIssueChallengePayload({ purpose: 'invalid_purpose' }).ok, false);
  assert.equal(parseIssueChallengePayload({ purpose: 'verify_face', intent_id: 'not-a-uuid' }).ok, false);
});

test('validation: verify face and hand landmarks accept optional challenge and reject bad tokens', () => {
  assert.equal(parseVerifyPayload({ embedding: VALID_EMBEDDING }).ok, true);
  assert.equal(parseVerifyPayload({ embedding: VALID_EMBEDDING, challenge: VALID_CHALLENGE }).ok, true);
  assert.equal(parseVerifyPayload({ embedding: VALID_EMBEDDING, challenge: 'short' }).ok, false);

  assert.equal(parseHandLandmarksPayload({ landmarks: VALID_LANDMARKS }).ok, true);
  assert.equal(parseHandLandmarksPayload({ landmarks: VALID_LANDMARKS, challenge: VALID_CHALLENGE }).ok, true);
  assert.equal(parseHandLandmarksPayload({ landmarks: VALID_LANDMARKS, challenge: 'short' }).ok, false);
});
