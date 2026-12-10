-- Create wallets table
-- Stores FacePay Coin balances (FPC - demo currency)
-- Balance is stored as a generated column derived from total_earned - total_spent
CREATE TABLE IF NOT EXISTS public.wallets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE UNIQUE NOT NULL,
  total_earned INTEGER NOT NULL DEFAULT 0 CHECK (total_earned >= 0),
  total_spent INTEGER NOT NULL DEFAULT 0 CHECK (total_spent >= 0),
  balance INTEGER GENERATED ALWAYS AS (total_earned - total_spent) STORED,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT wallets_non_negative_balance CHECK (total_earned >= total_spent)
);

-- Enable RLS on wallets table
ALTER TABLE public.wallets ENABLE ROW LEVEL SECURITY;

-- Users can only view their own wallet
CREATE POLICY "Users view own wallet" ON public.wallets
  FOR SELECT USING (auth.uid() = user_id);

-- Admins can view all wallets
CREATE POLICY "Admins view all wallets" ON public.wallets
  FOR SELECT USING (public.is_admin());

-- No direct client updates to wallet balances (handled via SECURITY DEFINER RPC functions)
CREATE POLICY "No direct wallet updates" ON public.wallets
  FOR UPDATE USING (false) WITH CHECK (false);
