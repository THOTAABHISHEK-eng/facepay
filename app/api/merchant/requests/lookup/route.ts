import { authorize } from '@/lib/server-auth';
import { enforceRateLimit, jsonError, readJsonBody, rpcResultResponse } from '@/lib/api';
import { parseLookupTokenPayload } from '@/lib/validation';

export const dynamic = 'force-dynamic';

/**
 * Resolves an opaque merchant request token sent in a JSON body (kept out of
 * URLs for this API call). Only public-safe merchant details and request
 * state are returned; tokens are never accepted from query strings here.
 */
export async function POST(request: Request) {
  const auth = await authorize(['customer', 'merchant']);
  if (!auth.ok) return jsonError(auth.code, auth.message);

  const limited = enforceRateLimit(`request-lookup:${auth.user.id}`, 90, 60_000);
  if (limited) return limited;

  const body = await readJsonBody(request);
  if (!body.ok) return body.response;

  const parsed = parseLookupTokenPayload(body.body);
  if (!parsed.ok) return jsonError(parsed.code, parsed.message);

  const { data, error } = await auth.supabase.rpc('get_collection_request_by_token', {
    p_token: parsed.value.token,
  });

  return rpcResultResponse(data, error);
}
