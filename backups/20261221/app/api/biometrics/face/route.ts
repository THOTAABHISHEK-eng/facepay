import { authorize } from '@/lib/server-auth';
import { enforceRateLimit, jsonError, rpcResultResponse } from '@/lib/api';

export const dynamic = 'force-dynamic';

/**
 * Deletes any optional face demo template for the caller and revokes biometric
 * consent. Safe to call when no template exists or consent was never given.
 */
export async function DELETE() {
  const auth = await authorize();
  if (!auth.ok) return jsonError(auth.code, auth.message);

  const limited = enforceRateLimit(`biometric-delete:${auth.user.id}`, 20, 60_000);
  if (limited) return limited;

  const { data, error } = await auth.supabase.rpc('delete_my_face', {});

  return rpcResultResponse(data, error);
}
