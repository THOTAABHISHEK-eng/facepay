-- Create wallets table
-- Stores FacePay Coin balances (FPC - demo currency)
-- Balance is derived from ledger_entries, not stored independently
CREATE TABLE public.wallets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE UNIQUE,
  total_earned INTEGER DEFAULT 0,
  total_spent INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Enable RLS on wallets table
ALTER TABLE public.wallets ENABLE ROW LEVEL SECURITY;

-- Users can only view their own wallet
CREATE POLICY "Users view own wallet" ON wallets
  FOR SELECT USING (auth.uid() = user_id);

-- No direct updates to wallet balances (handled via ledger transactions)
CREATE POLICY "No direct wallet updates" ON wallets
  FOR UPDATE WITH CHECK (false);