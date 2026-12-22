import { authorize } from '@/lib/server-auth';
import { enforceRateLimit, jsonError, rpcResultResponse } from '@/lib/api';
import { parseLimitQuery } from '@/lib/validation';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const auth = await authorize();
  if (!auth.ok) return jsonError(auth.code, auth.message);

  const limited = enforceRateLimit(`transactions-list:${auth.user.id}`, 90, 60_000);
  if (limited) return limited;

  const url = new URL(request.url);
  const parsed = parseLimitQuery(url.searchParams.get('limit'), 20, 50);
  if (!parsed.ok) return jsonError(parsed.code, parsed.message);

  const { data, error } = await auth.supabase.rpc('list_my_transactions', {
    p_limit: parsed.value,
  });

  return rpcResultResponse(data, error);
}
