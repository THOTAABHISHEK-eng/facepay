-- ============================================================================
-- FacePay privacy fix, mandatory gesture enrollment, challenges & lockout
-- Migration: 20261222_privacy_gesture_onboarding_and_security.sql
-- Additive and non-destructive. Builds on 20261220 and 20261221 migrations.
-- Preserves all existing profiles, wallets, transactions, ledger rows,
-- face_enrollments and palm_enrollments.
--
-- Changes:
--   1. Removes recipient_balance from _transfer_replay_result and
--      _execute_fpc_transfer so senders NEVER receive counterparty balances.
--   2. Adds persistent gesture enrollment columns on profiles (default false
--      so existing customers are prompted to complete missing gesture setup
--      without being falsely marked verified).
--   3. Adds biometric_challenges (short-lived, one-time, purpose-bound nonces)
--      and biometric_attempt_state (DB-backed failure counters and lockouts).
--   4. Adds issue_biometric_challenge, enroll_gesture, delete_my_gesture RPCs.
--   5. Updates create_payment_intent, confirm_payment_intent and
--      verify_payment_{face,palm,gesture} to enforce all three enrollments,
--      lockout checks, failure counting and optional/strict challenge validation.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. PROFILES: persistent gesture enrollment fields + trigger protection
-- ----------------------------------------------------------------------------
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS gesture_enrolled BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS gesture_model_version INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS gesture_enrolled_type TEXT
    CHECK (gesture_enrolled_type IS NULL OR gesture_enrolled_type IN ('thumbs_up', 'open_palm')),
  ADD COLUMN IF NOT EXISTS gesture_enrolled_at TIMESTAMPTZ;

CREATE OR REPLACE FUNCTION public.protect_profile_fields()
RETURNS TRIGGER AS $$
BEGIN
  IF current_user IN ('authenticated', 'anon') THEN
    IF NEW.id IS DISTINCT FROM OLD.id
       OR NEW.email IS DISTINCT FROM OLD.email
       OR NEW.role IS DISTINCT FROM OLD.role
       OR NEW.facepay_id IS DISTINCT FROM OLD.facepay_id
       OR NEW.merchant_id IS DISTINCT FROM OLD.merchant_id
       OR NEW.face_enrolled IS DISTINCT FROM OLD.face_enrolled
       OR NEW.face_model_version IS DISTINCT FROM OLD.face_model_version
       OR NEW.palm_enrolled IS DISTINCT FROM OLD.palm_enrolled
       OR NEW.palm_model_version IS DISTINCT FROM OLD.palm_model_version
       OR NEW.gesture_enrolled IS DISTINCT FROM OLD.gesture_enrolled
       OR NEW.gesture_model_version IS DISTINCT FROM OLD.gesture_model_version
       OR NEW.gesture_enrolled_type IS DISTINCT FROM OLD.gesture_enrolled_type
       OR NEW.gesture_enrolled_at IS DISTINCT FROM OLD.gesture_enrolled_at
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

-- ----------------------------------------------------------------------------
-- 2. BIOMETRIC CHALLENGES & DB-BACKED LOCKOUT STATE
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.biometric_challenges (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  purpose TEXT NOT NULL CHECK (purpose IN (
    'enroll_gesture', 'enroll_face', 'enroll_palm',
    'verify_face', 'verify_palm', 'verify_gesture'
  )),
  intent_id UUID REFERENCES public.payment_intents(id) ON DELETE CASCADE,
  challenge TEXT NOT NULL,
  liveness_cue TEXT NOT NULL DEFAULT 'blink',
  expires_at TIMESTAMPTZ NOT NULL,
  consumed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS biometric_challenges_lookup_idx
  ON public.biometric_challenges (user_id, purpose, challenge);

ALTER TABLE public.biometric_challenges ENABLE ROW LEVEL SECURITY;
-- No direct client policies or grants; accessed solely via SECURITY DEFINER RPCs.

CREATE TABLE IF NOT EXISTS public.biometric_attempt_state (
  user_id UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  failed_count INTEGER NOT NULL DEFAULT 0,
  window_started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  locked_until TIMESTAMPTZ,
  last_failed_step TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.biometric_attempt_state ENABLE ROW LEVEL SECURITY;
-- No direct client policies or grants; accessed solely via SECURITY DEFINER RPCs.

-- ----------------------------------------------------------------------------
-- 3. INTERNAL LOCKOUT & CHALLENGE HELPERS
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public._check_biometric_lockout(p_user_id UUID)
RETURNS JSONB AS $$
DECLARE
  v_state public.biometric_attempt_state%ROWTYPE;
BEGIN
  SELECT * INTO v_state
    FROM public.biometric_attempt_state
    WHERE user_id = p_user_id;
  IF FOUND AND v_state.locked_until IS NOT NULL AND v_state.locked_until > now() THEN
    RETURN jsonb_build_object(
      'status', 'error',
      'code', 'BIOMETRIC_LOCKED',
      'message', 'Too many failed biometric attempts. Please wait a few minutes before trying again.',
      'retryable', false
    );
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public._record_biometric_failure(
  p_user_id UUID,
  p_step TEXT
) RETURNS BOOLEAN AS $$
DECLARE
  v_state public.biometric_attempt_state%ROWTYPE;
  v_count INTEGER;
  v_locked TIMESTAMPTZ := NULL;
BEGIN
  INSERT INTO public.biometric_attempt_state (user_id, failed_count, window_started_at, last_failed_step, updated_at)
  VALUES (p_user_id, 1, now(), p_step, now())
  ON CONFLICT (user_id) DO UPDATE
    SET failed_count = CASE
          WHEN biometric_attempt_state.window_started_at < now() - interval '10 minutes'
            THEN 1
          ELSE biometric_attempt_state.failed_count + 1
        END,
        window_started_at = CASE
          WHEN biometric_attempt_state.window_started_at < now() - interval '10 minutes'
            THEN now()
          ELSE biometric_attempt_state.window_started_at
        END,
        last_failed_step = p_step,
        updated_at = now()
  RETURNING * INTO v_state;

  v_count := v_state.failed_count;
  IF v_count >= 5 THEN
    v_locked := now() + interval '5 minutes';
    UPDATE public.biometric_attempt_state
      SET locked_until = v_locked, updated_at = now()
      WHERE user_id = p_user_id;
    PERFORM public._audit(p_user_id, 'biometric.lockout', 'profile', p_user_id, 'denied',
      'too_many_failures', NULL, jsonb_build_object('step', p_step, 'failed_count', v_count));
    RETURN true;
  END IF;
  RETURN false;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public._clear_biometric_failures(p_user_id UUID)
RETURNS VOID AS $$
BEGIN
  DELETE FROM public.biometric_attempt_state WHERE user_id = p_user_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public._consume_biometric_challenge(
  p_user_id UUID,
  p_purpose TEXT,
  p_challenge TEXT,
  p_intent_id UUID DEFAULT NULL
) RETURNS JSONB AS $$
DECLARE
  v_row public.biometric_challenges%ROWTYPE;
BEGIN
  IF p_challenge IS NULL OR BTRIM(p_challenge) = '' THEN
    RETURN NULL;
  END IF;

  SELECT * INTO v_row
    FROM public.biometric_challenges c
    WHERE c.user_id = p_user_id
      AND c.purpose = p_purpose
      AND c.challenge = p_challenge
      AND (p_intent_id IS NULL OR c.intent_id = p_intent_id)
    FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'status', 'error',
      'code', 'CHALLENGE_INVALID',
      'message', 'Biometric challenge was not found for this step. Please start a fresh scan.',
      'retryable', true
    );
  END IF;

  IF v_row.consumed_at IS NOT NULL THEN
    RETURN jsonb_build_object(
      'status', 'error',
      'code', 'BIOMETRIC_REPLAY',
      'message', 'This biometric challenge has already been used. Please start a fresh scan.',
      'retryable', true
    );
  END IF;

  IF v_row.expires_at <= now() THEN
    RETURN jsonb_build_object(
      'status', 'error',
      'code', 'CHALLENGE_EXPIRED',
      'message', 'This biometric challenge expired. Please start a fresh scan.',
      'retryable', true
    );
  END IF;

  UPDATE public.biometric_challenges
    SET consumed_at = now()
    WHERE id = v_row.id;

  RETURN NULL;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- ----------------------------------------------------------------------------
-- 4. TRANSACTION PRIVACY FIX: remove recipient_balance from transfer results
-- ----------------------------------------------------------------------------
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
  v_reference TEXT;
BEGIN
  SELECT * INTO v_tx FROM public.transactions t WHERE t.id = p_existing_tx;

  SELECT p.* INTO v_sender FROM public.profiles p WHERE p.id = p_sender_id;
  SELECT p.* INTO v_recipient FROM public.profiles p WHERE p.id = p_recipient_id;

  -- PRIVACY: only fetch and return the sender's own wallet balance.
  SELECT w.balance INTO v_sender_balance FROM public.wallets w WHERE w.user_id = p_sender_id;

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

  -- PRIVACY: do NOT return recipient's wallet balance to sender.
  UPDATE public.wallets
    SET total_earned = total_earned + p_amount, updated_at = now()
    WHERE id = v_recipient_wallet_id;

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

-- ----------------------------------------------------------------------------
-- 5. CHALLENGE ISSUANCE & GESTURE ENROLLMENT RPCs
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.issue_biometric_challenge(
  p_purpose TEXT,
  p_intent_id UUID DEFAULT NULL
) RETURNS JSONB AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_role TEXT;
  v_challenge TEXT;
  v_expires TIMESTAMPTZ;
  v_cues TEXT[] := ARRAY['blink', 'steady', 'turn_left', 'turn_right'];
  v_cue TEXT;
  v_intent public.payment_intents%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN
    RETURN public._rpc_error('AUTH_REQUIRED', 'Authentication required');
  END IF;

  SELECT p.role INTO v_role FROM public.profiles p WHERE p.id = v_uid;
  IF v_role IS DISTINCT FROM 'customer' THEN
    RETURN public._rpc_error('FORBIDDEN_ROLE', 'Biometric verification is available to customer accounts only');
  END IF;

  IF p_purpose NOT IN (
    'enroll_gesture', 'enroll_face', 'enroll_palm',
    'verify_face', 'verify_palm', 'verify_gesture'
  ) THEN
    RETURN public._rpc_error('INVALID_REQUEST', 'Invalid biometric challenge purpose');
  END IF;

  IF p_purpose LIKE 'verify_%' THEN
    IF p_intent_id IS NULL THEN
      RETURN public._rpc_error('INVALID_REQUEST', 'Payment intent is required for payment verification challenges');
    END IF;
    SELECT i.* INTO v_intent
      FROM public.payment_intents i
      WHERE i.id = p_intent_id AND i.payer_user_id = v_uid;
    IF NOT FOUND THEN
      RETURN public._rpc_error('NOT_FOUND', 'Payment not found');
    END IF;
    IF v_intent.status NOT IN ('created', 'awaiting_confirmation') OR v_intent.expires_at <= now() THEN
      RETURN public._rpc_error('INTENT_EXPIRED', 'This payment review is no longer active');
    END IF;
  END IF;

  -- Clean up expired challenges for this user to keep the table minimal.
  DELETE FROM public.biometric_challenges
    WHERE user_id = v_uid AND expires_at < now() - interval '5 minutes';

  v_challenge := REPLACE(gen_random_uuid()::TEXT, '-', '');
  v_expires := now() + interval '2 minutes';
  v_cue := v_cues[1 + floor(random() * array_length(v_cues, 1))::INTEGER];

  INSERT INTO public.biometric_challenges (
    user_id, purpose, intent_id, challenge, liveness_cue, expires_at
  ) VALUES (
    v_uid, p_purpose, p_intent_id, v_challenge, v_cue, v_expires
  );

  RETURN jsonb_build_object(
    'status', 'success',
    'code', 'OK',
    'purpose', p_purpose,
    'challenge', v_challenge,
    'liveness_cue', v_cue,
    'expires_at', v_expires
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.enroll_gesture(
  p_landmarks DOUBLE PRECISION[],
  p_challenge TEXT DEFAULT NULL,
  p_model_version INTEGER DEFAULT 1
) RETURNS JSONB AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_profile public.profiles%ROWTYPE;
  v_lock JSONB;
  v_chal_err JSONB;
  v_gesture TEXT;
  v_model_version INTEGER;
  v_now TIMESTAMPTZ := now();
BEGIN
  IF v_uid IS NULL THEN
    RETURN public._rpc_error('AUTH_REQUIRED', 'Authentication required');
  END IF;

  SELECT p.* INTO v_profile FROM public.profiles p WHERE p.id = v_uid;
  IF v_profile.role IS DISTINCT FROM 'customer' THEN
    RETURN public._rpc_error('FORBIDDEN_ROLE', 'Biometric enrollment is available to customer accounts only');
  END IF;

  IF v_profile.biometric_consent_at IS NULL OR v_profile.biometric_consent_revoked_at IS NOT NULL THEN
    RETURN public._rpc_error('CONSENT_REQUIRED', 'Record biometric consent before enrolling your gesture');
  END IF;

  v_lock := public._check_biometric_lockout(v_uid);
  IF v_lock IS NOT NULL THEN
    RETURN v_lock;
  END IF;

  IF p_challenge IS NOT NULL THEN
    v_chal_err := public._consume_biometric_challenge(v_uid, 'enroll_gesture', p_challenge, NULL);
    IF v_chal_err IS NOT NULL THEN
      RETURN v_chal_err;
    END IF;
  END IF;

  IF NOT public._validate_hand_landmarks(p_landmarks) THEN
    RETURN public._rpc_error('INVALID_REQUEST', '21 hand landmarks (42 numeric coordinates) are required');
  END IF;

  v_gesture := public._classify_confirmation_gesture(p_landmarks);
  IF v_gesture IS NULL OR v_gesture NOT IN ('thumbs_up', 'open_palm') THEN
    PERFORM public._record_biometric_failure(v_uid, 'enroll_gesture');
    PERFORM public._audit(v_uid, 'biometric.gesture_enroll_denied', 'profile', v_uid,
      'denied', 'invalid_gesture', NULL, '{}'::JSONB);
    RETURN public._rpc_error('BIOMETRIC_FAILED', 'Show a clear thumbs-up or open palm gesture to complete enrollment');
  END IF;

  v_model_version := LEAST(GREATEST(COALESCE(p_model_version, 1), 1), 10);

  DELETE FROM public.payment_biometric_verifications
    WHERE user_id = v_uid AND consumed_at IS NULL;

  UPDATE public.profiles
  SET gesture_enrolled = true,
      gesture_model_version = v_model_version,
      gesture_enrolled_type = v_gesture,
      gesture_enrolled_at = v_now,
      updated_at = v_now
  WHERE id = v_uid;

  PERFORM public._clear_biometric_failures(v_uid);
  PERFORM public._audit(v_uid, 'biometric.gesture_enrolled', 'profile', v_uid, 'success', NULL, NULL,
    jsonb_build_object('gesture', v_gesture, 'model_version', v_model_version));

  RETURN jsonb_build_object(
    'status', 'success',
    'code', 'OK',
    'gesture_enrolled', true,
    'gesture_type', v_gesture,
    'model_version', v_model_version,
    'enrolled_at', v_now
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.delete_my_gesture()
RETURNS JSONB AS $$
DECLARE
  v_uid UUID := auth.uid();
BEGIN
  IF v_uid IS NULL THEN
    RETURN public._rpc_error('AUTH_REQUIRED', 'Authentication required');
  END IF;

  DELETE FROM public.payment_biometric_verifications
    WHERE user_id = v_uid AND consumed_at IS NULL;

  UPDATE public.profiles
  SET gesture_enrolled = false,
      gesture_model_version = 1,
      gesture_enrolled_type = NULL,
      gesture_enrolled_at = NULL,
      updated_at = now()
  WHERE id = v_uid;

  PERFORM public._audit(v_uid, 'biometric.gesture_deleted', 'profile', v_uid, 'success', NULL, NULL, '{}'::JSONB);

  RETURN jsonb_build_object(
    'status', 'success',
    'code', 'OK',
    'message', 'Gesture verification reset'
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.delete_my_face()
RETURNS JSONB AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_deleted INTEGER := 0;
  v_deleted_palms INTEGER := 0;
BEGIN
  IF v_uid IS NULL THEN
    RETURN public._rpc_error('AUTH_REQUIRED', 'Authentication required');
  END IF;

  DELETE FROM public.face_enrollments WHERE user_id = v_uid;
  GET DIAGNOSTICS v_deleted = ROW_COUNT;

  DELETE FROM public.palm_enrollments WHERE user_id = v_uid;
  GET DIAGNOSTICS v_deleted_palms = ROW_COUNT;

  DELETE FROM public.payment_biometric_verifications
    WHERE user_id = v_uid AND consumed_at IS NULL;

  UPDATE public.profiles
  SET face_enrolled = false,
      face_model_version = 1,
      palm_enrolled = false,
      palm_model_version = 1,
      gesture_enrolled = false,
      gesture_model_version = 1,
      gesture_enrolled_type = NULL,
      gesture_enrolled_at = NULL,
      biometric_consent_revoked_at = now(),
      updated_at = now()
  WHERE id = v_uid;

  PERFORM public._audit(v_uid, 'biometric.deleted', 'profile', v_uid, 'success', NULL, NULL,
    jsonb_build_object('deleted_enrollments', v_deleted, 'deleted_palms', v_deleted_palms));

  RETURN jsonb_build_object(
    'status', 'success',
    'code', 'OK',
    'message', 'Biometric templates deleted and consent withdrawn',
    'deleted_enrollments', v_deleted,
    'deleted_palms', v_deleted_palms
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- ----------------------------------------------------------------------------
-- 6. PAYMENT INTENTS: enforce ALL THREE mandatory enrollments (gesture, face, palm)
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

  IF v_profile.biometric_consent_at IS NULL OR v_profile.biometric_consent_revoked_at IS NOT NULL THEN
    RETURN public._rpc_error('CONSENT_REQUIRED', 'Record biometric consent before starting a payment');
  END IF;

  IF NOT COALESCE(v_profile.gesture_enrolled, false)
     OR NOT COALESCE(v_profile.face_enrolled, false)
     OR NOT COALESCE(v_profile.palm_enrolled, false)
     OR NOT EXISTS (
       SELECT 1 FROM public.face_enrollments fe
       WHERE fe.user_id = v_uid AND fe.is_current = true
     )
     OR NOT EXISTS (
       SELECT 1 FROM public.palm_enrollments pe
       WHERE pe.user_id = v_uid AND pe.is_current = true
     )
  THEN
    RETURN public._rpc_error('SETUP_REQUIRED', 'Complete gesture, face, and palm enrollment before starting a payment');
  END IF;

  PERFORM pg_advisory_xact_lock(
    hashtextextended('facepay:payment-intents:' || v_uid::TEXT, 0)
  );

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

-- ----------------------------------------------------------------------------
-- 7. PAYMENT VERIFICATION RPCs: add DB-backed lockout & failure tracking
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.verify_payment_face(
  p_intent_id UUID,
  p_embedding DOUBLE PRECISION[],
  p_challenge TEXT DEFAULT NULL
) RETURNS JSONB AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_role TEXT;
  v_lock JSONB;
  v_chal_err JSONB;
  v_intent public.payment_intents%ROWTYPE;
  v_profile public.profiles%ROWTYPE;
  v_existing public.payment_biometric_verifications%ROWTYPE;
  v_similarity DOUBLE PRECISION;
  v_expires TIMESTAMPTZ;
BEGIN
  IF v_uid IS NULL THEN
    RETURN public._rpc_error('AUTH_REQUIRED', 'Authentication required');
  END IF;

  SELECT p.role INTO v_role FROM public.profiles p WHERE p.id = v_uid;
  IF v_role IS DISTINCT FROM 'customer' THEN
    RETURN public._rpc_error('FORBIDDEN_ROLE', 'Only customer accounts can verify payments');
  END IF;

  v_lock := public._check_biometric_lockout(v_uid);
  IF v_lock IS NOT NULL THEN RETURN v_lock; END IF;

  IF p_intent_id IS NULL THEN
    RETURN public._rpc_error('INVALID_REQUEST', 'Payment intent is required');
  END IF;
  IF NOT public._validate_face_embedding(p_embedding) THEN
    RETURN public._rpc_error('INVALID_REQUEST', 'A valid 128-dimension numeric face embedding is required');
  END IF;

  SELECT i.* INTO v_intent FROM public.payment_intents i WHERE i.id = p_intent_id FOR UPDATE;
  IF v_intent.id IS NULL OR v_intent.payer_user_id <> v_uid THEN
    RETURN public._rpc_error('NOT_FOUND', 'Payment not found');
  END IF;

  IF v_intent.status IN ('created', 'awaiting_confirmation') AND v_intent.expires_at <= now() THEN
    UPDATE public.payment_intents SET status = 'expired', failure_code = 'INTENT_EXPIRED', updated_at = now() WHERE id = v_intent.id;
    RETURN public._rpc_error('INTENT_EXPIRED', 'This payment review has expired. Start a new payment.');
  END IF;
  IF v_intent.status = 'completed' THEN RETURN public._rpc_error('INTENT_ALREADY_USED', 'This payment has already been completed'); END IF;
  IF v_intent.status = 'cancelled' THEN RETURN public._rpc_error('INTENT_STALE', 'This payment was cancelled. Start a new payment.'); END IF;
  IF v_intent.status NOT IN ('created', 'awaiting_confirmation') THEN RETURN public._rpc_error('INTENT_STALE', 'This payment can no longer be verified'); END IF;

  SELECT p.* INTO v_profile FROM public.profiles p WHERE p.id = v_uid;
  IF v_profile.biometric_consent_at IS NULL OR v_profile.biometric_consent_revoked_at IS NOT NULL THEN
    RETURN public._rpc_error('CONSENT_REQUIRED', 'Record biometric consent before verifying a payment');
  END IF;
  IF NOT COALESCE(v_profile.gesture_enrolled, false)
     OR NOT COALESCE(v_profile.face_enrolled, false)
     OR NOT COALESCE(v_profile.palm_enrolled, false)
  THEN
    RETURN public._rpc_error('SETUP_REQUIRED', 'Complete gesture, face, and palm enrollment before verifying a payment');
  END IF;

  IF p_challenge IS NOT NULL THEN
    v_chal_err := public._consume_biometric_challenge(v_uid, 'verify_face', p_challenge, v_intent.id);
    IF v_chal_err IS NOT NULL THEN RETURN v_chal_err; END IF;
  END IF;

  SELECT v.* INTO v_existing FROM public.payment_biometric_verifications v WHERE v.intent_id = v_intent.id AND v.step = 'face' FOR UPDATE;
  IF v_existing.id IS NOT NULL THEN
    IF v_existing.consumed_at IS NOT NULL OR v_existing.expires_at > now() THEN
      RETURN public._rpc_error('BIOMETRIC_REPLAY', 'Face verification was already completed for this payment');
    END IF;
    DELETE FROM public.payment_biometric_verifications WHERE intent_id = v_intent.id AND step IN ('face', 'palm', 'gesture');
  END IF;

  SELECT public._cosine_similarity(p_embedding, fe.protected_embedding) INTO v_similarity
    FROM public.face_enrollments fe WHERE fe.user_id = v_uid AND fe.is_current = true LIMIT 1;
  IF v_similarity IS NULL THEN
    RETURN public._rpc_error('SETUP_REQUIRED', 'No active face enrollment was found');
  END IF;
  IF v_similarity < 0.92 THEN
    PERFORM public._record_biometric_failure(v_uid, 'face');
    PERFORM public._audit(v_uid, 'payment_biometric.face_denied', 'payment_intent', v_intent.id,
      'denied', 'biometric_mismatch', v_intent.reference, '{}'::JSONB);
    RETURN public._rpc_error('BIOMETRIC_FAILED', 'Face verification did not match your enrolled template');
  END IF;

  v_expires := LEAST(v_intent.expires_at, now() + interval '2 minutes');
  INSERT INTO public.payment_biometric_verifications (intent_id, user_id, step, method, verified, expires_at)
  VALUES (v_intent.id, v_uid, 'face', 'face_cosine_v1', true, v_expires);

  PERFORM public._clear_biometric_failures(v_uid);
  PERFORM public._audit(v_uid, 'payment_biometric.face_verified', 'payment_intent', v_intent.id,
    'success', NULL, v_intent.reference, jsonb_build_object('step', 'face', 'expires_at', v_expires));

  RETURN jsonb_build_object('status', 'success', 'code', 'OK', 'step', 'face', 'verified', true, 'next_step', 'palm', 'expires_at', v_expires);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.verify_payment_palm(
  p_intent_id UUID,
  p_landmarks DOUBLE PRECISION[],
  p_challenge TEXT DEFAULT NULL
) RETURNS JSONB AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_role TEXT;
  v_lock JSONB;
  v_chal_err JSONB;
  v_intent public.payment_intents%ROWTYPE;
  v_profile public.profiles%ROWTYPE;
  v_existing public.payment_biometric_verifications%ROWTYPE;
  v_face public.payment_biometric_verifications%ROWTYPE;
  v_descriptor DOUBLE PRECISION[];
  v_similarity DOUBLE PRECISION;
  v_expires TIMESTAMPTZ;
BEGIN
  IF v_uid IS NULL THEN RETURN public._rpc_error('AUTH_REQUIRED', 'Authentication required'); END IF;

  SELECT p.role INTO v_role FROM public.profiles p WHERE p.id = v_uid;
  IF v_role IS DISTINCT FROM 'customer' THEN RETURN public._rpc_error('FORBIDDEN_ROLE', 'Only customer accounts can verify payments'); END IF;

  v_lock := public._check_biometric_lockout(v_uid);
  IF v_lock IS NOT NULL THEN RETURN v_lock; END IF;

  IF p_intent_id IS NULL THEN RETURN public._rpc_error('INVALID_REQUEST', 'Payment intent is required'); END IF;
  IF NOT public._validate_hand_landmarks(p_landmarks) THEN RETURN public._rpc_error('INVALID_REQUEST', '21 hand landmarks (42 numeric coordinates) are required'); END IF;

  SELECT i.* INTO v_intent FROM public.payment_intents i WHERE i.id = p_intent_id FOR UPDATE;
  IF v_intent.id IS NULL OR v_intent.payer_user_id <> v_uid THEN RETURN public._rpc_error('NOT_FOUND', 'Payment not found'); END IF;

  IF v_intent.status IN ('created', 'awaiting_confirmation') AND v_intent.expires_at <= now() THEN
    UPDATE public.payment_intents SET status = 'expired', failure_code = 'INTENT_EXPIRED', updated_at = now() WHERE id = v_intent.id;
    RETURN public._rpc_error('INTENT_EXPIRED', 'This payment review has expired. Start a new payment.');
  END IF;
  IF v_intent.status = 'completed' THEN RETURN public._rpc_error('INTENT_ALREADY_USED', 'This payment has already been completed'); END IF;
  IF v_intent.status = 'cancelled' THEN RETURN public._rpc_error('INTENT_STALE', 'This payment was cancelled. Start a new payment.'); END IF;
  IF v_intent.status NOT IN ('created', 'awaiting_confirmation') THEN RETURN public._rpc_error('INTENT_STALE', 'This payment can no longer be verified'); END IF;

  SELECT p.* INTO v_profile FROM public.profiles p WHERE p.id = v_uid;
  IF v_profile.biometric_consent_at IS NULL OR v_profile.biometric_consent_revoked_at IS NOT NULL THEN
    RETURN public._rpc_error('CONSENT_REQUIRED', 'Record biometric consent before verifying a payment');
  END IF;
  IF NOT COALESCE(v_profile.palm_enrolled, false) THEN
    RETURN public._rpc_error('SETUP_REQUIRED', 'Enroll your palm template before verifying a payment');
  END IF;

  IF p_challenge IS NOT NULL THEN
    v_chal_err := public._consume_biometric_challenge(v_uid, 'verify_palm', p_challenge, v_intent.id);
    IF v_chal_err IS NOT NULL THEN RETURN v_chal_err; END IF;
  END IF;

  SELECT v.* INTO v_existing FROM public.payment_biometric_verifications v WHERE v.intent_id = v_intent.id AND v.step = 'palm' FOR UPDATE;
  IF v_existing.id IS NOT NULL THEN
    IF v_existing.consumed_at IS NOT NULL OR v_existing.expires_at > now() THEN
      RETURN public._rpc_error('BIOMETRIC_REPLAY', 'Palm verification was already completed for this payment');
    END IF;
    DELETE FROM public.payment_biometric_verifications WHERE intent_id = v_intent.id AND step IN ('palm', 'gesture');
  END IF;

  SELECT v.* INTO v_face FROM public.payment_biometric_verifications v
    WHERE v.intent_id = v_intent.id AND v.user_id = v_uid AND v.step = 'face' FOR UPDATE;
  IF v_face.id IS NULL OR v_face.verified IS DISTINCT FROM true OR v_face.consumed_at IS NOT NULL THEN
    RETURN public._rpc_error('BIOMETRIC_SEQUENCE', 'Complete face verification before palm verification');
  END IF;
  IF v_face.expires_at <= now() THEN
    RETURN jsonb_build_object('status', 'error', 'code', 'BIOMETRIC_EXPIRED', 'message', 'Face verification expired. Repeat face verification.', 'retryable', false, 'step', 'face');
  END IF;

  IF NOT public._is_open_palm(p_landmarks) THEN
    PERFORM public._record_biometric_failure(v_uid, 'palm');
    PERFORM public._audit(v_uid, 'payment_biometric.palm_denied', 'payment_intent', v_intent.id, 'denied', 'not_open_palm', v_intent.reference, '{}'::JSONB);
    RETURN public._rpc_error('BIOMETRIC_FAILED', 'Show a clearly open palm for palm verification');
  END IF;

  v_descriptor := public._palm_descriptor(p_landmarks);
  IF v_descriptor IS NULL THEN RETURN public._rpc_error('BIOMETRIC_FAILED', 'Palm landmarks could not be read. Show a clearly open palm.'); END IF;

  SELECT public._cosine_similarity(v_descriptor, pe.protected_descriptor) INTO v_similarity
    FROM public.palm_enrollments pe WHERE pe.user_id = v_uid AND pe.is_current = true LIMIT 1;
  IF v_similarity IS NULL THEN RETURN public._rpc_error('SETUP_REQUIRED', 'No active palm enrollment was found'); END IF;
  IF v_similarity < 0.90 THEN
    PERFORM public._record_biometric_failure(v_uid, 'palm');
    PERFORM public._audit(v_uid, 'payment_biometric.palm_denied', 'payment_intent', v_intent.id, 'denied', 'biometric_mismatch', v_intent.reference, '{}'::JSONB);
    RETURN public._rpc_error('BIOMETRIC_FAILED', 'Palm verification did not match your enrolled template');
  END IF;

  v_expires := LEAST(v_intent.expires_at, now() + interval '2 minutes');
  INSERT INTO public.payment_biometric_verifications (intent_id, user_id, step, method, verified, expires_at)
  VALUES (v_intent.id, v_uid, 'palm', 'palm_landmark_descriptor_v1', true, v_expires);

  PERFORM public._clear_biometric_failures(v_uid);
  PERFORM public._audit(v_uid, 'payment_biometric.palm_verified', 'payment_intent', v_intent.id,
    'success', NULL, v_intent.reference, jsonb_build_object('step', 'palm', 'expires_at', v_expires));

  RETURN jsonb_build_object('status', 'success', 'code', 'OK', 'step', 'palm', 'verified', true, 'next_step', 'gesture', 'expires_at', v_expires);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.verify_payment_gesture(
  p_intent_id UUID,
  p_landmarks DOUBLE PRECISION[],
  p_challenge TEXT DEFAULT NULL
) RETURNS JSONB AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_role TEXT;
  v_lock JSONB;
  v_chal_err JSONB;
  v_intent public.payment_intents%ROWTYPE;
  v_profile public.profiles%ROWTYPE;
  v_existing public.payment_biometric_verifications%ROWTYPE;
  v_face public.payment_biometric_verifications%ROWTYPE;
  v_palm public.payment_biometric_verifications%ROWTYPE;
  v_gesture TEXT;
  v_expires TIMESTAMPTZ;
BEGIN
  IF v_uid IS NULL THEN RETURN public._rpc_error('AUTH_REQUIRED', 'Authentication required'); END IF;

  SELECT p.role INTO v_role FROM public.profiles p WHERE p.id = v_uid;
  IF v_role IS DISTINCT FROM 'customer' THEN RETURN public._rpc_error('FORBIDDEN_ROLE', 'Only customer accounts can verify payments'); END IF;

  v_lock := public._check_biometric_lockout(v_uid);
  IF v_lock IS NOT NULL THEN RETURN v_lock; END IF;

  IF p_intent_id IS NULL THEN RETURN public._rpc_error('INVALID_REQUEST', 'Payment intent is required'); END IF;
  IF NOT public._validate_hand_landmarks(p_landmarks) THEN RETURN public._rpc_error('INVALID_REQUEST', '21 hand landmarks (42 numeric coordinates) are required'); END IF;

  SELECT i.* INTO v_intent FROM public.payment_intents i WHERE i.id = p_intent_id FOR UPDATE;
  IF v_intent.id IS NULL OR v_intent.payer_user_id <> v_uid THEN RETURN public._rpc_error('NOT_FOUND', 'Payment not found'); END IF;

  IF v_intent.status IN ('created', 'awaiting_confirmation') AND v_intent.expires_at <= now() THEN
    UPDATE public.payment_intents SET status = 'expired', failure_code = 'INTENT_EXPIRED', updated_at = now() WHERE id = v_intent.id;
    RETURN public._rpc_error('INTENT_EXPIRED', 'This payment review has expired. Start a new payment.');
  END IF;
  IF v_intent.status = 'completed' THEN RETURN public._rpc_error('INTENT_ALREADY_USED', 'This payment has already been completed'); END IF;
  IF v_intent.status = 'cancelled' THEN RETURN public._rpc_error('INTENT_STALE', 'This payment was cancelled. Start a new payment.'); END IF;
  IF v_intent.status NOT IN ('created', 'awaiting_confirmation') THEN RETURN public._rpc_error('INTENT_STALE', 'This payment can no longer be verified'); END IF;

  SELECT p.* INTO v_profile FROM public.profiles p WHERE p.id = v_uid;
  IF v_profile.biometric_consent_at IS NULL OR v_profile.biometric_consent_revoked_at IS NOT NULL THEN
    RETURN public._rpc_error('CONSENT_REQUIRED', 'Record biometric consent before verifying a payment');
  END IF;
  IF NOT COALESCE(v_profile.gesture_enrolled, false) THEN
    RETURN public._rpc_error('SETUP_REQUIRED', 'Complete gesture enrollment before verifying a payment');
  END IF;

  IF p_challenge IS NOT NULL THEN
    v_chal_err := public._consume_biometric_challenge(v_uid, 'verify_gesture', p_challenge, v_intent.id);
    IF v_chal_err IS NOT NULL THEN RETURN v_chal_err; END IF;
  END IF;

  SELECT v.* INTO v_existing FROM public.payment_biometric_verifications v WHERE v.intent_id = v_intent.id AND v.step = 'gesture' FOR UPDATE;
  IF v_existing.id IS NOT NULL THEN
    IF v_existing.consumed_at IS NOT NULL OR v_existing.expires_at > now() THEN
      RETURN public._rpc_error('BIOMETRIC_REPLAY', 'Gesture verification was already completed for this payment');
    END IF;
    DELETE FROM public.payment_biometric_verifications WHERE intent_id = v_intent.id AND step = 'gesture';
  END IF;

  SELECT v.* INTO v_face FROM public.payment_biometric_verifications v
    WHERE v.intent_id = v_intent.id AND v.user_id = v_uid AND v.step = 'face' FOR UPDATE;
  IF v_face.id IS NULL OR v_face.verified IS DISTINCT FROM true OR v_face.consumed_at IS NOT NULL THEN
    RETURN public._rpc_error('BIOMETRIC_SEQUENCE', 'Complete face verification before gesture verification');
  END IF;
  IF v_face.expires_at <= now() THEN
    RETURN jsonb_build_object('status', 'error', 'code', 'BIOMETRIC_EXPIRED', 'message', 'Face verification expired. Repeat face verification.', 'retryable', false, 'step', 'face');
  END IF;

  SELECT v.* INTO v_palm FROM public.payment_biometric_verifications v
    WHERE v.intent_id = v_intent.id AND v.user_id = v_uid AND v.step = 'palm' FOR UPDATE;
  IF v_palm.id IS NULL OR v_palm.verified IS DISTINCT FROM true OR v_palm.consumed_at IS NOT NULL THEN
    RETURN public._rpc_error('BIOMETRIC_SEQUENCE', 'Complete palm verification before gesture verification');
  END IF;
  IF v_palm.expires_at <= now() THEN
    RETURN jsonb_build_object('status', 'error', 'code', 'BIOMETRIC_EXPIRED', 'message', 'Palm verification expired. Repeat palm verification.', 'retryable', false, 'step', 'palm');
  END IF;

  v_gesture := public._classify_confirmation_gesture(p_landmarks);
  IF v_gesture IS NULL OR v_gesture NOT IN ('thumbs_up', 'open_palm') THEN
    PERFORM public._record_biometric_failure(v_uid, 'gesture');
    PERFORM public._audit(v_uid, 'payment_biometric.gesture_denied', 'payment_intent', v_intent.id, 'denied', 'invalid_gesture', v_intent.reference, '{}'::JSONB);
    RETURN public._rpc_error('BIOMETRIC_FAILED', 'Show a clear thumbs-up or open palm gesture to confirm');
  END IF;

  v_expires := LEAST(v_intent.expires_at, now() + interval '2 minutes');
  INSERT INTO public.payment_biometric_verifications (intent_id, user_id, step, method, gesture, verified, expires_at)
  VALUES (v_intent.id, v_uid, 'gesture', 'gesture_geometry_v1', v_gesture, true, v_expires);

  PERFORM public._clear_biometric_failures(v_uid);
  PERFORM public._audit(v_uid, 'payment_biometric.gesture_verified', 'payment_intent', v_intent.id,
    'success', NULL, v_intent.reference, jsonb_build_object('step', 'gesture', 'gesture', v_gesture, 'expires_at', v_expires));

  RETURN jsonb_build_object('status', 'success', 'code', 'OK', 'step', 'gesture', 'verified', true, 'gesture', v_gesture, 'next_step', 'confirm', 'expires_at', v_expires);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- ----------------------------------------------------------------------------
-- 7b. SELF-CHECK BIOMETRIC VERIFICATION FOR BALANCE REVEAL
--     These RPCs only answer whether a capture matches the caller's own
--     enrolled template. They never move FPC, create payment proofs, or
--     authorize a payment. Scores are not returned to clients.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.verify_my_palm(
  p_landmarks DOUBLE PRECISION[],
  p_threshold DOUBLE PRECISION DEFAULT 0.90
) RETURNS JSONB AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_role TEXT;
  v_profile public.profiles%ROWTYPE;
  v_lock JSONB;
  v_descriptor DOUBLE PRECISION[];
  v_similarity DOUBLE PRECISION;
  v_threshold DOUBLE PRECISION;
BEGIN
  IF v_uid IS NULL THEN
    RETURN public._rpc_error('AUTH_REQUIRED', 'Authentication required');
  END IF;

  SELECT p.role INTO v_role FROM public.profiles p WHERE p.id = v_uid;
  IF v_role IS DISTINCT FROM 'customer' THEN
    RETURN public._rpc_error('FORBIDDEN_ROLE', 'Biometric verification is available to customer accounts only');
  END IF;

  v_lock := public._check_biometric_lockout(v_uid);
  IF v_lock IS NOT NULL THEN RETURN v_lock; END IF;

  SELECT p.* INTO v_profile FROM public.profiles p WHERE p.id = v_uid;
  IF v_profile.biometric_consent_at IS NULL OR v_profile.biometric_consent_revoked_at IS NOT NULL THEN
    RETURN public._rpc_error('CONSENT_REQUIRED', 'Record biometric consent before checking your balance');
  END IF;
  IF NOT COALESCE(v_profile.palm_enrolled, false) THEN
    RETURN public._rpc_error('SETUP_REQUIRED', 'Enroll your palm template before checking your balance');
  END IF;

  IF NOT public._validate_hand_landmarks(p_landmarks) THEN
    RETURN public._rpc_error('INVALID_REQUEST', '21 hand landmarks (42 numeric coordinates) are required');
  END IF;

  IF NOT public._is_open_palm(p_landmarks) THEN
    PERFORM public._record_biometric_failure(v_uid, 'palm_self_check');
    PERFORM public._audit(v_uid, 'biometric.palm_self_check_denied', 'profile', v_uid,
      'denied', 'not_open_palm', NULL, '{}'::JSONB);
    RETURN public._rpc_error('BIOMETRIC_FAILED', 'Show a clearly open palm and try again', true);
  END IF;

  v_descriptor := public._palm_descriptor(p_landmarks);
  IF v_descriptor IS NULL THEN
    RETURN public._rpc_error('BIOMETRIC_FAILED', 'Palm landmarks could not be read. Show a clearly open palm.', true);
  END IF;

  SELECT public._cosine_similarity(v_descriptor, pe.protected_descriptor)
  INTO v_similarity
  FROM public.palm_enrollments pe
  WHERE pe.user_id = v_uid AND pe.is_current = true
  LIMIT 1;

  IF v_similarity IS NULL THEN
    RETURN public._rpc_error('SETUP_REQUIRED', 'No active palm enrollment was found');
  END IF;

  v_threshold := LEAST(GREATEST(COALESCE(p_threshold, 0.90), 0.85), 1.0);
  IF v_similarity < v_threshold THEN
    PERFORM public._record_biometric_failure(v_uid, 'palm_self_check');
    PERFORM public._audit(v_uid, 'biometric.palm_self_check_denied', 'profile', v_uid,
      'denied', 'biometric_mismatch', NULL, '{}'::JSONB);
    RETURN public._rpc_error('BIOMETRIC_FAILED', 'Palm did not match your enrolled template. Try again.', true);
  END IF;

  PERFORM public._clear_biometric_failures(v_uid);
  RETURN jsonb_build_object(
    'status', 'success',
    'code', 'OK',
    'matched', true,
    'demo_only', true,
    'message', 'Palm self-check matched your enrolled template. Self-checks never authorize payments.'
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.verify_my_gesture(
  p_landmarks DOUBLE PRECISION[]
) RETURNS JSONB AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_role TEXT;
  v_profile public.profiles%ROWTYPE;
  v_lock JSONB;
  v_gesture TEXT;
BEGIN
  IF v_uid IS NULL THEN
    RETURN public._rpc_error('AUTH_REQUIRED', 'Authentication required');
  END IF;

  SELECT p.role INTO v_role FROM public.profiles p WHERE p.id = v_uid;
  IF v_role IS DISTINCT FROM 'customer' THEN
    RETURN public._rpc_error('FORBIDDEN_ROLE', 'Biometric verification is available to customer accounts only');
  END IF;

  v_lock := public._check_biometric_lockout(v_uid);
  IF v_lock IS NOT NULL THEN RETURN v_lock; END IF;

  SELECT p.* INTO v_profile FROM public.profiles p WHERE p.id = v_uid;
  IF v_profile.biometric_consent_at IS NULL OR v_profile.biometric_consent_revoked_at IS NOT NULL THEN
    RETURN public._rpc_error('CONSENT_REQUIRED', 'Record biometric consent before checking your balance');
  END IF;
  IF NOT COALESCE(v_profile.gesture_enrolled, false) THEN
    RETURN public._rpc_error('SETUP_REQUIRED', 'Enroll your confirmation gesture before checking your balance');
  END IF;

  IF NOT public._validate_hand_landmarks(p_landmarks) THEN
    RETURN public._rpc_error('INVALID_REQUEST', '21 hand landmarks (42 numeric coordinates) are required');
  END IF;

  v_gesture := public._classify_confirmation_gesture(p_landmarks);
  IF v_gesture IS NULL OR v_gesture NOT IN ('thumbs_up', 'open_palm') THEN
    PERFORM public._record_biometric_failure(v_uid, 'gesture_self_check');
    PERFORM public._audit(v_uid, 'biometric.gesture_self_check_denied', 'profile', v_uid,
      'denied', 'invalid_gesture', NULL, '{}'::JSONB);
    RETURN public._rpc_error('BIOMETRIC_FAILED', 'Show a clear thumbs-up or open palm gesture and try again', true);
  END IF;

  IF v_profile.gesture_enrolled_type IS NOT NULL AND v_gesture <> v_profile.gesture_enrolled_type THEN
    PERFORM public._record_biometric_failure(v_uid, 'gesture_self_check');
    PERFORM public._audit(v_uid, 'biometric.gesture_self_check_denied', 'profile', v_uid,
      'denied', 'gesture_mismatch', NULL, jsonb_build_object('gesture', v_gesture));
    RETURN public._rpc_error('BIOMETRIC_FAILED', 'Gesture did not match the gesture enrolled on your account. Try again.', true);
  END IF;

  PERFORM public._clear_biometric_failures(v_uid);
  RETURN jsonb_build_object(
    'status', 'success',
    'code', 'OK',
    'matched', true,
    'gesture', v_gesture,
    'demo_only', true,
    'message', 'Gesture self-check matched your enrolled gesture. Self-checks never authorize payments.'
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- ----------------------------------------------------------------------------
-- 8. PRIVILEGES
-- ----------------------------------------------------------------------------
REVOKE ALL ON TABLE public.biometric_challenges, public.biometric_attempt_state
  FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION public._check_biometric_lockout(UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._record_biometric_failure(UUID, TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._clear_biometric_failures(UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._consume_biometric_challenge(UUID, TEXT, TEXT, UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._transfer_replay_result(UUID, UUID, UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._execute_fpc_transfer(UUID, UUID, INTEGER, UUID, UUID, UUID) FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION public.issue_biometric_challenge(TEXT, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.issue_biometric_challenge(TEXT, UUID) TO authenticated;

REVOKE ALL ON FUNCTION public.enroll_gesture(DOUBLE PRECISION[], TEXT, INTEGER) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.enroll_gesture(DOUBLE PRECISION[], TEXT, INTEGER) TO authenticated;

REVOKE ALL ON FUNCTION public.delete_my_gesture() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delete_my_gesture() TO authenticated;

REVOKE ALL ON FUNCTION public.verify_my_palm(DOUBLE PRECISION[], DOUBLE PRECISION) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.verify_my_palm(DOUBLE PRECISION[], DOUBLE PRECISION) TO authenticated;

REVOKE ALL ON FUNCTION public.verify_my_gesture(DOUBLE PRECISION[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.verify_my_gesture(DOUBLE PRECISION[]) TO authenticated;

-- Re-grant updated 3-arg signatures while dropping ambiguity with old 2-arg signatures.
DROP FUNCTION IF EXISTS public.verify_payment_face(UUID, DOUBLE PRECISION[]);
DROP FUNCTION IF EXISTS public.verify_payment_palm(UUID, DOUBLE PRECISION[]);
DROP FUNCTION IF EXISTS public.verify_payment_gesture(UUID, DOUBLE PRECISION[]);

REVOKE ALL ON FUNCTION public.verify_payment_face(UUID, DOUBLE PRECISION[], TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.verify_payment_face(UUID, DOUBLE PRECISION[], TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.verify_payment_palm(UUID, DOUBLE PRECISION[], TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.verify_payment_palm(UUID, DOUBLE PRECISION[], TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.verify_payment_gesture(UUID, DOUBLE PRECISION[], TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.verify_payment_gesture(UUID, DOUBLE PRECISION[], TEXT) TO authenticated;

-- ----------------------------------------------------------------------------
-- 9. FORWARD VALIDATION
-- ----------------------------------------------------------------------------
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = 'gesture_enrolled'
  ) THEN
    RAISE EXCEPTION 'profiles.gesture_enrolled missing';
  END IF;
  IF to_regclass('public.biometric_challenges') IS NULL THEN
    RAISE EXCEPTION 'biometric_challenges table missing';
  END IF;
  IF to_regclass('public.biometric_attempt_state') IS NULL THEN
    RAISE EXCEPTION 'biometric_attempt_state table missing';
  END IF;
  IF to_regprocedure('public.enroll_gesture(double precision[],text,integer)') IS NULL THEN
    RAISE EXCEPTION 'enroll_gesture missing';
  END IF;
  IF to_regprocedure('public.issue_biometric_challenge(text,uuid)') IS NULL THEN
    RAISE EXCEPTION 'issue_biometric_challenge missing';
  END IF;
  IF to_regprocedure('public.verify_my_palm(double precision[],double precision)') IS NULL THEN
    RAISE EXCEPTION 'verify_my_palm missing';
  END IF;
  IF to_regprocedure('public.verify_my_gesture(double precision[])') IS NULL THEN
    RAISE EXCEPTION 'verify_my_gesture missing';
  END IF;
  IF has_function_privilege('authenticated', to_regprocedure('public._execute_fpc_transfer(uuid,uuid,integer,uuid,uuid,uuid)'), 'EXECUTE') THEN
    RAISE EXCEPTION '_execute_fpc_transfer must not be executable by authenticated';
  END IF;
  IF has_function_privilege('authenticated', to_regprocedure('public._record_biometric_failure(uuid,text)'), 'EXECUTE') THEN
    RAISE EXCEPTION '_record_biometric_failure must not be executable by authenticated';
  END IF;
END;
$$;
