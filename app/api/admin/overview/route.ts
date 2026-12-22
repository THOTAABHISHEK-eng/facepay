import { authorize } from '@/lib/server-auth';
import { enforceRateLimit, jsonError, jsonOk, queryFailureResponse } from '@/lib/api';
import { isIntentOpen, isRequestOpen, isTransactionCompleted } from '@/lib/payments';
import type {
  AdminAccount,
  AdminAuditEvent,
  AdminIntent,
  AdminRequest,
  AdminTransaction,
} from '@/lib/types';

export const dynamic = 'force-dynamic';

/**
 * Read-only, least-data admin overview. Every query selects an explicit
 * allowlist of operational columns: no emails, phones, consent details,
 * request tokens, payment challenges, embeddings, wallet IDs or audit
 * metadata are returned. All data is read through the admin's RLS session.
 */
export async function GET() {
  const auth = await authorize(['admin']);
  if (!auth.ok) return jsonError(auth.code, auth.message);

  const limited = enforceRateLimit(`admin-overview:${auth.user.id}`, 60, 60_000);
  if (limited) return limited;

  const [profilesRes, walletsRes, transactionsRes, intentsRes, requestsRes, auditRes] = await Promise.all([
    auth.supabase
      .from('profiles')
      .select('id, full_name, business_name, role, facepay_id, merchant_id, face_enrolled, created_at')
      .order('created_at', { ascending: false })
      .limit(500),
    auth.supabase.from('wallets').select('balance').limit(1000),
    auth.supabase
      .from('transactions')
      .select('id, amount, status, from_user_id, to_user_id, merchant_id, intent_id, created_at')
      .order('created_at', { ascending: false })
      .limit(200),
    auth.supabase
      .from('payment_intents')
      .select('id, reference, payer_user_id, payee_user_id, amount, status, failure_code, request_id, created_at, consumed_at, expires_at')
      .order('created_at', { ascending: false })
      .limit(200),
    auth.supabase
      .from('merchant_collection_requests')
      .select('id, merchant_id, amount, note, status, completed_transaction_id, expires_at, completed_at, cancelled_at, created_at')
      .order('created_at', { ascending: false })
      .limit(200),
    auth.supabase
      .from('audit_events')
      .select('id, actor_user_id, actor_role, event_type, object_type, object_id, outcome, reason, correlation_id, created_at')
      .order('created_at', { ascending: false })
      .limit(200),
  ]);

  const failed = [profilesRes, walletsRes, transactionsRes, intentsRes, requestsRes, auditRes].find(
    (result) => Boolean(result.error)
  );
  if (failed?.error) {
    return queryFailureResponse(failed.error, 'admin overview query failed');
  }

  const accounts = (profilesRes.data ?? []) as AdminAccount[];
  const wallets = (walletsRes.data ?? []) as Array<{ balance: number | null }>;
  const transactions = (transactionsRes.data ?? []) as AdminTransaction[];
  const intents = (intentsRes.data ?? []) as AdminIntent[];
  const requests = (requestsRes.data ?? []) as AdminRequest[];
  const auditEvents = (auditRes.data ?? []) as AdminAuditEvent[];

  const now = Date.now();
  const summary = {
    accounts: accounts.length,
    customers: accounts.filter((account) => account.role === 'customer').length,
    merchants: accounts.filter((account) => account.role === 'merchant').length,
    admins: accounts.filter((account) => account.role === 'admin').length,
    transactions: transactions.length,
    completed_volume_fpc: transactions.reduce(
      (total, tx) => (isTransactionCompleted(tx.status) ? total + Number(tx.amount || 0) : total),
      0
    ),
    open_intents: intents.filter((intent) => isIntentOpen(intent.status)).length,
    open_requests: requests.filter(
      (request) => isRequestOpen(request.status) && Date.parse(request.expires_at) > now
    ).length,
    audit_events: auditEvents.length,
    total_simulated_fpc: wallets.reduce((total, wallet) => total + Number(wallet.balance || 0), 0),
  };

  return jsonOk({
    read_only: true,
    generated_at: new Date().toISOString(),
    accounts,
    transactions,
    intents,
    requests,
    audit_events: auditEvents,
    summary,
  });
}
