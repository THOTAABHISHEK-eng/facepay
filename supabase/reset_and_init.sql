-- ============================================================================
-- FacePay: Drop All Data & Reinitialize Schema
-- Run this in the Supabase SQL Editor to wipe all existing FacePay data/tables
-- and recreate a clean, working schema with face recognition & atomic transfers.
-- ============================================================================

-- 1. DROP TRIGGERS & FUNCTIONS
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;

DROP FUNCTION IF EXISTS public.handle_new_user() CASCADE;
DROP FUNCTION IF EXISTS public.transfer_fpc(TEXT, BIGINT, UUID, DOUBLE PRECISION, BOOLEAN, UUID) CASCADE;
DROP FUNCTION IF EXISTS public.transfer_fpc(TEXT, BIGINT, UUID) CASCADE;
DROP FUNCTION IF EXISTS public.match_face_embedding(DOUBLE PRECISION[], DOUBLE PRECISION, INTEGER) CASCADE;
DROP FUNCTION IF EXISTS public.enroll_face(DOUBLE PRECISION[], INTEGER, INTEGER) CASCADE;
DROP FUNCTION IF EXISTS public.set_facepay_id_on_signup() CASCADE;
DROP FUNCTION IF EXISTS public.generate_facepay_id() CASCADE;
DROP FUNCTION IF EXISTS public.set_merchant_id_on_signup() CASCADE;
DROP FUNCTION IF EXISTS public.generate_merchant_id() CASCADE;
DROP FUNCTION IF EXISTS public.is_admin() CASCADE;

-- 2. DROP ALL PUBLIC TABLES (CASCADE removes dependent policies/indexes/FKs)
DROP TABLE IF EXISTS public.ledger_entries CASCADE;
DROP TABLE IF EXISTS public.transactions CASCADE;
DROP TABLE IF EXISTS public.payment_sessions CASCADE;
DROP TABLE IF EXISTS public.face_enrollments CASCADE;
DROP TABLE IF EXISTS public.wallets CASCADE;
DROP TABLE IF EXISTS public.profiles CASCADE;

-- 3. CLEAR AUTH USERS (removes orphaned auth accounts from previous broken runs)
DELETE FROM auth.users;

-- 4. EXTENSIONS
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ============================================================================
-- 5. REINITIALIZE TABLES & RLS
-- ============================================================================

-- 5a. PROFILES
CREATE TABLE public.profiles (
  id UUID REFERENCES auth.users(id) ON DELETE CASCADE PRIMARY KEY,
  full_name TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  phone TEXT,
  role TEXT NOT NULL DEFAULT 'customer' CHECK (role IN ('customer', 'merchant', 'admin')),
  business_name TEXT,
  business_category TEXT,
  face_enrolled BOOLEAN NOT NULL DEFAULT false,
  face_model_version INTEGER NOT NULL DEFAULT 1,
  payment_finish_gesture TEXT NOT NULL DEFAULT 'hold_still' CHECK (payment_finish_gesture IN ('thumbs_up', 'closed_fist', 'hold_still')),
  merchant_id TEXT, -- Format: MER-XXXXXXXX
  facepay_id TEXT,  -- Format: FP-XXXXXXXX
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX profiles_merchant_id_unique
  ON public.profiles (merchant_id)
  WHERE role = 'merchant';

CREATE UNIQUE INDEX profiles_facepay_id_unique
  ON public.profiles (facepay_id);

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'admin'
  );
$$ LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public;

GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;

CREATE POLICY "Users view own profile" ON public.profiles
  FOR SELECT USING (auth.uid() = id);

CREATE POLICY "Users update own profile" ON public.profiles
  FOR UPDATE USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

CREATE POLICY "Admins full access" ON public.profiles
  FOR ALL USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 5b. WALLETS
CREATE TABLE public.wallets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE UNIQUE NOT NULL,
  total_earned INTEGER NOT NULL DEFAULT 0 CHECK (total_earned >= 0),
  total_spent INTEGER NOT NULL DEFAULT 0 CHECK (total_spent >= 0),
  balance INTEGER GENERATED ALWAYS AS (total_earned - total_spent) STORED,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT wallets_non_negative_balance CHECK (total_earned >= total_spent)
);

ALTER TABLE public.wallets ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users view own wallet" ON public.wallets
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Admins view all wallets" ON public.wallets
  FOR SELECT USING (public.is_admin());

CREATE POLICY "No direct wallet updates" ON public.wallets
  FOR UPDATE USING (false) WITH CHECK (false);

-- 5c. PAYMENT SESSIONS
CREATE TABLE public.payment_sessions (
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

-- 5d. TRANSACTIONS
CREATE TABLE public.transactions (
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

ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users view own transactions" ON public.transactions
  FOR SELECT USING (
    auth.uid() = from_user_id OR auth.uid() = to_user_id OR auth.uid() = merchant_id
  );

CREATE POLICY "Admins view all transactions" ON public.transactions
  FOR SELECT USING (public.is_admin());

CREATE POLICY "No direct transaction inserts" ON public.transactions
  FOR INSERT WITH CHECK (false);

-- 5e. LEDGER ENTRIES (one debit + one credit per transfer transaction)
CREATE TABLE public.ledger_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  transaction_id UUID NOT NULL REFERENCES public.transactions(id) ON DELETE CASCADE,
  wallet_id UUID NOT NULL REFERENCES public.wallets(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  entry_type TEXT NOT NULL CHECK (entry_type IN ('debit', 'credit')),
  amount INTEGER NOT NULL CHECK (amount > 0),
  description TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT ledger_entries_tx_type_unique UNIQUE (transaction_id, entry_type)
);

ALTER TABLE public.ledger_entries ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users view own ledger" ON public.ledger_entries
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Admins view all ledger" ON public.ledger_entries
  FOR SELECT USING (public.is_admin());

CREATE POLICY "No direct ledger inserts" ON public.ledger_entries
  FOR INSERT WITH CHECK (false);

-- 5f. FACE ENROLLMENTS
CREATE TABLE public.face_enrollments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
  protected_embedding DOUBLE PRECISION[] NOT NULL,
  model_version INTEGER NOT NULL DEFAULT 1,
  sample_count INTEGER NOT NULL DEFAULT 3,
  is_current BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX face_enrollments_one_current_per_user
  ON public.face_enrollments (user_id)
  WHERE is_current = true;

ALTER TABLE public.face_enrollments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users view own face enrollments" ON public.face_enrollments
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Admins view all face enrollments" ON public.face_enrollments
  FOR SELECT USING (public.is_admin());

-- ============================================================================
-- 6. ID GENERATORS & SIGNUP TRIGGER
-- ============================================================================

CREATE OR REPLACE FUNCTION public.generate_merchant_id()
RETURNS TEXT AS $$
DECLARE
  v_new_id TEXT;
  v_existing_count INTEGER;
BEGIN
  LOOP
    v_new_id := 'MER-' || UPPER(SUBSTRING(MD5(gen_random_uuid()::TEXT || clock_timestamp()::TEXT), 1, 8));
    SELECT COUNT(*) INTO v_existing_count FROM public.profiles WHERE merchant_id = v_new_id;
    IF v_existing_count = 0 THEN
      RETURN v_new_id;
    END IF;
  END LOOP;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.set_merchant_id_on_signup()
RETURNS TEXT AS $$
DECLARE
  v_merchant_id TEXT;
  v_user_uuid UUID := auth.uid();
BEGIN
  IF v_user_uuid IS NULL THEN RETURN NULL; END IF;
  SELECT p.merchant_id INTO v_merchant_id FROM public.profiles p WHERE p.id = v_user_uuid AND p.role = 'merchant';
  IF v_merchant_id IS NULL THEN
    v_merchant_id := public.generate_merchant_id();
    UPDATE public.profiles SET merchant_id = v_merchant_id, updated_at = now() WHERE id = v_user_uuid AND role = 'merchant';
  END IF;
  RETURN v_merchant_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.generate_facepay_id()
RETURNS TEXT AS $$
DECLARE
  v_new_id TEXT;
  v_existing_count INTEGER;
BEGIN
  LOOP
    v_new_id := 'FP-' || UPPER(SUBSTRING(MD5(gen_random_uuid()::TEXT || clock_timestamp()::TEXT), 1, 8));
    SELECT COUNT(*) INTO v_existing_count FROM public.profiles WHERE facepay_id = v_new_id;
    IF v_existing_count = 0 THEN
      RETURN v_new_id;
    END IF;
  END LOOP;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.set_facepay_id_on_signup()
RETURNS TEXT AS $$
DECLARE
  v_facepay_id TEXT;
  v_user_uuid UUID := auth.uid();
BEGIN
  IF v_user_uuid IS NULL THEN RETURN NULL; END IF;
  SELECT p.facepay_id INTO v_facepay_id FROM public.profiles p WHERE p.id = v_user_uuid;
  IF v_facepay_id IS NULL THEN
    v_facepay_id := public.generate_facepay_id();
    UPDATE public.profiles SET facepay_id = v_facepay_id, updated_at = now() WHERE id = v_user_uuid;
  END IF;
  RETURN v_facepay_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
DECLARE
  v_role TEXT;
  v_full_name TEXT;
  v_facepay_id TEXT;
  v_merchant_id TEXT;
  v_payment_finish_gesture TEXT;
BEGIN
  v_role := COALESCE(NEW.raw_user_meta_data ->> 'role', 'customer');
  IF v_role NOT IN ('customer', 'merchant', 'admin') THEN
    v_role := 'customer';
  END IF;

  v_payment_finish_gesture := COALESCE(NEW.raw_user_meta_data ->> 'payment_finish_gesture', 'hold_still');
  IF v_payment_finish_gesture NOT IN ('thumbs_up', 'closed_fist', 'hold_still') THEN
    v_payment_finish_gesture := 'hold_still';
  END IF;

  v_full_name := COALESCE(
    NULLIF(TRIM(NEW.raw_user_meta_data ->> 'full_name'), ''),
    SPLIT_PART(COALESCE(NEW.email, 'User'), '@', 1)
  );

  v_facepay_id := public.generate_facepay_id();
  IF v_role = 'merchant' THEN
    v_merchant_id := public.generate_merchant_id();
  END IF;

  INSERT INTO public.profiles (
    id, full_name, email, phone, role, business_name, business_category, merchant_id, facepay_id, payment_finish_gesture
  ) VALUES (
    NEW.id,
    v_full_name,
    NEW.email,
    NEW.raw_user_meta_data ->> 'phone',
    v_role,
    NEW.raw_user_meta_data ->> 'business_name',
    NEW.raw_user_meta_data ->> 'business_category',
    v_merchant_id,
    v_facepay_id,
    v_payment_finish_gesture
  )
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.wallets (user_id, total_earned, total_spent)
  VALUES (NEW.id, 1000, 0)
  ON CONFLICT (user_id) DO NOTHING;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

GRANT EXECUTE ON FUNCTION public.generate_merchant_id() TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_merchant_id_on_signup() TO authenticated;
GRANT EXECUTE ON FUNCTION public.generate_facepay_id() TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_facepay_id_on_signup() TO authenticated;

-- ============================================================================
-- 7. FACE RECOGNITION RPCs
-- ============================================================================

CREATE OR REPLACE FUNCTION public.enroll_face(
  p_embedding DOUBLE PRECISION[],
  p_model_version INTEGER DEFAULT 1,
  p_sample_count INTEGER DEFAULT 3
)
RETURNS JSONB AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_enrollment_id UUID;
BEGIN
  IF v_user_id IS NULL THEN
    RETURN jsonb_build_object('status', 'error', 'message', 'Authentication required');
  END IF;

  IF p_embedding IS NULL OR array_length(p_embedding, 1) IS NULL OR array_length(p_embedding, 1) = 0 THEN
    RETURN jsonb_build_object('status', 'error', 'message', 'Valid face embedding array is required');
  END IF;

  UPDATE public.face_enrollments
  SET is_current = false, updated_at = now()
  WHERE user_id = v_user_id AND is_current = true;

  INSERT INTO public.face_enrollments (
    user_id, protected_embedding, model_version, sample_count, is_current
  ) VALUES (
    v_user_id, p_embedding, COALESCE(p_model_version, 1), COALESCE(p_sample_count, 3), true
  )
  RETURNING id INTO v_enrollment_id;

  UPDATE public.profiles
  SET face_enrolled = true,
      face_model_version = COALESCE(p_model_version, 1),
      updated_at = now()
  WHERE id = v_user_id;

  RETURN jsonb_build_object(
    'status', 'success',
    'enrollment_id', v_enrollment_id,
    'user_id', v_user_id
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.match_face_embedding(
  p_embedding DOUBLE PRECISION[],
  p_threshold DOUBLE PRECISION DEFAULT 0.92,
  p_limit INTEGER DEFAULT 5
)
RETURNS TABLE (
  user_id UUID,
  full_name TEXT,
  role TEXT,
  facepay_id TEXT,
  merchant_id TEXT,
  business_name TEXT,
  similarity DOUBLE PRECISION
) AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF p_embedding IS NULL OR array_length(p_embedding, 1) IS NULL THEN
    RAISE EXCEPTION 'Valid query embedding is required';
  END IF;

  RETURN QUERY
  WITH scored AS (
    SELECT
      p.id AS user_id,
      p.full_name,
      p.role,
      p.facepay_id,
      p.merchant_id,
      p.business_name,
      (
        SELECT
          CASE
            WHEN sqrt(sum(q * q)) = 0 OR sqrt(sum(e * e)) = 0 THEN 0.0
            ELSE sum(q * e) / (sqrt(sum(q * q)) * sqrt(sum(e * e)))
          END
        FROM unnest(p_embedding, fe.protected_embedding) AS t(q, e)
      ) AS similarity
    FROM public.face_enrollments fe
    JOIN public.profiles p ON p.id = fe.user_id
    WHERE fe.is_current = true
      AND array_length(fe.protected_embedding, 1) = array_length(p_embedding, 1)
  )
  SELECT
    s.user_id,
    s.full_name,
    s.role,
    s.facepay_id,
    s.merchant_id,
    s.business_name,
    s.similarity
  FROM scored s
  WHERE s.similarity >= p_threshold
  ORDER BY s.similarity DESC
  LIMIT GREATEST(p_limit, 1);
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public;

GRANT EXECUTE ON FUNCTION public.enroll_face(DOUBLE PRECISION[], INTEGER, INTEGER) TO authenticated;
GRANT EXECUTE ON FUNCTION public.match_face_embedding(DOUBLE PRECISION[], DOUBLE PRECISION, INTEGER) TO authenticated;

CREATE OR REPLACE FUNCTION public.verify_my_face(
  p_embedding DOUBLE PRECISION[],
  p_threshold DOUBLE PRECISION DEFAULT 0.92
)
RETURNS JSONB AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_similarity DOUBLE PRECISION;
BEGIN
  IF v_user_id IS NULL THEN
    RETURN jsonb_build_object('matched', false, 'similarity', 0.0, 'message', 'Authentication required');
  END IF;

  IF p_embedding IS NULL OR array_length(p_embedding, 1) IS NULL THEN
    RETURN jsonb_build_object('matched', false, 'similarity', 0.0, 'message', 'Valid face embedding required');
  END IF;

  SELECT
    CASE
      WHEN sqrt(sum(q * q)) = 0 OR sqrt(sum(e * e)) = 0 THEN 0.0
      ELSE sum(q * e) / (sqrt(sum(q * q)) * sqrt(sum(e * e)))
    END
  INTO v_similarity
  FROM public.face_enrollments fe
  CROSS JOIN LATERAL unnest(p_embedding, fe.protected_embedding) AS t(q, e)
  WHERE fe.user_id = v_user_id
    AND fe.is_current = true
    AND array_length(fe.protected_embedding, 1) = array_length(p_embedding, 1)
  GROUP BY fe.id
  LIMIT 1;

  IF v_similarity IS NULL THEN
    RETURN jsonb_build_object('matched', false, 'similarity', 0.0, 'message', 'No enrolled face found for your account');
  END IF;

  RETURN jsonb_build_object(
    'matched', v_similarity >= p_threshold,
    'similarity', v_similarity
  );
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public;

GRANT EXECUTE ON FUNCTION public.verify_my_face(DOUBLE PRECISION[], DOUBLE PRECISION) TO authenticated;

-- ============================================================================
-- 8. ATOMIC TRANSFER RPC (DEBIT + CREDIT)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.transfer_fpc(
  recipient_facepay_id TEXT,
  amount BIGINT,
  idempotency_key UUID,
  face_match_confidence DOUBLE PRECISION DEFAULT NULL,
  gesture_verified BOOLEAN DEFAULT false,
  payment_session_id UUID DEFAULT NULL
)
RETURNS JSONB AS $$
DECLARE
  v_sender_id UUID := auth.uid();
  v_sender_facepay_id TEXT;
  v_sender_role TEXT;
  v_recipient_id UUID;
  v_recipient_facepay_id TEXT;
  v_recipient_role TEXT;
  v_merchant_id UUID;
  v_sender_wallet_id UUID;
  v_recipient_wallet_id UUID;
  v_sender_earned INTEGER;
  v_sender_spent INTEGER;
  v_sender_balance INTEGER;
  v_recipient_balance INTEGER;
  v_existing_tx_id UUID;
  v_tx_id UUID;
  v_wallet_row RECORD;
BEGIN
  IF transfer_fpc.idempotency_key IS NULL THEN
    RETURN jsonb_build_object('status', 'error', 'message', 'Idempotency key required');
  END IF;

  SELECT t.id INTO v_existing_tx_id
  FROM public.transactions t
  WHERE t.idempotency_key = transfer_fpc.idempotency_key
  LIMIT 1;

  IF v_existing_tx_id IS NOT NULL THEN
    RETURN jsonb_build_object(
      'status', 'success',
      'transaction_id', v_existing_tx_id,
      'message', 'Idempotent: existing transfer already recorded'
    );
  END IF;

  IF v_sender_id IS NULL THEN
    RETURN jsonb_build_object('status', 'error', 'message', 'Authentication required');
  END IF;

  SELECT p.facepay_id, p.role INTO v_sender_facepay_id, v_sender_role
  FROM public.profiles p
  WHERE p.id = v_sender_id;

  IF v_sender_role IS NULL OR v_sender_role <> 'customer' THEN
    RETURN jsonb_build_object('status', 'error', 'message', 'Only authenticated customers can send FPC');
  END IF;

  SELECT p.id, p.facepay_id, p.role INTO v_recipient_id, v_recipient_facepay_id, v_recipient_role
  FROM public.profiles p
  WHERE p.facepay_id = transfer_fpc.recipient_facepay_id;

  IF v_recipient_id IS NULL THEN
    RETURN jsonb_build_object('status', 'error', 'message', 'Recipient not found');
  END IF;

  IF v_sender_id = v_recipient_id THEN
    RETURN jsonb_build_object('status', 'error', 'message', 'Cannot send FPC to yourself');
  END IF;

  IF transfer_fpc.amount IS NULL OR transfer_fpc.amount <= 0 OR transfer_fpc.amount > 2147483647 THEN
    RETURN jsonb_build_object('status', 'error', 'message', 'Amount must be a positive integer');
  END IF;

  FOR v_wallet_row IN
    SELECT w.id, w.user_id, w.total_earned, w.total_spent
    FROM public.wallets w
    WHERE w.user_id IN (v_sender_id, v_recipient_id)
    ORDER BY w.user_id
    FOR UPDATE
  LOOP
    IF v_wallet_row.user_id = v_sender_id THEN
      v_sender_wallet_id := v_wallet_row.id;
      v_sender_earned := v_wallet_row.total_earned;
      v_sender_spent := v_wallet_row.total_spent;
    ELSIF v_wallet_row.user_id = v_recipient_id THEN
      v_recipient_wallet_id := v_wallet_row.id;
    END IF;
  END LOOP;

  IF v_sender_wallet_id IS NULL THEN
    RETURN jsonb_build_object('status', 'error', 'message', 'Sender wallet not found');
  END IF;

  IF v_recipient_wallet_id IS NULL THEN
    RETURN jsonb_build_object('status', 'error', 'message', 'Recipient wallet not found');
  END IF;

  v_sender_balance := v_sender_earned - v_sender_spent;
  IF v_sender_balance < transfer_fpc.amount THEN
    RETURN jsonb_build_object('status', 'error', 'message', 'Insufficient FPC balance');
  END IF;

  v_merchant_id := CASE WHEN v_recipient_role = 'merchant' THEN v_recipient_id ELSE NULL END;

  INSERT INTO public.transactions (
    idempotency_key,
    from_user_id,
    to_user_id,
    merchant_id,
    amount,
    status,
    face_match_confidence,
    gesture_verified,
    payment_session_id,
    created_at
  ) VALUES (
    transfer_fpc.idempotency_key,
    v_sender_id,
    v_recipient_id,
    v_merchant_id,
    transfer_fpc.amount::INTEGER,
    'pending',
    transfer_fpc.face_match_confidence,
    COALESCE(transfer_fpc.gesture_verified, false),
    transfer_fpc.payment_session_id,
    now()
  )
  RETURNING id INTO v_tx_id;

  INSERT INTO public.ledger_entries (transaction_id, wallet_id, user_id, entry_type, amount, description)
  VALUES
    (v_tx_id, v_sender_wallet_id, v_sender_id, 'debit', transfer_fpc.amount::INTEGER, 'FPC transfer to ' || v_recipient_facepay_id),
    (v_tx_id, v_recipient_wallet_id, v_recipient_id, 'credit', transfer_fpc.amount::INTEGER, 'FPC transfer from ' || COALESCE(v_sender_facepay_id, v_sender_id::TEXT));

  UPDATE public.wallets
  SET total_spent = total_spent + transfer_fpc.amount::INTEGER,
      updated_at = now()
  WHERE id = v_sender_wallet_id
  RETURNING balance INTO v_sender_balance;

  UPDATE public.wallets
  SET total_earned = total_earned + transfer_fpc.amount::INTEGER,
      updated_at = now()
  WHERE id = v_recipient_wallet_id
  RETURNING balance INTO v_recipient_balance;

  UPDATE public.transactions
  SET status = 'success'
  WHERE id = v_tx_id;

  IF transfer_fpc.payment_session_id IS NOT NULL THEN
    UPDATE public.payment_sessions
    SET status = 'completed'
    WHERE id = transfer_fpc.payment_session_id;
  END IF;

  RETURN jsonb_build_object(
    'status', 'success',
    'transaction_id', v_tx_id,
    'sender_facepay_id', v_sender_facepay_id,
    'recipient_facepay_id', v_recipient_facepay_id,
    'amount', transfer_fpc.amount::INTEGER,
    'sender_balance', v_sender_balance,
    'recipient_balance', v_recipient_balance,
    'message', 'FPC transfer completed successfully'
  );

EXCEPTION
  WHEN OTHERS THEN
    RETURN jsonb_build_object('status', 'error', 'message', SQLERRM);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

REVOKE ALL ON FUNCTION public.transfer_fpc(TEXT, BIGINT, UUID, DOUBLE PRECISION, BOOLEAN, UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.transfer_fpc(TEXT, BIGINT, UUID, DOUBLE PRECISION, BOOLEAN, UUID) TO authenticated;
