// Stable API error codes shared by SQL RPC results, API routes and UI copy.

export const ERROR_CODES = [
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
] as const;

export type ErrorCode = (typeof ERROR_CODES)[number];

const HTTP_STATUS_BY_CODE: Record<ErrorCode, number> = {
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

const DEFAULT_MESSAGES: Record<ErrorCode, string> = {
  AUTH_REQUIRED: 'Sign in to continue.',
  FORBIDDEN_ROLE: 'Your account role is not allowed to do that.',
  NOT_FOUND: 'We could not find what you were looking for.',
  INVALID_REQUEST: 'That request was not valid.',
  INVALID_AMOUNT: 'Enter a whole number of FPC greater than zero.',
  INSUFFICIENT_BALANCE: 'Not enough simulated FPC for this payment.',
  CONSENT_REQUIRED: 'Record biometric consent before enrolling or verifying biometrics.',
  BIOMETRIC_REQUIRED: 'Complete face, palm, and gesture verification before confirming this payment.',
  BIOMETRIC_FAILED: 'Biometric verification did not match. Try again with a clear capture.',
  BIOMETRIC_SEQUENCE: 'Complete biometric verification in order: face, then palm, then gesture.',
  BIOMETRIC_REPLAY: 'This biometric verification was already used. Repeat the required step.',
  BIOMETRIC_EXPIRED: 'A biometric verification step expired. Repeat the required verification steps.',
  BIOMETRIC_LOCKED: 'Too many failed biometric attempts. Please wait a few minutes before trying again.',
  CHALLENGE_INVALID: 'Biometric challenge was not valid for this step. Please start a fresh scan.',
  CHALLENGE_EXPIRED: 'This biometric challenge expired. Please start a fresh scan.',
  INTENT_EXPIRED: 'This payment review expired. Start a new payment to try again.',
  INTENT_STALE: 'These payment details are no longer current. Review the payment again.',
  INTENT_ALREADY_USED: 'This payment was already completed.',
  DUPLICATE_REQUEST: 'This request key was already used for a different payment. Start a new payment.',
  REQUEST_EXPIRED: 'This payment request has expired.',
  REQUEST_CANCELLED: 'This payment request is no longer payable.',
  RATE_LIMITED: 'Too many attempts. Wait a moment and try again.',
  STATUS_UNKNOWN: 'We could not confirm the payment status. Check status before retrying.',
  CAMERA_OPTIONAL_FAILURE: 'The optional helper could not run. You can continue without it.',
  SETUP_REQUIRED:
    'FacePay is running but its Supabase database is missing required migrations. Apply supabase/migrations/20261220_security_hardening_and_collections.sql, supabase/migrations/20261221_mandatory_biometric_payments.sql, and supabase/migrations/20261222_privacy_gesture_onboarding_and_security.sql in the Supabase SQL editor, then reload. No payment was made.',
  INTERNAL_ERROR: 'Something went wrong on our side. No payment changes were made by this attempt.',
};

export function isKnownErrorCode(code: unknown): code is ErrorCode {
  return typeof code === 'string' && (ERROR_CODES as readonly string[]).includes(code);
}

/** Map an error code to an HTTP status. Unknown codes become 500. */
export function errorHttpStatus(code: string | null | undefined): number {
  return isKnownErrorCode(code) ? HTTP_STATUS_BY_CODE[code] : 500;
}

export function defaultMessageForError(code: string | null | undefined): string {
  return isKnownErrorCode(code) ? DEFAULT_MESSAGES[code] : DEFAULT_MESSAGES.INTERNAL_ERROR;
}

/** Only expose messages we trust: known codes use the server/UI copy we control. */
export function normalizeErrorCode(code: unknown): ErrorCode {
  return isKnownErrorCode(code) ? code : 'INTERNAL_ERROR';
}
