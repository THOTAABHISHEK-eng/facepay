import { authorize } from '@/lib/server-auth';
import { enforceRateLimit, jsonError, readJsonBody, rpcResultResponse } from '@/lib/api';
import { isUuid } from '@/lib/fpc';
import { parseVerifyPayload } from '@/lib/validation';

export const dynamic = 'force-dynamic';

/**
 * Step 1 of 3: verifies the payer's face embedding against their enrolled
 * template for one payment intent. The server decides the result and records
 * a short-lived, one-time verification proof bound to the intent.
 */
export async function POST(request: Request, { params }: { params: { id: string } }) {
  const auth = await authorize(['customer']);
  if (!auth.ok) return jsonError(auth.code, auth.message);

  if (!isUuid(params.id)) return jsonError('NOT_FOUND', 'Payment not found.');

  const limited = enforceRateLimit(`intent-verify-face:${auth.user.id}`, 30, 60_000);
  if (limited) return limited;

  const body = await readJsonBody(request, { maxBytes: 24576 });
  if (!body.ok) return body.response;

  const parsed = parseVerifyPayload(body.body);
  if (!parsed.ok) return jsonError(parsed.code, parsed.message);

  const { data, error } = await auth.supabase.rpc('verify_payment_face', {
    p_intent_id: params.id,
    p_embedding: parsed.value.embedding,
    p_challenge: parsed.value.challenge,
  });

  return rpcResultResponse(data, error, { allowlist: ['step', 'verified', 'next_step', 'expires_at'] });
}
