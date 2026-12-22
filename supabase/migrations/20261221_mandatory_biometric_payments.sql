-- ============================================================================
-- FacePay mandatory biometric payment authorization
-- Migration: 20261221_mandatory_biometric_payments.sql
-- Additive and non-destructive. Builds on 20261220_security_hardening_and_collections.sql.
-- Preserves existing profiles, wallets, transactions, ledger rows and accounts.
-- Simulated FPC only — no cash value.
--
-- Every customer payment intent must complete server-verified:
--   face recognition -> palm verification -> confirmation gesture
-- before confirm_payment_intent will authorize the transfer. Direct execution
-- of the legacy transfer_fpc RPC is revoked from API roles.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. PROFILES: palm enrollment flags + protected field trigger
-- ----------------------------------------------------------------------------
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS palm_enrolled BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS palm_model_version INTEGER NOT NULL DEFAULT 1;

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
       OR NEW.palm_enrolled IS DISTINCT FROM OLD.palm_enrolled
       OR NEW.palm_model_version IS DISTINCT FROM OLD.palm_model_version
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
-- 2. PALM ENROLLMENTS + INTENT-BOUND BIOMETRIC VERIFICATIONS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.palm_enrollments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  protected_descriptor DOUBLE PRECISION[] NOT NULL,
  model_version INTEGER NOT NULL DEFAULT 1,
  sample_count INTEGER NOT NULL DEFAULT 1,
  is_current BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT palm_enrollments_descriptor_length
    CHECK (array_length(protected_descriptor, 1) = 42)
);

CREATE UNIQUE INDEX IF NOT EXISTS palm_enrollments_one_current_per_user
  ON public.palm_enrollments (user_id)
  WHERE is_current = true;

ALTER TABLE public.palm_enrollments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users view own palm enrollments" ON public.palm_enrollments;
CREATE POLICY "Users view own palm enrollments" ON public.palm_enrollments
  FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Admins view all palm enrollments" ON public.palm_enrollments;
CREATE POLICY "Admins view all palm enrollments" ON public.palm_enrollments
  FOR SELECT USING (public.is_admin());

CREATE TABLE IF NOT EXISTS public.payment_biometric_verifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  intent_id UUID NOT NULL REFERENCES public.payment_intents(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  step TEXT NOT NULL CHECK (step IN ('face', 'palm', 'gesture')),
  method TEXT NOT NULL,
  gesture TEXT CHECK (gesture IS NULL OR gesture IN ('thumbs_up', 'open_palm')),
  verified BOOLEAN NOT NULL DEFAULT false,
  consumed_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT payment_biometric_verifications_intent_step_unique
    UNIQUE (intent_id, step)
);

CREATE INDEX IF NOT EXISTS payment_biometric_verifications_intent_idx
  ON public.payment_biometric_verifications (intent_id, user_id);

ALTER TABLE public.payment_biometric_verifications ENABLE ROW LEVEL SECURITY;
-- No RLS policies and no table grants: only SECURITY DEFINER RPCs read/write
-- verification records. Clients receive only the bounded RPC result fields.

-- ----------------------------------------------------------------------------
-- 3. SERVER-SIDE BIOMETRIC HELPERS (internal, not executable by API roles)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public._is_finite_array(p_values DOUBLE PRECISION[])
RETURNS BOOLEAN AS $$
DECLARE
  v DOUBLE PRECISION;
BEGIN
  IF p_values IS NULL THEN
    RETURN false;
  END IF;
  FOREACH v IN ARRAY p_values LOOP
    IF v IS NULL OR v <> v OR v = 'Infinity'::DOUBLE PRECISION OR v = '-Infinity'::DOUBLE PRECISION THEN
      RETURN false;
    END IF;
  END LOOP;
  RETURN true;
END;
$$ LANGUAGE plpgsql IMMUTABLE SET search_path = public;

CREATE OR REPLACE FUNCTION public._validate_face_embedding(p_embedding DOUBLE PRECISION[])
RETURNS BOOLEAN AS $$
DECLARE
  v_norm DOUBLE PRECISION := 0;
  v DOUBLE PRECISION;
BEGIN
  IF p_embedding IS NULL OR array_length(p_embedding, 1) IS DISTINCT FROM 128 THEN
    RETURN false;
  END IF;
  IF NOT public._is_finite_array(p_embedding) THEN
    RETURN false;
  END IF;
  FOREACH v IN ARRAY p_embedding LOOP
    IF abs(v) > 100 THEN
      RETURN false;
    END IF;
    v_norm := v_norm + v * v;
  END LOOP;
  RETURN sqrt(v_norm) > 1e-9;
END;
$$ LANGUAGE plpgsql IMMUTABLE SET search_path = public;

CREATE OR REPLACE FUNCTION public._validate_hand_landmarks(p_landmarks DOUBLE PRECISION[])
RETURNS BOOLEAN AS $$
DECLARE
  v DOUBLE PRECISION;
BEGIN
  IF p_landmarks IS NULL OR array_length(p_landmarks, 1) IS DISTINCT FROM 42 THEN
    RETURN false;
  END IF;
  IF NOT public._is_finite_array(p_landmarks) THEN
    RETURN false;
  END IF;
  FOREACH v IN ARRAY p_landmarks LOOP
    IF abs(v) > 2 THEN
      RETURN false;
    END IF;
  END LOOP;
  RETURN true;
END;
$$ LANGUAGE plpgsql IMMUTABLE SET search_path = public;

CREATE OR REPLACE FUNCTION public._hand_dist(
  p_landmarks DOUBLE PRECISION[],
  p_i INTEGER,
  p_j INTEGER
) RETURNS DOUBLE PRECISION AS $$
BEGIN
  RETURN sqrt(
    power(p_landmarks[2 * p_i + 1] - p_landmarks[2 * p_j + 1], 2) +
    power(p_landmarks[2 * p_i + 2] - p_landmarks[2 * p_j + 2], 2)
  );
END;
$$ LANGUAGE plpgsql IMMUTABLE SET search_path = public;

CREATE OR REPLACE FUNCTION public._hand_finger_extended(
  p_landmarks DOUBLE PRECISION[],
  p_mcp INTEGER,
  p_pip INTEGER,
  p_tip INTEGER
) RETURNS BOOLEAN AS $$
DECLARE
  v_wrist_tip DOUBLE PRECISION;
  v_wrist_pip DOUBLE PRECISION;
  v_wrist_mcp DOUBLE PRECISION;
BEGIN
  v_wrist_tip := public._hand_dist(p_landmarks, 0, p_tip);
  v_wrist_pip := public._hand_dist(p_landmarks, 0, p_pip);
  v_wrist_mcp := public._hand_dist(p_landmarks, 0, p_mcp);
  RETURN v_wrist_tip > v_wrist_pip * 1.12 AND v_wrist_tip > v_wrist_mcp * 1.18;
END;
$$ LANGUAGE plpgsql IMMUTABLE SET search_path = public;

CREATE OR REPLACE FUNCTION public._hand_thumb_extended(p_landmarks DOUBLE PRECISION[])
RETURNS BOOLEAN AS $$
BEGIN
  RETURN public._hand_dist(p_landmarks, 0, 4) > public._hand_dist(p_landmarks, 0, 3) * 1.05
     AND public._hand_dist(p_landmarks, 0, 4) > public._hand_dist(p_landmarks, 0, 2) * 1.15;
END;
$$ LANGUAGE plpgsql IMMUTABLE SET search_path = public;

CREATE OR REPLACE FUNCTION public._is_open_palm(p_landmarks DOUBLE PRECISION[])
RETURNS BOOLEAN AS $$
DECLARE
  v_extended INTEGER := 0;
BEGIN
  IF NOT public._validate_hand_landmarks(p_landmarks) THEN
    RETURN false;
  END IF;
  IF public._hand_finger_extended(p_landmarks, 5, 6, 8) THEN v_extended := v_extended + 1; END IF;
  IF public._hand_finger_extended(p_landmarks, 9, 10, 12) THEN v_extended := v_extended + 1; END IF;
  IF public._hand_finger_extended(p_landmarks, 13, 14, 16) THEN v_extended := v_extended + 1; END IF;
  IF public._hand_finger_extended(p_landmarks, 17, 18, 20) THEN v_extended := v_extended + 1; END IF;
  RETURN v_extended = 4 AND public._hand_thumb_extended(p_landmarks);
END;
$$ LANGUAGE plpgsql IMMUTABLE SET search_path = public;

CREATE OR REPLACE FUNCTION public._classify_confirmation_gesture(p_landmarks DOUBLE PRECISION[])
RETURNS TEXT AS $$
DECLARE
  v_extended INTEGER := 0;
  v_tip_y DOUBLE PRECISION;
  v_ip_y DOUBLE PRECISION;
  v_mcp_y DOUBLE PRECISION;
BEGIN
  IF NOT public._validate_hand_landmarks(p_landmarks) THEN
    RETURN NULL;
  END IF;

  IF public._is_open_palm(p_landmarks) THEN
    RETURN 'open_palm';
  END IF;

  IF public._hand_finger_extended(p_landmarks, 5, 6, 8) THEN v_extended := v_extended + 1; END IF;
  IF public._hand_finger_extended(p_landmarks, 9, 10, 12) THEN v_extended := v_extended + 1; END IF;
  IF public._hand_finger_extended(p_landmarks, 13, 14, 16) THEN v_extended := v_extended + 1; END IF;
  IF public._hand_finger_extended(p_landmarks, 17, 18, 20) THEN v_extended := v_extended + 1; END IF;

  v_tip_y := p_landmarks[10]; -- landmark 4 y
  v_ip_y := p_landmarks[8];   -- landmark 3 y
  v_mcp_y := p_landmarks[6];  -- landmark 2 y

  IF v_extended = 0
     AND public._hand_thumb_extended(p_landmarks)
     AND v_tip_y < v_ip_y - 0.005
     AND v_tip_y < v_mcp_y - 0.02
     AND v_tip_y < p_landmarks[2] - 0.03
  THEN
    RETURN 'thumbs_up';
  END IF;

  RETURN NULL;
END;
$$ LANGUAGE plpgsql IMMUTABLE SET search_path = public;

-- Rotation- and scale-normalised 42-value descriptor (21 x/y landmarks)
-- derived from raw hand landmarks. Coordinates are relative to the wrist (0)
-- with the wrist->middle-MCP (0->9) axis aligned to +x and scaled to length 1.
CREATE OR REPLACE FUNCTION public._palm_descriptor(p_landmarks DOUBLE PRECISION[])
RETURNS DOUBLE PRECISION[] AS $$
DECLARE
  v_x0 DOUBLE PRECISION;
  v_y0 DOUBLE PRECISION;
  v_dx DOUBLE PRECISION;
  v_dy DOUBLE PRECISION;
  v_len DOUBLE PRECISION;
  v_cos DOUBLE PRECISION;
  v_sin DOUBLE PRECISION;
  v_desc DOUBLE PRECISION[] := ARRAY[]::DOUBLE PRECISION[];
  v_px DOUBLE PRECISION;
  v_py DOUBLE PRECISION;
  i INTEGER;
BEGIN
  IF NOT public._validate_hand_landmarks(p_landmarks) THEN
    RETURN NULL;
  END IF;

  v_x0 := p_landmarks[1];
  v_y0 := p_landmarks[2];
  v_dx := p_landmarks[19] - v_x0; -- landmark 9 x
  v_dy := p_landmarks[20] - v_y0; -- landmark 9 y
  v_len := sqrt(v_dx * v_dx + v_dy * v_dy);
  IF v_len < 0.02 THEN
    RETURN NULL;
  END IF;

  v_cos := v_dx / v_len;
  v_sin := v_dy / v_len;

  FOR i IN 0..20 LOOP
    v_px := p_landmarks[2 * i + 1] - v_x0;
    v_py := p_landmarks[2 * i + 2] - v_y0;
    v_desc := array_append(v_desc, (v_px * v_cos + v_py * v_sin) / v_len);
    v_desc := array_append(v_desc, (-v_px * v_sin + v_py * v_cos) / v_len);
  END LOOP;

  RETURN v_desc;
END;
$$ LANGUAGE plpgsql IMMUTABLE SET search_path = public;

CREATE OR REPLACE FUNCTION public._cosine_similarity(
  p_a DOUBLE PRECISION[],
  p_b DOUBLE PRECISION[]
) RETURNS DOUBLE PRECISION AS $$
DECLARE
  v_dot DOUBLE PRECISION := 0;
  v_na DOUBLE PRECISION := 0;
  v_nb DOUBLE PRECISION := 0;
  i INTEGER;
BEGIN
  IF p_a IS NULL OR p_b IS NULL
     OR array_length(p_a, 1) IS NULL
     OR array_length(p_b, 1) IS NULL
     OR array_length(p_a, 1) <> array_length(p_b, 1)
  THEN
    RETURN 0;
  END IF;

  FOR i IN 1..array_length(p_a, 1) LOOP
    IF p_a[i] IS NULL OR p_b[i] IS NULL THEN
      RETURN 0;
    END IF;
    v_dot := v_dot + p_a[i] * p_b[i];
    v_na := v_na + p_a[i] * p_a[i];
    v_nb := v_nb + p_b[i] * p_b[i];
  END LOOP;

  IF v_na <= 0 OR v_nb <= 0 THEN
    RETURN 0;
  END IF;

  RETURN v_dot / (sqrt(v_na) * sqrt(v_nb));
END;
$$ LANGUAGE plpgsql IMMUTABLE SET search_path = public;

-- ----------------------------------------------------------------------------
-- 4. BIOMETRIC ENROLLMENT / CONSENT / DELETION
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
    RETURN public._rpc_error('FORBIDDEN_ROLE', 'Biometric enrollment is available to customer accounts only');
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
    'message', 'Biometric consent recorded',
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
    RETURN public._rpc_error('FORBIDDEN_ROLE', 'Biometric enrollment is available to customer accounts only');
  END IF;

  IF v_profile.biometric_consent_at IS NULL OR v_profile.biometric_consent_revoked_at IS NOT NULL THEN
    RETURN public._rpc_error('CONSENT_REQUIRED', 'Record biometric consent before enrolling a face');
  END IF;

  IF NOT public._validate_face_embedding(p_embedding) THEN
    RETURN public._rpc_error('INVALID_REQUEST', 'A valid 128-dimension numeric face embedding is required');
  END IF;

  v_model_version := LEAST(GREATEST(COALESCE(p_model_version, 1), 1), 10);
  v_sample_count := LEAST(GREATEST(COALESCE(p_sample_count, 3), 1), 10);

  -- Replacing a template invalidates any unconsumed payment verifications.
  DELETE FROM public.payment_biometric_verifications
    WHERE user_id = v_user_id AND consumed_at IS NULL;

  -- Data minimisation: only one current template is retained per user.
  DELETE FROM public.face_enrollments WHERE user_id = v_user_id;

  INSERT INTO public.face_enrollments (user_id, protected_embedding, model_version, sample_count, is_current)
  VALUES (v_user_id, p_embedding, v_model_version, v_sample_count, true)
  RETURNING id INTO v_enrollment_id;

  UPDATE public.profiles
  SET face_enrolled = true,
      face_model_version = v_model_version,
      updated_at = now()
  WHERE id = v_user_id;

  PERFORM public._audit(v_user_id, 'biometric.face_enrolled', 'face_enrollment', v_enrollment_id, 'success', NULL, NULL,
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

CREATE OR REPLACE FUNCTION public.enroll_palm(
  p_landmarks DOUBLE PRECISION[],
  p_model_version INTEGER DEFAULT 1,
  p_sample_count INTEGER DEFAULT 1
) RETURNS JSONB AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_profile public.profiles%ROWTYPE;
  v_enrollment_id UUID;
  v_model_version INTEGER;
  v_sample_count INTEGER;
  v_descriptor DOUBLE PRECISION[];
BEGIN
  IF v_user_id IS NULL THEN
    RETURN public._rpc_error('AUTH_REQUIRED', 'Authentication required');
  END IF;

  SELECT p.* INTO v_profile FROM public.profiles p WHERE p.id = v_user_id;
  IF v_profile.role IS DISTINCT FROM 'customer' THEN
    RETURN public._rpc_error('FORBIDDEN_ROLE', 'Biometric enrollment is available to customer accounts only');
  END IF;

  IF v_profile.biometric_consent_at IS NULL OR v_profile.biometric_consent_revoked_at IS NOT NULL THEN
    RETURN public._rpc_error('CONSENT_REQUIRED', 'Record biometric consent before enrolling a palm');
  END IF;

  IF NOT public._validate_hand_landmarks(p_landmarks) THEN
    RETURN public._rpc_error('INVALID_REQUEST', '21 hand landmarks (42 numeric coordinates) are required');
  END IF;

  IF NOT public._is_open_palm(p_landmarks) THEN
    RETURN public._rpc_error('BIOMETRIC_FAILED', 'Enroll with a clearly open palm and all fingers extended');
  END IF;

  v_descriptor := public._palm_descriptor(p_landmarks);
  IF v_descriptor IS NULL OR array_length(v_descriptor, 1) IS DISTINCT FROM 42 THEN
    RETURN public._rpc_error('INVALID_REQUEST', 'Palm landmarks could not produce a valid template');
  END IF;

  v_model_version := LEAST(GREATEST(COALESCE(p_model_version, 1), 1), 10);
  v_sample_count := LEAST(GREATEST(COALESCE(p_sample_count, 1), 1), 10);

  -- Replacing a template invalidates any unconsumed payment verifications.
  DELETE FROM public.payment_biometric_verifications
    WHERE user_id = v_user_id AND consumed_at IS NULL;

  DELETE FROM public.palm_enrollments WHERE user_id = v_user_id;

  INSERT INTO public.palm_enrollments (user_id, protected_descriptor, model_version, sample_count, is_current)
  VALUES (v_user_id, v_descriptor, v_model_version, v_sample_count, true)
  RETURNING id INTO v_enrollment_id;

  UPDATE public.profiles
  SET palm_enrolled = true,
      palm_model_version = v_model_version,
      updated_at = now()
  WHERE id = v_user_id;

  PERFORM public._audit(v_user_id, 'biometric.palm_enrolled', 'palm_enrollment', v_enrollment_id, 'success', NULL, NULL,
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
  v_deleted_palms INTEGER := 0;
BEGIN
  IF v_uid IS NULL THEN
    RETURN public._rpc_error('AUTH_REQUIRED', 'Authentication required');
  END IF;

  DELETE FROM public.face_enrollments WHERE user_id = v_uid;
  GET DIAGNOSTICS v_deleted = ROW_COUNT;

  -- Consent withdrawal also removes the palm template and pending verifications.
  DELETE FROM public.palm_enrollments WHERE user_id = v_uid;
  GET DIAGNOSTICS v_deleted_palms = ROW_COUNT;

  DELETE FROM public.payment_biometric_verifications
    WHERE user_id = v_uid AND consumed_at IS NULL;

  UPDATE public.profiles
  SET face_enrolled = false,
      face_model_version = 1,
      palm_enrolled = false,
      palm_model_version = 1,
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

CREATE OR REPLACE FUNCTION public.delete_my_palm()
RETURNS JSONB AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_deleted INTEGER := 0;
BEGIN
  IF v_uid IS NULL THEN
    RETURN public._rpc_error('AUTH_REQUIRED', 'Authentication required');
  END IF;

  DELETE FROM public.palm_enrollments WHERE user_id = v_uid;
  GET DIAGNOSTICS v_deleted = ROW_COUNT;

  DELETE FROM public.payment_biometric_verifications
    WHERE user_id = v_uid AND consumed_at IS NULL;

  UPDATE public.profiles
  SET palm_enrolled = false,
      palm_model_version = 1,
      updated_at = now()
  WHERE id = v_uid;

  PERFORM public._audit(v_uid, 'biometric.palm_deleted', 'profile', v_uid, 'success', NULL, NULL,
    jsonb_build_object('deleted_palms', v_deleted));

  RETURN jsonb_build_object(
    'status', 'success',
    'code', 'OK',
    'message', 'Palm template deleted',
    'deleted_palms', v_deleted
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- Self-check remains informational only; it never authorizes a payment.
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

  IF NOT public._validate_face_embedding(p_embedding) THEN
    RETURN jsonb_build_object('status', 'error', 'code', 'INVALID_REQUEST', 'matched', false, 'similarity', 0.0, 'message', 'A valid 128-dimension numeric face embedding is required');
  END IF;

  v_threshold := LEAST(GREATEST(COALESCE(p_threshold, 0.92), 0.85), 1.0);

  SELECT public._cosine_similarity(p_embedding, fe.protected_embedding)
  INTO v_similarity
  FROM public.face_enrollments fe
  WHERE fe.user_id = v_user_id
    AND fe.is_current = true
    AND array_length(fe.protected_embedding, 1) = 128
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
    'message', 'Face self-check only — payment authorization requires intent-bound face, palm, and gesture verification'
  );
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public;

-- ----------------------------------------------------------------------------
-- 5. INTENT-BOUND BIOMETRIC VERIFICATION RPCs (strict face -> palm -> gesture)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.verify_payment_face(
  p_intent_id UUID,
  p_embedding DOUBLE PRECISION[]
) RETURNS JSONB AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_role TEXT;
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

  IF p_intent_id IS NULL THEN
    RETURN public._rpc_error('INVALID_REQUEST', 'Payment intent is required');
  END IF;
  IF NOT public._validate_face_embedding(p_embedding) THEN
    RETURN public._rpc_error('INVALID_REQUEST', 'A valid 128-dimension numeric face embedding is required');
  END IF;

  SELECT i.* INTO v_intent
    FROM public.payment_intents i
    WHERE i.id = p_intent_id
    FOR UPDATE;
  IF v_intent.id IS NULL OR v_intent.payer_user_id <> v_uid THEN
    RETURN public._rpc_error('NOT_FOUND', 'Payment not found');
  END IF;

  IF v_intent.status IN ('created', 'awaiting_confirmation') AND v_intent.expires_at <= now() THEN
    UPDATE public.payment_intents
      SET status = 'expired', failure_code = 'INTENT_EXPIRED', updated_at = now()
      WHERE id = v_intent.id;
    RETURN public._rpc_error('INTENT_EXPIRED', 'This payment review has expired. Start a new payment.');
  END IF;
  IF v_intent.status = 'completed' THEN
    RETURN public._rpc_error('INTENT_ALREADY_USED', 'This payment has already been completed');
  END IF;
  IF v_intent.status = 'cancelled' THEN
    RETURN public._rpc_error('INTENT_STALE', 'This payment was cancelled. Start a new payment.');
  END IF;
  IF v_intent.status NOT IN ('created', 'awaiting_confirmation') THEN
    RETURN public._rpc_error('INTENT_STALE', 'This payment can no longer be verified');
  END IF;

  SELECT p.* INTO v_profile FROM public.profiles p WHERE p.id = v_uid;
  IF v_profile.biometric_consent_at IS NULL OR v_profile.biometric_consent_revoked_at IS NOT NULL THEN
    RETURN public._rpc_error('CONSENT_REQUIRED', 'Record biometric consent before verifying a payment');
  END IF;
  IF NOT COALESCE(v_profile.face_enrolled, false) THEN
    RETURN public._rpc_error('SETUP_REQUIRED', 'Enroll your face template before verifying a payment');
  END IF;

  SELECT v.* INTO v_existing
    FROM public.payment_biometric_verifications v
    WHERE v.intent_id = v_intent.id AND v.step = 'face'
    FOR UPDATE;
  IF v_existing.id IS NOT NULL THEN
    IF v_existing.consumed_at IS NOT NULL OR v_existing.expires_at > now() THEN
      RETURN public._rpc_error('BIOMETRIC_REPLAY', 'Face verification was already completed for this payment');
    END IF;
    -- An expired proof may be replaced, but later steps must be repeated.
    DELETE FROM public.payment_biometric_verifications
      WHERE intent_id = v_intent.id AND step IN ('face', 'palm', 'gesture');
  END IF;

  SELECT public._cosine_similarity(p_embedding, fe.protected_embedding)
    INTO v_similarity
    FROM public.face_enrollments fe
    WHERE fe.user_id = v_uid AND fe.is_current = true
    LIMIT 1;
  IF v_similarity IS NULL THEN
    RETURN public._rpc_error('SETUP_REQUIRED', 'No active face enrollment was found');
  END IF;
  IF v_similarity < 0.92 THEN
    PERFORM public._audit(v_uid, 'payment_biometric.face_denied', 'payment_intent', v_intent.id,
      'denied', 'biometric_mismatch', v_intent.reference, '{}'::JSONB);
    RETURN public._rpc_error('BIOMETRIC_FAILED', 'Face verification did not match your enrolled template');
  END IF;

  v_expires := LEAST(v_intent.expires_at, now() + interval '2 minutes');
  INSERT INTO public.payment_biometric_verifications
    (intent_id, user_id, step, method, verified, expires_at)
  VALUES
    (v_intent.id, v_uid, 'face', 'face_cosine_v1', true, v_expires);

  PERFORM public._audit(v_uid, 'payment_biometric.face_verified', 'payment_intent', v_intent.id,
    'success', NULL, v_intent.reference,
    jsonb_build_object('step', 'face', 'expires_at', v_expires));

  RETURN jsonb_build_object(
    'status', 'success',
    'code', 'OK',
    'step', 'face',
    'verified', true,
    'next_step', 'palm',
    'expires_at', v_expires
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.verify_payment_palm(
  p_intent_id UUID,
  p_landmarks DOUBLE PRECISION[]
) RETURNS JSONB AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_role TEXT;
  v_intent public.payment_intents%ROWTYPE;
  v_profile public.profiles%ROWTYPE;
  v_existing public.payment_biometric_verifications%ROWTYPE;
  v_face public.payment_biometric_verifications%ROWTYPE;
  v_descriptor DOUBLE PRECISION[];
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

  IF p_intent_id IS NULL THEN
    RETURN public._rpc_error('INVALID_REQUEST', 'Payment intent is required');
  END IF;
  IF NOT public._validate_hand_landmarks(p_landmarks) THEN
    RETURN public._rpc_error('INVALID_REQUEST', '21 hand landmarks (42 numeric coordinates) are required');
  END IF;

  SELECT i.* INTO v_intent
    FROM public.payment_intents i
    WHERE i.id = p_intent_id
    FOR UPDATE;
  IF v_intent.id IS NULL OR v_intent.payer_user_id <> v_uid THEN
    RETURN public._rpc_error('NOT_FOUND', 'Payment not found');
  END IF;

  IF v_intent.status IN ('created', 'awaiting_confirmation') AND v_intent.expires_at <= now() THEN
    UPDATE public.payment_intents
      SET status = 'expired', failure_code = 'INTENT_EXPIRED', updated_at = now()
      WHERE id = v_intent.id;
    RETURN public._rpc_error('INTENT_EXPIRED', 'This payment review has expired. Start a new payment.');
  END IF;
  IF v_intent.status = 'completed' THEN
    RETURN public._rpc_error('INTENT_ALREADY_USED', 'This payment has already been completed');
  END IF;
  IF v_intent.status = 'cancelled' THEN
    RETURN public._rpc_error('INTENT_STALE', 'This payment was cancelled. Start a new payment.');
  END IF;
  IF v_intent.status NOT IN ('created', 'awaiting_confirmation') THEN
    RETURN public._rpc_error('INTENT_STALE', 'This payment can no longer be verified');
  END IF;

  SELECT p.* INTO v_profile FROM public.profiles p WHERE p.id = v_uid;
  IF v_profile.biometric_consent_at IS NULL OR v_profile.biometric_consent_revoked_at IS NOT NULL THEN
    RETURN public._rpc_error('CONSENT_REQUIRED', 'Record biometric consent before verifying a payment');
  END IF;
  IF NOT COALESCE(v_profile.palm_enrolled, false) THEN
    RETURN public._rpc_error('SETUP_REQUIRED', 'Enroll your palm template before verifying a payment');
  END IF;

  SELECT v.* INTO v_existing
    FROM public.payment_biometric_verifications v
    WHERE v.intent_id = v_intent.id AND v.step = 'palm'
    FOR UPDATE;
  IF v_existing.id IS NOT NULL THEN
    IF v_existing.consumed_at IS NOT NULL OR v_existing.expires_at > now() THEN
      RETURN public._rpc_error('BIOMETRIC_REPLAY', 'Palm verification was already completed for this payment');
    END IF;
    DELETE FROM public.payment_biometric_verifications
      WHERE intent_id = v_intent.id AND step IN ('palm', 'gesture');
  END IF;

  SELECT v.* INTO v_face
    FROM public.payment_biometric_verifications v
    WHERE v.intent_id = v_intent.id AND v.user_id = v_uid AND v.step = 'face'
    FOR UPDATE;
  IF v_face.id IS NULL OR v_face.verified IS DISTINCT FROM true OR v_face.consumed_at IS NOT NULL THEN
    RETURN public._rpc_error('BIOMETRIC_SEQUENCE', 'Complete face verification before palm verification');
  END IF;
  IF v_face.expires_at <= now() THEN
    RETURN jsonb_build_object(
      'status', 'error',
      'code', 'BIOMETRIC_EXPIRED',
      'message', 'Face verification expired. Repeat face verification.',
      'retryable', false,
      'step', 'face'
    );
  END IF;

  IF NOT public._is_open_palm(p_landmarks) THEN
    PERFORM public._audit(v_uid, 'payment_biometric.palm_denied', 'payment_intent', v_intent.id,
      'denied', 'not_open_palm', v_intent.reference, '{}'::JSONB);
    RETURN public._rpc_error('BIOMETRIC_FAILED', 'Show a clearly open palm for palm verification');
  END IF;

  v_descriptor := public._palm_descriptor(p_landmarks);
  IF v_descriptor IS NULL THEN
    RETURN public._rpc_error('BIOMETRIC_FAILED', 'Palm landmarks could not be read. Show a clearly open palm.');
  END IF;

  SELECT public._cosine_similarity(v_descriptor, pe.protected_descriptor)
    INTO v_similarity
    FROM public.palm_enrollments pe
    WHERE pe.user_id = v_uid AND pe.is_current = true
    LIMIT 1;
  IF v_similarity IS NULL THEN
    RETURN public._rpc_error('SETUP_REQUIRED', 'No active palm enrollment was found');
  END IF;
  IF v_similarity < 0.90 THEN
    PERFORM public._audit(v_uid, 'payment_biometric.palm_denied', 'payment_intent', v_intent.id,
      'denied', 'biometric_mismatch', v_intent.reference, '{}'::JSONB);
    RETURN public._rpc_error('BIOMETRIC_FAILED', 'Palm verification did not match your enrolled template');
  END IF;

  v_expires := LEAST(v_intent.expires_at, now() + interval '2 minutes');
  INSERT INTO public.payment_biometric_verifications
    (intent_id, user_id, step, method, verified, expires_at)
  VALUES
    (v_intent.id, v_uid, 'palm', 'palm_landmark_descriptor_v1', true, v_expires);

  PERFORM public._audit(v_uid, 'payment_biometric.palm_verified', 'payment_intent', v_intent.id,
    'success', NULL, v_intent.reference,
    jsonb_build_object('step', 'palm', 'expires_at', v_expires));

  RETURN jsonb_build_object(
    'status', 'success',
    'code', 'OK',
    'step', 'palm',
    'verified', true,
    'next_step', 'gesture',
    'expires_at', v_expires
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.verify_payment_gesture(
  p_intent_id UUID,
  p_landmarks DOUBLE PRECISION[]
) RETURNS JSONB AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_role TEXT;
  v_intent public.payment_intents%ROWTYPE;
  v_profile public.profiles%ROWTYPE;
  v_existing public.payment_biometric_verifications%ROWTYPE;
  v_face public.payment_biometric_verifications%ROWTYPE;
  v_palm public.payment_biometric_verifications%ROWTYPE;
  v_gesture TEXT;
  v_expires TIMESTAMPTZ;
BEGIN
  IF v_uid IS NULL THEN
    RETURN public._rpc_error('AUTH_REQUIRED', 'Authentication required');
  END IF;

  SELECT p.role INTO v_role FROM public.profiles p WHERE p.id = v_uid;
  IF v_role IS DISTINCT FROM 'customer' THEN
    RETURN public._rpc_error('FORBIDDEN_ROLE', 'Only customer accounts can verify payments');
  END IF;

  IF p_intent_id IS NULL THEN
    RETURN public._rpc_error('INVALID_REQUEST', 'Payment intent is required');
  END IF;
  IF NOT public._validate_hand_landmarks(p_landmarks) THEN
    RETURN public._rpc_error('INVALID_REQUEST', '21 hand landmarks (42 numeric coordinates) are required');
  END IF;

  SELECT i.* INTO v_intent
    FROM public.payment_intents i
    WHERE i.id = p_intent_id
    FOR UPDATE;
  IF v_intent.id IS NULL OR v_intent.payer_user_id <> v_uid THEN
    RETURN public._rpc_error('NOT_FOUND', 'Payment not found');
  END IF;

  IF v_intent.status IN ('created', 'awaiting_confirmation') AND v_intent.expires_at <= now() THEN
    UPDATE public.payment_intents
      SET status = 'expired', failure_code = 'INTENT_EXPIRED', updated_at = now()
      WHERE id = v_intent.id;
    RETURN public._rpc_error('INTENT_EXPIRED', 'This payment review has expired. Start a new payment.');
  END IF;
  IF v_intent.status = 'completed' THEN
    RETURN public._rpc_error('INTENT_ALREADY_USED', 'This payment has already been completed');
  END IF;
  IF v_intent.status = 'cancelled' THEN
    RETURN public._rpc_error('INTENT_STALE', 'This payment was cancelled. Start a new payment.');
  END IF;
  IF v_intent.status NOT IN ('created', 'awaiting_confirmation') THEN
    RETURN public._rpc_error('INTENT_STALE', 'This payment can no longer be verified');
  END IF;

  SELECT p.* INTO v_profile FROM public.profiles p WHERE p.id = v_uid;
  IF v_profile.biometric_consent_at IS NULL OR v_profile.biometric_consent_revoked_at IS NOT NULL THEN
    RETURN public._rpc_error('CONSENT_REQUIRED', 'Record biometric consent before verifying a payment');
  END IF;

  SELECT v.* INTO v_existing
    FROM public.payment_biometric_verifications v
    WHERE v.intent_id = v_intent.id AND v.step = 'gesture'
    FOR UPDATE;
  IF v_existing.id IS NOT NULL THEN
    IF v_existing.consumed_at IS NOT NULL OR v_existing.expires_at > now() THEN
      RETURN public._rpc_error('BIOMETRIC_REPLAY', 'Gesture verification was already completed for this payment');
    END IF;
    DELETE FROM public.payment_biometric_verifications
      WHERE intent_id = v_intent.id AND step = 'gesture';
  END IF;

  SELECT v.* INTO v_face
    FROM public.payment_biometric_verifications v
    WHERE v.intent_id = v_intent.id AND v.user_id = v_uid AND v.step = 'face'
    FOR UPDATE;
  IF v_face.id IS NULL OR v_face.verified IS DISTINCT FROM true OR v_face.consumed_at IS NOT NULL THEN
    RETURN public._rpc_error('BIOMETRIC_SEQUENCE', 'Complete face verification before gesture verification');
  END IF;
  IF v_face.expires_at <= now() THEN
    RETURN jsonb_build_object(
      'status', 'error',
      'code', 'BIOMETRIC_EXPIRED',
      'message', 'Face verification expired. Repeat face verification.',
      'retryable', false,
      'step', 'face'
    );
  END IF;

  SELECT v.* INTO v_palm
    FROM public.payment_biometric_verifications v
    WHERE v.intent_id = v_intent.id AND v.user_id = v_uid AND v.step = 'palm'
    FOR UPDATE;
  IF v_palm.id IS NULL OR v_palm.verified IS DISTINCT FROM true OR v_palm.consumed_at IS NOT NULL THEN
    RETURN public._rpc_error('BIOMETRIC_SEQUENCE', 'Complete palm verification before gesture verification');
  END IF;
  IF v_palm.expires_at <= now() THEN
    RETURN jsonb_build_object(
      'status', 'error',
      'code', 'BIOMETRIC_EXPIRED',
      'message', 'Palm verification expired. Repeat palm verification.',
      'retryable', false,
      'step', 'palm'
    );
  END IF;

  v_gesture := public._classify_confirmation_gesture(p_landmarks);
  IF v_gesture IS NULL OR v_gesture NOT IN ('thumbs_up', 'open_palm') THEN
    PERFORM public._audit(v_uid, 'payment_biometric.gesture_denied', 'payment_intent', v_intent.id,
      'denied', 'invalid_gesture', v_intent.reference, '{}'::JSONB);
    RETURN public._rpc_error('BIOMETRIC_FAILED', 'Show a clear thumbs-up or open palm gesture to confirm');
  END IF;

  v_expires := LEAST(v_intent.expires_at, now() + interval '2 minutes');
  INSERT INTO public.payment_biometric_verifications
    (intent_id, user_id, step, method, gesture, verified, expires_at)
  VALUES
    (v_intent.id, v_uid, 'gesture', 'gesture_geometry_v1', v_gesture, true, v_expires);

  PERFORM public._audit(v_uid, 'payment_biometric.gesture_verified', 'payment_intent', v_intent.id,
    'success', NULL, v_intent.reference,
    jsonb_build_object('step', 'gesture', 'gesture', v_gesture, 'expires_at', v_expires));

  RETURN jsonb_build_object(
    'status', 'success',
    'code', 'OK',
    'step', 'gesture',
    'verified', true,
    'gesture', v_gesture,
    'next_step', 'confirm',
    'expires_at', v_expires
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- ----------------------------------------------------------------------------
-- 6. PAYMENT INTENTS: require biometric setup and all three verifications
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

  -- Mandatory biometric setup before any payment can be initiated.
  IF v_profile.biometric_consent_at IS NULL OR v_profile.biometric_consent_revoked_at IS NOT NULL THEN
    RETURN public._rpc_error('CONSENT_REQUIRED', 'Record biometric consent before starting a payment');
  END IF;
  IF NOT COALESCE(v_profile.face_enrolled, false)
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
    RETURN public._rpc_error('SETUP_REQUIRED', 'Enroll both your face and palm templates before starting a payment');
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
  v_profile public.profiles%ROWTYPE;
  v_existing public.transactions%ROWTYPE;
  v_payee public.profiles%ROWTYPE;
  v_req public.merchant_collection_requests%ROWTYPE;
  v_vface public.payment_biometric_verifications%ROWTYPE;
  v_vpalm public.payment_biometric_verifications%ROWTYPE;
  v_vgesture public.payment_biometric_verifications%ROWTYPE;
  v_consumed INTEGER := 0;
  v_result JSONB;
  v_tx_id UUID;
BEGIN
  IF v_uid IS NULL THEN
    RETURN public._rpc_error('AUTH_REQUIRED', 'Authentication required');
  END IF;

  SELECT p.* INTO v_profile FROM public.profiles p WHERE p.id = v_uid;
  IF v_profile.role IS DISTINCT FROM 'customer' THEN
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

  -- Mandatory biometric authorization: all three intent-bound proofs must be
  -- present, unexpired, unconsumed and completed in order face -> palm -> gesture.
  IF v_profile.biometric_consent_at IS NULL OR v_profile.biometric_consent_revoked_at IS NOT NULL THEN
    PERFORM public._audit(v_uid, 'payment_intent.confirm_denied', 'payment_intent', v_intent.id, 'denied',
      'biometric_consent_missing', v_intent.reference, '{}'::JSONB);
    RETURN public._rpc_error('CONSENT_REQUIRED', 'Biometric consent is required to confirm this payment');
  END IF;

  SELECT v.* INTO v_vface
    FROM public.payment_biometric_verifications v
    WHERE v.intent_id = v_intent.id AND v.user_id = v_uid AND v.step = 'face'
    FOR UPDATE;
  SELECT v.* INTO v_vpalm
    FROM public.payment_biometric_verifications v
    WHERE v.intent_id = v_intent.id AND v.user_id = v_uid AND v.step = 'palm'
    FOR UPDATE;
  SELECT v.* INTO v_vgesture
    FROM public.payment_biometric_verifications v
    WHERE v.intent_id = v_intent.id AND v.user_id = v_uid AND v.step = 'gesture'
    FOR UPDATE;

  IF v_vface.id IS NULL OR v_vpalm.id IS NULL OR v_vgesture.id IS NULL THEN
    PERFORM public._audit(v_uid, 'payment_intent.confirm_denied', 'payment_intent', v_intent.id, 'denied',
      'biometric_required', v_intent.reference, '{}'::JSONB);
    RETURN public._rpc_error('BIOMETRIC_REQUIRED', 'Complete face, palm, and gesture verification before confirming this payment');
  END IF;

  IF v_vface.verified IS DISTINCT FROM true
     OR v_vpalm.verified IS DISTINCT FROM true
     OR v_vgesture.verified IS DISTINCT FROM true
     OR v_vface.consumed_at IS NOT NULL
     OR v_vpalm.consumed_at IS NOT NULL
     OR v_vgesture.consumed_at IS NOT NULL
  THEN
    PERFORM public._audit(v_uid, 'payment_intent.confirm_denied', 'payment_intent', v_intent.id, 'denied',
      'biometric_replay', v_intent.reference, '{}'::JSONB);
    RETURN public._rpc_error('BIOMETRIC_REPLAY', 'Biometric verification for this payment is no longer valid');
  END IF;

  IF v_vface.created_at > v_vpalm.created_at OR v_vpalm.created_at > v_vgesture.created_at THEN
    PERFORM public._audit(v_uid, 'payment_intent.confirm_denied', 'payment_intent', v_intent.id, 'denied',
      'biometric_sequence', v_intent.reference, '{}'::JSONB);
    RETURN public._rpc_error('BIOMETRIC_SEQUENCE', 'Biometric verification was not completed in the required order');
  END IF;

  IF v_vface.expires_at <= now() THEN
    RETURN jsonb_build_object(
      'status', 'error',
      'code', 'BIOMETRIC_EXPIRED',
      'message', 'Face verification expired. Repeat face, palm, and gesture verification.',
      'retryable', false,
      'step', 'face',
      'intent_id', v_intent.id,
      'intent_status', v_intent.status,
      'reference', v_intent.reference
    );
  END IF;
  IF v_vpalm.expires_at <= now() THEN
    RETURN jsonb_build_object(
      'status', 'error',
      'code', 'BIOMETRIC_EXPIRED',
      'message', 'Palm verification expired. Repeat palm and gesture verification.',
      'retryable', false,
      'step', 'palm',
      'intent_id', v_intent.id,
      'intent_status', v_intent.status,
      'reference', v_intent.reference
    );
  END IF;
  IF v_vgesture.expires_at <= now() THEN
    RETURN jsonb_build_object(
      'status', 'error',
      'code', 'BIOMETRIC_EXPIRED',
      'message', 'Gesture verification expired. Repeat gesture verification.',
      'retryable', false,
      'step', 'gesture',
      'intent_id', v_intent.id,
      'intent_status', v_intent.status,
      'reference', v_intent.reference
    );
  END IF;

  UPDATE public.payment_biometric_verifications
    SET consumed_at = now()
    WHERE intent_id = v_intent.id
      AND user_id = v_uid
      AND step IN ('face', 'palm', 'gesture')
      AND consumed_at IS NULL;
  GET DIAGNOSTICS v_consumed = ROW_COUNT;
  IF v_consumed <> 3 THEN
    RETURN public._rpc_error('BIOMETRIC_REPLAY', 'Biometric verification for this payment was already used');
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

-- ----------------------------------------------------------------------------
-- 7. PRIVILEGES
-- ----------------------------------------------------------------------------
REVOKE ALL ON TABLE public.palm_enrollments, public.payment_biometric_verifications
  FROM PUBLIC, anon, authenticated;

-- Palm enrollment metadata only; protected_descriptor is never granted to API
-- roles and verification records are not directly readable by clients.
GRANT SELECT (id, user_id, model_version, sample_count, is_current, created_at, updated_at)
  ON TABLE public.palm_enrollments TO authenticated;

-- Internal biometric helpers: not executable by API roles.
REVOKE ALL ON FUNCTION public._is_finite_array(DOUBLE PRECISION[]) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._validate_face_embedding(DOUBLE PRECISION[]) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._validate_hand_landmarks(DOUBLE PRECISION[]) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._hand_dist(DOUBLE PRECISION[], INTEGER, INTEGER) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._hand_finger_extended(DOUBLE PRECISION[], INTEGER, INTEGER, INTEGER) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._hand_thumb_extended(DOUBLE PRECISION[]) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._is_open_palm(DOUBLE PRECISION[]) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._classify_confirmation_gesture(DOUBLE PRECISION[]) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._palm_descriptor(DOUBLE PRECISION[]) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._cosine_similarity(DOUBLE PRECISION[], DOUBLE PRECISION[]) FROM PUBLIC, anon, authenticated;

-- Mandatory biometric RPCs: authenticated customers only.
REVOKE ALL ON FUNCTION public.enroll_palm(DOUBLE PRECISION[], INTEGER, INTEGER) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.enroll_palm(DOUBLE PRECISION[], INTEGER, INTEGER) TO authenticated;

REVOKE ALL ON FUNCTION public.delete_my_palm() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delete_my_palm() TO authenticated;

REVOKE ALL ON FUNCTION public.verify_payment_face(UUID, DOUBLE PRECISION[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.verify_payment_face(UUID, DOUBLE PRECISION[]) TO authenticated;

REVOKE ALL ON FUNCTION public.verify_payment_palm(UUID, DOUBLE PRECISION[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.verify_payment_palm(UUID, DOUBLE PRECISION[]) TO authenticated;

REVOKE ALL ON FUNCTION public.verify_payment_gesture(UUID, DOUBLE PRECISION[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.verify_payment_gesture(UUID, DOUBLE PRECISION[]) TO authenticated;

-- Direct legacy transfer RPC is revoked from every API role. Payments must go
-- through confirm_payment_intent after face -> palm -> gesture verification.
DO $$
BEGIN
  IF to_regprocedure('public.transfer_fpc(text,bigint,uuid,double precision,boolean,uuid)') IS NOT NULL THEN
    EXECUTE 'REVOKE ALL ON FUNCTION public.transfer_fpc(text,bigint,uuid,double precision,boolean,uuid) FROM PUBLIC, anon, authenticated';
  END IF;
END;
$$;

-- Cross-user face lookup is disabled now that every customer's face template
-- is mandatory for payment authorization. Templates are used only by the
-- intent-bound verification RPC for their own owner.
DO $$
BEGIN
  IF to_regprocedure('public.match_face_embedding(double precision[],double precision,integer)') IS NOT NULL THEN
    EXECUTE 'REVOKE ALL ON FUNCTION public.match_face_embedding(double precision[],double precision,integer) FROM PUBLIC, anon, authenticated';
  END IF;
END;
$$;

-- ----------------------------------------------------------------------------
-- 8. FORWARD VALIDATION / SMOKE CHECKS
-- ----------------------------------------------------------------------------
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = 'palm_enrolled'
  ) THEN
    RAISE EXCEPTION 'profiles.palm_enrolled missing';
  END IF;
  IF to_regclass('public.palm_enrollments') IS NULL THEN
    RAISE EXCEPTION 'palm_enrollments table missing';
  END IF;
  IF to_regclass('public.payment_biometric_verifications') IS NULL THEN
    RAISE EXCEPTION 'payment_biometric_verifications table missing';
  END IF;
  IF to_regprocedure('public.enroll_palm(double precision[],integer,integer)') IS NULL THEN
    RAISE EXCEPTION 'enroll_palm missing';
  END IF;
  IF to_regprocedure('public.verify_payment_face(uuid,double precision[])') IS NULL THEN
    RAISE EXCEPTION 'verify_payment_face missing';
  END IF;
  IF to_regprocedure('public.verify_payment_palm(uuid,double precision[])') IS NULL THEN
    RAISE EXCEPTION 'verify_payment_palm missing';
  END IF;
  IF to_regprocedure('public.verify_payment_gesture(uuid,double precision[])') IS NULL THEN
    RAISE EXCEPTION 'verify_payment_gesture missing';
  END IF;
  IF to_regprocedure('public.transfer_fpc(text,bigint,uuid,double precision,boolean,uuid)') IS NOT NULL AND (
    has_function_privilege('anon', to_regprocedure('public.transfer_fpc(text,bigint,uuid,double precision,boolean,uuid)'), 'EXECUTE')
    OR has_function_privilege('authenticated', to_regprocedure('public.transfer_fpc(text,bigint,uuid,double precision,boolean,uuid)'), 'EXECUTE')
  ) THEN
    RAISE EXCEPTION 'Direct transfer_fpc execution is still granted to an API role';
  END IF;
  IF has_function_privilege('authenticated', to_regprocedure('public._palm_descriptor(double precision[])'), 'EXECUTE') THEN
    RAISE EXCEPTION 'Internal biometric helper is executable by authenticated';
  END IF;
  IF to_regprocedure('public.match_face_embedding(double precision[],double precision,integer)') IS NOT NULL
     AND has_function_privilege('authenticated', to_regprocedure('public.match_face_embedding(double precision[],double precision,integer)'), 'EXECUTE') THEN
    RAISE EXCEPTION 'Cross-user face lookup is still executable by authenticated';
  END IF;
  IF EXISTS (
    SELECT 1 FROM information_schema.column_privileges
    WHERE table_schema = 'public'
      AND table_name = 'palm_enrollments'
      AND column_name = 'protected_descriptor'
      AND grantee IN ('anon', 'authenticated', 'PUBLIC')
      AND privilege_type = 'SELECT'
  ) THEN
    RAISE EXCEPTION 'palm template column is directly selectable by an API role';
  END IF;
END $$;

COMMENT ON TABLE public.palm_enrollments IS
  'Protected palm landmark descriptor templates (one current per customer; simulated FPC demo).';
COMMENT ON TABLE public.payment_biometric_verifications IS
  'Intent-bound one-time face/palm/gesture verification records consumed by confirm_payment_intent.';
COMMENT ON FUNCTION public.enroll_palm(DOUBLE PRECISION[], INTEGER, INTEGER) IS
  'Stores a rotation/scale-normalised 42-value palm descriptor derived server-side from 21 hand landmarks.';
COMMENT ON FUNCTION public.verify_payment_face(UUID, DOUBLE PRECISION[]) IS
  'Verifies the payer face embedding against their enrolled template for one payment intent (step 1 of 3).';
COMMENT ON FUNCTION public.verify_payment_palm(UUID, DOUBLE PRECISION[]) IS
  'Verifies the payer open-palm landmarks against their enrolled palm descriptor for one payment intent (step 2 of 3).';
COMMENT ON FUNCTION public.verify_payment_gesture(UUID, DOUBLE PRECISION[]) IS
  'Classifies a deliberate thumbs-up/open-palm gesture server-side for one payment intent (step 3 of 3).';

-- Rollback note (manual, only if required): drop the new RPCs/helpers/tables,
-- remove palm_enrolled/palm_model_version from profiles, restore the previous
-- protect_profile_fields trigger, and re-grant transfer_fpc only if you accept
-- removing mandatory biometric payment authorization. Do not drop data tables
-- without a verified backup.
