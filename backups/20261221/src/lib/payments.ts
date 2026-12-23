// Pure payment state helpers: intent / request / transaction lifecycle.
// Server RPCs are authoritative; these helpers keep UI and API copy consistent.
// This module has no runtime imports so it can be unit-tested directly by Node.

export const INTENT_OPEN_STATUSES = ['created', 'awaiting_confirmation'] as const;
export const INTENT_TERMINAL_STATUSES = ['completed', 'failed', 'cancelled', 'expired'] as const;
export const INTENT_ALL_STATUSES = [
  'created',
  'awaiting_confirmation',
  'processing',
  'completed',
  'failed',
  'cancelled',
  'expired',
  'unknown',
] as const;

export const REQUEST_OPEN_STATUSES = ['created', 'awaiting_confirmation'] as const;
export const REQUEST_TERMINAL_STATUSES = ['completed', 'failed', 'cancelled', 'expired'] as const;

export type IntentStatus = (typeof INTENT_ALL_STATUSES)[number];
export type RequestStatus =
  | 'created'
  | 'awaiting_confirmation'
  | 'processing'
  | 'completed'
  | 'failed'
  | 'cancelled'
  | 'expired'
  | 'unknown';

export type NormalizedTransactionStatus =
  | 'completed'
  | 'pending'
  | 'processing'
  | 'failed'
  | 'cancelled'
  | 'expired'
  | 'unknown';

export type StatusTone = 'neutral' | 'info' | 'success' | 'warning' | 'danger';

export function isIntentOpen(status: string | null | undefined): boolean {
  return status === 'created' || status === 'awaiting_confirmation';
}

/** Terminal intents can never be confirmed or cancelled again. */
export function isIntentTerminal(status: string | null | undefined): boolean {
  return status === 'completed' || status === 'failed' || status === 'cancelled' || status === 'expired' || status === 'unknown';
}

export function isRequestOpen(status: string | null | undefined): boolean {
  return status === 'created' || status === 'awaiting_confirmation';
}

/**
 * A merchant request can only be paid while open and unexpired.
 * `nowMs` is injectable for deterministic tests.
 */
export function isRequestPayable(
  status: string | null | undefined,
  expiresAt: string | null | undefined,
  nowMs: number = Date.now()
): boolean {
  if (!isRequestOpen(status)) return false;
  if (!expiresAt) return false;
  const expiry = Date.parse(expiresAt);
  return Number.isFinite(expiry) && expiry > nowMs;
}

/** Seconds left until a timestamp, or 0 when past/invalid. */
export function secondsUntil(iso: string | null | undefined, nowMs: number = Date.now()): number {
  if (!iso) return 0;
  const target = Date.parse(iso);
  if (!Number.isFinite(target)) return 0;
  return Math.max(0, Math.ceil((target - nowMs) / 1000));
}

/** Map legacy successful status to the canonical terminal status "completed". */
export function normalizeTransactionStatus(status: unknown): NormalizedTransactionStatus {
  switch (status) {
    case 'completed':
    case 'success':
      return 'completed';
    case 'pending':
    case 'processing':
    case 'failed':
    case 'cancelled':
    case 'expired':
      return status;
    default:
      return 'unknown';
  }
}

/** True for both the new "completed" status and the legacy "success" value. */
export function isTransactionCompleted(status: unknown): boolean {
  return normalizeTransactionStatus(status) === 'completed';
}

/**
 * Client-side pre-check mirroring the server intent state machine. The server
 * still enforces everything; this only drives review-panel affordances.
 */
export function canConfirmIntent(
  intent: { status: string | null | undefined; expiresAt: string | null | undefined },
  nowMs: number = Date.now()
): { allowed: true } | { allowed: false; code: string; message: string } {
  if (intent.status === 'completed') {
    return { allowed: false, code: 'INTENT_ALREADY_USED', message: 'This payment was already completed.' };
  }
  if (intent.status === 'expired') {
    return { allowed: false, code: 'INTENT_EXPIRED', message: 'This payment review has expired. Start a new payment.' };
  }
  if (intent.status === 'failed' || intent.status === 'unknown') {
    return { allowed: false, code: 'INTENT_STALE', message: 'This payment attempt did not complete. Start a new payment.' };
  }
  if (!isIntentOpen(intent.status)) {
    return { allowed: false, code: 'INTENT_STALE', message: 'This payment is no longer open. Start a new payment.' };
  }
  const expiry = intent.expiresAt ? Date.parse(intent.expiresAt) : NaN;
  if (!Number.isFinite(expiry) || expiry <= nowMs) {
    return { allowed: false, code: 'INTENT_EXPIRED', message: 'This payment review has expired. Start a new payment.' };
  }
  return { allowed: true };
}

/**
 * After a network/unknown error the client should look up the intent using
 * the same intent id before deciding whether to retry with the same key.
 */
export function errorRequiresStatusCheck(code: string | null | undefined): boolean {
  return code === 'STATUS_UNKNOWN' || code === 'INTERNAL_ERROR' || code === 'NETWORK_ERROR';
}

/** Errors after which the review panel is dead and a new payment is needed. */
export function errorEndsReview(code: string | null | undefined): boolean {
  return (
    code === 'INTENT_EXPIRED' ||
    code === 'INTENT_STALE' ||
    code === 'INTENT_ALREADY_USED' ||
    code === 'REQUEST_EXPIRED' ||
    code === 'REQUEST_CANCELLED' ||
    code === 'INSUFFICIENT_BALANCE' ||
    code === 'DUPLICATE_REQUEST'
  );
}

export function intentStatusLabel(status: string | null | undefined): string {
  switch (status) {
    case 'created':
    case 'awaiting_confirmation':
      return 'Awaiting your confirmation';
    case 'processing':
      return 'Processing';
    case 'completed':
      return 'Completed';
    case 'failed':
      return 'Did not complete';
    case 'cancelled':
      return 'Cancelled';
    case 'expired':
      return 'Expired';
    default:
      return 'Status unknown';
  }
}

export function requestStatusLabel(status: string | null | undefined): string {
  switch (status) {
    case 'created':
    case 'awaiting_confirmation':
      return 'Open — awaiting payment';
    case 'processing':
      return 'Processing';
    case 'completed':
      return 'Paid';
    case 'failed':
      return 'Failed';
    case 'cancelled':
      return 'Cancelled';
    case 'expired':
      return 'Expired';
    default:
      return 'Status unknown';
  }
}

export function transactionStatusLabel(status: unknown): string {
  switch (normalizeTransactionStatus(status)) {
    case 'completed':
      return 'Completed';
    case 'pending':
      return 'Pending';
    case 'processing':
      return 'Processing';
    case 'failed':
      return 'Failed';
    case 'cancelled':
      return 'Cancelled';
    case 'expired':
      return 'Expired';
    default:
      return 'Status unknown';
  }
}

export function statusTone(status: string | null | undefined): StatusTone {
  switch (status) {
    case 'completed':
    case 'success':
      return 'success';
    case 'awaiting_confirmation':
    case 'created':
    case 'pending':
    case 'processing':
      return 'info';
    case 'failed':
    case 'cancelled':
      return 'danger';
    case 'expired':
      return 'warning';
    default:
      return 'neutral';
  }
}

/** Route to the customer payment page for a merchant request token. */
export function merchantRequestPath(token: string): string {
  return `/pay/request/${encodeURIComponent(token)}`;
}

/** Human label for the optional air-writing finish gesture preference. */
export function gestureLabel(gesture: string | null | undefined): string {
  switch (gesture) {
    case 'thumbs_up':
      return 'Thumbs-up';
    case 'closed_fist':
      return 'Closed fist';
    case 'hold_still':
    default:
      return 'Hold hand still';
  }
}
