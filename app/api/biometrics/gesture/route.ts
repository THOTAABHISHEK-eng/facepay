import { authorize } from '@/lib/server-auth';
import { enforceRateLimit, jsonError, readJsonBody, rpcResultResponse } from '@/lib/api';
import { parseEnrollGesturePayload } from '@/lib/validation';

export const dynamic = 'force-dynamic';

const ENROLL_GESTURE_ALLOWLIST = [
  'gesture_enrolled',
  'gesture_type',
  'model_version',
  'enrolled_at',
] as const;

const DELETE_GESTURE_ALLOWLIST = ['message'] as const;

export async function POST(request: Request) {
  const auth = await authorize(['customer']);
  if (!auth.ok) return jsonError(auth.code, auth.message);

  const limited = enforceRateLimit(`biometrics-gesture-enroll:${auth.user.id}`, 15, 60_000);
  if (limited) return limited;

  const body = await readJsonBody(request, { maxBytes: 24576 });
  if (!body.ok) return body.response;

  const parsed = parseEnrollGesturePayload(body.body);
  if (!parsed.ok) return jsonError(parsed.code, parsed.message);

  const { data, error } = await auth.supabase.rpc('enroll_gesture', {
    p_landmarks: parsed.value.landmarks,
    p_challenge: parsed.value.challenge,
    p_model_version: parsed.value.model_version,
  });

  return rpcResultResponse(data, error, { allowlist: ENROLL_GESTURE_ALLOWLIST });
}

export async function DELETE() {
  const auth = await authorize(['customer']);
  if (!auth.ok) return jsonError(auth.code, auth.message);

  const limited = enforceRateLimit(`biometrics-gesture-delete:${auth.user.id}`, 10, 60_000);
  if (limited) return limited;

  const { data, error } = await auth.supabase.rpc('delete_my_gesture');
  return rpcResultResponse(data, error, { allowlist: DELETE_GESTURE_ALLOWLIST });
}
