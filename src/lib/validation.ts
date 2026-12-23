// Pure request/input validation shared by API routes and unit tests.
// No Next.js/runtime imports here so Node's built-in test runner can load it.

import {
  MAX_BUSINESS_CATEGORY_LENGTH,
  MAX_BUSINESS_NAME_LENGTH,
  MAX_NAME_LENGTH,
  MAX_PHONE_LENGTH,
  MAX_REQUEST_NOTE_LENGTH,
  isPaymentFinishGesture,
  normalizeFacePayId,
  normalizeRequestToken,
  parseFpcAmount,
  sanitizeNote,
  sanitizeText,
} from './fpc.ts';
import type { PaymentFinishGesture } from './fpc.ts';

export type ValidationCode = 'INVALID_REQUEST' | 'INVALID_AMOUNT' | 'FORBIDDEN_ROLE' | 'NOT_FOUND';

export type ValidationResult<T> =
  | { ok: true; value: T }
  | { ok: false; code: ValidationCode; message: string };

function fail<T>(code: ValidationCode, message: string): ValidationResult<T> {
  return { ok: false, code, message };
}

export function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function unexpectedKey(body: Record<string, unknown>, allowed: readonly string[]): string | null {
  for (const key of Object.keys(body)) {
    if (!allowed.includes(key)) return key;
  }
  return null;
}

function invalidKey<T>(key: string): ValidationResult<T> {
  return fail('INVALID_REQUEST', `Unexpected field: ${key}`);
}

// ---------------------------------------------------------------------------
// Biometric payloads. Face embeddings and hand landmarks are verified
// server-side; clients cannot assert verification flags.
// ---------------------------------------------------------------------------

export function isValidEmbedding(value: unknown): value is number[] {
  return (
    Array.isArray(value) &&
    value.length === 128 &&
    value.every((n) => typeof n === 'number' && Number.isFinite(n) && Math.abs(n) <= 100)
  );
}

/** 21 MediaPipe hand landmarks flattened as 42 finite x/y coordinates in [-2, 2]. */
export function isValidHandLandmarks(value: unknown): value is number[] {
  return (
    Array.isArray(value) &&
    value.length === 42 &&
    value.every((n) => typeof n === 'number' && Number.isFinite(n) && Math.abs(n) <= 2)
  );
}

export function parseHandLandmarksPayload(body: unknown): ValidationResult<{ landmarks: number[]; challenge: string | null }> {
  if (!isPlainObject(body)) return fail('INVALID_REQUEST', 'Request body must be a JSON object.');
  const extra = unexpectedKey(body, ['landmarks', 'challenge']);
  if (extra) return invalidKey(extra);
  if (!isValidHandLandmarks(body.landmarks)) {
    return fail('INVALID_REQUEST', '21 hand landmarks (42 numeric coordinates) are required.');
  }
  let challenge: string | null = null;
  if (body.challenge !== undefined && body.challenge !== null) {
    if (typeof body.challenge !== 'string' || !/^[0-9a-f]{32}$/.test(body.challenge)) {
      return fail('INVALID_REQUEST', 'A valid challenge token is required.');
    }
    challenge = body.challenge;
  }
  return { ok: true, value: { landmarks: body.landmarks.slice(), challenge } };
}

export function parseEnrollGesturePayload(body: unknown): ValidationResult<{
  landmarks: number[];
  challenge: string | null;
  model_version: number;
}> {
  if (!isPlainObject(body)) return fail('INVALID_REQUEST', 'Request body must be a JSON object.');
  const extra = unexpectedKey(body, ['landmarks', 'challenge', 'model_version']);
  if (extra) return invalidKey(extra);
  if (!isValidHandLandmarks(body.landmarks)) {
    return fail('INVALID_REQUEST', '21 hand landmarks (42 numeric coordinates) are required.');
  }
  let challenge: string | null = null;
  if (body.challenge !== undefined && body.challenge !== null) {
    if (typeof body.challenge !== 'string' || !/^[0-9a-f]{32}$/.test(body.challenge)) {
      return fail('INVALID_REQUEST', 'A valid challenge token is required.');
    }
    challenge = body.challenge;
  }
  let modelVersion = 1;
  if (body.model_version !== undefined) {
    if (
      typeof body.model_version !== 'number' ||
      !Number.isInteger(body.model_version) ||
      body.model_version < 1 ||
      body.model_version > 10
    ) {
      return fail('INVALID_REQUEST', 'Model version must be a whole number between 1 and 10.');
    }
    modelVersion = body.model_version;
  }
  return { ok: true, value: { landmarks: body.landmarks.slice(), challenge, model_version: modelVersion } };
}

const CHALLENGE_PURPOSES = [
  'enroll_gesture',
  'enroll_face',
  'enroll_palm',
  'verify_face',
  'verify_palm',
  'verify_gesture',
] as const;

export type BiometricChallengePurpose = (typeof CHALLENGE_PURPOSES)[number];

export function parseIssueChallengePayload(body: unknown): ValidationResult<{
  purpose: BiometricChallengePurpose;
  intent_id: string | null;
}> {
  if (!isPlainObject(body)) return fail('INVALID_REQUEST', 'Request body must be a JSON object.');
  const extra = unexpectedKey(body, ['purpose', 'intent_id']);
  if (extra) return invalidKey(extra);
  if (typeof body.purpose !== 'string' || !(CHALLENGE_PURPOSES as readonly string[]).includes(body.purpose)) {
    return fail('INVALID_REQUEST', 'A valid biometric challenge purpose is required.');
  }
  let intentId: string | null = null;
  if (body.intent_id !== undefined && body.intent_id !== null) {
    if (
      typeof body.intent_id !== 'string' ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(body.intent_id)
    ) {
      return fail('INVALID_REQUEST', 'A valid payment intent ID is required.');
    }
    intentId = body.intent_id;
  }
  return { ok: true, value: { purpose: body.purpose as BiometricChallengePurpose, intent_id: intentId } };
}

export function parseEnrollPalmPayload(body: unknown): ValidationResult<{
  landmarks: number[];
  model_version: number;
  sample_count: number;
}> {
  if (!isPlainObject(body)) return fail('INVALID_REQUEST', 'Request body must be a JSON object.');
  const extra = unexpectedKey(body, ['landmarks', 'model_version', 'sample_count']);
  if (extra) return invalidKey(extra);
  if (!isValidHandLandmarks(body.landmarks)) {
    return fail('INVALID_REQUEST', '21 hand landmarks (42 numeric coordinates) are required.');
  }

  let modelVersion = 1;
  if (body.model_version !== undefined) {
    if (
      typeof body.model_version !== 'number' ||
      !Number.isInteger(body.model_version) ||
      body.model_version < 1 ||
      body.model_version > 10
    ) {
      return fail('INVALID_REQUEST', 'Model version must be a whole number between 1 and 10.');
    }
    modelVersion = body.model_version;
  }

  let sampleCount = 1;
  if (body.sample_count !== undefined) {
    if (
      typeof body.sample_count !== 'number' ||
      !Number.isInteger(body.sample_count) ||
      body.sample_count < 1 ||
      body.sample_count > 10
    ) {
      return fail('INVALID_REQUEST', 'Sample count must be a whole number between 1 and 10.');
    }
    sampleCount = body.sample_count;
  }

  return {
    ok: true,
    value: { landmarks: body.landmarks.slice(), model_version: modelVersion, sample_count: sampleCount },
  };
}

export function parseMatchFacePayload(body: unknown): ValidationResult<{ embedding: number[] }> {
  if (!isPlainObject(body)) return fail('INVALID_REQUEST', 'Request body must be a JSON object.');
  const extra = unexpectedKey(body, ['embedding']);
  if (extra) return invalidKey(extra);
  if (!isValidEmbedding(body.embedding)) {
    return fail('INVALID_REQUEST', 'A 128-dimension numeric face embedding is required.');
  }
  return { ok: true, value: { embedding: body.embedding.slice() } };
}

export function parseEnrollPayload(body: unknown): ValidationResult<{
  embedding: number[];
  model_version: number;
  sample_count: number;
}> {
  if (!isPlainObject(body)) return fail('INVALID_REQUEST', 'Request body must be a JSON object.');
  const extra = unexpectedKey(body, ['embedding', 'model_version', 'sample_count']);
  if (extra) return invalidKey(extra);
  if (!isValidEmbedding(body.embedding)) {
    return fail('INVALID_REQUEST', 'A 128-dimension numeric face embedding is required.');
  }

  let modelVersion = 1;
  if (body.model_version !== undefined) {
    if (
      typeof body.model_version !== 'number' ||
      !Number.isInteger(body.model_version) ||
      body.model_version < 1 ||
      body.model_version > 10
    ) {
      return fail('INVALID_REQUEST', 'Model version must be a whole number between 1 and 10.');
    }
    modelVersion = body.model_version;
  }

  let sampleCount = 3;
  if (body.sample_count !== undefined) {
    if (
      typeof body.sample_count !== 'number' ||
      !Number.isInteger(body.sample_count) ||
      body.sample_count < 1 ||
      body.sample_count > 10
    ) {
      return fail('INVALID_REQUEST', 'Sample count must be a whole number between 1 and 10.');
    }
    sampleCount = body.sample_count;
  }

  return {
    ok: true,
    value: { embedding: body.embedding.slice(), model_version: modelVersion, sample_count: sampleCount },
  };
}

export function parseVerifyPayload(body: unknown): ValidationResult<{ embedding: number[]; challenge: string | null }> {
  if (!isPlainObject(body)) return fail('INVALID_REQUEST', 'Request body must be a JSON object.');
  const extra = unexpectedKey(body, ['embedding', 'challenge']);
  if (extra) return invalidKey(extra);
  if (!isValidEmbedding(body.embedding)) {
    return fail('INVALID_REQUEST', 'A 128-dimension numeric face embedding is required.');
  }
  let challenge: string | null = null;
  if (body.challenge !== undefined && body.challenge !== null) {
    if (typeof body.challenge !== 'string' || !/^[0-9a-f]{32}$/.test(body.challenge)) {
      return fail('INVALID_REQUEST', 'A valid challenge token is required.');
    }
    challenge = body.challenge;
  }
  return { ok: true, value: { embedding: body.embedding.slice(), challenge } };
}

export function parseConsentPayload(body: unknown): ValidationResult<{ version: string }> {
  if (!isPlainObject(body)) return fail('INVALID_REQUEST', 'Request body must be a JSON object.');
  const extra = unexpectedKey(body, ['version']);
  if (extra) return invalidKey(extra);
  if (body.version === undefined || body.version === null) return { ok: true, value: { version: 'v1' } };
  if (typeof body.version !== 'string' || !/^[A-Za-z0-9._-]{1,32}$/.test(body.version.trim())) {
    return fail('INVALID_REQUEST', 'Consent version must be 1-32 letters, digits, dots, dashes or underscores.');
  }
  return { ok: true, value: { version: body.version.trim() } };
}

// ---------------------------------------------------------------------------
// Payment intent payloads
// ---------------------------------------------------------------------------

export type CreateIntentInput = {
  recipient_facepay_id: string | null;
  amount: number | null;
  note: string | null;
  request_token: string | null;
};

export function parseCreateIntentPayload(body: unknown): ValidationResult<CreateIntentInput> {
  if (!isPlainObject(body)) return fail('INVALID_REQUEST', 'Request body must be a JSON object.');
  const extra = unexpectedKey(body, ['recipient_facepay_id', 'amount', 'note', 'request_token']);
  if (extra) return invalidKey(extra);

  const rawToken = body.request_token;
  if (rawToken !== undefined && rawToken !== null) {
    const token = normalizeRequestToken(rawToken);
    if (!token) return fail('NOT_FOUND', 'Payment request not found.');
    if (body.recipient_facepay_id !== undefined || body.amount !== undefined) {
      return fail('INVALID_REQUEST', 'Amount and recipient are set by the payment request and cannot be overridden.');
    }
    if (body.note !== undefined && body.note !== null && typeof body.note !== 'string') {
      return fail('INVALID_REQUEST', 'Note must be text.');
    }
    const note = typeof body.note === 'string' ? sanitizeNote(body.note) : null;
    return { ok: true, value: { recipient_facepay_id: null, amount: null, note, request_token: token } };
  }

  const recipient = normalizeFacePayId(body.recipient_facepay_id);
  if (!recipient) return fail('INVALID_REQUEST', 'Enter a valid recipient FacePay ID (FP-XXXXXXXX).');

  const parsedAmount = parseFpcAmount(body.amount);
  if (!parsedAmount.ok) return fail('INVALID_AMOUNT', parsedAmount.message);

  if (body.note !== undefined && body.note !== null && typeof body.note !== 'string') {
    return fail('INVALID_REQUEST', 'Note must be text.');
  }
  const note = typeof body.note === 'string' ? sanitizeNote(body.note) : null;

  return { ok: true, value: { recipient_facepay_id: recipient, amount: parsedAmount.value, note, request_token: null } };
}

export type ConfirmIntentInput = { challenge: string; idempotency_key: string };

/**
 * Accept ONLY the review challenge and payer-scoped idempotency key. Any
 * biometric/gesture flags or other fields are rejected, never forwarded.
 */
export function parseConfirmIntentPayload(body: unknown): ValidationResult<ConfirmIntentInput> {
  if (!isPlainObject(body)) return fail('INVALID_REQUEST', 'Request body must be a JSON object.');
  const extra = unexpectedKey(body, ['challenge', 'idempotency_key']);
  if (extra) return invalidKey(extra);
  if (typeof body.challenge !== 'string' || !/^[0-9a-f]{32}$/.test(body.challenge)) {
    return fail('INVALID_REQUEST', 'A valid review challenge is required.');
  }
  if (
    typeof body.idempotency_key !== 'string' ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(body.idempotency_key)
  ) {
    return fail('INVALID_REQUEST', 'A valid idempotency key is required.');
  }
  return { ok: true, value: { challenge: body.challenge, idempotency_key: body.idempotency_key } };
}

export function parseLimitQuery(raw: unknown, fallback = 20, max = 50): ValidationResult<number> {
  if (raw === null || raw === undefined || raw === '') return { ok: true, value: fallback };
  if (typeof raw !== 'string' || !/^\d{1,4}$/.test(raw)) {
    return fail('INVALID_REQUEST', `Limit must be a whole number between 1 and ${max}.`);
  }
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 1 || value > max) {
    return fail('INVALID_REQUEST', `Limit must be a whole number between 1 and ${max}.`);
  }
  return { ok: true, value };
}

export function parseRecipientLookupQuery(raw: unknown): ValidationResult<string> {
  const normalized = normalizeFacePayId(raw);
  if (!normalized) return fail('INVALID_REQUEST', 'Enter a valid FacePay ID (FP-XXXXXXXX).');
  return { ok: true, value: normalized };
}

// ---------------------------------------------------------------------------
// Merchant collection request payloads
// ---------------------------------------------------------------------------

export type CreateRequestInput = { amount: number; note: string | null; expires_minutes: number };

export function parseCreateRequestPayload(body: unknown): ValidationResult<CreateRequestInput> {
  if (!isPlainObject(body)) return fail('INVALID_REQUEST', 'Request body must be a JSON object.');
  const extra = unexpectedKey(body, ['amount', 'note', 'expires_minutes']);
  if (extra) return invalidKey(extra);

  const parsedAmount = parseFpcAmount(body.amount);
  if (!parsedAmount.ok) return fail('INVALID_AMOUNT', parsedAmount.message);

  if (body.note !== undefined && body.note !== null && typeof body.note !== 'string') {
    return fail('INVALID_REQUEST', 'Note must be text.');
  }
  const note = typeof body.note === 'string' ? sanitizeText(body.note, MAX_REQUEST_NOTE_LENGTH) : null;

  let expiresMinutes = 15;
  if (body.expires_minutes !== undefined) {
    if (
      typeof body.expires_minutes !== 'number' ||
      !Number.isInteger(body.expires_minutes) ||
      body.expires_minutes < 1 ||
      body.expires_minutes > 60
    ) {
      return fail('INVALID_REQUEST', 'Expiry must be a whole number between 1 and 60 minutes.');
    }
    expiresMinutes = body.expires_minutes;
  }

  return { ok: true, value: { amount: parsedAmount.value, note, expires_minutes: expiresMinutes } };
}

export function parseLookupTokenPayload(body: unknown): ValidationResult<{ token: string }> {
  if (!isPlainObject(body)) return fail('INVALID_REQUEST', 'Request body must be a JSON object.');
  const extra = unexpectedKey(body, ['token']);
  if (extra) return invalidKey(extra);
  const token = normalizeRequestToken(body.token);
  if (!token) return fail('NOT_FOUND', 'Payment request not found.');
  return { ok: true, value: { token } };
}

// ---------------------------------------------------------------------------
// Profile self-service updates (allowlisted by role)
// ---------------------------------------------------------------------------

export type ProfileUpdate = {
  full_name?: string;
  phone?: string | null;
  payment_finish_gesture?: PaymentFinishGesture;
  business_name?: string;
  business_category?: string;
};

export function parseUpdateProfilePayload(body: unknown, role: string): ValidationResult<ProfileUpdate> {
  if (role === 'customer') {
    if (!isPlainObject(body)) return fail('INVALID_REQUEST', 'Request body must be a JSON object.');
    const allowed = ['full_name', 'phone', 'payment_finish_gesture'] as const;
    const extra = unexpectedKey(body, allowed);
    if (extra) return fail('INVALID_REQUEST', 'That profile field cannot be changed here.');
    const update: ProfileUpdate = {};
    if (body.full_name !== undefined) {
      const name = sanitizeText(body.full_name, MAX_NAME_LENGTH);
      if (!name) return fail('INVALID_REQUEST', 'Full name is required.');
      update.full_name = name;
    }
    if (body.phone !== undefined) {
      if (body.phone !== null && typeof body.phone !== 'string') {
        return fail('INVALID_REQUEST', 'Phone number must be text.');
      }
      update.phone = typeof body.phone === 'string' ? sanitizeText(body.phone, MAX_PHONE_LENGTH) : null;
    }
    if (body.payment_finish_gesture !== undefined) {
      if (!isPaymentFinishGesture(body.payment_finish_gesture)) {
        return fail('INVALID_REQUEST', 'Choose a supported finish gesture preference.');
      }
      update.payment_finish_gesture = body.payment_finish_gesture;
    }
    if (Object.keys(update).length === 0) return fail('INVALID_REQUEST', 'No profile changes were provided.');
    return { ok: true, value: update };
  }

  if (role === 'merchant') {
    if (!isPlainObject(body)) return fail('INVALID_REQUEST', 'Request body must be a JSON object.');
    const allowed = ['full_name', 'phone', 'business_name', 'business_category'] as const;
    const extra = unexpectedKey(body, allowed);
    if (extra) return fail('INVALID_REQUEST', 'That profile field cannot be changed here.');
    const update: ProfileUpdate = {};
    if (body.full_name !== undefined) {
      const name = sanitizeText(body.full_name, MAX_NAME_LENGTH);
      if (!name) return fail('INVALID_REQUEST', 'Full name is required.');
      update.full_name = name;
    }
    if (body.phone !== undefined) {
      if (body.phone !== null && typeof body.phone !== 'string') {
        return fail('INVALID_REQUEST', 'Phone number must be text.');
      }
      update.phone = typeof body.phone === 'string' ? sanitizeText(body.phone, MAX_PHONE_LENGTH) : null;
    }
    if (body.business_name !== undefined) {
      const businessName = sanitizeText(body.business_name, MAX_BUSINESS_NAME_LENGTH);
      if (!businessName) return fail('INVALID_REQUEST', 'Business name is required.');
      update.business_name = businessName;
    }
    if (body.business_category !== undefined) {
      const category = sanitizeText(body.business_category, MAX_BUSINESS_CATEGORY_LENGTH);
      if (!category) return fail('INVALID_REQUEST', 'Business category is required.');
      update.business_category = category;
    }
    if (Object.keys(update).length === 0) return fail('INVALID_REQUEST', 'No profile changes were provided.');
    return { ok: true, value: update };
  }

  if (role === 'admin') {
    return fail('FORBIDDEN_ROLE', 'Admin profiles are read-only.');
  }
  return fail('FORBIDDEN_ROLE', 'This account role cannot update profiles.');
}

// ---------------------------------------------------------------------------
// Redirect safety helpers
// ---------------------------------------------------------------------------

const FALLBACK_ORIGIN = 'https://facepay.invalid';

/** Only allow same-origin absolute-path redirects. Returns null for anything else. */
export function sanitizeNextPath(input: unknown): string | null {
  if (typeof input !== 'string') return null;
  const trimmed = input.trim();
  if (!trimmed || trimmed.length > 512) return null;
  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) return null;
  if (trimmed.includes('\\') || /[\u0000-\u001f\u007f]/.test(trimmed)) return null;
  try {
    const url = new URL(trimmed, FALLBACK_ORIGIN);
    if (url.origin !== FALLBACK_ORIGIN) return null;
    const normalized = `${url.pathname}${url.search}${url.hash}`;
    // Dot-segment normalisation can turn "/..//evil" into "//evil", which
    // browsers treat as a protocol-relative URL. Never return one.
    if (!normalized.startsWith('/') || normalized.startsWith('//') || normalized.includes('\\')) return null;
    return normalized;
  } catch {
    return null;
  }
}

/** Choose the post-login destination, allowing only role-appropriate internal paths. */
export function resolvePostLoginPath(role: string, next: unknown): string {
  const fallback =
    role === 'merchant'
      ? '/merchant/dashboard'
      : role === 'admin'
        ? '/admin/dashboard'
        : role === 'customer'
          ? '/customer/dashboard'
          : '/login';
  const safe = sanitizeNextPath(next);
  if (!safe) return fallback;
  const allowedPrefixes =
    role === 'customer'
      ? ['/customer/', '/pay/request/']
      : role === 'merchant'
        ? ['/merchant/', '/pay/request/']
        : role === 'admin'
          ? ['/admin/']
          : [];
  if (role === 'customer' && (safe === '/pay' || safe.startsWith('/pay?'))) return safe;
  return allowedPrefixes.some((prefix) => safe.startsWith(prefix)) ? safe : fallback;
}
