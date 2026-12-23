import { authorize } from '@/lib/server-auth';
import { CONFIRM_INTENT_ALLOWED_KEYS, enforceRateLimit, jsonError, readJsonBody, rpcResultResponse } from '@/lib/api';
import { isUuid } from '@/lib/fpc';
import { parseConfirmIntentPayload } from '@/lib/validation';

export const dynamic = 'force-dynamic';

/**
 * Confirms a reviewed payment intent. Authorization comes only from the
 * authenticated session, the server-issued one-time challenge, the immutable
 * server-side intent, the payer-scoped idempotency key, and the three
 * server-recorded face -> palm -> gesture verification proofs. Client-supplied
 * biometric or gesture flags are rejected and never reach the database.
 */
export async function POST(request: Request, { params }: { params: { id: string } }) {
  const auth = await authorize(['customer']);
  if (!auth.ok) return jsonError(auth.code, auth.message);

  if (!isUuid(params.id)) return jsonError('NOT_FOUND', 'Payment not found.');

  const limited = enforceRateLimit(`intent-confirm:${auth.user.id}`, 30, 60_000);
  if (limited) return limited;

  const body = await readJsonBody(request);
  if (!body.ok) return body.response;

  const parsed = parseConfirmIntentPayload(body.body);
  if (!parsed.ok) return jsonError(parsed.code, parsed.message);

  const { data, error } = await auth.supabase.rpc('confirm_payment_intent', {
    p_intent_id: params.id,
    p_challenge: parsed.value.challenge,
    p_idempotency_key: parsed.value.idempotency_key,
  });

  return rpcResultResponse(data, error, { allowlist: CONFIRM_INTENT_ALLOWED_KEYS });
}
