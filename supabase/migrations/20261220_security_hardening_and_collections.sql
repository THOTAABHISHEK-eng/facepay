-- ============================================================================
-- FacePay security hardening, server payment intents, merchant requests, audit
-- Migration: 20261220_security_hardening_and_collections.sql
-- Additive and non-destructive: preserves existing profiles, wallets,
-- transactions and ledger rows; wallet.balance is generated from earned-spent.
-- transactions and ledger rows. Simulated FPC only — no cash value.
--
-- Apply once in the Supabase SQL editor (or `supabase db push`) before using
-- the hardened server flows. Do NOT run reset_and_init.sql on data-bearing DBs.
-- ============================================================================


-- ----------------------------------------------------------------------------
-- 1. PROFILES: consent metadata, field protection, tightened RLS and grants
-- ----------------------------------------------------------------------------
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS biometric_consent_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS biometric_consent_version TEXT,
  ADD COLUMN IF NOT EXISTS biometric_consent_revoked_at TIMESTAMPTZ;

CREATE OR REPLACE FUNCTION public.protect_profile_fields()
RETURNS TRIGGER AS $$
BEGIN
  -- Direct PostgREST/SQL API calls run as `authenticated` or `anon`.
  -- SECURITY DEFINER RPCs switch current_user to the function owner, so the
  -- trusted RPC paths can still maintain protected columns.
  IF current_user IN ('authenticated', 'anon') THEN
    IF NEW.id IS DISTINCT FROM OLD.id
       OR NEW.email IS DISTINCT FROM OLD.email
       OR NEW.role IS DISTINCT FROM OLD.role
       OR NEW.facepay_id IS DISTINCT FROM OLD.facepay_id
       OR NEW.merchant_id IS DISTINCT FROM OLD.merchant_id
       OR NEW.face_enrolled IS DISTINCT FROM OLD.face_enrolled
       OR NEW.face_model_version IS DISTINCT FROM OLD.face_model_version
       OR NEW.biometric_consent_at IS DISTINCT FROM OLD.biometric_consent_at
       OR NEW.biometric_consent_version IS DISTINCT FROM OLD.biometric_consent_version
       OR NEW.biometric_consent_revoked_at IS DISTINCT FROM OLD.biometric_consent_revoked_at
       OR NEW.created_at IS DISTINCT FROM OLD.created_at
    THEN
      RAISE EXCEPTION 'Protected profile fields cannot be modified directly'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  NEW.updated_at := now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;

DROP TRIGGER IF EXISTS protect_profile_fields ON public.profiles;
CREATE TRIGGER protect_profile_fields
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.protect_profile_fields();

-- Profiles RLS: owner reads own row; admins read all (read-only); owner may
-- update own row but only safe columns are granted + trigger enforces.
DROP POLICY IF EXISTS "Users view own profile" ON public.profiles;
CREATE POLICY "Users view own profile" ON public.profiles
  FOR SELECT USING (auth.uid() = id);

DROP POLICY IF EXISTS "Users update own profile" ON public.profiles;
CREATE POLICY "Users update own profile" ON public.profiles
  FOR UPDATE USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "Admins full access" ON public.profiles;
DROP POLICY IF EXISTS "Admins view all profiles" ON public.profiles;
CREATE POLICY "Admins view all profiles" ON public.profiles
  FOR SELECT USING (public.is_admin());

-- ----------------------------------------------------------------------------
-- 2. SIGNUP TRIGGER: never trust admin/privileged metadata from self-signup
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
DECLARE
  v_role TEXT;
  v_full_name TEXT;
  v_facepay_id TEXT;
  v_merchant_id TEXT;
  v_payment_finish_gesture TEXT;
  v_phone TEXT;
  v_business_name TEXT;
  v_business_category TEXT;
BEGIN
  v_role := COALESCE(NEW.raw_user_meta_data ->> 'role', 'customer');
  -- Only self-service roles are permitted. Admin accounts are provisioned by
  -- an operator, never from signup metadata.
  IF v_role NOT IN ('customer', 'merchant') THEN
    v_role := 'customer';
  END IF;

  v_payment_finish_gesture := COALESCE(NEW.raw_user_meta_data ->> 'payment_finish_gesture', 'hold_still');
  IF v_payment_finish_gesture NOT IN ('thumbs_up', 'closed_fist', 'hold_still') THEN
    v_payment_finish_gesture := 'hold_still';
  END IF;

  v_full_name := LEFT(COALESCE(
    NULLIF(TRIM(NEW.raw_user_meta_data ->> 'full_name'), ''),
    SPLIT_PART(COALESCE(NEW.email, 'User'), '@', 1)
  ), 120);
  v_phone := LEFT(NULLIF(TRIM(NEW.raw_user_meta_data ->> 'phone'), ''), 40);

  IF v_role = 'merchant' THEN
    v_business_name := LEFT(NULLIF(TRIM(NEW.raw_user_meta_data ->> 'business_name'), ''), 120);
    v_business_category := LEFT(NULLIF(TRIM(NEW.raw_user_meta_data ->> 'business_category'), ''), 80);
    v_merchant_id := public.generate_merchant_id();
  ELSE
    v_business_name := NULL;
    v_business_category := NULL;
    v_merchant_id := NULL;
  END IF;

  v_facepay_id := public.generate_facepay_id();

  INSERT INTO public.profiles (
    id, full_name, email, phone, role, business_name, business_category,
    merchant_id, facepay_id, payment_finish_gesture
  ) VALUES (
    NEW.id,
    v_full_name,
    COALESCE(NULLIF(NEW.email, ''), NEW.id::TEXT || '@user.local'),
    v_phone,
    v_role,
    v_business_name,
    v_business_category,
    v_merchant_id,
    v_facepay_id,
    v_payment_finish_gesture
  )
  ON CONFLICT (id) DO NOTHING;

  -- Demo starting balance: 1,000 simulated FPC (no cash value).
  INSERT INTO public.wallets (user_id, total_earned, total_spent)
  VALUES (NEW.id, 1000, 0)
  ON CONFLICT (user_id) DO NOTHING;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Retire the older parallel signup trigger only after the hardened handler
-- is installed, so new signups have exactly one profile/wallet initializer.
DROP TRIGGER IF EXISTS on_auth_user_created_facepay ON auth.users;

-- ----------------------------------------------------------------------------
-- 3. TRANSACTIONS: extended status contract + scoped idempotency
--    (column intent_id is added after payment_intents is created below)
-- ----------------------------------------------------------------------------
ALTER TABLE public.transactions DROP CONSTRAINT IF EXISTS transactions_status_check;
ALTER TABLE public.transactions
  ADD CONSTRAINT transactions_status_check
  CHECK (status IN (
    'created', 'awaiting_confirmation', 'processing', 'pending',
    'completed', 'success', 'failed', 'cancelled', 'expired', 'unknown'
  ));

-- Preflight: stop without changing data if sender/key duplicates exist.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM public.transactions
    WHERE idempotency_key IS NOT NULL
    GROUP BY from_user_id, idempotency_key
    HAVING COUNT(*) > 1
  ) THEN
    RAISE EXCEPTION 'Duplicate (from_user_id, idempotency_key) pairs exist; resolve them before applying this migration';
  END IF;
END $$;

-- Replace the global UNIQUE(idempotency_key) with a payer-scoped unique index.
ALTER TABLE public.transactions DROP CONSTRAINT IF EXISTS transactions_idempotency_key_key;
DROP INDEX IF EXISTS public.transactions_idempotency_key_key;
CREATE UNIQUE INDEX IF NOT EXISTS transactions_sender_idempotency_unique
  ON public.transactions (from_user_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL;

-- ----------------------------------------------------------------------------
-- 4. NEW TABLES: merchant collection requests, payment intents, audit events
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.merchant_collection_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  merchant_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  token TEXT NOT NULL UNIQUE DEFAULT (
    LOWER(REPLACE(gen_random_uuid()::TEXT, '-', '') || REPLACE(gen_random_uuid()::TEXT, '-', ''))
  ),
  amount INTEGER NOT NULL CHECK (amount > 0),
  note TEXT,
  status TEXT NOT NULL DEFAULT 'awaiting_confirmation'
    CHECK (status IN ('created', 'awaiting_confirmation', 'processing', 'completed', 'failed', 'cancelled', 'expired')),
  completed_transaction_id UUID REFERENCES public.transactions(id) ON DELETE SET NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  completed_at TIMESTAMPTZ,
  cancelled_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS merchant_collection_requests_merchant_idx
  ON public.merchant_collection_requests (merchant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS merchant_collection_requests_status_idx
  ON public.merchant_collection_requests (status, expires_at);

ALTER TABLE public.merchant_collection_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Merchants view own collection requests" ON public.merchant_collection_requests;
CREATE POLICY "Merchants view own collection requests" ON public.merchant_collection_requests
  FOR SELECT USING (auth.uid() = merchant_id);

DROP POLICY IF EXISTS "Admins view all collection requests" ON public.merchant_collection_requests;
CREATE POLICY "Admins view all collection requests" ON public.merchant_collection_requests
  FOR SELECT USING (public.is_admin());

CREATE TABLE IF NOT EXISTS public.payment_intents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reference TEXT NOT NULL UNIQUE DEFAULT (
    'PI-' || UPPER(SUBSTRING(REPLACE(gen_random_uuid()::TEXT, '-', ''), 1, 12))
  ),
  payer_user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  payee_user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  merchant_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  request_id UUID REFERENCES public.merchant_collection_requests(id) ON DELETE SET NULL,
  amount INTEGER NOT NULL CHECK (amount > 0),
  note TEXT,
  status TEXT NOT NULL DEFAULT 'awaiting_confirmation'
    CHECK (status IN ('created', 'awaiting_confirmation', 'processing', 'completed', 'failed', 'cancelled', 'expired', 'unknown')),
  challenge TEXT NOT NULL,
  completed_transaction_id UUID REFERENCES public.transactions(id) ON DELETE SET NULL,
  failure_code TEXT,
  expires_at TIMESTAMPTZ NOT NULL,
  consumed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS payment_intents_payer_idx
  ON public.payment_intents (payer_user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS payment_intents_payee_idx
  ON public.payment_intents (payee_user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS payment_intents_request_idx
  ON public.payment_intents (request_id);
CREATE INDEX IF NOT EXISTS payment_intents_status_expiry_idx
  ON public.payment_intents (status, expires_at);

ALTER TABLE public.payment_intents ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Payers view own payment intents" ON public.payment_intents;
CREATE POLICY "Payers view own payment intents" ON public.payment_intents
  FOR SELECT USING (auth.uid() = payer_user_id);

DROP POLICY IF EXISTS "Admins view all payment intents" ON public.payment_intents;
CREATE POLICY "Admins view all payment intents" ON public.payment_intents
  FOR SELECT USING (public.is_admin());

-- One transaction per intent (at most).
ALTER TABLE public.transactions
  ADD COLUMN IF NOT EXISTS intent_id UUID REFERENCES public.payment_intents(id) ON DELETE SET NULL;
CREATE UNIQUE INDEX IF NOT EXISTS transactions_intent_unique
  ON public.transactions (intent_id)
  WHERE intent_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.audit_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  actor_role TEXT,
  event_type TEXT NOT NULL,
  object_type TEXT NOT NULL,
  object_id UUID,
  outcome TEXT NOT NULL DEFAULT 'success' CHECK (outcome IN ('success', 'denied', 'error')),
  reason TEXT,
  correlation_id TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS audit_events_created_idx ON public.audit_events (created_at DESC);
CREATE INDEX IF NOT EXISTS audit_events_actor_idx ON public.audit_events (actor_user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS audit_events_object_idx ON public.audit_events (object_type, object_id);
CREATE INDEX IF NOT EXISTS audit_events_type_idx ON public.audit_events (event_type, created_at DESC);

ALTER TABLE public.audit_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins view audit events" ON public.audit_events;
CREATE POLICY "Admins view audit events" ON public.audit_events
  FOR SELECT USING (public.is_admin());

-- ----------------------------------------------------------------------------
-- 5. INTERNAL HELPERS (not executable by API roles)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public._rpc_error(
  p_code TEXT,
  p_message TEXT,
  p_retryable BOOLEAN DEFAULT false
) RETURNS JSONB AS $$
  SELECT jsonb_build_object(
    'status', 'error',
    'code', p_code,
    'message', p_message,
    'retryable', p_retryable
  );
$$ LANGUAGE sql IMMUTABLE;

CREATE OR REPLACE FUNCTION public._audit(
  p_actor UUID,
  p_event_type TEXT,
  p_object_type TEXT,
  p_object_id UUID,
  p_outcome TEXT DEFAULT 'success',
  p_reason TEXT DEFAULT NULL,
  p_correlation_id TEXT DEFAULT NULL,
  p_metadata JSONB DEFAULT '{}'::JSONB
) RETURNS VOID AS $$
DECLARE
  v_role TEXT;
BEGIN
  IF p_actor IS NOT NULL THEN
    SELECT p.role INTO v_role FROM public.profiles p WHERE p.id = p_actor;
  END IF;

  INSERT INTO public.audit_events (
    actor_user_id, actor_role, event_type, object_type, object_id,
    outcome, reason, correlation_id, metadata
  ) VALUES (
    p_actor,
    v_role,
    LEFT(p_event_type, 80),
    LEFT(p_object_type, 60),
    p_object_id,
    COALESCE(p_outcome, 'success'),
    LEFT(p_reason, 300),
    LEFT(p_correlation_id, 80),
    COALESCE(p_metadata, '{}'::JSONB)
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- Retryable lookup of the safe result for an already-recorded transfer.
CREATE OR REPLACE FUNCTION public._transfer_replay_result(
  p_existing_tx UUID,
  p_sender_id UUID,
  p_recipient_id UUID
) RETURNS JSONB AS $$
DECLARE
  v_tx public.transactions%ROWTYPE;
  v_sender public.profiles%ROWTYPE;
  v_recipient public.profiles%ROWTYPE;
  v_sender_balance INTEGER;
  v_recipient_balance INTEGER;
  v_reference TEXT;
BEGIN
  SELECT * INTO v_tx FROM public.transactions t WHERE t.id = p_existing_tx;

  SELECT p.* INTO v_sender FROM public.profiles p WHERE p.id = p_sender_id;
  SELECT p.* INTO v_recipient
    FROM public.profiles p WHERE p.id = p_recipient_id;

  SELECT w.balance INTO v_sender_balance FROM public.wallets w WHERE w.user_id = p_sender_id;
  SELECT w.balance INTO v_recipient_balance FROM public.wallets w WHERE w.user_id = p_recipient_id;

  SELECT i.reference INTO v_reference FROM public.payment_intents i WHERE i.id = v_tx.intent_id;

  RETURN jsonb_build_object(
    'status', 'success',
    'code', 'OK',
    'replayed', true,
    'message', 'This payment was already recorded',
    'transaction_id', v_tx.id,
    'reference', COALESCE(v_reference, v_tx.id::TEXT),
    'amount', v_tx.amount,
    'transaction_status', v_tx.status,
    'sender_balance', v_sender_balance,
    'recipient_balance', v_recipient_balance,
    'sender_facepay_id', v_sender.facepay_id,
    'recipient_facepay_id', v_recipient.facepay_id,
    'recipient_name', CASE
      WHEN v_recipient.role = 'merchant' THEN COALESCE(NULLIF(v_recipient.business_name, ''), v_recipient.full_name)
      ELSE v_recipient.full_name
    END,
    'recipient_role', v_recipient.role,
    'recipient_merchant_id', v_recipient.merchant_id,
    'completed_at', v_tx.created_at
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- ----------------------------------------------------------------------------
-- 6. ATOMIC TRANSFER CORE
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public._execute_fpc_transfer(
  p_sender_id UUID,
  p_recipient_id UUID,
  p_amount INTEGER,
  p_idempotency_key UUID,
  p_intent_id UUID DEFAULT NULL,
  p_request_id UUID DEFAULT NULL
) RETURNS JSONB AS $$
DECLARE
  v_existing_tx public.transactions%ROWTYPE;
  v_sender public.profiles%ROWTYPE;
  v_recipient public.profiles%ROWTYPE;
  v_wallet RECORD;
  v_sender_wallet_id UUID;
  v_recipient_wallet_id UUID;
  v_sender_earned INTEGER;
  v_sender_spent INTEGER;
  v_sender_balance INTEGER;
  v_recipient_balance INTEGER;
  v_tx_id UUID;
  v_merchant_id UUID;
BEGIN
  IF p_sender_id IS NULL OR p_recipient_id IS NULL THEN
    RETURN public._rpc_error('AUTH_REQUIRED', 'Authentication required');
  END IF;
  IF p_idempotency_key IS NULL THEN
    RETURN public._rpc_error('INVALID_REQUEST', 'Idempotency key required');
  END IF;
  IF p_amount IS NULL OR p_amount <= 0 THEN
    RETURN public._rpc_error('INVALID_AMOUNT', 'Amount must be a positive integer');
  END IF;
  IF p_sender_id = p_recipient_id THEN
    RETURN public._rpc_error('INVALID_REQUEST', 'Cannot send FPC to yourself');
  END IF;

  -- Caller-scoped idempotency lookup (sender id is derived server-side).
  SELECT t.* INTO v_existing_tx
  FROM public.transactions t
  WHERE t.from_user_id = p_sender_id
    AND t.idempotency_key = p_idempotency_key
  LIMIT 1;

  IF FOUND THEN
    IF p_intent_id IS NOT NULL AND v_existing_tx.intent_id IS DISTINCT FROM p_intent_id THEN
      RETURN public._rpc_error('DUPLICATE_REQUEST', 'Idempotency key was already used for a different payment');
    END IF;
    RETURN public._transfer_replay_result(v_existing_tx.id, v_existing_tx.from_user_id, v_existing_tx.to_user_id);
  END IF;

  SELECT p.* INTO v_sender FROM public.profiles p WHERE p.id = p_sender_id;
  SELECT p.* INTO v_recipient FROM public.profiles p WHERE p.id = p_recipient_id;
  IF v_sender.id IS NULL OR v_recipient.id IS NULL THEN
    RETURN public._rpc_error('NOT_FOUND', 'Recipient not found');
  END IF;
  IF v_recipient.role NOT IN ('customer', 'merchant') THEN
    RETURN public._rpc_error('NOT_FOUND', 'Recipient not found');
  END IF;

  -- Lock both wallets in deterministic user_id order. This prevents deadlocks
  -- and makes the balance check safe under concurrent transfers.
  FOR v_wallet IN
    SELECT w.id, w.user_id, w.total_earned, w.total_spent
    FROM public.wallets w
    WHERE w.user_id IN (p_sender_id, p_recipient_id)
    ORDER BY w.user_id
    FOR UPDATE
  LOOP
    IF v_wallet.user_id = p_sender_id THEN
      v_sender_wallet_id := v_wallet.id;
      v_sender_earned := v_wallet.total_earned;
      v_sender_spent := v_wallet.total_spent;
    ELSIF v_wallet.user_id = p_recipient_id THEN
      v_recipient_wallet_id := v_wallet.id;
    END IF;
  END LOOP;

  IF v_sender_wallet_id IS NULL THEN
    RETURN public._rpc_error('NOT_FOUND', 'Sender wallet not found');
  END IF;
  IF v_recipient_wallet_id IS NULL THEN
    RETURN public._rpc_error('NOT_FOUND', 'Recipient wallet not found');
  END IF;

  -- Re-check idempotency after acquiring the sender wallet lock. A concurrent
  -- request with the same key may have committed while we waited for the lock.
  SELECT t.* INTO v_existing_tx
  FROM public.transactions t
  WHERE t.from_user_id = p_sender_id
    AND t.idempotency_key = p_idempotency_key
  LIMIT 1;
  IF FOUND THEN
    IF p_intent_id IS NOT NULL AND v_existing_tx.intent_id IS DISTINCT FROM p_intent_id THEN
      RETURN public._rpc_error('DUPLICATE_REQUEST', 'Idempotency key was already used for a different payment');
    END IF;
    RETURN public._transfer_replay_result(v_existing_tx.id, p_sender_id, v_existing_tx.to_user_id);
  END IF;

  v_sender_balance := v_sender_earned - v_sender_spent;
  IF v_sender_balance < p_amount THEN
    RETURN public._rpc_error('INSUFFICIENT_BALANCE', 'Insufficient FPC balance');
  END IF;

  v_merchant_id := CASE WHEN v_recipient.role = 'merchant' THEN v_recipient.id ELSE NULL END;

  INSERT INTO public.transactions (
    idempotency_key, from_user_id, to_user_id, merchant_id, amount, status,
    face_match_confidence, gesture_verified, payment_session_id, intent_id, created_at
  ) VALUES (
    p_idempotency_key, p_sender_id, p_recipient_id, v_merchant_id, p_amount, 'processing',
    NULL, false, NULL, p_intent_id, now()
  )
  RETURNING id INTO v_tx_id;

  INSERT INTO public.ledger_entries (
    transaction_id, wallet_id, user_id, entry_type, amount, description
  ) VALUES
    (v_tx_id, v_sender_wallet_id, p_sender_id, 'debit', p_amount,
      'FPC transfer to ' || v_recipient.facepay_id),
    (v_tx_id, v_recipient_wallet_id, p_recipient_id, 'credit', p_amount,
      'FPC transfer from ' || v_sender.facepay_id);

  UPDATE public.wallets
    SET total_spent = total_spent + p_amount, updated_at = now()
    WHERE id = v_sender_wallet_id
    RETURNING balance INTO v_sender_balance;

  UPDATE public.wallets
    SET total_earned = total_earned + p_amount, updated_at = now()
    WHERE id = v_recipient_wallet_id
    RETURNING balance INTO v_recipient_balance;

  UPDATE public.transactions SET status = 'completed' WHERE id = v_tx_id;

  RETURN jsonb_build_object(
    'status', 'success',
    'code', 'OK',
    'replayed', false,
    'message', 'FPC transfer completed',
    'transaction_id', v_tx_id,
    'amount', p_amount,
    'transaction_status', 'completed',
    'sender_balance', v_sender_balance,
    'recipient_balance', v_recipient_balance,
    'sender_facepay_id', v_sender.facepay_id,
    'recipient_facepay_id', v_recipient.facepay_id,
    'recipient_name', CASE
      WHEN v_recipient.role = 'merchant' THEN COALESCE(NULLIF(v_recipient.business_name, ''), v_recipient.full_name)
      ELSE v_recipient.full_name
    END,
    'recipient_role', v_recipient.role,
    'recipient_merchant_id', v_recipient.merchant_id,
    'completed_at', now()
  );
EXCEPTION
  WHEN unique_violation THEN
    RETURN public._rpc_error('DUPLICATE_REQUEST', 'A payment with this idempotency key already exists');
  WHEN OTHERS THEN
    RETURN public._rpc_error('INTERNAL_ERROR', 'Payment could not be completed');
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- Legacy-compatible entry point. Authenticates before any lookup, validates
-- everything server-side and calls the same atomic core. The legacy biometric
-- parameters are deliberately ignored (never stored, never authorization).

CREATE OR REPLACE FUNCTION public.transfer_fpc(
  recipient_facepay_id TEXT,
  amount BIGINT,
  idempotency_key UUID,
  face_match_confidence DOUBLE PRECISION DEFAULT NULL,
  gesture_verified BOOLEAN DEFAULT false,
  payment_session_id UUID DEFAULT NULL
) RETURNS JSONB AS $$
DECLARE
  v_sender_id UUID := auth.uid();
  v_sender_role TEXT;
  v_recipient public.profiles%ROWTYPE;
  v_session public.payment_sessions%ROWTYPE;
  v_existing public.transactions%ROWTYPE;
  v_result JSONB;
  v_amount INTEGER;
  v_tx_id UUID;
BEGIN
  -- Authenticate before accessing payment records.
  IF v_sender_id IS NULL THEN
    RETURN public._rpc_error('AUTH_REQUIRED', 'Authentication required');
  END IF;

  IF transfer_fpc.idempotency_key IS NULL THEN
    RETURN public._rpc_error('INVALID_REQUEST', 'Idempotency key required');
  END IF;

  SELECT p.role INTO v_sender_role
  FROM public.profiles p
  WHERE p.id = v_sender_id;

  IF v_sender_role IS DISTINCT FROM 'customer' THEN
    RETURN public._rpc_error('FORBIDDEN_ROLE', 'Only customer accounts can send FPC');
  END IF;

  IF transfer_fpc.amount IS NULL
     OR transfer_fpc.amount <= 0
     OR transfer_fpc.amount > 2147483647 THEN
    RETURN public._rpc_error('INVALID_AMOUNT', 'Amount must be a positive integer');
  END IF;

  v_amount := transfer_fpc.amount::INTEGER;

  SELECT p.* INTO v_recipient
  FROM public.profiles p
  WHERE p.facepay_id =
    UPPER(BTRIM(COALESCE(transfer_fpc.recipient_facepay_id, '')))
  LIMIT 1;

  IF v_recipient.id IS NULL
     OR v_recipient.role NOT IN ('customer', 'merchant') THEN
    RETURN public._rpc_error('NOT_FOUND', 'Recipient not found');
  END IF;

  IF v_recipient.id = v_sender_id THEN
    RETURN public._rpc_error('INVALID_REQUEST', 'Cannot send FPC to yourself');
  END IF;

  -- Check caller-scoped idempotency before session validation,
  -- because a legitimate retry may use an already-completed session.
  SELECT t.* INTO v_existing
  FROM public.transactions t
  WHERE t.from_user_id = v_sender_id
    AND t.idempotency_key = transfer_fpc.idempotency_key
  LIMIT 1;

  IF FOUND THEN
    IF v_existing.to_user_id IS DISTINCT FROM v_recipient.id
       OR v_existing.amount <> v_amount
       OR v_existing.payment_session_id IS DISTINCT FROM transfer_fpc.payment_session_id THEN
      RETURN public._rpc_error(
        'DUPLICATE_REQUEST',
        'Idempotency key was already used for a different payment'
      );
    END IF;

    RETURN public._transfer_replay_result(
      v_existing.id, v_sender_id, v_existing.to_user_id
    );
  END IF;

  -- Validate and lock an optional legacy payment session.
  IF transfer_fpc.payment_session_id IS NOT NULL THEN
    SELECT ps.* INTO v_session
    FROM public.payment_sessions ps
    WHERE ps.id = transfer_fpc.payment_session_id
    FOR UPDATE;

    IF v_session.id IS NULL
       OR v_session.payer_user_id IS DISTINCT FROM v_sender_id THEN
      RETURN public._rpc_error('NOT_FOUND', 'Payment session not found');
    END IF;

    -- A concurrent request using the same key may have completed while this
    -- call waited for the session lock. Re-check now so the retry replays the
    -- committed result instead of treating the completed session as stale.
    SELECT t.* INTO v_existing
    FROM public.transactions t
    WHERE t.from_user_id = v_sender_id
      AND t.idempotency_key = transfer_fpc.idempotency_key
    LIMIT 1;

    IF FOUND THEN
      IF v_existing.to_user_id IS DISTINCT FROM v_recipient.id
         OR v_existing.amount <> v_amount
         OR v_existing.payment_session_id IS DISTINCT FROM v_session.id THEN
        RETURN public._rpc_error(
          'DUPLICATE_REQUEST',
          'Idempotency key was already used for a different payment'
        );
      END IF;
      RETURN public._transfer_replay_result(
        v_existing.id, v_sender_id, v_existing.to_user_id
      );
    END IF;

    IF v_session.amount <> v_amount THEN
      RETURN public._rpc_error('INVALID_AMOUNT', 'Amount does not match payment session');
    END IF;

    IF v_session.status NOT IN ('pending', 'confirmed')
       OR v_session.expires_at <= now() THEN
      RETURN public._rpc_error('INTENT_STALE', 'Payment session is expired or no longer active');
    END IF;

    -- A session must identify its intended recipient.
    IF v_session.payee_user_id IS NULL
       AND v_session.merchant_id IS NULL THEN
      RETURN public._rpc_error('INVALID_SESSION', 'Payment session has no bound recipient');
    END IF;

    IF v_session.payee_user_id IS NOT NULL
       AND v_session.payee_user_id IS DISTINCT FROM v_recipient.id THEN
      RETURN public._rpc_error('INVALID_SESSION', 'Payment session recipient does not match');
    END IF;

    IF v_session.merchant_id IS NOT NULL
       AND v_session.merchant_id IS DISTINCT FROM v_recipient.id THEN
      RETURN public._rpc_error('INVALID_SESSION', 'Payment session merchant does not match');
    END IF;

    IF v_session.merchant_id IS NOT NULL
       AND v_recipient.role IS DISTINCT FROM 'merchant' THEN
      RETURN public._rpc_error('INVALID_SESSION', 'Payment session requires a merchant recipient');
    END IF;
  END IF;

  v_result := public._execute_fpc_transfer(
    v_sender_id,
    v_recipient.id,
    v_amount,
    transfer_fpc.idempotency_key,
    NULL,
    NULL
  );

  IF v_result ->> 'status' IS DISTINCT FROM 'success' THEN
    RETURN v_result;
  END IF;

  v_tx_id := (v_result ->> 'transaction_id')::UUID;

  -- Bind the legacy session to the completed transaction.
  IF v_session.id IS NOT NULL THEN
    SELECT t.* INTO v_existing
    FROM public.transactions t
    WHERE t.id = v_tx_id;

    IF v_existing.payment_session_id IS NOT NULL
       AND v_existing.payment_session_id IS DISTINCT FROM v_session.id THEN
      RETURN public._rpc_error('DUPLICATE_REQUEST', 'Transaction belongs to a different payment session');
    END IF;

    UPDATE public.transactions
    SET payment_session_id = v_session.id
    WHERE id = v_tx_id
      AND payment_session_id IS NULL;

    UPDATE public.payment_sessions
    SET status = 'completed'
    WHERE id = v_session.id
      AND status IN ('pending', 'confirmed');
  END IF;

  IF NOT COALESCE((v_result ->> 'replayed')::BOOLEAN, false) THEN
    PERFORM public._audit(
      v_sender_id,
      'transfer.completed',
      'transaction',
      v_tx_id,
      'success',
      NULL,
      v_tx_id::TEXT,
      jsonb_build_object(
        'amount', v_amount,
        'legacy_endpoint', true,
        'payment_session_id', transfer_fpc.payment_session_id
      )
    );
  END IF;

  RETURN v_result;

EXCEPTION
  WHEN OTHERS THEN
    RETURN public._rpc_error(
      'INTERNAL_ERROR',
      'Payment could not be completed'
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- ----------------------------------------------------------------------------
-- 7. OPTIONAL BIOMETRIC DEMO: consent, enrollment, deletion, minimal lookup
--    These functions implement an optional demo only. Neither blink detection
--    nor hand landmarks are identity verification, and none of these results
--    authorize a payment.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.give_biometric_consent(p_version TEXT DEFAULT 'v1')
RETURNS JSONB AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_role TEXT;
  v_version TEXT;
  v_now TIMESTAMPTZ := now();
BEGIN
  IF v_uid IS NULL THEN
    RETURN public._rpc_error('AUTH_REQUIRED', 'Authentication required');
  END IF;

  SELECT p.role INTO v_role FROM public.profiles p WHERE p.id = v_uid;
  IF v_role IS DISTINCT FROM 'customer' THEN
    RETURN public._rpc_error('FORBIDDEN_ROLE', 'Optional face demo enrollment is available to customer accounts only');
  END IF;

  v_version := LEFT(COALESCE(NULLIF(BTRIM(COALESCE(p_version, '')), ''), 'v1'), 32);

  UPDATE public.profiles
  SET biometric_consent_at = v_now,
      biometric_consent_version = v_version,
      biometric_consent_revoked_at = NULL,
      updated_at = v_now
  WHERE id = v_uid;

  PERFORM public._audit(v_uid, 'biometric.consent_given', 'profile', v_uid, 'success', NULL, NULL,
    jsonb_build_object('consent_version', v_version));

  RETURN jsonb_build_object(
    'status', 'success',
    'code', 'OK',
    'message', 'Biometric demo consent recorded',
    'consent_version', v_version,
    'consent_at', v_now
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.enroll_face(
  p_embedding DOUBLE PRECISION[],
  p_model_version INTEGER DEFAULT 1,
  p_sample_count INTEGER DEFAULT 3
) RETURNS JSONB AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_profile public.profiles%ROWTYPE;
  v_enrollment_id UUID;
  v_model_version INTEGER;
  v_sample_count INTEGER;
BEGIN
  IF v_user_id IS NULL THEN
    RETURN public._rpc_error('AUTH_REQUIRED', 'Authentication required');
  END IF;

  SELECT p.* INTO v_profile FROM public.profiles p WHERE p.id = v_user_id;
  IF v_profile.role IS DISTINCT FROM 'customer' THEN
    RETURN public._rpc_error('FORBIDDEN_ROLE', 'Optional face demo enrollment is available to customer accounts only');
  END IF;

  IF v_profile.biometric_consent_at IS NULL OR v_profile.biometric_consent_revoked_at IS NOT NULL THEN
    RETURN public._rpc_error('CONSENT_REQUIRED', 'Record biometric demo consent before enrolling a face');
  END IF;

  IF p_embedding IS NULL OR array_length(p_embedding, 1) IS DISTINCT FROM 128 THEN
    RETURN public._rpc_error('INVALID_REQUEST', 'A 128-dimension face embedding is required');
  END IF;

  v_model_version := LEAST(GREATEST(COALESCE(p_model_version, 1), 1), 10);
  v_sample_count := LEAST(GREATEST(COALESCE(p_sample_count, 3), 1), 10);

  -- Replace any earlier optional demo template (data minimisation: only one
  -- template is retained per user while enrolled).
  DELETE FROM public.face_enrollments WHERE user_id = v_user_id;

  INSERT INTO public.face_enrollments (user_id, protected_embedding, model_version, sample_count, is_current)
  VALUES (v_user_id, p_embedding, v_model_version, v_sample_count, true)
  RETURNING id INTO v_enrollment_id;

  UPDATE public.profiles
  SET face_enrolled = true,
      face_model_version = v_model_version,
      updated_at = now()
  WHERE id = v_user_id;

  PERFORM public._audit(v_user_id, 'biometric.enrolled', 'face_enrollment', v_enrollment_id, 'success', NULL, NULL,
    jsonb_build_object('model_version', v_model_version, 'sample_count', v_sample_count));

  RETURN jsonb_build_object(
    'status', 'success',
    'code', 'OK',
    'enrollment_id', v_enrollment_id,
    'user_id', v_user_id,
    'model_version', v_model_version
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.delete_my_face()
RETURNS JSONB AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_deleted INTEGER := 0;
BEGIN
  IF v_uid IS NULL THEN
    RETURN public._rpc_error('AUTH_REQUIRED', 'Authentication required');
  END IF;

  -- Remove active and retired enrollment records.
  DELETE FROM public.face_enrollments WHERE user_id = v_uid;
  GET DIAGNOSTICS v_deleted = ROW_COUNT;

  UPDATE public.profiles
  SET face_enrolled = false,
      face_model_version = 1,
      biometric_consent_revoked_at = now(),
      updated_at = now()
  WHERE id = v_uid;

  PERFORM public._audit(v_uid, 'biometric.deleted', 'profile', v_uid, 'success', NULL, NULL,
    jsonb_build_object('deleted_enrollments', v_deleted));

  RETURN jsonb_build_object(
    'status', 'success',
    'code', 'OK',
    'message', 'Face demo enrollment deleted and biometric consent revoked',
    'deleted_enrollments', v_deleted
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- Optional self-check demo. Returns similarity only for the caller's own
-- enrolled face and is informational only.
CREATE OR REPLACE FUNCTION public.verify_my_face(
  p_embedding DOUBLE PRECISION[],
  p_threshold DOUBLE PRECISION DEFAULT 0.92
) RETURNS JSONB AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_threshold DOUBLE PRECISION;
  v_similarity DOUBLE PRECISION;
BEGIN
  IF v_user_id IS NULL THEN
    RETURN public._rpc_error('AUTH_REQUIRED', 'Authentication required');
  END IF;

  IF p_embedding IS NULL OR array_length(p_embedding, 1) IS DISTINCT FROM 128 THEN
    RETURN jsonb_build_object('status', 'error', 'code', 'INVALID_REQUEST', 'matched', false, 'similarity', 0.0, 'message', 'A 128-dimension face embedding is required');
  END IF;

  v_threshold := LEAST(GREATEST(COALESCE(p_threshold, 0.92), 0.85), 1.0);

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
    AND array_length(fe.protected_embedding, 1) = 128
  GROUP BY fe.id
  LIMIT 1;

  IF v_similarity IS NULL THEN
    RETURN jsonb_build_object(
      'status', 'success', 'code', 'OK', 'matched', false, 'similarity', 0.0,
      'demo_only', true, 'message', 'No enrolled face found for your account'
    );
  END IF;

  RETURN jsonb_build_object(
    'status', 'success',
    'code', 'OK',
    'matched', v_similarity >= v_threshold,
    'similarity', v_similarity,
    'demo_only', true,
    'message', 'Optional face demo only — not identity verification and never a payment authorization'
  );
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public;

-- Exact FacePay ID lookup. Only minimum public-facing recipient fields.
CREATE OR REPLACE FUNCTION public.lookup_recipient(p_facepay_id TEXT)
RETURNS JSONB AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_normalized TEXT;
  v_result JSONB;
BEGIN
  IF v_uid IS NULL THEN
    RETURN public._rpc_error('AUTH_REQUIRED', 'Authentication required');
  END IF;

  v_normalized := UPPER(BTRIM(COALESCE(p_facepay_id, '')));
  IF v_normalized = '' THEN
    RETURN public._rpc_error('NOT_FOUND', 'Recipient not found');
  END IF;

  SELECT jsonb_build_object(
    'facepay_id', p.facepay_id,
    'display_name', CASE
      WHEN p.role = 'merchant' THEN COALESCE(NULLIF(p.business_name, ''), p.full_name)
      ELSE p.full_name
    END,
    'role', p.role,
    'business_name', p.business_name,
    'business_category', p.business_category,
    'merchant_id', p.merchant_id
  )
  INTO v_result
  FROM public.profiles p
  WHERE p.facepay_id = v_normalized
    AND p.role IN ('customer', 'merchant')
  LIMIT 1;

  IF v_result IS NULL THEN
    RETURN public._rpc_error('NOT_FOUND', 'Recipient not found');
  END IF;

  RETURN jsonb_build_object('status', 'success', 'code', 'OK', 'recipient', v_result);
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public;

-- Optional face-lookup demo. Returns no IDs and no similarity scores.
DROP FUNCTION IF EXISTS public.match_face_embedding(DOUBLE PRECISION[], DOUBLE PRECISION, INTEGER);
CREATE FUNCTION public.match_face_embedding(
  p_embedding DOUBLE PRECISION[],
  p_threshold DOUBLE PRECISION DEFAULT 0.92,
  p_limit INTEGER DEFAULT 3
) RETURNS TABLE (
  facepay_id TEXT,
  display_name TEXT,
  role TEXT,
  business_name TEXT,
  merchant_id TEXT
) AS $$
DECLARE
  v_threshold DOUBLE PRECISION := LEAST(GREATEST(COALESCE(p_threshold, 0.92), 0.85), 1.0);
  v_limit INTEGER := LEAST(GREATEST(COALESCE(p_limit, 3), 1), 3);
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '28000';
  END IF;

  IF p_embedding IS NULL OR array_length(p_embedding, 1) IS DISTINCT FROM 128 THEN
    RAISE EXCEPTION 'A 128-dimension face embedding is required' USING ERRCODE = '22023';
  END IF;

  RETURN QUERY
  WITH scored AS (
    SELECT
      p.facepay_id,
      CASE
        WHEN p.role = 'merchant' THEN COALESCE(NULLIF(p.business_name, ''), p.full_name)
        ELSE p.full_name
      END AS display_name,
      p.role,
      p.business_name,
      p.merchant_id,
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
      AND p.facepay_id IS NOT NULL
      AND p.role IN ('customer', 'merchant')
      AND array_length(fe.protected_embedding, 1) = 128
  )
  SELECT s.facepay_id, s.display_name, s.role, s.business_name, s.merchant_id
  FROM scored s
  WHERE s.similarity >= v_threshold
  ORDER BY s.similarity DESC
  LIMIT v_limit;
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public;

-- ----------------------------------------------------------------------------
-- 8. SERVER-OWNED PAYMENT INTENTS
--    created -> awaiting_confirmation -> processing -> completed
--    awaiting_confirmation -> cancelled | expired | failed
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.create_payment_intent(
  p_recipient_facepay_id TEXT DEFAULT NULL,
  p_amount BIGINT DEFAULT NULL,
  p_note TEXT DEFAULT NULL,
  p_request_token TEXT DEFAULT NULL
) RETURNS JSONB AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_profile public.profiles%ROWTYPE;
  v_payee public.profiles%ROWTYPE;
  v_req public.merchant_collection_requests%ROWTYPE;
  v_intent public.payment_intents%ROWTYPE;
  v_amount INTEGER;
  v_note TEXT;
  v_merchant_id UUID;
  v_request_id UUID;
  v_open_count INTEGER;
  v_balance INTEGER;
  v_token TEXT;
BEGIN
  IF v_uid IS NULL THEN
    RETURN public._rpc_error('AUTH_REQUIRED', 'Authentication required');
  END IF;

  SELECT p.* INTO v_profile FROM public.profiles p WHERE p.id = v_uid;
  IF v_profile.id IS NULL THEN
    RETURN public._rpc_error('AUTH_REQUIRED', 'Authentication required');
  END IF;
  IF v_profile.role IS DISTINCT FROM 'customer' THEN
    RETURN public._rpc_error('FORBIDDEN_ROLE', 'Only customer accounts can start payments');
  END IF;

  -- Serialize this payer's open-intent count and insert, preventing concurrent
  -- requests from exceeding the configured limit.
  PERFORM pg_advisory_xact_lock(
    hashtextextended('facepay:payment-intents:' || v_uid::TEXT, 0)
  );

  -- Housekeeping: expire stale open intents for this payer and cap open count.
  UPDATE public.payment_intents
    SET status = 'expired', failure_code = 'INTENT_EXPIRED', updated_at = now()
    WHERE payer_user_id = v_uid
      AND status IN ('created', 'awaiting_confirmation')
      AND expires_at <= now();

  SELECT COUNT(*) INTO v_open_count
    FROM public.payment_intents
    WHERE payer_user_id = v_uid AND status IN ('created', 'awaiting_confirmation');
  IF v_open_count >= 10 THEN
    RETURN public._rpc_error('RATE_LIMITED', 'Too many open payment reviews. Complete or cancel one first.');
  END IF;

  v_note := LEFT(NULLIF(BTRIM(COALESCE(p_note, '')), ''), 120);
  v_token := NULLIF(BTRIM(COALESCE(p_request_token, '')), '');

  IF v_token IS NOT NULL THEN
    -- Merchant collection request flow: amount and payee are bound by the
    -- server-side request, never by client-supplied amount/recipient.
    SELECT r.* INTO v_req
      FROM public.merchant_collection_requests r
      WHERE r.token = v_token
      FOR UPDATE;
    IF v_req.id IS NULL THEN
      RETURN public._rpc_error('NOT_FOUND', 'Payment request not found');
    END IF;

    IF v_req.status IN ('created', 'awaiting_confirmation') AND v_req.expires_at <= now() THEN
      UPDATE public.merchant_collection_requests SET status = 'expired', updated_at = now() WHERE id = v_req.id;
      v_req.status := 'expired';
    END IF;

    IF v_req.status = 'completed' THEN
      RETURN public._rpc_error('REQUEST_CANCELLED', 'This payment request has already been paid');
    END IF;
    IF v_req.status = 'expired' THEN
      RETURN public._rpc_error('REQUEST_EXPIRED', 'This payment request has expired');
    END IF;
    IF v_req.status = 'cancelled' THEN
      RETURN public._rpc_error('REQUEST_CANCELLED', 'This payment request was cancelled');
    END IF;
    IF v_req.status NOT IN ('created', 'awaiting_confirmation') THEN
      RETURN public._rpc_error('REQUEST_CANCELLED', 'This payment request is no longer payable');
    END IF;

    SELECT p.* INTO v_payee FROM public.profiles p WHERE p.id = v_req.merchant_id;
    IF v_payee.id IS NULL OR v_payee.role IS DISTINCT FROM 'merchant' THEN
      RETURN public._rpc_error('NOT_FOUND', 'Merchant account is unavailable');
    END IF;

    IF p_amount IS NOT NULL AND p_amount <> v_req.amount THEN
      RETURN public._rpc_error('INVALID_AMOUNT', 'Amount does not match this payment request');
    END IF;

    v_amount := v_req.amount;
    v_note := COALESCE(v_note, v_req.note);
    v_merchant_id := v_payee.id;
    v_request_id := v_req.id;
  ELSE
    IF p_amount IS NULL OR p_amount <= 0 OR p_amount > 2147483647 THEN
      RETURN public._rpc_error('INVALID_AMOUNT', 'Amount must be a positive whole number of FPC');
    END IF;
    v_amount := p_amount::INTEGER;

    SELECT p.* INTO v_payee
      FROM public.profiles p
      WHERE p.facepay_id = UPPER(BTRIM(COALESCE(p_recipient_facepay_id, '')))
      LIMIT 1;
    IF v_payee.id IS NULL OR v_payee.role NOT IN ('customer', 'merchant') THEN
      RETURN public._rpc_error('NOT_FOUND', 'Recipient not found');
    END IF;
    IF v_payee.id = v_uid THEN
      RETURN public._rpc_error('INVALID_REQUEST', 'Cannot send FPC to yourself');
    END IF;

    v_merchant_id := CASE WHEN v_payee.role = 'merchant' THEN v_payee.id ELSE NULL END;
    v_request_id := NULL;
  END IF;

  SELECT w.balance INTO v_balance FROM public.wallets w WHERE w.user_id = v_uid;
  IF COALESCE(v_balance, 0) < v_amount THEN
    RETURN public._rpc_error('INSUFFICIENT_BALANCE', 'Insufficient FPC balance for this payment');
  END IF;

  INSERT INTO public.payment_intents (
    payer_user_id, payee_user_id, merchant_id, request_id, amount, note,
    status, challenge, expires_at
  ) VALUES (
    v_uid, v_payee.id, v_merchant_id, v_request_id, v_amount, v_note,
    'awaiting_confirmation', REPLACE(gen_random_uuid()::TEXT, '-', ''),
    now() + interval '5 minutes'
  )
  RETURNING * INTO v_intent;

  PERFORM public._audit(v_uid, 'payment_intent.created', 'payment_intent', v_intent.id, 'success', NULL,
    v_intent.reference,
    jsonb_build_object('amount', v_intent.amount, 'request_id', v_request_id, 'recipient_role', v_payee.role));

  RETURN jsonb_build_object(
    'status', 'success',
    'code', 'OK',
    'intent', jsonb_build_object(
      'id', v_intent.id,
      'reference', v_intent.reference,
      'amount', v_intent.amount,
      'note', v_intent.note,
      'intent_status', v_intent.status,
      'challenge', v_intent.challenge,
      'expires_at', v_intent.expires_at,
      'created_at', v_intent.created_at,
      'request_id', v_intent.request_id,
      'recipient', jsonb_build_object(
        'facepay_id', v_payee.facepay_id,
        'display_name', CASE
          WHEN v_payee.role = 'merchant' THEN COALESCE(NULLIF(v_payee.business_name, ''), v_payee.full_name)
          ELSE v_payee.full_name
        END,
        'role', v_payee.role,
        'business_name', v_payee.business_name,
        'business_category', v_payee.business_category,
        'merchant_id', v_payee.merchant_id
      ),
      'payer_balance_after_preview', COALESCE(v_balance, 0) - v_intent.amount,
      'simulation_notice', 'Simulated FPC — no cash value'
    )
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.confirm_payment_intent(
  p_intent_id UUID,
  p_challenge TEXT,
  p_idempotency_key UUID
) RETURNS JSONB AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_role TEXT;
  v_intent public.payment_intents%ROWTYPE;
  v_existing public.transactions%ROWTYPE;
  v_payee public.profiles%ROWTYPE;
  v_req public.merchant_collection_requests%ROWTYPE;
  v_result JSONB;
  v_tx_id UUID;
BEGIN
  IF v_uid IS NULL THEN
    RETURN public._rpc_error('AUTH_REQUIRED', 'Authentication required');
  END IF;

  SELECT p.role INTO v_role FROM public.profiles p WHERE p.id = v_uid;
  IF v_role IS DISTINCT FROM 'customer' THEN
    RETURN public._rpc_error('FORBIDDEN_ROLE', 'Only customer accounts can confirm payments');
  END IF;

  IF p_intent_id IS NULL OR p_idempotency_key IS NULL THEN
    RETURN public._rpc_error('INVALID_REQUEST', 'Payment intent and idempotency key are required');
  END IF;

  -- Lock the intent so concurrent confirmations serialize.
  SELECT i.* INTO v_intent
    FROM public.payment_intents i
    WHERE i.id = p_intent_id
    FOR UPDATE;
  IF v_intent.id IS NULL OR v_intent.payer_user_id <> v_uid THEN
    RETURN public._rpc_error('NOT_FOUND', 'Payment not found');
  END IF;

  -- Caller-scoped idempotency lookup. Replaying the same key for the same
  -- intent returns the safe stored result without a second debit.
  SELECT t.* INTO v_existing
    FROM public.transactions t
    WHERE t.from_user_id = v_uid
      AND t.idempotency_key = p_idempotency_key
    LIMIT 1;
  IF FOUND THEN
    IF v_existing.intent_id = v_intent.id THEN
      RETURN public._transfer_replay_result(v_existing.id, v_uid, v_intent.payee_user_id)
        || jsonb_build_object(
          'intent_id', v_intent.id,
          'intent_status', v_intent.status,
          'reference', v_intent.reference
        );
    END IF;
    RETURN public._rpc_error('DUPLICATE_REQUEST', 'Idempotency key was already used for a different payment');
  END IF;

  IF v_intent.status = 'completed' THEN
    RETURN public._rpc_error('INTENT_ALREADY_USED', 'This payment has already been completed');
  END IF;
  IF v_intent.status = 'expired' THEN
    RETURN public._rpc_error('INTENT_EXPIRED', 'This payment review has expired. Start a new payment.');
  END IF;
  IF v_intent.status = 'cancelled' THEN
    RETURN public._rpc_error('INTENT_STALE', 'This payment was cancelled. Start a new payment.');
  END IF;
  IF v_intent.status NOT IN ('created', 'awaiting_confirmation') THEN
    RETURN jsonb_build_object(
      'status', 'error',
      'code', COALESCE(v_intent.failure_code, 'STATUS_UNKNOWN'),
      'message', CASE WHEN v_intent.status = 'failed'
        THEN 'This payment attempt did not complete. Review and start a new payment.'
        ELSE 'Payment status is unknown. Check status before retrying.' END,
      'retryable', false,
      'intent_id', v_intent.id,
      'intent_status', v_intent.status,
      'reference', v_intent.reference
    );
  END IF;

  IF v_intent.expires_at <= now() THEN
    UPDATE public.payment_intents
      SET status = 'expired', failure_code = 'INTENT_EXPIRED', updated_at = now()
      WHERE id = v_intent.id;
    PERFORM public._audit(v_uid, 'payment_intent.expired', 'payment_intent', v_intent.id, 'denied', 'expired',
      v_intent.reference, '{}'::JSONB);
    RETURN public._rpc_error('INTENT_EXPIRED', 'This payment review has expired. Start a new payment.');
  END IF;

  IF p_challenge IS NULL OR v_intent.challenge IS DISTINCT FROM p_challenge THEN
    PERFORM public._audit(v_uid, 'payment_intent.confirm_denied', 'payment_intent', v_intent.id, 'denied',
      'challenge_mismatch', v_intent.reference, '{}'::JSONB);
    RETURN public._rpc_error('INTENT_STALE', 'Review the payment details again before confirming.');
  END IF;

  -- Validate the bound merchant request (if any) while holding its row lock.
  IF v_intent.request_id IS NOT NULL THEN
    SELECT r.* INTO v_req
      FROM public.merchant_collection_requests r
      WHERE r.id = v_intent.request_id
      FOR UPDATE;
    IF v_req.id IS NULL OR v_req.merchant_id <> v_intent.payee_user_id OR v_req.amount <> v_intent.amount THEN
      UPDATE public.payment_intents SET status = 'failed', failure_code = 'REQUEST_CANCELLED', updated_at = now() WHERE id = v_intent.id;
      RETURN public._rpc_error('REQUEST_CANCELLED', 'This payment request is no longer valid.');
    END IF;
    IF v_req.status IN ('created', 'awaiting_confirmation') AND v_req.expires_at <= now() THEN
      UPDATE public.merchant_collection_requests SET status = 'expired', updated_at = now() WHERE id = v_req.id;
      UPDATE public.payment_intents SET status = 'expired', failure_code = 'REQUEST_EXPIRED', updated_at = now() WHERE id = v_intent.id;
      RETURN public._rpc_error('REQUEST_EXPIRED', 'This payment request has expired.');
    END IF;
    IF v_req.status = 'completed' THEN
      UPDATE public.payment_intents SET status = 'failed', failure_code = 'REQUEST_CANCELLED', updated_at = now() WHERE id = v_intent.id;
      RETURN public._rpc_error('REQUEST_CANCELLED', 'This payment request has already been paid.');
    END IF;
    IF v_req.status NOT IN ('created', 'awaiting_confirmation') THEN
      UPDATE public.payment_intents SET status = 'failed', failure_code = 'REQUEST_CANCELLED', updated_at = now() WHERE id = v_intent.id;
      RETURN public._rpc_error('REQUEST_CANCELLED', 'This payment request is no longer payable.');
    END IF;
  END IF;

  SELECT p.* INTO v_payee FROM public.profiles p WHERE p.id = v_intent.payee_user_id;
  IF v_payee.id IS NULL OR v_payee.role NOT IN ('customer', 'merchant') THEN
    UPDATE public.payment_intents SET status = 'failed', failure_code = 'NOT_FOUND', updated_at = now() WHERE id = v_intent.id;
    RETURN public._rpc_error('NOT_FOUND', 'Recipient is no longer available.');
  END IF;

  UPDATE public.payment_intents SET status = 'processing', updated_at = now() WHERE id = v_intent.id;

  v_result := public._execute_fpc_transfer(
    v_uid, v_intent.payee_user_id, v_intent.amount, p_idempotency_key, v_intent.id, v_intent.request_id
  );

  IF COALESCE(v_result ->> 'status', '') IS DISTINCT FROM 'success' THEN
    UPDATE public.payment_intents
      SET status = 'failed', failure_code = COALESCE(v_result ->> 'code', 'INTERNAL_ERROR'), updated_at = now()
      WHERE id = v_intent.id;
    PERFORM public._audit(v_uid, 'payment_intent.failed', 'payment_intent', v_intent.id, 'error',
      COALESCE(v_result ->> 'code', 'INTERNAL_ERROR'), v_intent.reference,
      jsonb_build_object('amount', v_intent.amount));
    RETURN v_result || jsonb_build_object(
      'intent_id', v_intent.id, 'intent_status', 'failed', 'reference', v_intent.reference
    );
  END IF;

  v_tx_id := (v_result ->> 'transaction_id')::UUID;

  UPDATE public.payment_intents
    SET status = 'completed', completed_transaction_id = v_tx_id, consumed_at = now(), updated_at = now()
    WHERE id = v_intent.id;

  IF v_intent.request_id IS NOT NULL THEN
    UPDATE public.merchant_collection_requests
      SET status = 'completed', completed_transaction_id = v_tx_id, completed_at = now(), updated_at = now()
      WHERE id = v_intent.request_id AND status IN ('created', 'awaiting_confirmation', 'processing');
    PERFORM public._audit(v_uid, 'merchant_request.completed', 'merchant_collection_request', v_intent.request_id,
      'success', NULL, v_intent.reference,
      jsonb_build_object('transaction_id', v_tx_id, 'amount', v_intent.amount));
  END IF;

  PERFORM public._audit(v_uid, 'payment_intent.completed', 'payment_intent', v_intent.id, 'success', NULL,
    v_intent.reference,
    jsonb_build_object('transaction_id', v_tx_id, 'amount', v_intent.amount, 'request_id', v_intent.request_id));
  PERFORM public._audit(v_uid, 'transfer.completed', 'transaction', v_tx_id, 'success', NULL,
    v_intent.reference,
    jsonb_build_object('amount', v_intent.amount, 'intent_id', v_intent.id, 'request_id', v_intent.request_id));

  RETURN v_result || jsonb_build_object(
    'intent_id', v_intent.id,
    'intent_status', 'completed',
    'reference', v_intent.reference,
    'request_id', v_intent.request_id,
    'request_status', CASE WHEN v_intent.request_id IS NOT NULL THEN 'completed' ELSE NULL END
  );
EXCEPTION
  WHEN OTHERS THEN
    -- Subtransaction rolled back; intent remains unconsumed so the client can
    -- look up status and retry with the SAME idempotency key.
    RETURN public._rpc_error('INTERNAL_ERROR', 'Payment could not be completed. Check payment status before retrying.');
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.get_payment_intent(p_intent_id UUID)
RETURNS JSONB AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_intent public.payment_intents%ROWTYPE;
  v_payee public.profiles%ROWTYPE;
  v_tx public.transactions%ROWTYPE;
  v_is_admin BOOLEAN := false;
BEGIN
  IF v_uid IS NULL THEN
    RETURN public._rpc_error('AUTH_REQUIRED', 'Authentication required');
  END IF;

  SELECT public.is_admin() INTO v_is_admin;
  SELECT i.* INTO v_intent FROM public.payment_intents i WHERE i.id = p_intent_id;
  IF v_intent.id IS NULL OR (v_intent.payer_user_id <> v_uid AND NOT COALESCE(v_is_admin, false)) THEN
    RETURN public._rpc_error('NOT_FOUND', 'Payment not found');
  END IF;

  IF v_intent.status IN ('created', 'awaiting_confirmation') AND v_intent.expires_at <= now() THEN
    UPDATE public.payment_intents
      SET status = 'expired', failure_code = 'INTENT_EXPIRED', updated_at = now()
      WHERE id = v_intent.id AND status IN ('created', 'awaiting_confirmation')
      RETURNING * INTO v_intent;
  END IF;

  SELECT p.* INTO v_payee FROM public.profiles p WHERE p.id = v_intent.payee_user_id;
  IF v_intent.completed_transaction_id IS NOT NULL THEN
    SELECT t.* INTO v_tx FROM public.transactions t WHERE t.id = v_intent.completed_transaction_id;
  END IF;

  RETURN jsonb_build_object(
    'status', 'success',
    'code', 'OK',
    'intent', jsonb_build_object(
      'id', v_intent.id,
      'reference', v_intent.reference,
      'amount', v_intent.amount,
      'note', v_intent.note,
      'intent_status', v_intent.status,
      'failure_code', v_intent.failure_code,
      'expires_at', v_intent.expires_at,
      'created_at', v_intent.created_at,
      'updated_at', v_intent.updated_at,
      'completed_at', v_intent.consumed_at,
      'request_id', v_intent.request_id,
      'transaction_id', v_intent.completed_transaction_id,
      'transaction_status', v_tx.status,
      'recipient', jsonb_build_object(
        'facepay_id', v_payee.facepay_id,
        'display_name', CASE
          WHEN v_payee.role = 'merchant' THEN COALESCE(NULLIF(v_payee.business_name, ''), v_payee.full_name)
          ELSE v_payee.full_name
        END,
        'role', v_payee.role,
        'business_name', v_payee.business_name,
        'merchant_id', v_payee.merchant_id
      )
    )
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.cancel_payment_intent(p_intent_id UUID)
RETURNS JSONB AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_intent public.payment_intents%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN
    RETURN public._rpc_error('AUTH_REQUIRED', 'Authentication required');
  END IF;

  SELECT i.* INTO v_intent FROM public.payment_intents i WHERE i.id = p_intent_id FOR UPDATE;
  IF v_intent.id IS NULL OR v_intent.payer_user_id <> v_uid THEN
    RETURN public._rpc_error('NOT_FOUND', 'Payment not found');
  END IF;

  IF v_intent.status = 'cancelled' THEN
    RETURN jsonb_build_object('status', 'success', 'code', 'OK', 'intent_id', v_intent.id, 'intent_status', 'cancelled');
  END IF;
  IF v_intent.status IN ('created', 'awaiting_confirmation') THEN
    UPDATE public.payment_intents
      SET status = 'cancelled', failure_code = 'CANCELLED', updated_at = now()
      WHERE id = v_intent.id;
    PERFORM public._audit(v_uid, 'payment_intent.cancelled', 'payment_intent', v_intent.id, 'success', NULL,
      v_intent.reference, '{}'::JSONB);
    RETURN jsonb_build_object('status', 'success', 'code', 'OK', 'intent_id', v_intent.id, 'intent_status', 'cancelled');
  END IF;
  IF v_intent.status = 'completed' THEN
    RETURN public._rpc_error('INTENT_ALREADY_USED', 'This payment has already been completed');
  END IF;
  IF v_intent.status = 'expired' THEN
    RETURN public._rpc_error('INTENT_EXPIRED', 'This payment review has already expired');
  END IF;
  RETURN public._rpc_error('INTENT_STALE', 'This payment can no longer be cancelled');
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- ----------------------------------------------------------------------------
-- 9. MERCHANT COLLECTION REQUESTS (amount-bound, opaque one-use token)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.create_collection_request(
  p_amount BIGINT,
  p_reference TEXT DEFAULT NULL,
  p_expires_minutes INTEGER DEFAULT 15
) RETURNS JSONB AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_role TEXT;
  v_amount INTEGER;
  v_note TEXT;
  v_minutes INTEGER;
  v_token TEXT;
  v_req public.merchant_collection_requests%ROWTYPE;
  v_open_count INTEGER;
BEGIN
  IF v_uid IS NULL THEN
    RETURN public._rpc_error('AUTH_REQUIRED', 'Authentication required');
  END IF;

  SELECT p.role INTO v_role FROM public.profiles p WHERE p.id = v_uid;
  IF v_role IS DISTINCT FROM 'merchant' THEN
    RETURN public._rpc_error('FORBIDDEN_ROLE', 'Only merchant accounts can create payment requests');
  END IF;

  -- Serialize this merchant's open-request count and insert, preventing
  -- concurrent requests from exceeding the configured limit.
  PERFORM pg_advisory_xact_lock(
    hashtextextended('facepay:collection-requests:' || v_uid::TEXT, 0)
  );

  IF p_amount IS NULL OR p_amount <= 0 OR p_amount > 2147483647 THEN
    RETURN public._rpc_error('INVALID_AMOUNT', 'Amount must be a positive whole number of FPC');
  END IF;
  v_amount := p_amount::INTEGER;
  v_note := LEFT(NULLIF(BTRIM(COALESCE(p_reference, '')), ''), 80);
  v_minutes := LEAST(GREATEST(COALESCE(p_expires_minutes, 15), 1), 60);

  UPDATE public.merchant_collection_requests
    SET status = 'expired', updated_at = now()
    WHERE merchant_id = v_uid
      AND status IN ('created', 'awaiting_confirmation')
      AND expires_at <= now();

  SELECT COUNT(*) INTO v_open_count
    FROM public.merchant_collection_requests
    WHERE merchant_id = v_uid AND status IN ('created', 'awaiting_confirmation');
  IF v_open_count >= 25 THEN
    RETURN public._rpc_error('RATE_LIMITED', 'Too many open payment requests. Cancel or wait for one to expire.');
  END IF;

  v_token := LOWER(
    REPLACE(gen_random_uuid()::TEXT, '-', '') || REPLACE(gen_random_uuid()::TEXT, '-', '')
  );

  INSERT INTO public.merchant_collection_requests (
    merchant_id, token, amount, note, status, expires_at
  ) VALUES (
    v_uid, v_token, v_amount, v_note, 'awaiting_confirmation',
    now() + make_interval(mins => v_minutes)
  )
  RETURNING * INTO v_req;

  PERFORM public._audit(v_uid, 'merchant_request.created', 'merchant_collection_request', v_req.id, 'success',
    NULL, v_req.id::TEXT, jsonb_build_object('amount', v_req.amount));

  RETURN jsonb_build_object(
    'status', 'success',
    'code', 'OK',
    'request', jsonb_build_object(
      'id', v_req.id,
      'token', v_req.token,
      'amount', v_req.amount,
      'note', v_req.note,
      'request_status', v_req.status,
      'expires_at', v_req.expires_at,
      'created_at', v_req.created_at
    )
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- Token-addressed view for the customer paying the request (or merchant
-- checking status). Returns only public-safe merchant details.
CREATE OR REPLACE FUNCTION public.get_collection_request_by_token(p_token TEXT)
RETURNS JSONB AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_token TEXT;
  v_req public.merchant_collection_requests%ROWTYPE;
  v_merchant public.profiles%ROWTYPE;
  v_caller_role TEXT;
BEGIN
  IF v_uid IS NULL THEN
    RETURN public._rpc_error('AUTH_REQUIRED', 'Authentication required');
  END IF;

  v_token := LOWER(BTRIM(COALESCE(p_token, '')));
  IF v_token = '' THEN
    RETURN public._rpc_error('NOT_FOUND', 'Payment request not found');
  END IF;

  SELECT r.* INTO v_req FROM public.merchant_collection_requests r WHERE r.token = v_token;
  IF v_req.id IS NULL THEN
    RETURN public._rpc_error('NOT_FOUND', 'Payment request not found');
  END IF;

  IF v_req.status IN ('created', 'awaiting_confirmation') AND v_req.expires_at <= now() THEN
    UPDATE public.merchant_collection_requests
      SET status = 'expired', updated_at = now()
      WHERE id = v_req.id AND status IN ('created', 'awaiting_confirmation');
    v_req.status := 'expired';
  END IF;

  SELECT p.* INTO v_merchant FROM public.profiles p WHERE p.id = v_req.merchant_id;
  SELECT p.role INTO v_caller_role FROM public.profiles p WHERE p.id = v_uid;

  RETURN jsonb_build_object(
    'status', 'success',
    'code', 'OK',
    'request', jsonb_build_object(
      'token', v_req.token,
      'amount', v_req.amount,
      'note', v_req.note,
      'request_status', v_req.status,
      'expires_at', v_req.expires_at,
      'created_at', v_req.created_at,
      'completed_at', v_req.completed_at,
      'cancelled_at', v_req.cancelled_at,
      'payable', (
        v_req.status IN ('created', 'awaiting_confirmation')
        AND v_req.expires_at > now()
        AND v_caller_role = 'customer'
        AND v_req.merchant_id <> v_uid
      ),
      'merchant', jsonb_build_object(
        'display_name', COALESCE(NULLIF(v_merchant.business_name, ''), v_merchant.full_name),
        'business_name', v_merchant.business_name,
        'business_category', v_merchant.business_category,
        'facepay_id', v_merchant.facepay_id,
        'merchant_id', v_merchant.merchant_id,
        'role', v_merchant.role
      )
    )
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.cancel_collection_request(p_request_id UUID)
RETURNS JSONB AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_req public.merchant_collection_requests%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN
    RETURN public._rpc_error('AUTH_REQUIRED', 'Authentication required');
  END IF;

  SELECT r.* INTO v_req
    FROM public.merchant_collection_requests r
    WHERE r.id = p_request_id
    FOR UPDATE;
  IF v_req.id IS NULL OR v_req.merchant_id <> v_uid THEN
    RETURN public._rpc_error('NOT_FOUND', 'Payment request not found');
  END IF;

  IF v_req.status = 'cancelled' THEN
    RETURN jsonb_build_object('status', 'success', 'code', 'OK', 'request_status', 'cancelled');
  END IF;
  IF v_req.status IN ('created', 'awaiting_confirmation') THEN
    UPDATE public.merchant_collection_requests
      SET status = 'cancelled', cancelled_at = now(), updated_at = now()
      WHERE id = v_req.id;
    PERFORM public._audit(v_uid, 'merchant_request.cancelled', 'merchant_collection_request', v_req.id, 'success',
      NULL, v_req.id::TEXT, '{}'::JSONB);
    RETURN jsonb_build_object('status', 'success', 'code', 'OK', 'request_status', 'cancelled');
  END IF;

  RETURN public._rpc_error('REQUEST_CANCELLED', 'This payment request can no longer be cancelled');
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- ----------------------------------------------------------------------------
-- 10. PARTICIPANT-SCOPED RECEIPT
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_transaction_receipt(p_tx_id UUID)
RETURNS JSONB AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_is_admin BOOLEAN := false;
  v_tx public.transactions%ROWTYPE;
  v_from public.profiles%ROWTYPE;
  v_to public.profiles%ROWTYPE;
  v_ref TEXT;
  v_counterpart_name TEXT;
  v_counterpart_facepay TEXT;
  v_counterpart_role TEXT;
  v_direction TEXT;
  v_note TEXT;
BEGIN
  IF v_uid IS NULL THEN
    RETURN public._rpc_error('AUTH_REQUIRED', 'Authentication required');
  END IF;

  SELECT public.is_admin() INTO v_is_admin;
  SELECT t.* INTO v_tx FROM public.transactions t WHERE t.id = p_tx_id;
  IF v_tx.id IS NULL OR NOT (
    v_uid IN (v_tx.from_user_id, v_tx.to_user_id, v_tx.merchant_id) OR COALESCE(v_is_admin, false)
  ) THEN
    RETURN public._rpc_error('NOT_FOUND', 'Transaction not found');
  END IF;

  SELECT p.* INTO v_from FROM public.profiles p WHERE p.id = v_tx.from_user_id;
  SELECT p.* INTO v_to FROM public.profiles p WHERE p.id = v_tx.to_user_id;
  SELECT i.reference, i.note INTO v_ref, v_note FROM public.payment_intents i WHERE i.id = v_tx.intent_id;

  IF v_uid = v_tx.from_user_id THEN
    v_direction := 'debit';
    v_counterpart_name := CASE WHEN v_to.role = 'merchant' THEN COALESCE(NULLIF(v_to.business_name, ''), v_to.full_name) ELSE v_to.full_name END;
    v_counterpart_facepay := v_to.facepay_id;
    v_counterpart_role := v_to.role;
  ELSIF v_uid = v_tx.to_user_id OR v_uid = v_tx.merchant_id THEN
    v_direction := 'credit';
    v_counterpart_name := COALESCE(v_from.full_name, 'FacePay user');
    v_counterpart_facepay := v_from.facepay_id;
    v_counterpart_role := v_from.role;
  ELSE
    v_direction := 'admin_view';
    v_counterpart_name := 'Participant transaction';
    v_counterpart_facepay := NULL;
    v_counterpart_role := NULL;
  END IF;

  RETURN jsonb_build_object(
    'status', 'success',
    'code', 'OK',
    'transaction', jsonb_build_object(
      'id', v_tx.id,
      'reference', COALESCE(v_ref, v_tx.id::TEXT),
      'amount', v_tx.amount,
      'tx_status', v_tx.status,
      'direction', v_direction,
      'counterpart_name', v_counterpart_name,
      'counterpart_facepay_id', v_counterpart_facepay,
      'counterpart_role', v_counterpart_role,
      'is_merchant_payment', (v_tx.merchant_id IS NOT NULL),
      'note', v_note,
      'created_at', v_tx.created_at
    )
  );
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public;

-- Participant-scoped activity feed. Returns the same safe receipt shape for
-- the newest N transactions involving the caller (payer, payee or merchant).
CREATE OR REPLACE FUNCTION public.list_my_transactions(p_limit INTEGER DEFAULT 20)
RETURNS JSONB AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_limit INTEGER := LEAST(GREATEST(COALESCE(p_limit, 20), 1), 50);
  v_rows JSONB;
BEGIN
  IF v_uid IS NULL THEN
    RETURN public._rpc_error('AUTH_REQUIRED', 'Authentication required');
  END IF;

  SELECT COALESCE(jsonb_agg(row_data ORDER BY created_at DESC), '[]'::JSONB)
    INTO v_rows
    FROM (
      SELECT t.created_at,
             jsonb_build_object(
               'id', t.id,
               'reference', COALESCE(i.reference, t.id::TEXT),
               'amount', t.amount,
               'tx_status', t.status,
               'direction', CASE WHEN t.from_user_id = v_uid THEN 'debit' ELSE 'credit' END,
               'counterpart_name', CASE
                 WHEN t.from_user_id = v_uid THEN
                   CASE WHEN to_p.role = 'merchant' THEN COALESCE(NULLIF(to_p.business_name, ''), to_p.full_name)
                        ELSE to_p.full_name END
                 ELSE from_p.full_name
               END,
               'counterpart_facepay_id', CASE WHEN t.from_user_id = v_uid THEN to_p.facepay_id ELSE from_p.facepay_id END,
               'counterpart_role', CASE WHEN t.from_user_id = v_uid THEN to_p.role ELSE from_p.role END,
               'is_merchant_payment', (t.merchant_id IS NOT NULL),
               'note', i.note,
               'created_at', t.created_at
             ) AS row_data
        FROM public.transactions t
        LEFT JOIN public.profiles from_p ON from_p.id = t.from_user_id
        LEFT JOIN public.profiles to_p ON to_p.id = t.to_user_id
        LEFT JOIN public.payment_intents i ON i.id = t.intent_id
       WHERE v_uid IN (t.from_user_id, t.to_user_id, t.merchant_id)
       ORDER BY t.created_at DESC
       LIMIT v_limit
    ) s;

  RETURN jsonb_build_object('status', 'success', 'code', 'OK', 'transactions', v_rows);
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public;

-- ----------------------------------------------------------------------------
-- 11. PRIVILEGES
--     Tables: API roles may only SELECT (RLS applies); profile self-service
--     updates are restricted to an allowlisted column grant. All writes to
--     balances, ledger, intents, requests, biometrics and audit go through
--     SECURITY DEFINER functions.
-- ----------------------------------------------------------------------------
REVOKE ALL ON TABLE
  public.profiles,
  public.wallets,
  public.payment_sessions,
  public.transactions,
  public.ledger_entries,
  public.face_enrollments,
  public.merchant_collection_requests,
  public.payment_intents,
  public.audit_events
FROM PUBLIC, anon, authenticated;

GRANT SELECT ON TABLE
  public.profiles,
  public.wallets,
  public.payment_sessions,
  public.transactions,
  public.ledger_entries,
  public.merchant_collection_requests,
  public.payment_intents,
  public.audit_events
TO authenticated;

-- Safe self-service profile fields only. Protected columns are also guarded
-- by the protect_profile_fields trigger.
GRANT UPDATE (full_name, phone, business_name, business_category, payment_finish_gesture)
  ON TABLE public.profiles TO authenticated;

-- Biometric enrollment metadata only; the protected_embedding column is never
-- granted to API roles. Owner/admin template access goes through bounded RPCs.
GRANT SELECT (id, user_id, model_version, sample_count, is_current, created_at, updated_at)
  ON TABLE public.face_enrollments TO authenticated;

-- Internal / trigger functions: nobody in the API can execute these directly.
REVOKE ALL ON FUNCTION public.protect_profile_fields() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._rpc_error(TEXT, TEXT, BOOLEAN) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._audit(UUID, TEXT, TEXT, UUID, TEXT, TEXT, TEXT, JSONB) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._transfer_replay_result(UUID, UUID, UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._execute_fpc_transfer(UUID, UUID, INTEGER, UUID, UUID, UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.generate_facepay_id() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.generate_merchant_id() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.set_facepay_id_on_signup() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.set_merchant_id_on_signup() FROM PUBLIC, anon, authenticated;

-- Retire legacy payment/biometric endpoints when present.
-- Some installations do not contain every legacy function.
-- The new payment-intent flow remains the supported client payment path.
DO $$
DECLARE
    v_function TEXT;
    v_functions TEXT[] := ARRAY[
        'public.transfer_facepay(uuid,bigint,uuid)',
        'public.transfer_facepay_to_email(text,bigint,uuid)',
        'public.transfer_fpc_verified(text,bigint,uuid,double precision[],text,double precision[],boolean)',
        'public.enroll_my_hand_pose(text,double precision[],integer)',
        'public.verify_my_hand_pose(text,double precision[])',
        'public.get_my_hand_pose_status()',
        'public.handle_new_facepay_user()'
    ];
BEGIN
    FOREACH v_function IN ARRAY v_functions
    LOOP
        IF to_regprocedure(v_function) IS NOT NULL THEN
            EXECUTE format(
                'REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated',
                v_function
            );
        END IF;
    END LOOP;
END;
$$;

-- Client-callable RPCs: authenticated only.
REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;

REVOKE ALL ON FUNCTION public.transfer_fpc(TEXT, BIGINT, UUID, DOUBLE PRECISION, BOOLEAN, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.transfer_fpc(TEXT, BIGINT, UUID, DOUBLE PRECISION, BOOLEAN, UUID) TO authenticated;

REVOKE ALL ON FUNCTION public.enroll_face(DOUBLE PRECISION[], INTEGER, INTEGER) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.enroll_face(DOUBLE PRECISION[], INTEGER, INTEGER) TO authenticated;

REVOKE ALL ON FUNCTION public.verify_my_face(DOUBLE PRECISION[], DOUBLE PRECISION) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.verify_my_face(DOUBLE PRECISION[], DOUBLE PRECISION) TO authenticated;

REVOKE ALL ON FUNCTION public.delete_my_face() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delete_my_face() TO authenticated;

REVOKE ALL ON FUNCTION public.give_biometric_consent(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.give_biometric_consent(TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.lookup_recipient(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lookup_recipient(TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.match_face_embedding(DOUBLE PRECISION[], DOUBLE PRECISION, INTEGER) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.match_face_embedding(DOUBLE PRECISION[], DOUBLE PRECISION, INTEGER) TO authenticated;

REVOKE ALL ON FUNCTION public.create_payment_intent(TEXT, BIGINT, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_payment_intent(TEXT, BIGINT, TEXT, TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.confirm_payment_intent(UUID, TEXT, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.confirm_payment_intent(UUID, TEXT, UUID) TO authenticated;

REVOKE ALL ON FUNCTION public.get_payment_intent(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_payment_intent(UUID) TO authenticated;

REVOKE ALL ON FUNCTION public.cancel_payment_intent(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cancel_payment_intent(UUID) TO authenticated;

REVOKE ALL ON FUNCTION public.create_collection_request(BIGINT, TEXT, INTEGER) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_collection_request(BIGINT, TEXT, INTEGER) TO authenticated;

REVOKE ALL ON FUNCTION public.get_collection_request_by_token(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_collection_request_by_token(TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.cancel_collection_request(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cancel_collection_request(UUID) TO authenticated;

REVOKE ALL ON FUNCTION public.get_transaction_receipt(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_transaction_receipt(UUID) TO authenticated;

REVOKE ALL ON FUNCTION public.list_my_transactions(INTEGER) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.list_my_transactions(INTEGER) TO authenticated;

-- ----------------------------------------------------------------------------
-- 12. FORWARD VALIDATION / SMOKE CHECKS
-- ----------------------------------------------------------------------------
DO $$
DECLARE
  v_legacy_function TEXT;
  v_legacy_functions TEXT[] := ARRAY[
    'public.transfer_facepay(uuid,bigint,uuid)',
    'public.transfer_facepay_to_email(text,bigint,uuid)',
    'public.transfer_fpc_verified(text,bigint,uuid,double precision[],text,double precision[],boolean)',
    'public.enroll_my_hand_pose(text,double precision[],integer)',
    'public.verify_my_hand_pose(text,double precision[])',
    'public.get_my_hand_pose_status()'
  ];
BEGIN
  IF to_regprocedure('public.confirm_payment_intent(uuid,text,uuid)') IS NULL THEN
    RAISE EXCEPTION 'confirm_payment_intent missing';
  END IF;
  IF to_regprocedure('public.create_payment_intent(text,bigint,text,text)') IS NULL THEN
    RAISE EXCEPTION 'create_payment_intent missing';
  END IF;
  IF to_regprocedure('public.get_collection_request_by_token(text)') IS NULL THEN
    RAISE EXCEPTION 'get_collection_request_by_token missing';
  END IF;
  IF to_regprocedure('public.list_my_transactions(integer)') IS NULL THEN
    RAISE EXCEPTION 'list_my_transactions missing';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'protect_profile_fields') THEN
    RAISE EXCEPTION 'protect_profile_fields trigger missing';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_indexes
    WHERE schemaname = 'public' AND indexname = 'transactions_sender_idempotency_unique'
  ) THEN
    RAISE EXCEPTION 'scoped idempotency index missing';
  END IF;
  IF EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'profiles' AND policyname = 'Admins full access'
  ) THEN
    RAISE EXCEPTION 'legacy Admin full access policy still present on profiles';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger
    WHERE tgrelid = 'auth.users'::regclass
      AND tgname = 'on_auth_user_created'
      AND NOT tgisinternal
  ) OR EXISTS (
    SELECT 1 FROM pg_trigger
    WHERE tgrelid = 'auth.users'::regclass
      AND tgname = 'on_auth_user_created_facepay'
      AND NOT tgisinternal
  ) THEN
    RAISE EXCEPTION 'Unexpected auth.users signup trigger configuration';
  END IF;
  FOREACH v_legacy_function IN ARRAY v_legacy_functions
  LOOP
    IF to_regprocedure(v_legacy_function) IS NOT NULL AND (
      has_function_privilege('anon', to_regprocedure(v_legacy_function), 'EXECUTE')
      OR has_function_privilege('authenticated', to_regprocedure(v_legacy_function), 'EXECUTE')
    ) THEN
      RAISE EXCEPTION 'Legacy RPC remains executable by an API role: %', v_legacy_function;
    END IF;
  END LOOP;
END $$;

-- Rollback note (manual, only if required):
--   DROP FUNCTION ... new RPCs; DROP TABLE audit_events, payment_intents,
--   merchant_collection_requests; restore transactions.intent_id and the
--   previous policies/grants from the original migrations. Do not drop data
--   tables that hold user records without a verified backup.

COMMENT ON TABLE public.payment_intents IS
  'Server-created immutable payment intents (simulated FPC only, no cash value).';
COMMENT ON TABLE public.merchant_collection_requests IS
  'Merchant-created amount-bound payment requests with opaque one-use tokens (simulated FPC).';
COMMENT ON TABLE public.audit_events IS
  'Append-only audit trail for payment, merchant request and biometric state changes.';



