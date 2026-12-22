import { authorize } from '@/lib/server-auth';
import { enforceRateLimit, jsonError, rpcResultResponse } from '@/lib/api';
import { isUuid } from '@/lib/fpc';

export const dynamic = 'force-dynamic';

export async function DELETE(_request: Request, { params }: { params: { id: string } }) {
  const auth = await authorize(['merchant']);
  if (!auth.ok) return jsonError(auth.code, auth.message);

  if (!isUuid(params.id)) return jsonError('NOT_FOUND', 'Payment request not found.');

  const limited = enforceRateLimit(`merchant-request-cancel:${auth.user.id}`, 60, 60_000);
  if (limited) return limited;

  const { data, error } = await auth.supabase.rpc('cancel_collection_request', {
    p_request_id: params.id,
  });

  return rpcResultResponse(data, error);
}
