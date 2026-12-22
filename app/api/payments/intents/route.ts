import { authorize } from '@/lib/server-auth';
import { enforceRateLimit, jsonError, readJsonBody, rpcResultResponse } from '@/lib/api';
import { parseCreateIntentPayload } from '@/lib/validation';

export const dynamic = 'force-dynamic';

/**
 * Creates a server-owned payment intent for review. Amount and recipient are
 * validated server-side (or bound by a merchant request token). The returned
 * one-time challenge is only used for the confirmation of this review.
 */
export async function POST(request: Request) {
  const auth = await authorize(['customer']);
  if (!auth.ok) return jsonError(auth.code, auth.message);

  const limited = enforceRateLimit(`intent-create:${auth.user.id}`, 30, 60_000);
  if (limited) return limited;

  const body = await readJsonBody(request);
  if (!body.ok) return body.response;

  const parsed = parseCreateIntentPayload(body.body);
  if (!parsed.ok) return jsonError(parsed.code, parsed.message);

  const { data, error } = await auth.supabase.rpc('create_payment_intent', {
    p_recipient_facepay_id: parsed.value.recipient_facepay_id,
    p_amount: parsed.value.amount,
    p_note: parsed.value.note,
    p_request_token: parsed.value.request_token,
  });

  return rpcResultResponse(data, error, { successStatus: 201 });
}
