-- Create transactions table
-- Records all money movements in the system
CREATE TABLE public.transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  from_user_id UUID REFERENCES profiles(id),
  to_user_id UUID REFERENCES profiles(id),
  merchant_id UUID REFERENCES profiles(id),
  amount INTEGER NOT NULL CHECK (amount > 0),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'success', 'failed')),
  face_match_confidence FLOAT,
  gesture_verified BOOLEAN DEFAULT false,
  payment_session_id UUID UNIQUE,
  idempotency_key UUID UNIQUE,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Enable RLS on transactions table
ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;

-- Users can view transactions they're involved in
CREATE POLICY "Users view own transactions" ON transactions
  FOR SELECT USING (
    auth.uid() = from_user_id OR auth.uid() = to_user_id OR auth.uid() = merchant_id
  );

-- No direct inserts into transactions (handled via RPC functions)
CREATE POLICY "No direct transaction inserts" ON transactions
  FOR INSERT WITH CHECK (false);