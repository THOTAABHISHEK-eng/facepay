// Browser Supabase client (cookie-backed via @supabase/ssr).
// Server API routes use '@/lib/supabase-server' instead.
import { createBrowserClient } from '@supabase/ssr';

let browserClient: ReturnType<typeof createBrowserClient> | null = null;

export function createBrowserSupa() {
  if (browserClient) return browserClient;
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !supabaseAnonKey) {
    throw new Error('FacePay sign-in is not configured.');
  }
  browserClient = createBrowserClient(supabaseUrl, supabaseAnonKey);
  return browserClient;
}

export type {
  ActivityItem,
  ConfirmIntentResponse,
  CreateIntentResponse,
  CreateCollectionRequestResponse,
  CreatedPaymentIntent,
  DeleteFaceResponse,
  EnrollFaceResponse,
  FaceMatch,
  GetIntentResponse,
  LookupCollectionRequestResponse,
  MeResponse,
  MerchantRequestRecord,
  MerchantRequestsResponse,
  PaymentIntentView,
  Profile,
  PublicCollectionRequest,
  ReceiptResponse,
  ReceiptTransaction,
  Recipient,
  TransactionsResponse,
  VerifyFaceResponse,
  Wallet,
} from './types';
