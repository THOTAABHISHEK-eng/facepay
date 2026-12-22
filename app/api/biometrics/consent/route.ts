import { authorize } from '@/lib/server-auth';
import { enforceRateLimit, jsonError, readJsonBody, rpcResultResponse } from '@/lib/api';
import { parseConsentPayload } from '@/lib/validation';

export const dynamic = 'force-dynamic';

/** Records explicit consent required before biometric enrollment and payment. */
export async function POST(request: Request) {
  const auth = await authorize(['customer']);
  if (!auth.ok) return jsonError(auth.code, auth.message);

  const limited = enforceRateLimit(`biometric-consent:${auth.user.id}`, 20, 60_000);
  if (limited) return limited;

  const body = await readJsonBody(request, { allowEmpty: true });
  if (!body.ok) return body.response;

  const parsed = parseConsentPayload(body.body);
  if (!parsed.ok) return jsonError(parsed.code, parsed.message);

  const { data, error } = await auth.supabase.rpc('give_biometric_consent', {
    p_version: parsed.value.version,
  });

  return rpcResultResponse(data, error);
}
