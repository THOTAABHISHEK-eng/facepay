import { createBrowserClient, createServerClient } from '@supabase/ssr';

export const createBrowserSupa = () => {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );
};

export const createServerSupa = () => {
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        get: () => undefined,
      },
    }
  );
};

export type Profile = {
  id: string;
  full_name: string | null;
  email: string | null;
  phone: string | null;
  role: 'customer' | 'merchant' | 'admin';
  business_name: string | null;
  business_category: string | null;
  merchant_id: string | null;
  facepay_id: string | null;
  face_enrolled: boolean;
  face_model_version: number;
  payment_finish_gesture: 'thumbs_up' | 'closed_fist' | 'hold_still';
  created_at: string;
  updated_at: string;
};

export type Wallet = {
  id: string;
  user_id: string;
  balance: number;
  total_earned: number;
  total_spent: number;
  created_at: string;
  updated_at: string;
};

export type TransactionSummary = {
  id: string;
  from_user_id: string | null;
  to_user_id: string | null;
  merchant_id: string | null;
  amount: number;
  status: 'pending' | 'success' | 'failed';
  created_at: string;
};

export type PaymentSession = {
  id: string;
  payer_user_id: string;
  payee_user_id: string | null;
  merchant_id: string | null;
  amount: number;
  status: 'pending' | 'confirmed' | 'completed' | 'failed';
  gesture_verified: boolean;
  expires_at: string;
  created_at: string;
};
