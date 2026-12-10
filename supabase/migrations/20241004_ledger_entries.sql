-- Create ledger_entries table
-- The financial source of truth - every money movement creates ledger entries
-- Each transaction creates exactly two entries: one debit and one credit
CREATE TABLE public.ledger_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  transaction_id UUID UNIQUE REFERENCES transactions(id),
  wallet_id UUID REFERENCES wallets(id),
  user_id UUID REFERENCES profiles(id),
  entry_type TEXT NOT NULL CHECK (entry_type IN ('debit', 'credit')),
  amount INTEGER NOT NULL CHECK (amount > 0),
  description TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Enable RLS on ledger_entries table
ALTER TABLE public.ledger_entries ENABLE ROW LEVEL SECURITY;

-- Users can only view their own ledger entries
CREATE POLICY "Users view own ledger" ON ledger_entries
  FOR SELECT USING (auth.uid() = user_id);

-- No direct inserts into ledger_entries (handled via RPC functions)
CREATE POLICY "No direct ledger inserts" ON ledger_entries
  FOR INSERT WITH CHECK (false);