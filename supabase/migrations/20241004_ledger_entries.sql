-- Create ledger_entries table
-- The financial source of truth - every money movement creates ledger entries
-- Each transfer transaction creates exactly two entries: one debit and one credit
CREATE TABLE IF NOT EXISTS public.ledger_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  transaction_id UUID NOT NULL REFERENCES public.transactions(id) ON DELETE CASCADE,
  wallet_id UUID NOT NULL REFERENCES public.wallets(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  entry_type TEXT NOT NULL CHECK (entry_type IN ('debit', 'credit')),
  amount INTEGER NOT NULL CHECK (amount > 0),
  description TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  -- Allow one debit and one credit per transaction, never two of the same type
  CONSTRAINT ledger_entries_tx_type_unique UNIQUE (transaction_id, entry_type)
);

-- Enable RLS on ledger_entries table
ALTER TABLE public.ledger_entries ENABLE ROW LEVEL SECURITY;

-- Users can only view their own ledger entries
CREATE POLICY "Users view own ledger" ON public.ledger_entries
  FOR SELECT USING (auth.uid() = user_id);

-- Admins can view all ledger entries
CREATE POLICY "Admins view all ledger" ON public.ledger_entries
  FOR SELECT USING (public.is_admin());

-- No direct inserts into ledger_entries (handled via RPC functions)
CREATE POLICY "No direct ledger inserts" ON public.ledger_entries
  FOR INSERT WITH CHECK (false);
