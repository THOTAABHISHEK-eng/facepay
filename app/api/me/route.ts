import { authorize, PROFILE_COLUMNS, WALLET_COLUMNS } from '@/lib/server-auth';
import { enforceRateLimit, jsonError, jsonOk, queryFailureResponse, readJsonBody } from '@/lib/api';
import { SIMULATION_NOTICE } from '@/lib/fpc';
import { parseUpdateProfilePayload } from '@/lib/validation';

export const dynamic = 'force-dynamic';

export async function GET() {
  const auth = await authorize();
  if (!auth.ok) return jsonError(auth.code, auth.message);

  const { data: wallet, error: walletError } = await auth.supabase
    .from('wallets')
    .select(WALLET_COLUMNS)
    .eq('user_id', auth.user.id)
    .maybeSingle();

  if (walletError) {
    return queryFailureResponse(walletError, 'wallet lookup failed');
  }

  return jsonOk({
    profile: auth.profile,
    wallet: wallet ?? null,
    simulation_notice: SIMULATION_NOTICE,
    server_time: new Date().toISOString(),
  });
}

export async function PATCH(request: Request) {
  const auth = await authorize();
  if (!auth.ok) return jsonError(auth.code, auth.message);

  const limited = enforceRateLimit(`me-patch:${auth.user.id}`, 30, 60_000);
  if (limited) return limited;

  const body = await readJsonBody(request);
  if (!body.ok) return body.response;

  const parsed = parseUpdateProfilePayload(body.body, auth.profile.role);
  if (!parsed.ok) return jsonError(parsed.code, parsed.message);

  const { data: profile, error } = await auth.supabase
    .from('profiles')
    .update(parsed.value)
    .eq('id', auth.user.id)
    .select(PROFILE_COLUMNS)
    .single();

  if (error || !profile) {
    return queryFailureResponse(error, 'profile update failed');
  }

  return jsonOk({ profile });
}
