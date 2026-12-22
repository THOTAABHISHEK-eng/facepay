import { NextResponse } from 'next/server';
import { createServerSupabase } from '@/lib/supabase-server';
import { sanitizeNextPath } from '@/lib/validation';

export const dynamic = 'force-dynamic';

const OTP_TYPES = ['signup', 'invite', 'magiclink', 'recovery', 'email_change', 'email'] as const;
type AllowedOtpType = (typeof OTP_TYPES)[number];

function isAllowedOtpType(value: string | null): value is AllowedOtpType {
  return value !== null && (OTP_TYPES as readonly string[]).includes(value);
}

function redirectNoStore(url: URL) {
  const response = NextResponse.redirect(url);
  response.headers.set('Cache-Control', 'private, no-store, max-age=0');
  return response;
}

/**
 * Auth callback for email confirmation and password-recovery links.
 * Exchanges a PKCE code or verifies a token hash, then redirects only to a
 * validated same-origin path. Failures redirect to /login with a fixed code.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const next = sanitizeNextPath(url.searchParams.get('next')) ?? '/login';
  const failure = () => redirectNoStore(new URL('/login?error=link', url.origin));

  if (url.searchParams.get('error') || url.searchParams.get('error_description')) {
    return failure();
  }

  const code = url.searchParams.get('code');
  const tokenHash = url.searchParams.get('token_hash');
  const type = url.searchParams.get('type');

  if (!code && !(tokenHash && isAllowedOtpType(type))) return failure();

  try {
    const supabase = createServerSupabase();
    if (code) {
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      if (!error) return redirectNoStore(new URL(next, url.origin));
      return failure();
    }
    if (tokenHash && isAllowedOtpType(type)) {
      const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type });
      if (!error) return redirectNoStore(new URL(next, url.origin));
      return failure();
    }
    return failure();
  } catch (error) {
    console.error('[facepay-auth] callback failed', error instanceof Error ? error.name : 'unknown');
    return failure();
  }
}
