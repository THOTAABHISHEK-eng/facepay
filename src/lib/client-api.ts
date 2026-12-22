// Browser-side JSON API client. All calls are same-origin and use the
// Supabase auth cookies managed by @supabase/ssr.
import { defaultMessageForError, normalizeErrorCode, type ErrorCode } from './errors';

export type ApiResult<T> =
  | { ok: true; data: T }
  | {
      ok: false;
      code: ErrorCode;
      message: string;
      status: number;
      retryable?: boolean;
      step?: string;
    };

export type ApiRequestOptions = {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  body?: unknown;
  signal?: AbortSignal;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export async function apiRequest<T = Record<string, unknown>>(
  path: string,
  options: ApiRequestOptions = {}
): Promise<ApiResult<T>> {
  try {
    const headers: Record<string, string> = { Accept: 'application/json' };
    let serialized: string | undefined;
    const method = options.method ?? (options.body !== undefined ? 'POST' : 'GET');
    if (options.body !== undefined) {
      headers['Content-Type'] = 'application/json';
      serialized = JSON.stringify(options.body);
    }

    const response = await fetch(path, {
      method,
      headers,
      body: serialized,
      credentials: 'same-origin',
      cache: 'no-store',
      signal: options.signal,
    });

    let json: unknown = null;
    try {
      json = await response.json();
    } catch {
      json = null;
    }

    if (response.ok && isRecord(json) && json.ok === true) {
      return { ok: true, data: json as T };
    }

    const code = normalizeErrorCode(isRecord(json) ? json.code : undefined);
    const message =
      isRecord(json) && typeof json.message === 'string' && json.message.trim()
        ? json.message
        : defaultMessageForError(code);
    const retryable = isRecord(json) && typeof json.retryable === 'boolean' ? json.retryable : undefined;
    const step = isRecord(json) && typeof json.step === 'string' ? json.step : undefined;
    return { ok: false, code, message, status: response.status, retryable, step };
  } catch (error) {
    if (isRecord(error) && error.name === 'AbortError') {
      return { ok: false, code: 'STATUS_UNKNOWN', message: 'Request was cancelled.', status: 0 };
    }
    return {
      ok: false,
      code: 'STATUS_UNKNOWN',
      message: 'Could not reach FacePay. Check your connection and the payment status before retrying.',
      status: 0,
    };
  }
}

export const apiGet = <T = Record<string, unknown>>(path: string, signal?: AbortSignal) =>
  apiRequest<T>(path, { method: 'GET', signal });

export const apiPost = <T = Record<string, unknown>>(path: string, body: unknown) =>
  apiRequest<T>(path, { method: 'POST', body });

export const apiPatch = <T = Record<string, unknown>>(path: string, body: unknown) =>
  apiRequest<T>(path, { method: 'PATCH', body });

export const apiDelete = <T = Record<string, unknown>>(path: string) =>
  apiRequest<T>(path, { method: 'DELETE' });
