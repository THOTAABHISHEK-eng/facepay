import { authorize } from '@/lib/server-auth';
import { enforceRateLimit, jsonError, jsonOk, readJsonBody, rpcResultResponse } from '@/lib/api';
import { isPlainObject, parseHandLandmarksPayload } from '@/lib/validation';

export const dynamic = 'force-dynamic';

/**
 * Self-check against the caller's enrolled confirmation gesture. Used only for
 * revealing the signed-in customer's own balance, never for payment
 * authorization. The server classifies the gesture geometry and returns only a
 * boolean result.
 */
export async function POST(request: Request) {
  const auth = await authorize(['customer']);
  if (!auth.ok) return jsonError(auth.code, auth.message);

  const limited = enforceRateLimit(`biometric-gesture-self-check:${auth.user.id}`, 20, 60_000);
  if (limited) return limited;

  const body = await readJsonBody(request, { maxBytes: 24576 });
  if (!body.ok) return body.response;

  const parsed = parseHandLandmarksPayload(body.body);
  if (!parsed.ok) return jsonError(parsed.code, parsed.message);

  const { data, error } = await auth.supabase.rpc('verify_my_gesture', {
    p_landmarks: parsed.value.landmarks,
  });

  if (error) return rpcResultResponse(null, error);
  if (!isPlainObject(data)) {
    console.error('[facepay-api] unexpected gesture self-check response');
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
        : 'Gesture self-check only. Payment authorization requires intent-bound face, palm, and gesture verification.',
  });
}
