import { authorize } from '@/lib/server-auth';
import { enforceRateLimit, jsonError, readJsonBody, rpcResultResponse } from '@/lib/api';
import { parseEnrollPalmPayload } from '@/lib/validation';

export const dynamic = 'force-dynamic';

/**
 * Stores the mandatory palm template after explicit consent. The database
 * derives a rotation/scale-normalised 42-value descriptor server-side from 21
 * open-palm hand landmarks; raw camera frames are never uploaded or stored.
 */
export async function POST(request: Request) {
  const auth = await authorize(['customer']);
  if (!auth.ok) return jsonError(auth.code, auth.message);

  const limited = enforceRateLimit(`biometric-palm-enroll:${auth.user.id}`, 10, 60_000);
  if (limited) return limited;

  const body = await readJsonBody(request, { maxBytes: 24576 });
  if (!body.ok) return body.response;

  const parsed = parseEnrollPalmPayload(body.body);
  if (!parsed.ok) return jsonError(parsed.code, parsed.message);

  const { data, error } = await auth.supabase.rpc('enroll_palm', {
    p_landmarks: parsed.value.landmarks,
    p_model_version: parsed.value.model_version,
    p_sample_count: parsed.value.sample_count,
  });

  return rpcResultResponse(data, error);
}

/** Deletes the caller's palm template only; biometric consent stays active. */
export async function DELETE() {
  const auth = await authorize(['customer']);
  if (!auth.ok) return jsonError(auth.code, auth.message);

  const limited = enforceRateLimit(`biometric-palm-delete:${auth.user.id}`, 20, 60_000);
  if (limited) return limited;

  const { data, error } = await auth.supabase.rpc('delete_my_palm', {});

  return rpcResultResponse(data, error);
}
