import { authorize } from '@/lib/server-auth';
import { enforceRateLimit, jsonError, jsonOk, queryFailureResponse, readJsonBody, rpcResultResponse } from '@/lib/api';
import { parseCreateRequestPayload } from '@/lib/validation';
import { isRequestOpen } from '@/lib/payments';
import type { MerchantRequestRecord, RequestStatusCode } from '@/lib/types';

export const dynamic = 'force-dynamic';

const MERCHANT_REQUEST_COLUMNS =
  'id, token, amount, note, status, expires_at, created_at, completed_at, cancelled_at, completed_transaction_id';

export async function GET() {
  const auth = await authorize(['merchant']);
  if (!auth.ok) return jsonError(auth.code, auth.message);

  const limited = enforceRateLimit(`merchant-requests-list:${auth.user.id}`, 120, 60_000);
  if (limited) return limited;

  const { data, error } = await auth.supabase
    .from('merchant_collection_requests')
    .select(MERCHANT_REQUEST_COLUMNS)
    .eq('merchant_id', auth.user.id)
    .order('created_at', { ascending: false })
    .limit(50);

  if (error) {
    return queryFailureResponse(error, 'merchant requests lookup failed');
  }

  const now = Date.now();
  const requests: MerchantRequestRecord[] = ((data ?? []) as MerchantRequestRecord[]).map((row) => {
    const expired = isRequestOpen(row.status) && Date.parse(row.expires_at) <= now;
    const status: RequestStatusCode = expired ? 'expired' : row.status;
    return { ...row, status };
  });

  return jsonOk({ requests });
}

export async function POST(request: Request) {
  const auth = await authorize(['merchant']);
  if (!auth.ok) return jsonError(auth.code, auth.message);

  const limited = enforceRateLimit(`merchant-request-create:${auth.user.id}`, 30, 60_000);
  if (limited) return limited;

  const body = await readJsonBody(request);
  if (!body.ok) return body.response;

  const parsed = parseCreateRequestPayload(body.body);
  if (!parsed.ok) return jsonError(parsed.code, parsed.message);

  const { data, error } = await auth.supabase.rpc('create_collection_request', {
    p_amount: parsed.value.amount,
    p_reference: parsed.value.note,
    p_expires_minutes: parsed.value.expires_minutes,
  });

  return rpcResultResponse(data, error, { successStatus: 201 });
}
