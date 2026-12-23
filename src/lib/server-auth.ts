// Server-side authentication/authorization context. Every protected API
// route resolves the user through Supabase Auth and reads the role from the
// database profile (never from user metadata or client input).
import { cache } from 'react';
import type { SupabaseClient, User } from '@supabase/supabase-js';
import { createServerSupabase } from './supabase-server';
import { isSchemaNotReadyError } from './db-errors';
import { defaultMessageForError, type ErrorCode } from './errors';
import type { Profile, Role } from './types';

export const PROFILE_COLUMNS =
  'id, full_name, email, phone, role, business_name, business_category, merchant_id, facepay_id, face_enrolled, face_model_version, palm_enrolled, palm_model_version, gesture_enrolled, gesture_model_version, gesture_enrolled_type, gesture_enrolled_at, payment_finish_gesture, biometric_consent_at, biometric_consent_version, biometric_consent_revoked_at, created_at, updated_at';

export const WALLET_COLUMNS = 'id, user_id, balance, total_earned, total_spent, created_at, updated_at';

export type AuthFailure = { ok: false; code: ErrorCode; message: string };
export type AuthSuccess = { ok: true; supabase: SupabaseClient; user: User; profile: Profile };
export type AuthResult = AuthSuccess | AuthFailure;

const loadAuthContext = cache(async (): Promise<AuthResult> => {
  let supabase: SupabaseClient;
  try {
    supabase = createServerSupabase();
  } catch (error) {
    console.error('[facepay-auth] server client unavailable', error instanceof Error ? error.name : 'unknown');
    return {
      ok: false,
      code: 'INTERNAL_ERROR',
      message: 'FacePay server configuration is incomplete.',
    };
  }

  let user: User | null = null;
  try {
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) {
      return {
        ok: false,
        code: 'AUTH_REQUIRED',
        message: defaultMessageForError('AUTH_REQUIRED'),
      };
    }
    user = data.user;
  } catch (error) {
    console.error('[facepay-auth] auth lookup failed', error instanceof Error ? error.name : 'unknown');
    return {
      ok: false,
      code: 'STATUS_UNKNOWN',
      message: 'FacePay authentication is temporarily unavailable. Try again shortly.',
    };
  }

  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select(PROFILE_COLUMNS)
    .eq('id', user.id)
    .single();

  if (profileError || !profile) {
    const profileErrorCode =
      profileError && typeof (profileError as { code?: unknown }).code === 'string'
        ? (profileError as { code: string }).code
        : 'unknown';
    if (profileError && isSchemaNotReadyError(profileError)) {
      console.error('[facepay-auth] profile lookup failed: database schema not migrated', profileErrorCode);
      return {
        ok: false,
        code: 'SETUP_REQUIRED',
        message: defaultMessageForError('SETUP_REQUIRED'),
      };
    }
    if (profileError) {
      console.error('[facepay-auth] profile lookup failed', profileErrorCode);
    }
    return {
      ok: false,
      code: 'INTERNAL_ERROR',
      message: 'Your account profile could not be loaded. Try again shortly.',
    };
  }

  const typedProfile = profile as unknown as Profile;
  return { ok: true, supabase, user, profile: typedProfile };
});

export async function authorize(allowedRoles?: readonly Role[]): Promise<AuthResult> {
  const result = await loadAuthContext();
  if (!result.ok) return result;
  if (allowedRoles && !allowedRoles.includes(result.profile.role)) {
    return {
      ok: false,
      code: 'FORBIDDEN_ROLE',
      message: defaultMessageForError('FORBIDDEN_ROLE'),
    };
  }
  return result;
}
