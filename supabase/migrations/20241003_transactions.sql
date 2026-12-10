-- Create payment_sessions table
-- Tracks face + gesture verification sessions before transfer execution
CREATE TABLE IF NOT EXISTS public.payment_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  payer_user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
  payee_user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
  merchant_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  amount INTEGER NOT NULL CHECK (amount > 0),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'confirmed', 'completed', 'failed')),
  gesture_verified BOOLEAN NOT NULL DEFAULT false,
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (now() + interval '5 minutes'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.payment_sessions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users view own payment sessions" ON public.payment_sessions
  FOR SELECT USING (
    auth.uid() = payer_user_id OR auth.uid() = payee_user_id OR auth.uid() = merchant_id
  );

CREATE POLICY "Admins view all payment sessions" ON public.payment_sessions
  FOR SELECT USING (public.is_admin());

-- Create transactions table
-- Records all money movements in the system
CREATE TABLE IF NOT EXISTS public.transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  from_user_id UUID REFERENCES public.profiles(id),
  to_user_id UUID REFERENCES public.profiles(id),
  merchant_id UUID REFERENCES public.profiles(id),
  amount INTEGER NOT NULL CHECK (amount > 0),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'success', 'failed')),
  face_match_confidence DOUBLE PRECISION,
  gesture_verified BOOLEAN NOT NULL DEFAULT false,
  payment_session_id UUID UNIQUE REFERENCES public.payment_sessions(id) ON DELETE SET NULL,
  idempotency_key UUID UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Enable RLS on transactions table
ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;

-- Users can view transactions they're involved in
CREATE POLICY "Users view own transactions" ON public.transactions
  FOR SELECT USING (
    auth.uid() = from_user_id OR auth.uid() = to_user_id OR auth.uid() = merchant_id
  );

-- Admins can view all transactions
CREATE POLICY "Admins view all transactions" ON public.transactions
  FOR SELECT USING (public.is_admin());

-- No direct inserts into transactions (handled via RPC functions)
CREATE POLICY "No direct transaction inserts" ON public.transactions
  FOR INSERT WITH CHECK (false);
