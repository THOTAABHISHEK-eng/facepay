import { authorize } from '@/lib/server-auth';
import { enforceRateLimit, jsonError, jsonOk, readJsonBody, rpcResultResponse } from '@/lib/api';
import { isPlainObject, parseVerifyPayload } from '@/lib/validation';

export const dynamic = 'force-dynamic';

/**
 * Self-check against the caller's own face template. The RPC's similarity
 * score is stripped: clients receive only a boolean and honest copy. This
 * informational result is never sent to payment confirmation; payments use
 * the separate intent-bound verification endpoints.
 */
export async function POST(request: Request) {
  const auth = await authorize(['customer']);
  if (!auth.ok) return jsonError(auth.code, auth.message);

  const limited = enforceRateLimit(`biometric-verify:${auth.user.id}`, 20, 60_000);
  if (limited) return limited;

  const body = await readJsonBody(request, { maxBytes: 24576 });
  if (!body.ok) return body.response;

  const parsed = parseVerifyPayload(body.body);
  if (!parsed.ok) return jsonError(parsed.code, parsed.message);

  const { data, error } = await auth.supabase.rpc('verify_my_face', {
    p_embedding: parsed.value.embedding,
    p_threshold: 0.92,
  });

  if (error) return rpcResultResponse(null, error);
  if (!isPlainObject(data)) {
    console.error('[facepay-api] unexpected face verify response');
    return jsonError('INTERNAL_ERROR');
  }
  if (data.status === 'error' || (typeof data.code === 'string' && data.code !== 'OK')) {
    return rpcResultResponse(data, null);
  }

  return jsonOk({
    matched: data.matched === true,
    demo_only: true,
    message:
      typeof data.message === 'string' && data.message.trim()
        ? data.message
        : 'Face self-check only. Payment authorization requires intent-bound face, palm, and gesture verification.',
  });
}
