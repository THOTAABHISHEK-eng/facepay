import { authorize } from '@/lib/server-auth';
import { enforceRateLimit, jsonError, rpcResultResponse } from '@/lib/api';
import { isUuid } from '@/lib/fpc';

export const dynamic = 'force-dynamic';

export async function GET(_request: Request, { params }: { params: { id: string } }) {
  const auth = await authorize();
  if (!auth.ok) return jsonError(auth.code, auth.message);

  if (!isUuid(params.id)) return jsonError('NOT_FOUND', 'Payment not found.');

  const limited = enforceRateLimit(`intent-read:${auth.user.id}`, 90, 60_000);
  if (limited) return limited;

  const { data, error } = await auth.supabase.rpc('get_payment_intent', {
    p_intent_id: params.id,
  });

  return rpcResultResponse(data, error);
}

export async function DELETE(_request: Request, { params }: { params: { id: string } }) {
  const auth = await authorize(['customer']);
  if (!auth.ok) return jsonError(auth.code, auth.message);

  if (!isUuid(params.id)) return jsonError('NOT_FOUND', 'Payment not found.');

  const limited = enforceRateLimit(`intent-cancel:${auth.user.id}`, 60, 60_000);
  if (limited) return limited;

  const { data, error } = await auth.supabase.rpc('cancel_payment_intent', {
    p_intent_id: params.id,
  });

  return rpcResultResponse(data, error);
}
