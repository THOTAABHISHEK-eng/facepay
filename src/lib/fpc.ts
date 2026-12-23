// Pure FacePay Coin (FPC) helpers shared by client UI, API routes and unit tests.
// FPC is a simulated demonstration currency only — it has no cash value.

export const FPC_SYMBOL = 'FPC';
export const SIMULATION_NOTICE = 'Simulated FPC — no cash value';
/** Migrations the app expects to be applied in Supabase; surfaced only as a setup hint. */
export const SETUP_MIGRATION_FILES = [
  'supabase/migrations/20261220_security_hardening_and_collections.sql',
  'supabase/migrations/20261221_mandatory_biometric_payments.sql',
  'supabase/migrations/20261222_privacy_gesture_onboarding_and_security.sql',
] as const;
export const SETUP_MIGRATION_FILE = SETUP_MIGRATION_FILES[SETUP_MIGRATION_FILES.length - 1];
export const STARTING_BALANCE = 1000;
export const MIN_AMOUNT = 1;
/** Mirrors the PostgreSQL INTEGER upper bound used by the payment RPCs. */
export const MAX_AMOUNT = 2147483647;

export const MAX_NOTE_LENGTH = 120;
export const MAX_REQUEST_NOTE_LENGTH = 80;
export const MAX_NAME_LENGTH = 120;
export const MAX_PHONE_LENGTH = 40;
export const MAX_BUSINESS_NAME_LENGTH = 120;
export const MAX_BUSINESS_CATEGORY_LENGTH = 80;

export const PAYMENT_FINISH_GESTURES = ['thumbs_up', 'closed_fist', 'hold_still'] as const;
export type PaymentFinishGesture = (typeof PAYMENT_FINISH_GESTURES)[number];

export type ParsedAmount =
  | { ok: true; value: number }
  | { ok: false; code: 'INVALID_AMOUNT'; message: string };

/**
 * Parse a whole-number FPC amount from user or API input.
 * Rejects decimals, signs, scientific notation, non-finite values and
 * out-of-range values. Never rounds silently.
 */
export function parseFpcAmount(input: unknown): ParsedAmount {
  let value: number;

  if (typeof input === 'number') {
    value = input;
  } else if (typeof input === 'string') {
    const trimmed = input.trim();
    if (!/^\d+$/.test(trimmed)) {
      return { ok: false, code: 'INVALID_AMOUNT', message: 'Enter a whole number of FPC (digits only).' };
    }
    value = Number(trimmed);
  } else {
    return { ok: false, code: 'INVALID_AMOUNT', message: 'Enter a whole number of FPC.' };
  }

  if (!Number.isFinite(value) || !Number.isInteger(value)) {
    return { ok: false, code: 'INVALID_AMOUNT', message: 'Enter a whole number of FPC (no decimals).' };
  }
  if (value < MIN_AMOUNT) {
    return { ok: false, code: 'INVALID_AMOUNT', message: 'Amount must be at least 1 FPC.' };
  }
  if (value > MAX_AMOUNT) {
    return { ok: false, code: 'INVALID_AMOUNT', message: `Amount cannot exceed ${formatInteger(MAX_AMOUNT)} FPC.` };
  }
  return { ok: true, value };
}

function formatInteger(value: number): string {
  const sign = value < 0 ? '-' : '';
  const digits = Math.trunc(Math.abs(value)).toString();
  return sign + digits.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

/** Format an integer FPC amount with thousands separators, e.g. "1,250 FPC". */
export function formatFpc(amount: number): string {
  if (!Number.isFinite(amount)) return `0 ${FPC_SYMBOL}`;
  return `${formatInteger(amount)} ${FPC_SYMBOL}`;
}

/** Signed display for activity rows: "+200 FPC" (credit) or "-200 FPC" (debit). */
export function formatSignedFpc(amount: number, direction: 'debit' | 'credit' | string): string {
  const prefix = direction === 'debit' ? '-' : '+';
  return `${prefix}${formatFpc(Math.abs(Number.isFinite(amount) ? amount : 0))}`;
}

/** Normalize a FacePay ID to canonical "FP-XXXXXXXX" form, or null if invalid. */
export function normalizeFacePayId(input: unknown): string | null {
  if (typeof input !== 'string') return null;
  const normalized = input.trim().toUpperCase();
  return /^FP-[A-Z0-9]{8}$/.test(normalized) ? normalized : null;
}

export function isUuid(input: unknown): input is string {
  return typeof input === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(input);
}

/** Merchant collection request tokens are opaque 256-bit lowercase hex strings. */
export function normalizeRequestToken(input: unknown): string | null {
  if (typeof input !== 'string') return null;
  const normalized = input.trim().toLowerCase();
  return /^[a-f0-9]{64}$/.test(normalized) ? normalized : null;
}

/** Collapse whitespace / control characters and cap length. Empty → null. */
export function sanitizeText(input: unknown, maxLength: number): string | null {
  if (typeof input !== 'string') return null;
  const cleaned = input
    .replace(/[\u0000-\u001f\u007f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength)
    .trim();
  return cleaned.length > 0 ? cleaned : null;
}

export function sanitizeNote(input: unknown): string | null {
  return sanitizeText(input, MAX_NOTE_LENGTH);
}

export function isPaymentFinishGesture(input: unknown): input is PaymentFinishGesture {
  return typeof input === 'string' && (PAYMENT_FINISH_GESTURES as readonly string[]).includes(input);
}

/**
 * Experimental helper for the optional air-writing amount input: extract the
 * digits from recognised text and validate them as an FPC amount. The user
 * always reviews the filled amount before continuing.
 */
export function parseRecognizedAmount(text: unknown): number | null {
  if (typeof text !== 'string') return null;
  const digits = text.replace(/[^0-9]/g, '');
  if (digits.length === 0 || digits.length > 12) return null;
  const parsed = parseFpcAmount(digits);
  return parsed.ok ? parsed.value : null;
}

/**
 * Generate a RFC 4122 version 4 UUID for idempotency keys. Uses the platform
 * CSPRNG; throws only when no secure random source exists.
 */
export function generateUuid(): string {
  const cryptoObj = globalThis.crypto;
  if (typeof cryptoObj?.randomUUID === 'function') return cryptoObj.randomUUID();
  if (typeof cryptoObj?.getRandomValues !== 'function') {
    throw new Error('Secure random values are not available in this browser.');
  }
  const bytes = new Uint8Array(16);
  cryptoObj.getRandomValues(bytes);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0'));
  return `${hex.slice(0, 4).join('')}-${hex.slice(4, 6).join('')}-${hex.slice(6, 8).join('')}-${hex.slice(8, 10).join('')}-${hex.slice(10, 16).join('')}`;
}

