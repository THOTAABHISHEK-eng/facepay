import { authorize } from '@/lib/server-auth';
import { enforceRateLimit, jsonError, readJsonBody, rpcResultResponse } from '@/lib/api';
import { isUuid } from '@/lib/fpc';
import { parseHandLandmarksPayload } from '@/lib/validation';

export const dynamic = 'force-dynamic';

/**
 * Step 3 of 3: server-classifies a deliberate thumbs-up or open-palm
 * confirmation gesture for one payment intent. Requires valid face and palm
 * proofs first; the server records a one-time gesture proof.
 */
export async function POST(request: Request, { params }: { params: { id: string } }) {
  const auth = await authorize(['customer']);
  if (!auth.ok) return jsonError(auth.code, auth.message);

  if (!isUuid(params.id)) return jsonError('NOT_FOUND', 'Payment not found.');

  const limited = enforceRateLimit(`intent-verify-gesture:${auth.user.id}`, 30, 60_000);
  if (limited) return limited;

  const body = await readJsonBody(request, { maxBytes: 24576 });
  if (!body.ok) return body.response;

  const parsed = parseHandLandmarksPayload(body.body);
  if (!parsed.ok) return jsonError(parsed.code, parsed.message);

  const { data, error } = await auth.supabase.rpc('verify_payment_gesture', {
    p_intent_id: params.id,
    p_landmarks: parsed.value.landmarks,
    p_challenge: parsed.value.challenge,
  });

  return rpcResultResponse(data, error, { allowlist: ['step', 'verified', 'gesture', 'next_step', 'expires_at'] });
}
