import { authorize } from '@/lib/server-auth';
import { enforceRateLimit, jsonError, readJsonBody, rpcResultResponse } from '@/lib/api';
import { isUuid } from '@/lib/fpc';
import { parseHandLandmarksPayload } from '@/lib/validation';

export const dynamic = 'force-dynamic';

/**
 * Step 2 of 3: verifies the payer's open-palm hand landmarks against their
 * enrolled palm descriptor for one payment intent. Requires a valid face
 * proof first; the server classifies geometry and records a one-time proof.
 */
export async function POST(request: Request, { params }: { params: { id: string } }) {
  const auth = await authorize(['customer']);
  if (!auth.ok) return jsonError(auth.code, auth.message);

  if (!isUuid(params.id)) return jsonError('NOT_FOUND', 'Payment not found.');

  const limited = enforceRateLimit(`intent-verify-palm:${auth.user.id}`, 30, 60_000);
  if (limited) return limited;

  const body = await readJsonBody(request, { maxBytes: 24576 });
  if (!body.ok) return body.response;

  const parsed = parseHandLandmarksPayload(body.body);
  if (!parsed.ok) return jsonError(parsed.code, parsed.message);

  const { data, error } = await auth.supabase.rpc('verify_payment_palm', {
    p_intent_id: params.id,
    p_landmarks: parsed.value.landmarks,
    p_challenge: parsed.value.challenge,
  });

  return rpcResultResponse(data, error, { allowlist: ['step', 'verified', 'next_step', 'expires_at'] });
}
