import { authorize } from '@/lib/server-auth';
import { enforceRateLimit, jsonError, readJsonBody, rpcResultResponse } from '@/lib/api';
import { parseEnrollPayload } from '@/lib/validation';

export const dynamic = 'force-dynamic';

/**
 * Stores the mandatory face template after explicit consent. The database
 * replaces any prior template (one current template per user). Embeddings are
 * forwarded over the authenticated request, never logged, and are checked
 * server-side during intent-bound payment verification.
 */
export async function POST(request: Request) {
  const auth = await authorize(['customer']);
  if (!auth.ok) return jsonError(auth.code, auth.message);

  const limited = enforceRateLimit(`biometric-enroll:${auth.user.id}`, 10, 60_000);
  if (limited) return limited;

  const body = await readJsonBody(request, { maxBytes: 24576 });
  if (!body.ok) return body.response;

  const parsed = parseEnrollPayload(body.body);
  if (!parsed.ok) return jsonError(parsed.code, parsed.message);

  const { data, error } = await auth.supabase.rpc('enroll_face', {
    p_embedding: parsed.value.embedding,
    p_model_version: parsed.value.model_version,
    p_sample_count: parsed.value.sample_count,
  });

  return rpcResultResponse(data, error);
}
