import { authorize } from '@/lib/server-auth';
import { enforceRateLimit, jsonError, readJsonBody, rpcResultResponse } from '@/lib/api';
import { parseIssueChallengePayload } from '@/lib/validation';

export const dynamic = 'force-dynamic';

const CHALLENGE_ALLOWLIST = ['purpose', 'challenge', 'liveness_cue', 'expires_at'] as const;

export async function POST(request: Request) {
  const auth = await authorize(['customer']);
  if (!auth.ok) return jsonError(auth.code, auth.message);

  const limited = enforceRateLimit(`biometrics-challenge:${auth.user.id}`, 30, 60_000);
  if (limited) return limited;

  const body = await readJsonBody(request);
  if (!body.ok) return body.response;

  const parsed = parseIssueChallengePayload(body.body);
  if (!parsed.ok) return jsonError(parsed.code, parsed.message);

  const { data, error } = await auth.supabase.rpc('issue_biometric_challenge', {
    p_purpose: parsed.value.purpose,
    p_intent_id: parsed.value.intent_id,
  });

  return rpcResultResponse(data, error, { allowlist: CHALLENGE_ALLOWLIST });
}
