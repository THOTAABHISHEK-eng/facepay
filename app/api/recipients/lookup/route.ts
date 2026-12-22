import { authorize } from '@/lib/server-auth';
import { enforceRateLimit, jsonError, rpcResultResponse } from '@/lib/api';
import { parseRecipientLookupQuery } from '@/lib/validation';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const auth = await authorize(['customer', 'merchant']);
  if (!auth.ok) return jsonError(auth.code, auth.message);

  const limited = enforceRateLimit(`recipient-lookup:${auth.user.id}`, 60, 60_000);
  if (limited) return limited;

  const url = new URL(request.url);
  const parsed = parseRecipientLookupQuery(url.searchParams.get('facepay_id'));
  if (!parsed.ok) return jsonError(parsed.code, parsed.message);

  const { data, error } = await auth.supabase.rpc('lookup_recipient', {
    p_facepay_id: parsed.value,
  });

  return rpcResultResponse(data, error);
}
