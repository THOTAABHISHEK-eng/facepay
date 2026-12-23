// Server-side response/error helpers shared by API Route Handlers.
import { NextResponse } from 'next/server';
import {
  defaultMessageForError,
  errorHttpStatus,
  isKnownErrorCode,
  normalizeErrorCode,
  type ErrorCode,
} from './errors';
import { isSchemaNotReadyError } from './db-errors';
import { rateLimiter } from './rate-limit';

const NO_STORE_HEADERS: Record<string, string> = {
  'Cache-Control': 'private, no-store, max-age=0',
  Pragma: 'no-cache',
};

const SAFE_ERROR_EXTRA_KEYS = [
  'intent_id',
  'intent_status',
  'request_id',
  'request_status',
  'reference',
  'step',
] as const;

export type JsonErrorOptions = {
  retryable?: boolean;
  extra?: Record<string, unknown>;
  headers?: Record<string, string>;
};

function buildHeaders(extra?: Record<string, string>): Headers {
  const headers = new Headers(NO_STORE_HEADERS);
  if (extra) {
    for (const [key, value] of Object.entries(extra)) headers.set(key, value);
  }
  return headers;
}

export function jsonOk(data: Record<string, unknown> = {}, status = 200): NextResponse {
  return NextResponse.json({ ok: true, ...data }, { status, headers: buildHeaders() });
}

export function jsonError(rawCode: unknown, message?: string, options: JsonErrorOptions = {}): NextResponse {
  const code = normalizeErrorCode(rawCode);
  const payload: Record<string, unknown> = {
    ok: false,
    code,
    message: message?.trim() ? message : defaultMessageForError(code),
  };
  if (options.retryable !== undefined) payload.retryable = Boolean(options.retryable);
  if (options.extra) {
    for (const key of SAFE_ERROR_EXTRA_KEYS) {
      const value = options.extra[key];
      if (typeof value === 'string' || typeof value === 'boolean' || value === null) {
        if (value !== undefined) payload[key] = value;
      }
    }
  }
  return NextResponse.json(payload, {
    status: errorHttpStatus(code),
    headers: buildHeaders(options.headers),
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function rpcTransportErrorResponse(error: unknown): NextResponse {
  const code = isRecord(error) && typeof error.code === 'string' ? error.code : 'unknown';
  if (isSchemaNotReadyError(error)) {
    console.error('[facepay-api] RPC unavailable: database schema not migrated', code);
    return jsonError('SETUP_REQUIRED');
  }
  console.error('[facepay-api] RPC transport failure', code);
  return jsonError('INTERNAL_ERROR');
}

/**
 * Convert a failed direct Supabase query into a consistent JSON response.
 * Missing schema objects (unmigrated database) become SETUP_REQUIRED so the
 * client can show an actionable message instead of a generic failure.
 */
export function queryFailureResponse(error: unknown, label: string): NextResponse {
  const code = isRecord(error) && typeof error.code === 'string' ? error.code : 'unknown';
  if (isSchemaNotReadyError(error)) {
    console.error(`[facepay-api] ${label}: database schema not migrated`, code);
    return jsonError('SETUP_REQUIRED');
  }
  console.error(`[facepay-api] ${label}`, code);
  return jsonError('INTERNAL_ERROR');
}

export type RpcSuccessStatus = 200 | 201;

export const CONFIRM_INTENT_ALLOWED_KEYS = [
  'replayed',
  'message',
  'transaction_id',
  'reference',
  'amount',
  'transaction_status',
  'sender_balance',
  'sender_facepay_id',
  'recipient_facepay_id',
  'recipient_name',
  'recipient_role',
  'recipient_merchant_id',
  'completed_at',
  'intent_id',
  'intent_status',
  'request_id',
  'request_status',
] as const;

/**
 * Convert a Supabase RPC result (our SQL functions return {status, code, ...})
 * into a consistent JSON API response. Unknown codes are collapsed to
 * INTERNAL_ERROR so database details never leak to clients.
 * When `allowlist` is provided, only those keys are forwarded on success.
 */
export function rpcResultResponse(
  data: unknown,
  error: unknown,
  options: { successStatus?: RpcSuccessStatus; allowlist?: readonly string[] } = {}
): NextResponse {
  if (error) return rpcTransportErrorResponse(error);
  if (!isRecord(data)) return jsonError('INTERNAL_ERROR');

  const rawCode = data.code;
  const isError = data.status === 'error' || (typeof rawCode === 'string' && rawCode !== 'OK');
  if (isError) {
    const code: ErrorCode = normalizeErrorCode(rawCode);
    const message =
      isKnownErrorCode(rawCode) && typeof data.message === 'string' && data.message.trim()
        ? data.message
        : defaultMessageForError(code);
    return jsonError(code, message, {
      retryable: typeof data.retryable === 'boolean' ? data.retryable : undefined,
      extra: {
        intent_id: data.intent_id,
        intent_status: data.intent_status,
        request_id: data.request_id,
        request_status: data.request_status,
        reference: data.reference,
        step: data.step,
      },
    });
  }

  let payload: Record<string, unknown>;
  if (options.allowlist) {
    payload = {};
    for (const key of options.allowlist) {
      if (Object.prototype.hasOwnProperty.call(data, key) && data[key] !== undefined) {
        payload[key] = data[key];
      }
    }
  } else {
    payload = { ...data };
    delete payload.status;
  }
  return jsonOk(payload, options.successStatus ?? 200);
}

export type JsonBodyResult =
  | { ok: true; body: Record<string, unknown> }
  | { ok: false; response: NextResponse };

/**
 * Read a JSON object body with a content-type check and size cap.
 * Requires application/json, which (together with same-site cookies and no
 * CORS approval) prevents simple cross-origin form posts.
 */
export async function readJsonBody(
  request: Request,
  options: { allowEmpty?: boolean; maxBytes?: number } = {}
): Promise<JsonBodyResult> {
  const contentType = request.headers.get('content-type') ?? '';
  if (!contentType.toLowerCase().startsWith('application/json')) {
    return {
      ok: false,
      response: jsonError('INVALID_REQUEST', 'Requests must use application/json.'),
    };
  }

  let text: string;
  try {
    text = await request.text();
  } catch {
    return { ok: false, response: jsonError('INVALID_REQUEST', 'Request body could not be read.') };
  }

  const maxBytes = options.maxBytes ?? 32768;
  if (new TextEncoder().encode(text).length > maxBytes) {
    return { ok: false, response: jsonError('INVALID_REQUEST', 'Request body is too large.') };
  }

  if (!text.trim()) {
    if (options.allowEmpty) return { ok: true, body: {} };
    return { ok: false, response: jsonError('INVALID_REQUEST', 'A JSON request body is required.') };
  }

  try {
    const parsed: unknown = JSON.parse(text);
    if (!isRecord(parsed)) {
      return { ok: false, response: jsonError('INVALID_REQUEST', 'Request body must be a JSON object.') };
    }
    return { ok: true, body: parsed };
  } catch {
    return { ok: false, response: jsonError('INVALID_REQUEST', 'Request body is not valid JSON.') };
  }
}

/** Returns a 429 response when the key is over its window, otherwise null. */
export function enforceRateLimit(key: string, limit: number, windowMs: number): NextResponse | null {
  const result = rateLimiter.check(key, limit, windowMs);
  if (result.allowed) return null;
  return jsonError('RATE_LIMITED', undefined, {
    headers: { 'Retry-After': String(result.retryAfterSeconds) },
  });
}
