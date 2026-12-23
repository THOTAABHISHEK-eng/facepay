-- ============================================================================
-- FacePay SQL security + payment tests (run on isolated local PG harness only)
-- Run after: 00_harness_bootstrap.sql, reset_and_init.sql, the 20261220 migration
-- and the 20261221 mandatory-biometric migration.
-- ============================================================================
\set ON_ERROR_STOP on

CREATE TABLE IF NOT EXISTS public._test_state (key TEXT PRIMARY KEY, value TEXT);
DROP TABLE IF EXISTS public._test_state;
CREATE TABLE public._test_state (key TEXT PRIMARY KEY, value TEXT);

CREATE OR REPLACE FUNCTION public._test_assert(p_condition BOOLEAN, p_label TEXT)
RETURNS VOID AS $$
BEGIN
  IF p_condition IS DISTINCT FROM TRUE THEN
    RAISE EXCEPTION 'ASSERTION FAILED: %', p_label;
  END IF;
  RAISE NOTICE 'PASS: %', p_label;
END;
$$ LANGUAGE plpgsql;

GRANT SELECT, INSERT, UPDATE, DELETE ON public._test_state TO authenticated;
GRANT EXECUTE ON FUNCTION public._test_assert(BOOLEAN, TEXT) TO authenticated;

-- Test identities:
--   A = customer Alice (starts 1000 FPC)
--   B = customer Bob   (adjusted to 500 FPC)
--   M = merchant Test Cafe (adjusted to 0 FPC)
--   ADM = admin (role promoted directly by operator/superuser)
--   ATK = attacker signup that tries role=admin in metadata
--   C = customer Carol (fresh 1000 FPC; biometric privacy/negative tests)
INSERT INTO auth.users (id, email, raw_user_meta_data, raw_app_meta_data, aud, role) VALUES
  ('11111111-1111-4111-8111-111111111111', 'alice@test.local',
   '{"full_name":"Alice Test","role":"customer","payment_finish_gesture":"thumbs_up"}'::jsonb,
   '{"provider":"email","providers":["email"]}'::jsonb, 'authenticated', 'authenticated'),
  ('22222222-2222-4222-8222-222222222222', 'bob@test.local',
   '{"full_name":"Bob Test","role":"customer"}'::jsonb,
   '{"provider":"email","providers":["email"]}'::jsonb, 'authenticated', 'authenticated'),
  ('33333333-3333-4333-8333-333333333333', 'merchant@test.local',
   '{"full_name":"Merchant Owner","role":"merchant","business_name":"Test Cafe","business_category":"Cafe"}'::jsonb,
   '{"provider":"email","providers":["email"]}'::jsonb, 'authenticated', 'authenticated'),
  ('44444444-4444-4444-8444-444444444444', 'admin@test.local',
   '{"full_name":"Admin User","role":"customer"}'::jsonb,
   '{"provider":"email","providers":["email"]}'::jsonb, 'authenticated', 'authenticated'),
  ('55555555-5555-4555-8555-555555555555', 'mallory@test.local',
   '{"full_name":"Mallory Test","role":"admin","business_name":"Fake Biz","business_category":"Fake","phone":"123"}'::jsonb,
   '{"provider":"email","providers":["email"]}'::jsonb, 'authenticated', 'authenticated'),
  ('77777777-7777-4777-8777-777777777777', 'carol@test.local',
   '{"full_name":"Carol Test","role":"customer"}'::jsonb,
   '{"provider":"email","providers":["email"]}'::jsonb, 'authenticated', 'authenticated');

-- Operator-only setup: adjust demo balances and provision admin.
UPDATE public.wallets SET total_earned = 500 WHERE user_id = '22222222-2222-4222-8222-222222222222';
UPDATE public.wallets SET total_earned = 0 WHERE user_id = '33333333-3333-4333-8333-333333333333';
UPDATE public.profiles SET role = 'admin' WHERE id = '44444444-4444-4444-8444-444444444444';

-- ----------------------------------------------------------------------------
-- T1. Signup trigger hardening
-- ----------------------------------------------------------------------------
DO $$
DECLARE
  v_role TEXT;
  v_biz TEXT;
  v_mid TEXT;
  v_fpid TEXT;
  v_bal INTEGER;
BEGIN
  SELECT p.role, p.business_name, p.merchant_id, p.facepay_id INTO v_role, v_biz, v_mid, v_fpid
    FROM public.profiles p WHERE p.id = '55555555-5555-4555-8555-555555555555';
  SELECT w.balance INTO v_bal FROM public.wallets w WHERE w.user_id = '55555555-5555-4555-8555-555555555555';

  PERFORM public._test_assert(v_role = 'customer', 'T1.1 signup metadata role=admin is ignored');
  PERFORM public._test_assert(v_biz IS NULL AND v_mid IS NULL, 'T1.2 customer signup ignores business fields');
  PERFORM public._test_assert(v_fpid ~ '^FP-[A-Z0-9]{8}$', 'T1.3 facepay_id generated');
  PERFORM public._test_assert(v_bal = 1000, 'T1.4 new wallet starts with 1000 simulated FPC');

  SELECT p.role, p.merchant_id, p.facepay_id INTO v_role, v_mid, v_fpid
    FROM public.profiles p WHERE p.id = '33333333-3333-4333-8333-333333333333';
  PERFORM public._test_assert(v_role = 'merchant' AND v_mid ~ '^MER-[A-Z0-9]{8}$', 'T1.5 merchant gets merchant_id');
  PERFORM public._test_assert((SELECT wallet_bal FROM (SELECT w.balance AS wallet_bal FROM public.wallets w WHERE w.user_id = '33333333-3333-4333-8333-333333333333') s) = 0, 'T1.6 merchant test balance adjusted');
END $$;

-- ----------------------------------------------------------------------------
-- T2. Profile field protection (as attacker customer)
-- ----------------------------------------------------------------------------
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '55555555-5555-4555-8555-555555555555', false);

DO $$
DECLARE
  v_text TEXT;
  v_gesture TEXT;
  v_rows INTEGER;
BEGIN
  BEGIN
    UPDATE public.profiles SET role = 'admin' WHERE id = auth.uid();
    RAISE EXCEPTION 'role update unexpectedly succeeded';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  PERFORM public._test_assert((SELECT role FROM public.profiles WHERE id = auth.uid()) = 'customer', 'T2.1 customer cannot self-promote to admin');

  BEGIN
    UPDATE public.profiles SET face_enrolled = true WHERE id = auth.uid();
    RAISE EXCEPTION 'face_enrolled update unexpectedly succeeded';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  PERFORM public._test_assert(NOT (SELECT face_enrolled FROM public.profiles WHERE id = auth.uid()), 'T2.2 customer cannot set face_enrolled directly');

  BEGIN
    UPDATE public.profiles SET facepay_id = 'FP-HACKED01' WHERE id = auth.uid();
    RAISE EXCEPTION 'facepay_id update unexpectedly succeeded';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  PERFORM public._test_assert((SELECT facepay_id FROM public.profiles WHERE id = auth.uid()) <> 'FP-HACKED01', 'T2.3 customer cannot change facepay_id');

  BEGIN
    UPDATE public.profiles SET merchant_id = 'MER-HACKED01' WHERE id = auth.uid();
    RAISE EXCEPTION 'merchant_id update unexpectedly succeeded';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  PERFORM public._test_assert((SELECT merchant_id FROM public.profiles WHERE id = auth.uid()) IS NULL, 'T2.4 customer cannot set merchant_id');

  BEGIN
    UPDATE public.profiles SET biometric_consent_at = now() WHERE id = auth.uid();
    RAISE EXCEPTION 'consent update unexpectedly succeeded';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  PERFORM public._test_assert((SELECT biometric_consent_at FROM public.profiles WHERE id = auth.uid()) IS NULL, 'T2.5 customer cannot forge biometric consent directly');

  -- Allowlisted self-service update works.
  UPDATE public.profiles SET full_name = 'Mallory Updated', phone = '999', payment_finish_gesture = 'closed_fist' WHERE id = auth.uid();
  SELECT full_name, payment_finish_gesture INTO v_text, v_gesture FROM public.profiles WHERE id = auth.uid();
  PERFORM public._test_assert((SELECT full_name FROM public.profiles WHERE id = auth.uid()) = 'Mallory Updated' AND (SELECT payment_finish_gesture FROM public.profiles WHERE id = auth.uid()) = 'closed_fist', 'T2.6 allowlisted self-service update works');

  -- Cannot update another user's profile (RLS hides the row).
  UPDATE public.profiles SET full_name = 'Hacked Alice' WHERE id = '11111111-1111-4111-8111-111111111111';
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  PERFORM public._test_assert(v_rows = 0, 'T2.7 cannot update another user profile');
  PERFORM public._test_assert((SELECT count(*) FROM public.profiles) = 1, 'T2.8 profiles RLS shows only own row');
  PERFORM public._test_assert((SELECT count(*) FROM public.wallets) = 1, 'T2.9 wallets RLS shows only own row');

  BEGIN
    INSERT INTO public.profiles (id, full_name, email, role) VALUES (gen_random_uuid(), 'X', 'x@test.local', 'admin');
    RAISE EXCEPTION 'direct profile insert unexpectedly succeeded';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  PERFORM public._test_assert(true, 'T2.10 direct profile insert denied');

  -- Wallet and ledger writes denied.
  BEGIN
    UPDATE public.wallets SET total_earned = 999999 WHERE user_id = auth.uid();
    RAISE EXCEPTION 'wallet update unexpectedly succeeded';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  PERFORM public._test_assert(true, 'T2.11 direct wallet balance update denied');

  BEGIN
    INSERT INTO public.transactions (from_user_id, to_user_id, amount, status, idempotency_key)
    VALUES (auth.uid(), '11111111-1111-4111-8111-111111111111', 1, 'success', gen_random_uuid());
    RAISE EXCEPTION 'direct transaction insert unexpectedly succeeded';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  PERFORM public._test_assert(true, 'T2.12 direct transaction insert denied');

  BEGIN
    INSERT INTO public.ledger_entries (transaction_id, wallet_id, user_id, entry_type, amount)
    SELECT gen_random_uuid(), w.id, auth.uid(), 'credit', 1 FROM public.wallets w WHERE w.user_id = auth.uid() LIMIT 1;
    RAISE EXCEPTION 'direct ledger insert unexpectedly succeeded';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  PERFORM public._test_assert(true, 'T2.13 direct ledger insert denied');

  BEGIN
    INSERT INTO public.payment_intents (payer_user_id, payee_user_id, amount, status, challenge, expires_at)
    VALUES (auth.uid(), '11111111-1111-4111-8111-111111111111', 10, 'completed', 'x', now() + interval '5 minutes');
    RAISE EXCEPTION 'direct intent insert unexpectedly succeeded';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  PERFORM public._test_assert(true, 'T2.14 direct payment intent insert denied');

  BEGIN
    INSERT INTO public.audit_events (event_type, object_type) VALUES ('fake', 'fake');
    RAISE EXCEPTION 'direct audit insert unexpectedly succeeded';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  PERFORM public._test_assert(true, 'T2.15 direct audit insert denied');

  PERFORM public._test_assert((SELECT count(*) FROM public.audit_events) = 0, 'T2.16 non-admin cannot read audit events');
  PERFORM public._test_assert((SELECT count(*) FROM public.face_enrollments) = 0, 'T2.17 face_enrollments filtered by RLS');

  BEGIN
    PERFORM protected_embedding FROM public.face_enrollments LIMIT 1;
    RAISE EXCEPTION 'embedding column select unexpectedly succeeded';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  PERFORM public._test_assert(true, 'T2.18 protected_embedding column is not selectable by clients');
END $$;

RESET ROLE;

-- ----------------------------------------------------------------------------
-- T3. Anonymous access and internal function privileges
-- ----------------------------------------------------------------------------
SET ROLE anon;
SELECT set_config('request.jwt.claim.sub', '', false);
DO $$
BEGIN
  BEGIN
    PERFORM * FROM public.profiles LIMIT 1;
    RAISE EXCEPTION 'anon profiles select unexpectedly succeeded';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  PERFORM public._test_assert(true, 'T3.1 anon cannot read profiles');

  BEGIN
    PERFORM * FROM public.wallets LIMIT 1;
    RAISE EXCEPTION 'anon wallets select unexpectedly succeeded';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  PERFORM public._test_assert(true, 'T3.2 anon cannot read wallets');

  BEGIN
    PERFORM public.transfer_fpc('FP-DOESNOTEX', 1, 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1');
    RAISE EXCEPTION 'anon transfer unexpectedly succeeded';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  PERFORM public._test_assert(true, 'T3.3 anon cannot execute transfer_fpc');

  BEGIN
    PERFORM public.lookup_recipient('FP-XXXXXXXX');
    RAISE EXCEPTION 'anon lookup unexpectedly succeeded';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  PERFORM public._test_assert(true, 'T3.4 anon cannot execute lookup_recipient');
END $$;
RESET ROLE;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '55555555-5555-4555-8555-555555555555', false);
DO $$
BEGIN
  BEGIN
    PERFORM public._execute_fpc_transfer(auth.uid(), '11111111-1111-4111-8111-111111111111', 1, gen_random_uuid());
    RAISE EXCEPTION 'internal transfer core unexpectedly executable';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  PERFORM public._test_assert(true, 'T3.5 internal transfer core not executable by clients');

  BEGIN
    PERFORM public._audit(auth.uid(), 'forged', 'x', NULL);
    RAISE EXCEPTION 'internal audit unexpectedly executable';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  PERFORM public._test_assert(true, 'T3.6 internal audit writer not executable by clients');

  BEGIN
    PERFORM public.generate_facepay_id();
    RAISE EXCEPTION 'id generator unexpectedly executable';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  PERFORM public._test_assert(true, 'T3.7 id generator not executable by clients');
END $$;
RESET ROLE;

-- ----------------------------------------------------------------------------
-- Test-only helpers (local harness only; never part of the migration).
-- They let assertions read other users' balances / store RPC results across
-- role switches without weakening the application schema.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public._test_facepay_id(p_uid UUID) RETURNS TEXT
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT facepay_id FROM public.profiles WHERE id = p_uid;
$$;

CREATE OR REPLACE FUNCTION public._test_balance(p_uid UUID) RETURNS INTEGER
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT balance FROM public.wallets WHERE user_id = p_uid;
$$;

CREATE OR REPLACE FUNCTION public._test_put(p_key TEXT, p_value JSONB) RETURNS JSONB
LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  INSERT INTO public._test_state(key, value) VALUES (p_key, p_value::TEXT)
  ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value
  RETURNING value::JSONB;
$$;

CREATE OR REPLACE FUNCTION public._test_get(p_key TEXT) RETURNS JSONB
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT value::JSONB FROM public._test_state WHERE key = p_key;
$$;

GRANT EXECUTE ON FUNCTION
  public._test_facepay_id(UUID),
  public._test_balance(UUID),
  public._test_put(TEXT, JSONB),
  public._test_get(TEXT)
TO authenticated;

-- Deterministic biometric fixtures (test-only; never part of the migration).
-- Face vectors: seed 1 = all ones, any other seed = orthogonal alternating signs.
CREATE OR REPLACE FUNCTION public._test_face_vector(p_seed INTEGER DEFAULT 1)
RETURNS DOUBLE PRECISION[] LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT ARRAY(
    SELECT CASE
      WHEN p_seed = 1 THEN 1.0::DOUBLE PRECISION
      WHEN g <= 64 THEN 1.0::DOUBLE PRECISION
      ELSE -1.0::DOUBLE PRECISION
    END
    FROM generate_series(1, 128) AS g
  );
$$;

-- 21 MediaPipe-style hand landmarks (x,y interleaved) with a clearly open palm.
CREATE OR REPLACE FUNCTION public._test_open_palm()
RETURNS DOUBLE PRECISION[] LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT ARRAY[
    0.50,0.90, 0.38,0.82, 0.30,0.72, 0.24,0.62, 0.18,0.52,
    0.42,0.62, 0.41,0.48, 0.40,0.38, 0.40,0.28,
    0.50,0.60, 0.50,0.45, 0.50,0.34, 0.50,0.23,
    0.58,0.62, 0.59,0.48, 0.60,0.38, 0.60,0.29,
    0.66,0.66, 0.68,0.54, 0.70,0.46, 0.71,0.38
  ]::DOUBLE PRECISION[];
$$;

-- Mirror image of the open palm: still an open palm, different descriptor.
CREATE OR REPLACE FUNCTION public._test_open_palm_mirror()
RETURNS DOUBLE PRECISION[] LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT ARRAY[
    0.50,0.90, 0.62,0.82, 0.70,0.72, 0.76,0.62, 0.82,0.52,
    0.58,0.62, 0.59,0.48, 0.60,0.38, 0.60,0.28,
    0.50,0.60, 0.50,0.45, 0.50,0.34, 0.50,0.23,
    0.42,0.62, 0.41,0.48, 0.40,0.38, 0.40,0.29,
    0.34,0.66, 0.32,0.54, 0.30,0.46, 0.29,0.38
  ]::DOUBLE PRECISION[];
$$;

-- Thumbs-up confirmation gesture (all four fingers curled, thumb extended upward).
CREATE OR REPLACE FUNCTION public._test_thumbs_up()
RETURNS DOUBLE PRECISION[] LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT ARRAY[
    0.50,0.85, 0.48,0.76, 0.46,0.68, 0.45,0.58, 0.44,0.45,
    0.55,0.68, 0.56,0.74, 0.57,0.78, 0.58,0.81,
    0.50,0.68, 0.50,0.75, 0.50,0.79, 0.50,0.82,
    0.45,0.68, 0.44,0.75, 0.43,0.79, 0.42,0.82,
    0.40,0.70, 0.38,0.76, 0.37,0.80, 0.36,0.83
  ]::DOUBLE PRECISION[];
$$;

-- Closed fist: valid landmarks, but neither an open palm nor thumbs-up.
CREATE OR REPLACE FUNCTION public._test_fist()
RETURNS DOUBLE PRECISION[] LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT ARRAY[
    0.50,0.90, 0.47,0.83, 0.44,0.78, 0.45,0.80, 0.47,0.83,
    0.42,0.65, 0.41,0.73, 0.40,0.78, 0.40,0.82,
    0.50,0.65, 0.50,0.73, 0.50,0.78, 0.50,0.82,
    0.58,0.65, 0.59,0.73, 0.60,0.78, 0.60,0.82,
    0.65,0.68, 0.67,0.75, 0.69,0.79, 0.70,0.82
  ]::DOUBLE PRECISION[];
$$;

GRANT EXECUTE ON FUNCTION
  public._test_face_vector(INTEGER),
  public._test_open_palm(),
  public._test_open_palm_mirror(),
  public._test_thumbs_up(),
  public._test_fist()
TO authenticated;

-- Enroll Alice's mandatory biometric templates before T4 (real RPCs only).
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', false);
DO $$
DECLARE
  v_r JSONB;
BEGIN
  v_r := public.give_biometric_consent('v1');
  PERFORM public._test_assert(v_r ->> 'status' = 'success', 'SETUP.A1 Alice consent recorded');
  v_r := public.enroll_face(public._test_face_vector(1), 1, 3);
  PERFORM public._test_assert(v_r ->> 'status' = 'success', 'SETUP.A2 Alice face enrolled');
  v_r := public.enroll_palm(public._test_open_palm(), 1, 1);
  PERFORM public._test_assert(v_r ->> 'status' = 'success', 'SETUP.A3 Alice palm enrolled');
  PERFORM public._test_assert((SELECT face_enrolled AND palm_enrolled FROM public.profiles WHERE id = auth.uid()), 'SETUP.A4 Alice profile flags set via RPCs');
END $$;
RESET ROLE;

-- ----------------------------------------------------------------------------
-- T4. Mandatory-biometric payment acceptance + validation (customer A -> B)
--     A starts at 1000 FPC, B starts at 500 FPC. Payment 200 FPC via intent
--     after face -> palm -> gesture verification. Direct transfer_fpc is
--     revoked from API roles.
-- ----------------------------------------------------------------------------
\echo '=== T4: verified payment acceptance & validation ==='
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', false);

DO $$
DECLARE
  v_b TEXT := public._test_facepay_id('22222222-2222-4222-8222-222222222222');
  v_adm TEXT := public._test_facepay_id('44444444-4444-4444-8444-444444444444');
  v_r JSONB;
  v_intent JSONB;
  v_intent_id UUID;
  v_challenge TEXT;
  v_tx UUID;
  v_key UUID := 'aaaaaaaa-0000-4000-8000-000000000010';
  v_rows INTEGER;
  v_cnt INTEGER;
BEGIN
  PERFORM public._test_assert(public._test_balance(auth.uid()) = 1000, 'T4.0 Alice starts with 1000 simulated FPC');
  PERFORM public._test_assert(public._test_balance('22222222-2222-4222-8222-222222222222') = 500, 'T4.0b Bob starts with 500 simulated FPC');

  -- Direct legacy transfer RPC is revoked for authenticated customers.
  BEGIN
    PERFORM public.transfer_fpc(v_b, 10, 'aaaaaaaa-0000-4000-8000-000000000001');
    RAISE EXCEPTION 'direct transfer unexpectedly succeeded';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  PERFORM public._test_assert(true, 'T4.1 direct transfer_fpc is denied for authenticated customers');

  BEGIN
    PERFORM public.transfer_fpc(
      v_b, 10, 'aaaaaaaa-0000-4000-8000-000000000002',
      face_match_confidence => 1.0, gesture_verified => true
    );
    RAISE EXCEPTION 'direct transfer with biometric flags unexpectedly succeeded';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  PERFORM public._test_assert(true, 'T4.2 direct transfer_fpc with client biometric flags is denied');

  -- Input validation at intent creation (must not move funds).
  v_r := public.create_payment_intent(v_b, 0, NULL, NULL);
  PERFORM public._test_assert(v_r ->> 'code' = 'INVALID_AMOUNT', 'T4.3 zero amount rejected');

  v_r := public.create_payment_intent(v_b, -5, NULL, NULL);
  PERFORM public._test_assert(v_r ->> 'code' = 'INVALID_AMOUNT', 'T4.4 negative amount rejected');

  v_r := public.create_payment_intent(v_b, 2147483648::BIGINT, NULL, NULL);
  PERFORM public._test_assert(v_r ->> 'code' = 'INVALID_AMOUNT', 'T4.5 out-of-range amount rejected');

  v_r := public.create_payment_intent('FP-NOTREAL1', 10, NULL, NULL);
  PERFORM public._test_assert(v_r ->> 'code' = 'NOT_FOUND', 'T4.6 unknown recipient rejected');

  v_r := public.create_payment_intent(public._test_facepay_id(auth.uid()), 10, NULL, NULL);
  PERFORM public._test_assert(v_r ->> 'code' = 'INVALID_REQUEST', 'T4.7 self payment rejected');

  v_r := public.create_payment_intent(v_adm, 10, NULL, NULL);
  PERFORM public._test_assert(v_r ->> 'code' = 'NOT_FOUND', 'T4.8 admin cannot be a payment recipient');

  v_r := public.create_payment_intent(v_b, 100000000, NULL, NULL);
  PERFORM public._test_assert(v_r ->> 'code' = 'INSUFFICIENT_BALANCE', 'T4.9 overspend rejected');

  v_r := public.create_payment_intent(NULL, 10, NULL, 'not-a-real-token');
  PERFORM public._test_assert(v_r ->> 'code' = 'NOT_FOUND', 'T4.10 unknown request token rejected');

  PERFORM public._test_assert(public._test_balance(auth.uid()) = 1000, 'T4.11 failed attempts did not change Alice balance');
  PERFORM public._test_assert(public._test_balance('22222222-2222-4222-8222-222222222222') = 500, 'T4.12 failed attempts did not change Bob balance');

  -- Create the acceptance intent.
  v_r := public.create_payment_intent(v_b, 200, 'Acceptance transfer', NULL);
  PERFORM public._test_assert(v_r ->> 'status' = 'success' AND v_r ->> 'code' = 'OK', 'T4.13 payment intent created');
  v_intent := v_r -> 'intent';
  v_intent_id := (v_intent ->> 'id')::UUID;
  v_challenge := v_intent ->> 'challenge';
  PERFORM public._test_assert((v_intent ->> 'amount')::INTEGER = 200, 'T4.14 intent amount is 200');
  PERFORM public._test_assert(v_intent ->> 'intent_status' = 'awaiting_confirmation', 'T4.15 intent starts awaiting_confirmation');
  PERFORM public._test_assert((v_intent -> 'recipient' ->> 'display_name') = 'Bob Test', 'T4.16 intent recipient is Bob Test');
  PERFORM public._test_assert(v_intent ->> 'challenge' IS NOT NULL AND length(v_intent ->> 'challenge') >= 32, 'T4.17 server issued a high-entropy challenge');
  PERFORM public._test_put('t4_intent', v_intent);

  -- Confirm input validation / challenge / mandatory biometrics (no funds move).
  v_r := public.confirm_payment_intent(NULL, v_challenge, gen_random_uuid());
  PERFORM public._test_assert(v_r ->> 'code' = 'INVALID_REQUEST', 'T4.18 null intent id rejected');

  v_r := public.confirm_payment_intent(v_intent_id, v_challenge, NULL);
  PERFORM public._test_assert(v_r ->> 'code' = 'INVALID_REQUEST', 'T4.19 missing idempotency key rejected');

  v_r := public.confirm_payment_intent(v_intent_id, 'not-the-challenge', gen_random_uuid());
  PERFORM public._test_assert(v_r ->> 'code' = 'INTENT_STALE', 'T4.20 wrong challenge rejected as INTENT_STALE');

  v_r := public.confirm_payment_intent(v_intent_id, v_challenge, gen_random_uuid());
  PERFORM public._test_assert(v_r ->> 'code' = 'BIOMETRIC_REQUIRED', 'T4.21 confirm without biometrics rejected as BIOMETRIC_REQUIRED');
  PERFORM public._test_assert(public._test_balance(auth.uid()) = 1000, 'T4.22 failed confirms did not debit Alice');

  -- Face step: mismatch fails, valid face passes, replay is rejected.
  v_r := public.verify_payment_face(v_intent_id, public._test_face_vector(2));
  PERFORM public._test_assert(v_r ->> 'code' = 'BIOMETRIC_FAILED', 'T4.23 mismatched face rejected');
  v_r := public.verify_payment_palm(v_intent_id, public._test_open_palm());
  PERFORM public._test_assert(v_r ->> 'code' = 'BIOMETRIC_SEQUENCE', 'T4.24 failed face was not recorded (palm out of sequence)');

  v_r := public.verify_payment_face(v_intent_id, public._test_face_vector(1));
  PERFORM public._test_assert(v_r ->> 'status' = 'success' AND v_r ->> 'step' = 'face' AND v_r ->> 'next_step' = 'palm', 'T4.25 valid face verification recorded');

  v_r := public.verify_payment_face(v_intent_id, public._test_face_vector(1));
  PERFORM public._test_assert(v_r ->> 'code' = 'BIOMETRIC_REPLAY', 'T4.26 repeated face verification rejected as replay');

  -- Palm step: mismatch fails, valid open palm passes, replay is rejected.
  v_r := public.verify_payment_palm(v_intent_id, public._test_open_palm_mirror());
  PERFORM public._test_assert(v_r ->> 'code' = 'BIOMETRIC_FAILED', 'T4.27 mismatched palm rejected');

  v_r := public.verify_payment_palm(v_intent_id, public._test_open_palm());
  PERFORM public._test_assert(v_r ->> 'status' = 'success' AND v_r ->> 'step' = 'palm' AND v_r ->> 'next_step' = 'gesture', 'T4.28 valid palm verification recorded');

  v_r := public.verify_payment_palm(v_intent_id, public._test_open_palm());
  PERFORM public._test_assert(v_r ->> 'code' = 'BIOMETRIC_REPLAY', 'T4.29 repeated palm verification rejected as replay');

  -- Gesture step: invalid gesture fails, deliberate thumbs-up passes, replay rejected.
  v_r := public.verify_payment_gesture(v_intent_id, public._test_fist());
  PERFORM public._test_assert(v_r ->> 'code' = 'BIOMETRIC_FAILED', 'T4.30 invalid confirmation gesture rejected');

  v_r := public.verify_payment_gesture(v_intent_id, public._test_thumbs_up());
  PERFORM public._test_assert(v_r ->> 'status' = 'success' AND v_r ->> 'step' = 'gesture' AND v_r ->> 'gesture' = 'thumbs_up' AND v_r ->> 'next_step' = 'confirm', 'T4.31 thumbs-up gesture verification recorded');

  v_r := public.verify_payment_gesture(v_intent_id, public._test_thumbs_up());
  PERFORM public._test_assert(v_r ->> 'code' = 'BIOMETRIC_REPLAY', 'T4.32 repeated gesture verification rejected as replay');

  -- Confirm with the server-issued challenge after all three proofs.
  v_r := public.confirm_payment_intent(v_intent_id, v_challenge, v_key);
  PERFORM public._test_assert(v_r ->> 'status' = 'success' AND v_r ->> 'code' = 'OK', 'T4.33 verified payment 200 FPC succeeded');
  PERFORM public._test_assert((v_r ->> 'replayed')::BOOLEAN = false, 'T4.34 first confirmation not marked replayed');
  PERFORM public._test_assert((v_r ->> 'amount')::INTEGER = 200, 'T4.35 payment amount is 200');
  PERFORM public._test_assert(v_r ->> 'transaction_status' = 'completed', 'T4.36 transaction terminal status is completed');
  PERFORM public._test_assert(v_r ->> 'intent_status' = 'completed', 'T4.37 intent terminal status is completed');
  PERFORM public._test_assert((v_r ->> 'sender_balance')::INTEGER = 800, 'T4.38 Alice balance after payment = 800');
  PERFORM public._test_assert((v_r ->> 'recipient_balance')::INTEGER = 700, 'T4.39 Bob balance after payment = 700');
  PERFORM public._test_assert(public._test_balance(auth.uid()) = 800, 'T4.40 persisted Alice balance = 800');
  PERFORM public._test_assert(public._test_balance('22222222-2222-4222-8222-222222222222') = 700, 'T4.41 persisted Bob balance = 700');
  v_tx := (v_r ->> 'transaction_id')::UUID;
  PERFORM public._test_put('accept_transfer_tx', to_jsonb(v_tx));

  -- Client-supplied confidence/gesture must never be persisted as proof.
  SELECT count(*) INTO v_cnt FROM public.transactions t
   WHERE t.id = v_tx AND t.face_match_confidence IS NULL AND t.gesture_verified = false;
  PERFORM public._test_assert(v_cnt = 1, 'T4.42 client biometric flags are not stored on the transaction');

  -- Idempotent retry: same key returns stored result, no second debit.
  v_r := public.confirm_payment_intent(v_intent_id, v_challenge, v_key);
  PERFORM public._test_assert(v_r ->> 'status' = 'success' AND (v_r ->> 'replayed')::BOOLEAN = true, 'T4.43 retry returns replayed success');
  PERFORM public._test_assert((v_r ->> 'transaction_id')::UUID = v_tx, 'T4.44 retry returns the original transaction id');
  PERFORM public._test_assert(public._test_balance(auth.uid()) = 800, 'T4.45 retry did not debit Alice again');
  PERFORM public._test_assert(public._test_balance('22222222-2222-4222-8222-222222222222') = 700, 'T4.46 retry did not credit Bob again');
  PERFORM public._test_assert(jsonb_typeof(v_r -> 'sender_facepay_id') = 'string' AND (v_r ->> 'sender_facepay_id') LIKE 'FP-%', 'T4.46a replay returns only sender FacePay ID string');
  PERFORM public._test_assert(jsonb_typeof(v_r -> 'recipient_facepay_id') = 'string' AND (v_r ->> 'recipient_facepay_id') LIKE 'FP-%', 'T4.46b replay returns only recipient FacePay ID string');
  PERFORM public._test_assert(NOT (v_r ? 'email') AND NOT (v_r ? 'phone'), 'T4.46c replay exposes no profile contact fields');

  -- Same completed intent with a NEW key must be rejected (one-time payment).
  v_r := public.confirm_payment_intent(v_intent_id, v_challenge, gen_random_uuid());
  PERFORM public._test_assert(v_r ->> 'code' = 'INTENT_ALREADY_USED', 'T4.47 completed intent cannot be paid twice with a new key');
  PERFORM public._test_assert(public._test_balance(auth.uid()) = 800, 'T4.48 second confirmation did not debit Alice');

  -- RLS on transactions: Alice sees her outgoing payment, not other rows.
  SELECT count(*) INTO v_cnt FROM public.transactions t WHERE t.id = v_tx;
  PERFORM public._test_assert(v_cnt = 1, 'T4.49 payer can read own transaction');
  SELECT count(*) INTO v_rows FROM public.transactions t;
  PERFORM public._test_assert(v_rows = 1, 'T4.50 payer sees only own transactions');
END $$;

-- Unauthenticated caller: direct transfer denied, intent creation requires auth.
SELECT set_config('request.jwt.claim.sub', '', false);
DO $$
DECLARE
  v_r JSONB;
BEGIN
  BEGIN
    PERFORM public.transfer_fpc('FP-ANYTHING', 1, 'aaaaaaaa-0000-4000-8000-000000000030');
    RAISE EXCEPTION 'unauthenticated transfer unexpectedly succeeded';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  PERFORM public._test_assert(true, 'T4.51 unauthenticated direct transfer_fpc is denied');
  v_r := public.create_payment_intent('FP-ANYTHING', 1, NULL, NULL);
  PERFORM public._test_assert(v_r ->> 'code' = 'AUTH_REQUIRED', 'T4.52 unauthenticated intent creation rejected with AUTH_REQUIRED');
  PERFORM public._test_assert(public._test_balance('11111111-1111-4111-8111-111111111111') = 800, 'T4.53 unauthenticated attempt moved no funds');
END $$;

-- Admin and merchant cannot send customer payments or create intents.
SELECT set_config('request.jwt.claim.sub', '33333333-3333-4333-8333-333333333333', false);
DO $$
DECLARE
  v_r JSONB;
BEGIN
  BEGIN
    PERFORM public.transfer_fpc(public._test_facepay_id('11111111-1111-4111-8111-111111111111'), 1, 'aaaaaaaa-0000-4000-8000-000000000031');
    RAISE EXCEPTION 'merchant direct transfer unexpectedly succeeded';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  PERFORM public._test_assert(true, 'T4.54 merchant cannot execute direct transfer_fpc');
  v_r := public.create_payment_intent(public._test_facepay_id('11111111-1111-4111-8111-111111111111'), 1, NULL, NULL);
  PERFORM public._test_assert(v_r ->> 'code' = 'FORBIDDEN_ROLE', 'T4.55 merchant cannot create payment intents');
END $$;

SELECT set_config('request.jwt.claim.sub', '44444444-4444-4444-8444-444444444444', false);
DO $$
DECLARE
  v_r JSONB;
BEGIN
  BEGIN
    PERFORM public.transfer_fpc(public._test_facepay_id('11111111-1111-4111-8111-111111111111'), 1, 'aaaaaaaa-0000-4000-8000-000000000032');
    RAISE EXCEPTION 'admin direct transfer unexpectedly succeeded';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  PERFORM public._test_assert(true, 'T4.56 admin cannot execute direct transfer_fpc');
  v_r := public.create_payment_intent(public._test_facepay_id('11111111-1111-4111-8111-111111111111'), 1, NULL, NULL);
  PERFORM public._test_assert(v_r ->> 'code' = 'FORBIDDEN_ROLE', 'T4.57 admin cannot create payment intents');
END $$;

RESET ROLE;

-- Ledger consistency and one-time biometric consumption for the acceptance payment.
DO $$
DECLARE
  v_tx UUID := (public._test_get('accept_transfer_tx') #>> '{}')::UUID;
  v_intent_id UUID := (public._test_get('t4_intent') ->> 'id')::UUID;
  v_debit INTEGER;
  v_credit INTEGER;
  v_entries INTEGER;
  v_status TEXT;
  v_verifications INTEGER;
  v_consumed INTEGER;
BEGIN
  SELECT t.status INTO v_status FROM public.transactions t WHERE t.id = v_tx;
  PERFORM public._test_assert(v_status = 'completed', 'T4.58 stored transaction status = completed');
  SELECT count(*), sum(CASE WHEN entry_type = 'debit' THEN amount END), sum(CASE WHEN entry_type = 'credit' THEN amount END)
    INTO v_entries, v_debit, v_credit
    FROM public.ledger_entries le WHERE le.transaction_id = v_tx;
  PERFORM public._test_assert(v_entries = 2, 'T4.59 exactly two ledger entries for acceptance payment');
  PERFORM public._test_assert(v_debit = 200 AND v_credit = 200, 'T4.60 debit = credit = 200 FPC');
  PERFORM public._test_assert((SELECT intent_id FROM public.transactions WHERE id = v_tx) = v_intent_id, 'T4.61 transaction is linked to the intent');
  SELECT count(*), count(*) FILTER (WHERE consumed_at IS NOT NULL)
    INTO v_verifications, v_consumed
    FROM public.payment_biometric_verifications
   WHERE intent_id = v_intent_id;
  PERFORM public._test_assert(v_verifications = 3, 'T4.62 exactly three biometric verification records exist');
  PERFORM public._test_assert(v_consumed = 3, 'T4.63 all three biometric proofs were consumed once');
END $$;

-- ----------------------------------------------------------------------------
-- T5. Merchant collection request (300 FPC) paid by customer A via intent
--     after T4: A = 800, B = 700, M = 0. Expected after: A = 500, M = 300.
-- ----------------------------------------------------------------------------
\echo '=== T5: merchant collection acceptance (A -> M 300 FPC) ==='
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '33333333-3333-4333-8333-333333333333', false);
DO $$
DECLARE
  v_r JSONB;
  v_req JSONB;
  v_token TEXT;
BEGIN
  v_r := public.create_collection_request(0, NULL, 15);
  PERFORM public._test_assert(v_r ->> 'code' = 'INVALID_AMOUNT', 'T5.1 merchant request with zero amount rejected');

  v_r := public.create_collection_request(-10, NULL, 15);
  PERFORM public._test_assert(v_r ->> 'code' = 'INVALID_AMOUNT', 'T5.2 merchant request with negative amount rejected');

  v_r := public.create_collection_request(300, 'Acceptance: cafe order #1', 15);
  PERFORM public._test_assert(v_r ->> 'status' = 'success' AND v_r ->> 'code' = 'OK', 'T5.3 merchant created 300 FPC collection request');
  v_req := v_r -> 'request';
  v_token := v_req ->> 'token';
  PERFORM public._test_assert((v_req ->> 'amount')::INTEGER = 300, 'T5.4 request amount is 300');
  PERFORM public._test_assert(length(v_token) = 64 AND v_token ~ '^[a-f0-9]{64}$', 'T5.5 opaque 256-bit hex token generated');
  PERFORM public._test_assert(v_req ->> 'request_status' = 'awaiting_confirmation', 'T5.6 request starts awaiting_confirmation');
  PERFORM public._test_put('accept_req', v_req);

  -- Merchant calling customer payment creation is forbidden.
  v_r := public.create_payment_intent(NULL, 50, NULL, NULL);
  PERFORM public._test_assert(v_r ->> 'code' = 'FORBIDDEN_ROLE', 'T5.7 merchant cannot create payment intents');

  -- Token lookup by the merchant: visible for status but not payable by them.
  v_r := public.get_collection_request_by_token(v_token);
  PERFORM public._test_assert(v_r ->> 'status' = 'success' AND (v_r -> 'request' ->> 'payable')::BOOLEAN = false, 'T5.8 merchant viewing own request sees payable=false');
  PERFORM public._test_assert((v_r -> 'request' -> 'merchant' ->> 'display_name') = 'Test Cafe', 'T5.9 request exposes merchant business name');

  v_r := public.get_collection_request_by_token('0000000000000000000000000000000000000000000000000000000000000000');
  PERFORM public._test_assert(v_r ->> 'code' = 'NOT_FOUND', 'T5.10 unknown token rejected');
END $$;

-- Customer A pays the request.
SELECT set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', false);
DO $$
DECLARE
  v_req JSONB := public._test_get('accept_req');
  v_token TEXT := v_req ->> 'token';
  v_r JSONB;
  v_intent JSONB;
  v_intent_id UUID;
  v_challenge TEXT;
  v_tx UUID;
  v_key UUID := 'aaaaaaaa-0000-4000-8000-000000000020';
BEGIN
  v_r := public.get_collection_request_by_token(v_token);
  PERFORM public._test_assert(v_r ->> 'status' = 'success' AND (v_r -> 'request' ->> 'payable')::BOOLEAN = true, 'T5.11 customer viewing request sees payable=true');
  PERFORM public._test_assert((v_r -> 'request' ->> 'request_status') = 'awaiting_confirmation', 'T5.12 request status awaiting_confirmation');
  PERFORM public._test_assert((v_r -> 'request' -> 'merchant' ->> 'role') = 'merchant', 'T5.13 merchant role exposed on request');

  -- Client-supplied amount must match the server-side request amount.
  v_r := public.create_payment_intent(NULL, 1, 'Tampered amount', v_token);
  PERFORM public._test_assert(v_r ->> 'code' = 'INVALID_AMOUNT', 'T5.14 tampered amount rejected');

  -- Amount and payee are bound by the token (no recipient/amount supplied).
  v_r := public.create_payment_intent(NULL, NULL, 'Cafe order #1', v_token);
  PERFORM public._test_assert(v_r ->> 'status' = 'success', 'T5.15 payment intent created from request token');
  v_intent := v_r -> 'intent';
  v_intent_id := (v_intent ->> 'id')::UUID;
  v_challenge := v_intent ->> 'challenge';
  PERFORM public._test_assert((v_intent ->> 'amount')::INTEGER = 300, 'T5.16 intent amount bound to 300');
  PERFORM public._test_assert(v_intent ->> 'intent_status' = 'awaiting_confirmation', 'T5.17 intent starts awaiting_confirmation');
  PERFORM public._test_assert((v_intent ->> 'request_id') = (v_req ->> 'id'), 'T5.18 intent bound to merchant request');
  PERFORM public._test_assert((v_intent -> 'recipient' ->> 'display_name') = 'Test Cafe', 'T5.19 intent recipient is merchant business');
  PERFORM public._test_assert((v_intent -> 'recipient' ->> 'role') = 'merchant', 'T5.20 intent recipient role merchant');
  PERFORM public._test_assert((v_intent ->> 'expires_at') IS NOT NULL, 'T5.21 intent has an expiry');
  PERFORM public._test_put('accept_intent', v_intent);

  -- Wrong / missing challenge must not move funds.
  v_r := public.confirm_payment_intent(v_intent_id, 'not-the-challenge', v_key);
  PERFORM public._test_assert(v_r ->> 'code' = 'INTENT_STALE', 'T5.22 wrong challenge rejected as INTENT_STALE');
  PERFORM public._test_assert(public._test_balance(auth.uid()) = 800, 'T5.23 wrong challenge did not debit Alice');

  v_r := public.confirm_payment_intent(v_intent_id, NULL, v_key);
  PERFORM public._test_assert(v_r ->> 'code' = 'INTENT_STALE', 'T5.24 missing challenge rejected');

  -- Complete mandatory face -> palm -> gesture verification for this intent.
  v_r := public.verify_payment_face(v_intent_id, public._test_face_vector(1));
  PERFORM public._test_assert(v_r ->> 'status' = 'success' AND v_r ->> 'step' = 'face', 'T5.24a face verification recorded for merchant payment');
  v_r := public.verify_payment_palm(v_intent_id, public._test_open_palm());
  PERFORM public._test_assert(v_r ->> 'status' = 'success' AND v_r ->> 'step' = 'palm', 'T5.24b palm verification recorded for merchant payment');
  v_r := public.verify_payment_gesture(v_intent_id, public._test_thumbs_up());
  PERFORM public._test_assert(v_r ->> 'status' = 'success' AND v_r ->> 'step' = 'gesture', 'T5.24c gesture verification recorded for merchant payment');

  -- Confirm with the server-issued challenge and a fresh idempotency key.
  v_r := public.confirm_payment_intent(v_intent_id, v_challenge, v_key);
  PERFORM public._test_assert(v_r ->> 'status' = 'success' AND v_r ->> 'code' = 'OK', 'T5.25 merchant collection payment succeeded');
  PERFORM public._test_assert((v_r ->> 'replayed')::BOOLEAN = false, 'T5.26 first confirmation not replayed');
  PERFORM public._test_assert(v_r ->> 'intent_status' = 'completed', 'T5.27 intent terminal status completed');
  PERFORM public._test_assert(v_r ->> 'request_status' = 'completed', 'T5.28 merchant request terminal status completed');
  PERFORM public._test_assert(v_r ->> 'transaction_status' = 'completed', 'T5.29 transaction terminal status completed');
  PERFORM public._test_assert((v_r ->> 'sender_balance')::INTEGER = 500, 'T5.30 Alice balance = 500 after 300 FPC payment');
  PERFORM public._test_assert((v_r ->> 'recipient_balance')::INTEGER = 300, 'T5.31 Merchant balance = 300 after collection');
  PERFORM public._test_assert(public._test_balance(auth.uid()) = 500, 'T5.32 persisted Alice balance = 500');
  PERFORM public._test_assert(public._test_balance('22222222-2222-4222-8222-222222222222') = 700, 'T5.33 Bob unaffected at 700');
  PERFORM public._test_assert(public._test_balance('33333333-3333-4333-8333-333333333333') = 300, 'T5.34 persisted merchant balance = 300');
  v_tx := (v_r ->> 'transaction_id')::UUID;
  PERFORM public._test_put('accept_tx', to_jsonb(v_tx));

  -- Idempotent retry with the SAME key: success, no duplicate debit.
  v_r := public.confirm_payment_intent(v_intent_id, v_challenge, v_key);
  PERFORM public._test_assert(v_r ->> 'status' = 'success' AND (v_r ->> 'replayed')::BOOLEAN = true, 'T5.35 retry with same key returns replayed success');
  PERFORM public._test_assert((v_r ->> 'transaction_id')::UUID = v_tx, 'T5.36 replay returns the original transaction');
  PERFORM public._test_assert((v_r ->> 'sender_balance')::INTEGER = 500, 'T5.37 replay did not debit Alice again');
  PERFORM public._test_assert((v_r ->> 'recipient_balance')::INTEGER = 300, 'T5.38 replay did not credit merchant again');
  PERFORM public._test_assert(jsonb_typeof(v_r -> 'recipient_facepay_id') = 'string' AND (v_r ->> 'recipient_facepay_id') LIKE 'FP-%', 'T5.38a merchant replay recipient id is a string');
  PERFORM public._test_assert(v_r ->> 'recipient_name' = 'Test Cafe', 'T5.38b merchant replay uses business display name');
  PERFORM public._test_assert(public._test_balance(auth.uid()) = 500, 'T5.39 stored Alice balance still 500');
  PERFORM public._test_assert(public._test_balance('33333333-3333-4333-8333-333333333333') = 300, 'T5.40 stored merchant balance still 300');

  -- Same intent with a NEW key must be rejected (one-time challenge).
  v_r := public.confirm_payment_intent(v_intent_id, v_challenge, 'aaaaaaaa-0000-4000-8000-000000000021');
  PERFORM public._test_assert(v_r ->> 'code' = 'INTENT_ALREADY_USED', 'T5.41 completed intent cannot be paid twice with new key');
  PERFORM public._test_assert(public._test_balance(auth.uid()) = 500, 'T5.42 second attempt did not debit Alice');

  -- The request token cannot start a second intent once paid.
  v_r := public.create_payment_intent(NULL, 300, NULL, v_token);
  PERFORM public._test_assert(v_r ->> 'code' = 'REQUEST_CANCELLED', 'T5.43 already-paid request token rejected');
  PERFORM public._test_assert(public._test_balance(auth.uid()) = 500, 'T5.44 rejected token attempt left balance 500');

  -- Payment status read model.
  v_r := public.get_payment_intent(v_intent_id);
  PERFORM public._test_assert(v_r ->> 'code' = 'OK' AND v_r -> 'intent' ->> 'intent_status' = 'completed', 'T5.45 payment status reports completed');
  PERFORM public._test_assert(v_r -> 'intent' ->> 'transaction_status' = 'completed', 'T5.46 payment status includes transaction status');
  PERFORM public._test_assert((v_r -> 'intent' ->> 'transaction_id')::UUID = v_tx, 'T5.47 payment status includes transaction id');
  PERFORM public._test_assert(v_r -> 'intent' ->> 'challenge' IS NULL, 'T5.48 payment status does not disclose the challenge');

  -- Cross-user isolation.
  v_r := public.get_payment_intent(v_intent_id);
  PERFORM public._test_assert((v_r -> 'intent' ->> 'amount')::INTEGER = 300, 'T5.49 owner can read amount');
END $$;

-- Merchant cannot read the customer's intent through get_payment_intent.
SELECT set_config('request.jwt.claim.sub', '33333333-3333-4333-8333-333333333333', false);
DO $$
DECLARE
  v_intent_id UUID := (public._test_get('accept_intent') ->> 'id')::UUID;
  v_r JSONB;
  v_token TEXT := public._test_get('accept_req') ->> 'token';
BEGIN
  v_r := public.get_payment_intent(v_intent_id);
  PERFORM public._test_assert(v_r ->> 'code' = 'NOT_FOUND', 'T5.50 merchant cannot read payer intent directly');

  v_r := public.get_collection_request_by_token(v_token);
  PERFORM public._test_assert(v_r ->> 'status' = 'success' AND v_r -> 'request' ->> 'request_status' = 'completed', 'T5.51 merchant sees request completed');
  PERFORM public._test_assert((v_r -> 'request' ->> 'payable')::BOOLEAN = false, 'T5.52 completed request is not payable');
  PERFORM public._test_assert((v_r -> 'request' ->> 'completed_at') IS NOT NULL, 'T5.53 completed_at populated');
  PERFORM public._test_assert((v_r -> 'request' ->> 'token') = v_token, 'T5.54 token returned to token holder only');
END $$;

-- Unrelated customer cannot read intent or request payability.
SELECT set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222222', false);
DO $$
DECLARE
  v_intent_id UUID := (public._test_get('accept_intent') ->> 'id')::UUID;
  v_r JSONB;
BEGIN
  v_r := public.get_payment_intent(v_intent_id);
  PERFORM public._test_assert(v_r ->> 'code' = 'NOT_FOUND', 'T5.55 unrelated customer cannot read intent');
END $$;

RESET ROLE;

DO $$
DECLARE
  v_tx UUID := (public._test_get('accept_tx') #>> '{}')::UUID;
  v_req_id UUID := (public._test_get('accept_req') ->> 'id')::UUID;
  v_intent_id UUID := (public._test_get('accept_intent') ->> 'id')::UUID;
  v_entries INTEGER;
  v_debit INTEGER;
  v_credit INTEGER;
  v_req public.merchant_collection_requests%ROWTYPE;
  v_intent public.payment_intents%ROWTYPE;
BEGIN
  PERFORM public._test_assert((SELECT status FROM public.transactions WHERE id = v_tx) = 'completed', 'T5.56 stored acceptance tx status completed');
  SELECT count(*),
         sum(CASE WHEN entry_type = 'debit' THEN amount END),
         sum(CASE WHEN entry_type = 'credit' THEN amount END)
    INTO v_entries, v_debit, v_credit
    FROM public.ledger_entries WHERE transaction_id = v_tx;
  PERFORM public._test_assert(v_entries = 2 AND v_debit = 300 AND v_credit = 300, 'T5.57 exactly one 300 debit and one 300 credit ledger entry');

  SELECT * INTO v_req FROM public.merchant_collection_requests WHERE id = v_req_id;
  PERFORM public._test_assert(v_req.status = 'completed' AND v_req.completed_transaction_id = v_tx, 'T5.58 merchant request linked to completed transaction');

  SELECT * INTO v_intent FROM public.payment_intents WHERE id = v_intent_id;
  PERFORM public._test_assert(v_intent.status = 'completed' AND v_intent.completed_transaction_id = v_tx AND v_intent.consumed_at IS NOT NULL, 'T5.59 intent consumed and linked to transaction');
  PERFORM public._test_assert(v_intent.challenge IS NOT NULL AND length(v_intent.challenge) >= 32, 'T5.60 server challenge is high entropy');
  PERFORM public._test_assert((SELECT intent_id FROM public.transactions WHERE id = v_tx) = v_intent_id, 'T5.61 transaction records intent id');
END $$;

-- ----------------------------------------------------------------------------
-- T6. Payment intent lifecycle, security and failure handling
--     Entering T6: A = 500, B = 700, M = 300.
--     After payer-scoped test (B -> M 25) and B -> A 25: A = 525, B = 650, M = 325.
-- ----------------------------------------------------------------------------
\echo '=== T6: payment intent lifecycle & security ==='
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222222', false);

-- Enroll Bob's mandatory biometric templates before T6 (real RPCs only).
DO $$
DECLARE
  v_r JSONB;
BEGIN
  v_r := public.give_biometric_consent('v1');
  PERFORM public._test_assert(v_r ->> 'status' = 'success', 'SETUP.B1 Bob consent recorded');
  v_r := public.enroll_face(public._test_face_vector(2), 1, 3);
  PERFORM public._test_assert(v_r ->> 'status' = 'success', 'SETUP.B2 Bob face enrolled');
  v_r := public.enroll_palm(public._test_open_palm(), 1, 1);
  PERFORM public._test_assert(v_r ->> 'status' = 'success', 'SETUP.B3 Bob palm enrolled');
END $$;

DO $$
DECLARE
  v_a TEXT := public._test_facepay_id('11111111-1111-4111-8111-111111111111');
  v_b TEXT := public._test_facepay_id('22222222-2222-4222-8222-222222222222');
  v_m TEXT := public._test_facepay_id('33333333-3333-4333-8333-333333333333');
  v_adm TEXT := public._test_facepay_id('44444444-4444-4444-8444-444444444444');
  v_r JSONB;
  v_intent JSONB;
  v_id UUID;
  v_tx UUID;
  v_key UUID;
BEGIN
  -- T6.1 Idempotency keys are scoped per payer: Bob may use the same key
  -- value Alice used for the acceptance payment.
  v_r := public.create_payment_intent(v_m, 25, 'Payer-scoped key test', NULL);
  PERFORM public._test_assert(v_r ->> 'status' = 'success', 'T6.1 intent created for payer-scoped key test');
  v_intent := v_r -> 'intent';
  v_id := (v_intent ->> 'id')::UUID;
  v_r := public.verify_payment_face(v_id, public._test_face_vector(2));
  PERFORM public._test_assert(v_r ->> 'status' = 'success', 'T6.1a Bob face verified');
  v_r := public.verify_payment_palm(v_id, public._test_open_palm());
  PERFORM public._test_assert(v_r ->> 'status' = 'success', 'T6.1b Bob palm verified');
  v_r := public.verify_payment_gesture(v_id, public._test_thumbs_up());
  PERFORM public._test_assert(v_r ->> 'status' = 'success', 'T6.1c Bob gesture verified');
  v_r := public.confirm_payment_intent(
    v_id, v_intent ->> 'challenge',
    'aaaaaaaa-0000-4000-8000-000000000020'
  );
  PERFORM public._test_assert(v_r ->> 'status' = 'success' AND (v_r ->> 'replayed')::BOOLEAN = false, 'T6.2 same key value works for a different payer');
  PERFORM public._test_assert(public._test_balance(auth.uid()) = 675, 'T6.3 Bob balance 700 -> 675');
  PERFORM public._test_assert(public._test_balance('33333333-3333-4333-8333-333333333333') = 325, 'T6.4 Merchant balance 300 -> 325');

  -- T6.5 Validation errors at intent creation (no state change).
  v_r := public.create_payment_intent(v_b, 10, NULL, NULL);
  PERFORM public._test_assert(v_r ->> 'code' = 'INVALID_REQUEST', 'T6.5 cannot create intent to self');

  v_r := public.create_payment_intent(v_a, 0, NULL, NULL);
  PERFORM public._test_assert(v_r ->> 'code' = 'INVALID_AMOUNT', 'T6.6 zero amount rejected');

  v_r := public.create_payment_intent(v_a, -1, NULL, NULL);
  PERFORM public._test_assert(v_r ->> 'code' = 'INVALID_AMOUNT', 'T6.7 negative amount rejected');

  v_r := public.create_payment_intent(v_a, 2147483648::BIGINT, NULL, NULL);
  PERFORM public._test_assert(v_r ->> 'code' = 'INVALID_AMOUNT', 'T6.8 out-of-range amount rejected');

  v_r := public.create_payment_intent('FP-UNKNOWN1', 10, NULL, NULL);
  PERFORM public._test_assert(v_r ->> 'code' = 'NOT_FOUND', 'T6.9 unknown recipient rejected');

  v_r := public.create_payment_intent(v_adm, 10, NULL, NULL);
  PERFORM public._test_assert(v_r ->> 'code' = 'NOT_FOUND', 'T6.10 admin cannot be a payment recipient');

  v_r := public.create_payment_intent(v_a, 100000, NULL, NULL);
  PERFORM public._test_assert(v_r ->> 'code' = 'INSUFFICIENT_BALANCE', 'T6.11 intent above balance rejected');

  v_r := public.create_payment_intent(NULL, 10, NULL, 'not-a-real-token');
  PERFORM public._test_assert(v_r ->> 'code' = 'NOT_FOUND', 'T6.12 unknown request token rejected');

  PERFORM public._test_assert(public._test_balance(auth.uid()) = 675, 'T6.13 rejected intents did not change Bob balance');

  -- T6.14 Customer-to-customer intent: Bob -> Alice 25 FPC.
  v_r := public.create_payment_intent(v_a, 25, 'Split lunch', NULL);
  PERFORM public._test_assert(v_r ->> 'status' = 'success', 'T6.14 customer-to-customer intent created');
  v_intent := v_r -> 'intent';
  PERFORM public._test_assert((v_intent ->> 'amount')::INTEGER = 25, 'T6.15 intent amount 25');
  PERFORM public._test_assert((v_intent -> 'recipient' ->> 'display_name') = 'Alice Test', 'T6.16 recipient display name Alice Test');
  PERFORM public._test_assert((v_intent -> 'recipient' ->> 'role') = 'customer', 'T6.17 recipient role customer');
  PERFORM public._test_assert(v_intent ->> 'request_id' IS NULL, 'T6.18 direct intent has no merchant request');
  PERFORM public._test_assert((v_intent ->> 'challenge') IS NOT NULL AND length(v_intent ->> 'challenge') >= 32, 'T6.19 server issued a high-entropy challenge');
  PERFORM public._test_put('t6_split_intent', v_intent);

  v_r := public.get_payment_intent((v_intent ->> 'id')::UUID);
  PERFORM public._test_assert(v_r -> 'intent' ->> 'intent_status' = 'awaiting_confirmation', 'T6.20 status read returns awaiting_confirmation');
  PERFORM public._test_assert(v_r -> 'intent' ->> 'challenge' IS NULL, 'T6.21 status read never discloses challenge');

  -- T6.22 Confirm with null id / null key -> INVALID_REQUEST.
  v_r := public.confirm_payment_intent(NULL, v_intent ->> 'challenge', gen_random_uuid());
  PERFORM public._test_assert(v_r ->> 'code' = 'INVALID_REQUEST', 'T6.22 null intent id rejected');
  v_r := public.confirm_payment_intent((v_intent ->> 'id')::UUID, v_intent ->> 'challenge', NULL);
  PERFORM public._test_assert(v_r ->> 'code' = 'INVALID_REQUEST', 'T6.23 null idempotency key rejected');
END $$;

-- T6.24 Another customer (Alice) cannot confirm, cancel or read Bob's intent.
SELECT set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', false);
DO $$
DECLARE
  v_intent JSONB := public._test_get('t6_split_intent');
  v_r JSONB;
BEGIN
  v_r := public.confirm_payment_intent((v_intent ->> 'id')::UUID, v_intent ->> 'challenge', gen_random_uuid());
  PERFORM public._test_assert(v_r ->> 'code' = 'NOT_FOUND', 'T6.24 another customer cannot confirm the intent even with the challenge');

  v_r := public.cancel_payment_intent((v_intent ->> 'id')::UUID);
  PERFORM public._test_assert(v_r ->> 'code' = 'NOT_FOUND', 'T6.25 another customer cannot cancel the intent');

  v_r := public.get_payment_intent((v_intent ->> 'id')::UUID);
  PERFORM public._test_assert(v_r ->> 'code' = 'NOT_FOUND', 'T6.26 another customer cannot read the intent');

  PERFORM public._test_assert(public._test_balance(auth.uid()) = 500, 'T6.27 Alice balance still 500');
  PERFORM public._test_assert(public._test_balance('22222222-2222-4222-8222-222222222222') = 675, 'T6.28 Bob balance still 675');
  PERFORM public._test_put('t6_split_check_tx_count', to_jsonb((SELECT count(*) FROM public.transactions)));
END $$;

-- Bob completes the customer-to-customer intent.
SELECT set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222222', false);
DO $$
DECLARE
  v_intent JSONB := public._test_get('t6_split_intent');
  v_id UUID := (v_intent ->> 'id')::UUID;
  v_challenge TEXT := v_intent ->> 'challenge';
  v_key UUID := 'bbbbbbbb-0000-4000-8000-000000000001';
  v_r JSONB;
  v_tx UUID;
  v_caught BOOLEAN := false;
BEGIN
  v_r := public.confirm_payment_intent(v_id, 'definitely-wrong', v_key);
  PERFORM public._test_assert(v_r ->> 'code' = 'INTENT_STALE', 'T6.29 wrong challenge rejected before any funds move');
  PERFORM public._test_assert(public._test_balance(auth.uid()) = 675, 'T6.30 wrong challenge left Bob balance at 675');

  v_r := public.verify_payment_face(v_id, public._test_face_vector(2));
  PERFORM public._test_assert(v_r ->> 'status' = 'success', 'T6.30a Bob face verified for split payment');
  v_r := public.verify_payment_palm(v_id, public._test_open_palm());
  PERFORM public._test_assert(v_r ->> 'status' = 'success', 'T6.30b Bob palm verified for split payment');
  v_r := public.verify_payment_gesture(v_id, public._test_thumbs_up());
  PERFORM public._test_assert(v_r ->> 'status' = 'success', 'T6.30c Bob gesture verified for split payment');

  v_r := public.confirm_payment_intent(v_id, v_challenge, v_key);
  PERFORM public._test_assert(v_r ->> 'status' = 'success' AND v_r ->> 'intent_status' = 'completed', 'T6.31 valid challenge completes the intent');
  PERFORM public._test_assert((v_r ->> 'sender_balance')::INTEGER = 650, 'T6.32 Bob balance 675 -> 650');
  PERFORM public._test_assert((v_r ->> 'recipient_balance')::INTEGER = 525, 'T6.33 Alice balance 500 -> 525');
  PERFORM public._test_assert((v_r ->> 'reference') = (v_intent ->> 'reference'), 'T6.34 response reference matches intent reference');
  v_tx := (v_r ->> 'transaction_id')::UUID;
  PERFORM public._test_put('t6_split_tx', to_jsonb(v_tx));

  -- Retry with same key -> replayed, no second debit.
  v_r := public.confirm_payment_intent(v_id, v_challenge, v_key);
  PERFORM public._test_assert(v_r ->> 'status' = 'success' AND (v_r ->> 'replayed')::BOOLEAN = true, 'T6.35 same-key retry replays success');
  PERFORM public._test_assert((v_r ->> 'transaction_id')::UUID = v_tx, 'T6.36 replay returns original transaction id');
  PERFORM public._test_assert(public._test_balance(auth.uid()) = 650, 'T6.37 replay did not debit Bob again');
  PERFORM public._test_assert(public._test_balance('11111111-1111-4111-8111-111111111111') = 525, 'T6.38 replay did not credit Alice again');

  -- Same key reused for a DIFFERENT intent -> DUPLICATE_REQUEST.
  v_r := public.create_payment_intent(public._test_facepay_id('33333333-3333-4333-8333-333333333333'), 5, NULL, NULL);
  PERFORM public._test_assert(v_r ->> 'status' = 'success', 'T6.39 new pending intent created for key-reuse test');
  v_intent := v_r -> 'intent';
  v_r := public.confirm_payment_intent((v_intent ->> 'id')::UUID, v_intent ->> 'challenge', v_key);
  PERFORM public._test_assert(v_r ->> 'code' = 'DUPLICATE_REQUEST', 'T6.40 idempotency key reused on a different intent is rejected');
  PERFORM public._test_assert(public._test_balance(auth.uid()) = 650, 'T6.41 key reuse did not move funds');

  -- Cancel that pending intent; then confirm must be stale.
  v_r := public.cancel_payment_intent((v_intent ->> 'id')::UUID);
  PERFORM public._test_assert(v_r ->> 'status' = 'success' AND v_r ->> 'intent_status' = 'cancelled', 'T6.42 intent cancelled');
  v_r := public.cancel_payment_intent((v_intent ->> 'id')::UUID);
  PERFORM public._test_assert(v_r ->> 'status' = 'success' AND v_r ->> 'intent_status' = 'cancelled', 'T6.43 cancel is idempotent');
  v_r := public.confirm_payment_intent((v_intent ->> 'id')::UUID, v_intent ->> 'challenge', gen_random_uuid());
  PERFORM public._test_assert(v_r ->> 'code' = 'INTENT_STALE', 'T6.44 cancelled intent cannot be confirmed');
  PERFORM public._test_assert(public._test_balance(auth.uid()) = 650, 'T6.45 cancelled intent moved no funds');

  -- Intent created but not yet expired -> operator expiry test input.
  v_r := public.create_payment_intent(public._test_facepay_id('33333333-3333-4333-8333-333333333333'), 10, NULL, NULL);
  PERFORM public._test_assert(v_r ->> 'status' = 'success', 'T6.46 intent created for expiry test');
  PERFORM public._test_put('t6_expire_intent', v_r -> 'intent');

  v_r := public.create_payment_intent(public._test_facepay_id('33333333-3333-4333-8333-333333333333'), 10, NULL, NULL);
  PERFORM public._test_assert(v_r ->> 'status' = 'success', 'T6.47 second intent created for read-model expiry test');
  PERFORM public._test_put('t6_expire_read_intent', v_r -> 'intent');

  v_r := public.create_payment_intent(public._test_facepay_id('33333333-3333-4333-8333-333333333333'), 100, NULL, NULL);
  PERFORM public._test_assert(v_r ->> 'status' = 'success', 'T6.48 intent created for insufficient-at-confirm test');
  PERFORM public._test_put('t6_fail_intent', v_r -> 'intent');

  -- Direct table writes by clients must remain impossible.
  BEGIN
    UPDATE public.payment_intents SET status = 'completed' WHERE id = (public._test_get('t6_fail_intent') ->> 'id')::UUID;
  EXCEPTION WHEN insufficient_privilege THEN
    v_caught := true;
  END;
  PERFORM public._test_assert(v_caught, 'T6.49 client cannot update payment_intents directly');

  BEGIN
    UPDATE public.merchant_collection_requests SET status = 'completed';
  EXCEPTION WHEN insufficient_privilege THEN
    v_caught := true;
  END;
  PERFORM public._test_assert(v_caught, 'T6.50 client cannot update merchant_collection_requests directly');

  BEGIN
    UPDATE public.audit_events SET reason = 'tampered';
  EXCEPTION WHEN insufficient_privilege THEN
    v_caught := true;
  END;
  PERFORM public._test_assert(v_caught, 'T6.51 client cannot modify audit events');
END $$;

-- Operator simulates wall-clock expiry and a concurrent spend (test harness only).
RESET ROLE;
UPDATE public.payment_intents
   SET expires_at = now() - INTERVAL '1 second'
 WHERE id IN (
   (public._test_get('t6_expire_intent') ->> 'id')::UUID,
   (public._test_get('t6_expire_read_intent') ->> 'id')::UUID
 );
UPDATE public.wallets SET total_spent = total_spent + 600
 WHERE user_id = '22222222-2222-4222-8222-222222222222';
UPDATE public.payment_intents
   SET expires_at = now() + INTERVAL '2 minutes'
 WHERE id = (public._test_get('t6_fail_intent') ->> 'id')::UUID;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222222', false);
DO $$
DECLARE
  v_exp JSONB := public._test_get('t6_expire_intent');
  v_r JSONB;
  v_tx UUID;
BEGIN
  -- Expired before confirmation -> INTENT_EXPIRED, marked expired.
  v_r := public.confirm_payment_intent((v_exp ->> 'id')::UUID, v_exp ->> 'challenge', gen_random_uuid());
  PERFORM public._test_assert(v_r ->> 'code' = 'INTENT_EXPIRED', 'T6.52 expired intent cannot be confirmed');
  v_r := public.get_payment_intent((v_exp ->> 'id')::UUID);
  PERFORM public._test_assert(v_r -> 'intent' ->> 'intent_status' = 'expired', 'T6.53 expired intent reports expired after failed confirm');
  PERFORM public._test_assert(public._test_balance(auth.uid()) = 50, 'T6.54 expired intent did not move funds (balance unchanged at simulated 50)');

  -- Read model lazily expires a pending intent.
  v_r := public.get_payment_intent((public._test_get('t6_expire_read_intent') ->> 'id')::UUID);
  PERFORM public._test_assert(v_r -> 'intent' ->> 'intent_status' = 'expired', 'T6.55 status read lazily expires past-due intent');

  -- Insufficient funds at confirm time (simulating a concurrent spend).
  v_exp := public._test_get('t6_fail_intent');
  PERFORM public._test_assert(public._test_balance(auth.uid()) = 50, 'T6.56 harness reduced available balance to 50');
  v_r := public.verify_payment_face((v_exp ->> 'id')::UUID, public._test_face_vector(2));
  PERFORM public._test_assert(v_r ->> 'status' = 'success', 'T6.56a Bob face verified before insufficient-balance confirm');
  v_r := public.verify_payment_palm((v_exp ->> 'id')::UUID, public._test_open_palm());
  PERFORM public._test_assert(v_r ->> 'status' = 'success', 'T6.56b Bob palm verified before insufficient-balance confirm');
  v_r := public.verify_payment_gesture((v_exp ->> 'id')::UUID, public._test_thumbs_up());
  PERFORM public._test_assert(v_r ->> 'status' = 'success', 'T6.56c Bob gesture verified before insufficient-balance confirm');
  v_r := public.confirm_payment_intent((v_exp ->> 'id')::UUID, v_exp ->> 'challenge', gen_random_uuid());
  PERFORM public._test_assert(v_r ->> 'code' = 'INSUFFICIENT_BALANCE', 'T6.57 confirm re-checks balance server-side');
  PERFORM public._test_assert(v_r ->> 'status' = 'error' AND v_r ->> 'intent_status' = 'failed', 'T6.58 failed intent reports failed');
  PERFORM public._test_assert(public._test_balance(auth.uid()) = 50, 'T6.59 failed confirm did not change balance');

  v_r := public.get_payment_intent((v_exp ->> 'id')::UUID);
  PERFORM public._test_assert(v_r -> 'intent' ->> 'intent_status' = 'failed', 'T6.60 failed intent status persisted');
  PERFORM public._test_assert(v_r -> 'intent' ->> 'failure_code' = 'INSUFFICIENT_BALANCE', 'T6.61 failure code persisted');
  PERFORM public._test_assert(v_r -> 'intent' ->> 'transaction_id' IS NULL, 'T6.62 failed intent has no transaction');

  v_r := public.cancel_payment_intent((v_exp ->> 'id')::UUID);
  PERFORM public._test_assert(v_r ->> 'code' = 'INTENT_STALE', 'T6.63 failed intent cannot be cancelled');
END $$;

RESET ROLE;
UPDATE public.wallets SET total_spent = total_spent - 600
 WHERE user_id = '22222222-2222-4222-8222-222222222222';
DO $$
BEGIN
  PERFORM public._test_assert(public._test_balance('22222222-2222-4222-8222-222222222222') = 650, 'T6.64 harness restored Bob balance to 650');
END $$;

-- Unauthenticated access to payment endpoints.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '', false);
DO $$
DECLARE
  v_exp JSONB := public._test_get('t6_split_intent');
  v_r JSONB;
BEGIN
  v_r := public.create_payment_intent('FP-ANYTHING', 1, NULL, NULL);
  PERFORM public._test_assert(v_r ->> 'code' = 'AUTH_REQUIRED', 'T6.65 unauthenticated intent creation rejected');

  v_r := public.confirm_payment_intent((v_exp ->> 'id')::UUID, 'x', gen_random_uuid());
  PERFORM public._test_assert(v_r ->> 'code' = 'AUTH_REQUIRED', 'T6.66 unauthenticated confirm rejected');

  v_r := public.get_payment_intent((v_exp ->> 'id')::UUID);
  PERFORM public._test_assert(v_r ->> 'code' = 'AUTH_REQUIRED', 'T6.67 unauthenticated status read rejected');

  v_r := public.cancel_payment_intent((v_exp ->> 'id')::UUID);
  PERFORM public._test_assert(v_r ->> 'code' = 'AUTH_REQUIRED', 'T6.68 unauthenticated cancel rejected');
END $$;

RESET ROLE;

-- ----------------------------------------------------------------------------
-- T7. Merchant request lifecycle edge cases (cancel, expiry, tamper, ownership)
--     Entering balances: A = 525, B = 650, M = 325.
-- ----------------------------------------------------------------------------
\echo '=== T7: merchant request edge cases ==='
RESET ROLE;

-- Second merchant account for ownership isolation tests.
INSERT INTO auth.users (id, email, raw_user_meta_data, raw_app_meta_data, aud, role) VALUES
  ('66666666-6666-4666-8666-666666666666', 'merchant2@test.local',
   '{"full_name":"Second Merchant","role":"merchant","business_name":"Other Shop","business_category":"Retail"}'::jsonb,
   '{"provider":"email","providers":["email"]}'::jsonb, 'authenticated', 'authenticated');
UPDATE public.wallets SET total_earned = 0 WHERE user_id = '66666666-6666-4666-8666-666666666666';

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '33333333-3333-4333-8333-333333333333', false);
DO $$
DECLARE
  v_r JSONB;
  v_req JSONB;
  v_token TEXT;
BEGIN
  -- Cancel flow.
  v_r := public.create_collection_request(40, 'To be cancelled', 15);
  PERFORM public._test_assert(v_r ->> 'status' = 'success', 'T7.1 request created for cancel test');
  v_req := v_r -> 'request';
  v_token := v_req ->> 'token';

  v_r := public.cancel_collection_request((v_req ->> 'id')::UUID);
  PERFORM public._test_assert(v_r ->> 'status' = 'success' AND v_r ->> 'request_status' = 'cancelled', 'T7.2 pending request cancelled');
  v_r := public.cancel_collection_request((v_req ->> 'id')::UUID);
  PERFORM public._test_assert(v_r ->> 'status' = 'success' AND v_r ->> 'request_status' = 'cancelled', 'T7.3 cancel is idempotent');
  v_r := public.get_collection_request_by_token(v_token);
  PERFORM public._test_assert(v_r -> 'request' ->> 'request_status' = 'cancelled' AND (v_r -> 'request' ->> 'payable')::BOOLEAN = false, 'T7.4 cancelled request is not payable');
  PERFORM public._test_assert((v_r -> 'request' ->> 'cancelled_at') IS NOT NULL, 'T7.5 cancelled_at populated');
  PERFORM public._test_put('t7_cancelled_req', v_req);

  -- Fixtures for other lifecycle paths.
  v_r := public.create_collection_request(45, 'Will cancel after intent', 15);
  PERFORM public._test_assert(v_r ->> 'status' = 'success', 'T7.6 request created for post-intent cancel test');
  PERFORM public._test_put('t7_pending_req', v_r -> 'request');

  v_r := public.create_collection_request(30, 'Expires before intent', 15);
  PERFORM public._test_assert(v_r ->> 'status' = 'success', 'T7.7 request created for expiry-before-intent test');
  PERFORM public._test_put('t7_expired_req', v_r -> 'request');

  v_r := public.create_collection_request(35, 'Expires before confirm', 15);
  PERFORM public._test_assert(v_r ->> 'status' = 'success', 'T7.8 request created for expiry-before-confirm test');
  PERFORM public._test_put('t7_expire_confirm_req', v_r -> 'request');

  v_r := public.create_collection_request(50, 'Tamper test', 15);
  PERFORM public._test_assert(v_r ->> 'status' = 'success', 'T7.9 request created for tamper test');
  PERFORM public._test_put('t7_tamper_req', v_r -> 'request');

  v_r := public.create_collection_request(20, 'Owned by merchant 1', 15);
  PERFORM public._test_assert(v_r ->> 'status' = 'success', 'T7.10 request created for ownership test');
  PERFORM public._test_put('t7_owner_req', v_r -> 'request');
END $$;

-- Customer B exercises request edge cases.
SELECT set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222222', false);
DO $$
DECLARE
  v_r JSONB;
  v_intent JSONB;
  v_cnt INTEGER;
  v_cust TEXT := public._test_facepay_id(auth.uid());
BEGIN
  -- Customers cannot create merchant requests.
  v_r := public.create_collection_request(10, NULL, 15);
  PERFORM public._test_assert(v_r ->> 'code' = 'FORBIDDEN_ROLE', 'T7.11 customer cannot create collection requests');

  -- Cancelled request cannot start an intent.
  v_r := public.create_payment_intent(NULL, NULL, NULL, public._test_get('t7_cancelled_req') ->> 'token');
  PERFORM public._test_assert(v_r ->> 'code' = 'REQUEST_CANCELLED', 'T7.12 cancelled request token rejected');

  -- Intent tokens bind to still-open requests at creation time.
  v_r := public.create_payment_intent(NULL, NULL, NULL, public._test_get('t7_pending_req') ->> 'token');
  PERFORM public._test_assert(v_r ->> 'status' = 'success', 'T7.13 intent created for open request (later cancelled)');
  PERFORM public._test_put('t7_pending_intent', v_r -> 'intent');

  v_r := public.create_payment_intent(NULL, NULL, NULL, public._test_get('t7_expire_confirm_req') ->> 'token');
  PERFORM public._test_assert(v_r ->> 'status' = 'success', 'T7.14 intent created for request that will expire before confirm');
  PERFORM public._test_put('t7_ec_intent', v_r -> 'intent');

  v_r := public.create_payment_intent(NULL, NULL, NULL, public._test_get('t7_tamper_req') ->> 'token');
  PERFORM public._test_assert(v_r ->> 'status' = 'success', 'T7.15 intent created for request that will be tampered');
  PERFORM public._test_put('t7_tamper_intent', v_r -> 'intent');

  -- Customers never see other users' requests or intents via tables.
  SELECT count(*) INTO v_cnt FROM public.merchant_collection_requests;
  PERFORM public._test_assert(v_cnt = 0, 'T7.16 customer sees zero merchant_collection_requests rows via RLS');
  SELECT count(*) INTO v_cnt FROM public.payment_intents WHERE payer_user_id <> auth.uid();
  PERFORM public._test_assert(v_cnt = 0, 'T7.17 customer sees only own payment_intents rows via RLS');
  SELECT count(*) INTO v_cnt FROM public.audit_events;
  PERFORM public._test_assert(v_cnt = 0, 'T7.18 customer cannot read audit_events');
END $$;

-- Second merchant cannot touch merchant 1's request.
SELECT set_config('request.jwt.claim.sub', '66666666-6666-4666-8666-666666666666', false);
DO $$
DECLARE
  v_owner_req JSONB := public._test_get('t7_owner_req');
  v_r JSONB;
  v_cnt INTEGER;
BEGIN
  v_r := public.cancel_collection_request((v_owner_req ->> 'id')::UUID);
  PERFORM public._test_assert(v_r ->> 'code' = 'NOT_FOUND', 'T7.19 other merchant cannot cancel the request');

  v_r := public.get_collection_request_by_token(v_owner_req ->> 'token');
  PERFORM public._test_assert(v_r ->> 'status' = 'success' AND (v_r -> 'request' ->> 'payable')::BOOLEAN = false, 'T7.20 other merchant viewing token sees payable=false');
  PERFORM public._test_assert((v_r -> 'request' -> 'merchant' ->> 'display_name') = 'Test Cafe', 'T7.21 token view shows owning merchant');

  SELECT count(*) INTO v_cnt FROM public.merchant_collection_requests;
  PERFORM public._test_assert(v_cnt = 0, 'T7.22 other merchant sees zero of merchant 1 requests via RLS');

  v_r := public.create_payment_intent(NULL, 10, NULL, NULL);
  PERFORM public._test_assert(v_r ->> 'code' = 'FORBIDDEN_ROLE', 'T7.23 merchant cannot create payment intents');
END $$;

-- Merchant 1 cancels the request for which B already holds an intent.
SELECT set_config('request.jwt.claim.sub', '33333333-3333-4333-8333-333333333333', false);
DO $$
DECLARE
  v_req JSONB := public._test_get('t7_pending_req');
  v_r JSONB;
  v_cnt INTEGER;
BEGIN
  v_r := public.cancel_collection_request((v_req ->> 'id')::UUID);
  PERFORM public._test_assert(v_r ->> 'status' = 'success' AND v_r ->> 'request_status' = 'cancelled', 'T7.24 merchant cancels request after intent creation');

  v_r := public.create_collection_request(5, NULL, 15);
  PERFORM public._test_assert(v_r ->> 'status' = 'success', 'T7.25 merchant still able to create other requests');
END $$;

-- Operator adjusts clocks / tampered row for edge-case validation (test only).
RESET ROLE;
UPDATE public.merchant_collection_requests
   SET expires_at = now() - INTERVAL '1 second'
 WHERE id IN (
   (public._test_get('t7_expired_req') ->> 'id')::UUID,
   (public._test_get('t7_expire_confirm_req') ->> 'id')::UUID
 );
UPDATE public.merchant_collection_requests
   SET amount = 60
 WHERE id = (public._test_get('t7_tamper_req') ->> 'id')::UUID;

-- Customer B validates expiry and tampering protections.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222222', false);
DO $$
DECLARE
  v_r JSONB;
  v_exp JSONB;
  v_token TEXT := public._test_get('t7_expired_req') ->> 'token';
BEGIN
  -- Read model expires the pending request.
  v_r := public.get_collection_request_by_token(v_token);
  PERFORM public._test_assert(v_r -> 'request' ->> 'request_status' = 'expired', 'T7.26 token read lazily expires past-due request');
  PERFORM public._test_assert((v_r -> 'request' ->> 'payable')::BOOLEAN = false, 'T7.27 expired request is not payable');

  v_r := public.create_payment_intent(NULL, NULL, NULL, v_token);
  PERFORM public._test_assert(v_r ->> 'code' = 'REQUEST_EXPIRED', 'T7.28 expired request token rejected');

  -- Request cancelled after intent creation -> confirm denied.
  v_exp := public._test_get('t7_pending_intent');
  v_r := public.confirm_payment_intent((v_exp ->> 'id')::UUID, v_exp ->> 'challenge', gen_random_uuid());
  PERFORM public._test_assert(v_r ->> 'code' = 'REQUEST_CANCELLED', 'T7.29 confirm denied when request was cancelled');
  v_r := public.get_payment_intent((v_exp ->> 'id')::UUID);
  PERFORM public._test_assert(v_r -> 'intent' ->> 'intent_status' = 'failed' AND v_r -> 'intent' ->> 'failure_code' = 'REQUEST_CANCELLED', 'T7.30 intent marked failed after request cancellation');

  -- Request expired after intent creation -> confirm denied.
  v_exp := public._test_get('t7_ec_intent');
  v_r := public.confirm_payment_intent((v_exp ->> 'id')::UUID, v_exp ->> 'challenge', gen_random_uuid());
  PERFORM public._test_assert(v_r ->> 'code' = 'REQUEST_EXPIRED', 'T7.31 confirm denied when request expired in between');
  v_r := public.get_payment_intent((v_exp ->> 'id')::UUID);
  PERFORM public._test_assert(v_r -> 'intent' ->> 'intent_status' = 'expired' AND v_r -> 'intent' ->> 'failure_code' = 'REQUEST_EXPIRED', 'T7.32 intent marked expired after request expiry');
  v_r := public.get_collection_request_by_token(public._test_get('t7_expire_confirm_req') ->> 'token');
  PERFORM public._test_assert(v_r -> 'request' ->> 'request_status' = 'expired', 'T7.33 request marked expired after failed confirm');

  -- Amount-bound request: if stored request amount no longer matches intent, deny.
  v_exp := public._test_get('t7_tamper_intent');
  v_r := public.confirm_payment_intent((v_exp ->> 'id')::UUID, v_exp ->> 'challenge', gen_random_uuid());
  PERFORM public._test_assert(v_r ->> 'code' = 'REQUEST_CANCELLED', 'T7.34 mismatched request amount denied at confirm');
  v_r := public.get_payment_intent((v_exp ->> 'id')::UUID);
  PERFORM public._test_assert(v_r -> 'intent' ->> 'intent_status' = 'failed', 'T7.35 tampered-request intent marked failed');

  PERFORM public._test_assert(public._test_balance(auth.uid()) = 650, 'T7.36 all denied confirms left Bob balance at 650');
  PERFORM public._test_assert(public._test_balance('33333333-3333-4333-8333-333333333333') = 325, 'T7.37 all denied confirms left merchant balance at 325');
END $$;

-- Completed request can never be cancelled by the merchant.
SELECT set_config('request.jwt.claim.sub', '33333333-3333-4333-8333-333333333333', false);
DO $$
DECLARE
  v_r JSONB;
BEGIN
  v_r := public.cancel_collection_request((public._test_get('accept_req') ->> 'id')::UUID);
  PERFORM public._test_assert(v_r ->> 'code' = 'REQUEST_CANCELLED', 'T7.38 completed request cannot be cancelled');

  -- Direct token lookup of completed acceptance request remains completed.
  v_r := public.get_collection_request_by_token(public._test_get('accept_req') ->> 'token');
  PERFORM public._test_assert(v_r -> 'request' ->> 'request_status' = 'completed', 'T7.39 completed request remains completed');
END $$;

RESET ROLE;

-- ----------------------------------------------------------------------------
-- T8. Biometric consent, enrollment, privacy and deletion
--     Carol is a fresh customer so Alice/Bob keep their mandatory payment
--     enrollments. Cross-user face lookup is disabled.
-- ----------------------------------------------------------------------------
\echo '=== T8: biometric consent, enrollment & privacy ==='
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '', false);
DO $$
DECLARE
  v_r JSONB;
  v_caught BOOLEAN := false;
BEGIN
  v_r := public.give_biometric_consent('v1');
  PERFORM public._test_assert(v_r ->> 'code' = 'AUTH_REQUIRED', 'T8.1 unauthenticated consent rejected');

  v_r := public.enroll_face(public._test_face_vector(1), 1, 3);
  PERFORM public._test_assert(v_r ->> 'code' = 'AUTH_REQUIRED', 'T8.2 unauthenticated face enrollment rejected');

  v_r := public.enroll_palm(public._test_open_palm(), 1, 1);
  PERFORM public._test_assert(v_r ->> 'code' = 'AUTH_REQUIRED', 'T8.2a unauthenticated palm enrollment rejected');

  v_r := public.verify_my_face(public._test_face_vector(1));
  PERFORM public._test_assert(v_r ->> 'code' = 'AUTH_REQUIRED', 'T8.3 unauthenticated self-check rejected');

  v_r := public.delete_my_face();
  PERFORM public._test_assert(v_r ->> 'code' = 'AUTH_REQUIRED', 'T8.4 unauthenticated delete rejected');

  v_r := public.delete_my_palm();
  PERFORM public._test_assert(v_r ->> 'code' = 'AUTH_REQUIRED', 'T8.4a unauthenticated palm delete rejected');

  v_r := public.verify_payment_face(gen_random_uuid(), public._test_face_vector(1));
  PERFORM public._test_assert(v_r ->> 'code' = 'AUTH_REQUIRED', 'T8.4b unauthenticated payment face verify rejected');

  v_r := public.verify_payment_palm(gen_random_uuid(), public._test_open_palm());
  PERFORM public._test_assert(v_r ->> 'code' = 'AUTH_REQUIRED', 'T8.4c unauthenticated payment palm verify rejected');

  v_r := public.verify_payment_gesture(gen_random_uuid(), public._test_thumbs_up());
  PERFORM public._test_assert(v_r ->> 'code' = 'AUTH_REQUIRED', 'T8.4d unauthenticated payment gesture verify rejected');

  v_r := public.lookup_recipient('FP-ANYTHING');
  PERFORM public._test_assert(v_r ->> 'code' = 'AUTH_REQUIRED', 'T8.5 unauthenticated lookup rejected');

  BEGIN
    PERFORM * FROM public.match_face_embedding(public._test_face_vector(1), 0.92, 3);
    RAISE EXCEPTION 'face lookup unexpectedly succeeded';
  EXCEPTION WHEN insufficient_privilege THEN
    v_caught := true;
  END;
  PERFORM public._test_assert(v_caught, 'T8.6 cross-user face lookup is revoked for authenticated callers');
END $$;

-- Merchants / admins cannot use biometric enrollment, consent or payment verification.
SELECT set_config('request.jwt.claim.sub', '33333333-3333-4333-8333-333333333333', false);
DO $$
DECLARE
  v_r JSONB;
BEGIN
  v_r := public.give_biometric_consent('v1');
  PERFORM public._test_assert(v_r ->> 'code' = 'FORBIDDEN_ROLE', 'T8.7 merchant cannot give biometric consent');

  v_r := public.enroll_face(public._test_face_vector(1), 1, 3);
  PERFORM public._test_assert(v_r ->> 'code' = 'FORBIDDEN_ROLE', 'T8.8 merchant cannot enroll a face');

  v_r := public.enroll_palm(public._test_open_palm(), 1, 1);
  PERFORM public._test_assert(v_r ->> 'code' = 'FORBIDDEN_ROLE', 'T8.8a merchant cannot enroll a palm');

  v_r := public.verify_my_face(public._test_face_vector(1));
  PERFORM public._test_assert((v_r ->> 'matched')::BOOLEAN = false, 'T8.9 merchant self-check reports no enrollment');

  v_r := public.verify_payment_face(gen_random_uuid(), public._test_face_vector(1));
  PERFORM public._test_assert(v_r ->> 'code' = 'FORBIDDEN_ROLE', 'T8.9a merchant cannot verify a payment biometric');
END $$;

SELECT set_config('request.jwt.claim.sub', '44444444-4444-4444-8444-444444444444', false);
DO $$
DECLARE
  v_r JSONB;
BEGIN
  v_r := public.give_biometric_consent('v1');
  PERFORM public._test_assert(v_r ->> 'code' = 'FORBIDDEN_ROLE', 'T8.10 admin cannot give biometric consent');

  v_r := public.enroll_palm(public._test_open_palm(), 1, 1);
  PERFORM public._test_assert(v_r ->> 'code' = 'FORBIDDEN_ROLE', 'T8.10a admin cannot enroll a palm');

  v_r := public.verify_payment_palm(gen_random_uuid(), public._test_open_palm());
  PERFORM public._test_assert(v_r ->> 'code' = 'FORBIDDEN_ROLE', 'T8.10b admin cannot verify a payment palm');
END $$;

-- Carol: explicit consent, validation, enrollment, protected columns and lookup.
SELECT set_config('request.jwt.claim.sub', '77777777-7777-4777-8777-777777777777', false);
DO $$
DECLARE
  v_r JSONB;
  v_cnt INTEGER;
  v_caught BOOLEAN := false;
  v_vec DOUBLE PRECISION[] := public._test_face_vector(1);
  v_orth DOUBLE PRECISION[] := public._test_face_vector(2);
BEGIN
  -- Consent is required before enrollment.
  v_r := public.enroll_face(v_vec, 1, 3);
  PERFORM public._test_assert(v_r ->> 'code' = 'CONSENT_REQUIRED', 'T8.11 face enrollment without consent rejected');
  v_r := public.enroll_palm(public._test_open_palm(), 1, 1);
  PERFORM public._test_assert(v_r ->> 'code' = 'CONSENT_REQUIRED', 'T8.11a palm enrollment without consent rejected');
  PERFORM public._test_assert(NOT (SELECT face_enrolled OR palm_enrolled FROM public.profiles WHERE id = auth.uid()), 'T8.12 profile not marked enrolled without consent');

  v_r := public.give_biometric_consent('v1-mandatory-biometric');
  PERFORM public._test_assert(v_r ->> 'status' = 'success' AND v_r ->> 'consent_version' = 'v1-mandatory-biometric', 'T8.13 explicit consent recorded');
  PERFORM public._test_assert((SELECT biometric_consent_at FROM public.profiles WHERE id = auth.uid()) IS NOT NULL, 'T8.14 consent timestamp stored in protected column');
  PERFORM public._test_assert((SELECT biometric_consent_version FROM public.profiles WHERE id = auth.uid()) = 'v1-mandatory-biometric', 'T8.15 consent version stored');

  -- No enrollment yet: self-check reports not matched, demo-only informational.
  v_r := public.verify_my_face(v_vec);
  PERFORM public._test_assert((v_r ->> 'matched')::BOOLEAN = false AND (v_r ->> 'demo_only')::BOOLEAN = true, 'T8.16 self-check without enrollment reports not matched');

  -- Validation of face and hand inputs.
  v_r := public.enroll_face(ARRAY[0.1, 0.2, 0.3], 1, 3);
  PERFORM public._test_assert(v_r ->> 'code' = 'INVALID_REQUEST', 'T8.17 wrong face embedding dimension rejected');

  v_r := public.enroll_face(NULL, 1, 3);
  PERFORM public._test_assert(v_r ->> 'code' = 'INVALID_REQUEST', 'T8.18 null face embedding rejected');

  v_r := public.enroll_face(ARRAY(SELECT 0.0::DOUBLE PRECISION FROM generate_series(1, 128)), 1, 3);
  PERFORM public._test_assert(v_r ->> 'code' = 'INVALID_REQUEST', 'T8.18a zero-norm face embedding rejected');

  v_r := public.enroll_palm(ARRAY[0.1, 0.2, 0.3], 1, 1);
  PERFORM public._test_assert(v_r ->> 'code' = 'INVALID_REQUEST', 'T8.18b wrong hand landmark count rejected');

  v_r := public.enroll_palm(NULL, 1, 1);
  PERFORM public._test_assert(v_r ->> 'code' = 'INVALID_REQUEST', 'T8.18c null hand landmarks rejected');

  v_r := public.enroll_palm(public._test_fist(), 1, 1);
  PERFORM public._test_assert(v_r ->> 'code' = 'BIOMETRIC_FAILED', 'T8.18d palm enrollment requires an open palm');

  -- Direct writes to biometric tables are not allowed.
  BEGIN
    INSERT INTO public.face_enrollments (user_id, protected_embedding) VALUES (auth.uid(), v_vec);
    RAISE EXCEPTION 'direct face enrollment insert unexpectedly succeeded';
  EXCEPTION WHEN insufficient_privilege THEN
    v_caught := true;
  END;
  PERFORM public._test_assert(v_caught, 'T8.19 client cannot insert face_enrollments directly');

  v_caught := false;
  BEGIN
    INSERT INTO public.palm_enrollments (user_id, protected_descriptor) VALUES (auth.uid(), public._test_open_palm());
    RAISE EXCEPTION 'direct palm enrollment insert unexpectedly succeeded';
  EXCEPTION WHEN insufficient_privilege THEN
    v_caught := true;
  END;
  PERFORM public._test_assert(v_caught, 'T8.19a client cannot insert palm_enrollments directly');

  v_caught := false;
  BEGIN
    INSERT INTO public.payment_biometric_verifications (intent_id, user_id, step, method, expires_at)
    VALUES (gen_random_uuid(), auth.uid(), 'face', 'forged', now() + interval '2 minutes');
    RAISE EXCEPTION 'direct biometric verification insert unexpectedly succeeded';
  EXCEPTION WHEN insufficient_privilege THEN
    v_caught := true;
  END;
  PERFORM public._test_assert(v_caught, 'T8.19b client cannot insert payment_biometric_verifications directly');

  -- Valid face enrollment.
  v_r := public.enroll_face(v_vec, 1, 4);
  PERFORM public._test_assert(v_r ->> 'status' = 'success', 'T8.20 face enrolled via RPC');
  PERFORM public._test_assert((v_r ->> 'user_id')::UUID = auth.uid(), 'T8.21 enrollment bound to caller only');
  PERFORM public._test_assert((SELECT face_enrolled FROM public.profiles WHERE id = auth.uid()), 'T8.22 profile face_enrolled flag set via RPC');
  PERFORM public._test_assert((SELECT face_model_version FROM public.profiles WHERE id = auth.uid()) = 1, 'T8.23 profile face_model_version set');

  -- Valid palm enrollment.
  v_r := public.enroll_palm(public._test_open_palm(), 1, 1);
  PERFORM public._test_assert(v_r ->> 'status' = 'success', 'T8.23a palm enrolled via RPC');
  PERFORM public._test_assert((v_r ->> 'user_id')::UUID = auth.uid(), 'T8.23b palm enrollment bound to caller only');
  PERFORM public._test_assert((SELECT palm_enrolled FROM public.profiles WHERE id = auth.uid()), 'T8.23c profile palm_enrolled flag set via RPC');
  PERFORM public._test_assert((SELECT palm_model_version FROM public.profiles WHERE id = auth.uid()) = 1, 'T8.23d profile palm_model_version set');

  -- Protected template columns are not selectable by clients.
  BEGIN
    PERFORM protected_embedding FROM public.face_enrollments;
    RAISE EXCEPTION 'face protected column unexpectedly selectable';
  EXCEPTION WHEN insufficient_privilege THEN
    v_caught := true;
  END;
  PERFORM public._test_assert(v_caught, 'T8.24 protected face embeddings are not selectable even by owner');

  v_caught := false;
  BEGIN
    PERFORM protected_descriptor FROM public.palm_enrollments;
    RAISE EXCEPTION 'palm protected column unexpectedly selectable';
  EXCEPTION WHEN insufficient_privilege THEN
    v_caught := true;
  END;
  PERFORM public._test_assert(v_caught, 'T8.24a protected palm descriptors are not selectable even by owner');

  SELECT count(*) INTO v_cnt FROM public.face_enrollments WHERE user_id = auth.uid() AND is_current = true;
  PERFORM public._test_assert(v_cnt = 1, 'T8.25 owner sees exactly one current face enrollment');
  SELECT count(*) INTO v_cnt FROM public.palm_enrollments WHERE user_id = auth.uid() AND is_current = true;
  PERFORM public._test_assert(v_cnt = 1, 'T8.25a owner sees exactly one current palm enrollment');

  -- Self-check: similar vector matches, orthogonal vector does not.
  v_r := public.verify_my_face(v_vec);
  PERFORM public._test_assert((v_r ->> 'matched')::BOOLEAN = true AND (v_r ->> 'demo_only')::BOOLEAN = true, 'T8.26 self-check matches own enrollment');
  PERFORM public._test_assert((v_r ->> 'similarity')::DOUBLE PRECISION > 0.99, 'T8.27 self-check similarity near 1');
  PERFORM public._test_assert((v_r ->> 'message') ILIKE '%self-check%', 'T8.28 self-check message is clearly informational');

  v_r := public.verify_my_face(v_orth);
  PERFORM public._test_assert((v_r ->> 'matched')::BOOLEAN = false, 'T8.29 orthogonal vector does not match');

  -- Re-enrollment supersedes the previous template (still single current row).
  v_r := public.enroll_face(ARRAY(SELECT 2.0::DOUBLE PRECISION FROM generate_series(1, 128)), 2, 3);
  PERFORM public._test_assert(v_r ->> 'status' = 'success', 'T8.30 face re-enrollment succeeds');
  SELECT count(*) INTO v_cnt FROM public.face_enrollments WHERE user_id = auth.uid();
  PERFORM public._test_assert(v_cnt = 1, 'T8.31 face re-enrollment replaces prior template (single row)');
  SELECT count(*) INTO v_cnt FROM public.face_enrollments WHERE user_id = auth.uid() AND is_current = true;
  PERFORM public._test_assert(v_cnt = 1, 'T8.32 exactly one current face template after re-enrollment');

  v_r := public.enroll_palm(public._test_open_palm_mirror(), 2, 1);
  PERFORM public._test_assert(v_r ->> 'status' = 'success', 'T8.32a palm re-enrollment succeeds');
  SELECT count(*) INTO v_cnt FROM public.palm_enrollments WHERE user_id = auth.uid();
  PERFORM public._test_assert(v_cnt = 1, 'T8.32b palm re-enrollment replaces prior template (single row)');

  -- Restore templates for later deletion tests.
  v_r := public.enroll_face(v_vec, 1, 3);
  PERFORM public._test_assert(v_r ->> 'status' = 'success', 'T8.33 face template restored');
  v_r := public.enroll_palm(public._test_open_palm(), 1, 1);
  PERFORM public._test_assert(v_r ->> 'status' = 'success', 'T8.33a palm template restored');

  -- Lookup by exact FacePay ID returns minimal recipient fields only.
  v_r := public.lookup_recipient(public._test_facepay_id('22222222-2222-4222-8222-222222222222'));
  PERFORM public._test_assert(v_r ->> 'status' = 'success' AND v_r -> 'recipient' ->> 'display_name' = 'Bob Test', 'T8.34 recipient lookup by FacePay ID works');
  PERFORM public._test_assert((v_r -> 'recipient' ->> 'role') = 'customer', 'T8.35 lookup returns role');
  PERFORM public._test_assert(
    (SELECT array_agg(k ORDER BY k) FROM jsonb_object_keys(v_r -> 'recipient') AS k)
      = ARRAY['business_category', 'business_name', 'display_name', 'facepay_id', 'merchant_id', 'role'],
    'T8.36 lookup returns only allowlisted recipient fields'
  );
  PERFORM public._test_assert(
    NOT ((v_r -> 'recipient') ?| ARRAY['id', 'user_id', 'email', 'phone', 'protected_embedding', 'protected_descriptor', 'similarity', 'face_enrolled', 'palm_enrolled', 'biometric_consent_at']),
    'T8.37 lookup exposes no email, user_id, template or consent data'
  );

  v_r := public.lookup_recipient(public._test_facepay_id('33333333-3333-4333-8333-333333333333'));
  PERFORM public._test_assert((v_r -> 'recipient' ->> 'display_name') = 'Test Cafe' AND (v_r -> 'recipient' ->> 'role') = 'merchant', 'T8.38 merchant lookup returns business display name');
  PERFORM public._test_assert((v_r -> 'recipient' ->> 'merchant_id') IS NOT NULL, 'T8.39 merchant lookup includes merchant_id');

  v_r := public.lookup_recipient('FP-NOTFOUND');
  PERFORM public._test_assert(v_r ->> 'code' = 'NOT_FOUND', 'T8.40 unknown recipient lookup returns NOT_FOUND');
END $$;

-- Bob confirms cross-user face lookup is revoked and RLS hides other templates.
SELECT set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222222', false);
DO $$
DECLARE
  v_r JSONB;
  v_cnt INTEGER;
  v_caught BOOLEAN := false;
BEGIN
  BEGIN
    PERFORM * FROM public.match_face_embedding(public._test_face_vector(1), 0.92, 3);
    RAISE EXCEPTION 'cross-user face lookup unexpectedly succeeded';
  EXCEPTION WHEN insufficient_privilege THEN
    v_caught := true;
  END;
  PERFORM public._test_assert(v_caught, 'T8.41 cross-user face lookup is revoked for customers');

  SELECT count(*) INTO v_cnt FROM public.face_enrollments WHERE user_id <> auth.uid();
  PERFORM public._test_assert(v_cnt = 0, 'T8.42 face_enrollments RLS hides other users');
  SELECT count(*) INTO v_cnt FROM public.palm_enrollments WHERE user_id <> auth.uid();
  PERFORM public._test_assert(v_cnt = 0, 'T8.43 palm_enrollments RLS hides other users');
  SELECT count(*) INTO v_cnt FROM public.profiles WHERE id <> auth.uid();
  PERFORM public._test_assert(v_cnt = 0, 'T8.44 profiles RLS hides other users');

  v_caught := false;
  BEGIN
    PERFORM * FROM public.payment_biometric_verifications LIMIT 1;
    RAISE EXCEPTION 'verification records unexpectedly selectable';
  EXCEPTION WHEN insufficient_privilege THEN
    v_caught := true;
  END;
  PERFORM public._test_assert(v_caught, 'T8.45 payment biometric verification records are not client-readable');
END $$;

-- Carol deletes her biometric data and consent is revoked.
SELECT set_config('request.jwt.claim.sub', '77777777-7777-4777-8777-777777777777', false);
DO $$
DECLARE
  v_r JSONB;
  v_cnt INTEGER;
  v_vec DOUBLE PRECISION[] := public._test_face_vector(1);
BEGIN
  v_r := public.delete_my_face();
  PERFORM public._test_assert(v_r ->> 'status' = 'success' AND (v_r ->> 'deleted_enrollments')::INTEGER >= 1 AND (v_r ->> 'deleted_palms')::INTEGER >= 1, 'T8.46 delete_my_face removes face and palm templates');
  PERFORM public._test_assert((SELECT face_enrolled FROM public.profiles WHERE id = auth.uid()) = false, 'T8.47 profile face_enrolled cleared after delete');
  PERFORM public._test_assert((SELECT palm_enrolled FROM public.profiles WHERE id = auth.uid()) = false, 'T8.47a profile palm_enrolled cleared after delete');
  PERFORM public._test_assert((SELECT biometric_consent_revoked_at FROM public.profiles WHERE id = auth.uid()) IS NOT NULL, 'T8.48 consent revoked timestamp recorded');

  SELECT count(*) INTO v_cnt FROM public.face_enrollments WHERE user_id = auth.uid();
  PERFORM public._test_assert(v_cnt = 0, 'T8.49 no face enrollment rows remain after delete');
  SELECT count(*) INTO v_cnt FROM public.palm_enrollments WHERE user_id = auth.uid();
  PERFORM public._test_assert(v_cnt = 0, 'T8.49a no palm enrollment rows remain after delete');

  v_r := public.verify_my_face(v_vec);
  PERFORM public._test_assert((v_r ->> 'matched')::BOOLEAN = false, 'T8.50 self-check after delete does not match');

  -- Re-enrollment requires fresh explicit consent after revocation.
  v_r := public.enroll_face(v_vec, 1, 3);
  PERFORM public._test_assert(v_r ->> 'code' = 'CONSENT_REQUIRED', 'T8.51 face re-enrollment after delete requires new consent');
  v_r := public.enroll_palm(public._test_open_palm(), 1, 1);
  PERFORM public._test_assert(v_r ->> 'code' = 'CONSENT_REQUIRED', 'T8.51a palm re-enrollment after delete requires new consent');

  -- Delete again is safe and idempotent.
  v_r := public.delete_my_face();
  PERFORM public._test_assert(v_r ->> 'status' = 'success' AND (v_r ->> 'deleted_enrollments')::INTEGER = 0 AND (v_r ->> 'deleted_palms')::INTEGER = 0, 'T8.52 delete_my_face is idempotent');

  -- Palm-only deletion keeps the face template; consent withdrawal removes both.
  v_r := public.give_biometric_consent('v1-re-enroll');
  PERFORM public._test_assert(v_r ->> 'status' = 'success', 'T8.53 fresh consent recorded after revocation');
  v_r := public.enroll_face(v_vec, 1, 3);
  PERFORM public._test_assert(v_r ->> 'status' = 'success', 'T8.53a face re-enrolled');
  v_r := public.enroll_palm(public._test_open_palm(), 1, 1);
  PERFORM public._test_assert(v_r ->> 'status' = 'success', 'T8.53b palm re-enrolled');

  v_r := public.delete_my_palm();
  PERFORM public._test_assert(v_r ->> 'status' = 'success' AND (v_r ->> 'deleted_palms')::INTEGER >= 1, 'T8.54 delete_my_palm removes palm template');
  PERFORM public._test_assert((SELECT palm_enrolled FROM public.profiles WHERE id = auth.uid()) = false AND (SELECT face_enrolled FROM public.profiles WHERE id = auth.uid()) = true, 'T8.55 palm-only delete keeps face enrollment');
  SELECT count(*) INTO v_cnt FROM public.palm_enrollments WHERE user_id = auth.uid();
  PERFORM public._test_assert(v_cnt = 0, 'T8.56 no palm rows remain after palm delete');
  SELECT count(*) INTO v_cnt FROM public.face_enrollments WHERE user_id = auth.uid();
  PERFORM public._test_assert(v_cnt = 1, 'T8.57 face row remains after palm-only delete');

  v_r := public.delete_my_face();
  PERFORM public._test_assert(v_r ->> 'status' = 'success' AND (v_r ->> 'deleted_enrollments')::INTEGER >= 1 AND (v_r ->> 'deleted_palms')::INTEGER = 0, 'T8.58 final delete_my_face removes remaining face template');
  v_r := public.delete_my_palm();
  PERFORM public._test_assert(v_r ->> 'status' = 'success' AND (v_r ->> 'deleted_palms')::INTEGER = 0, 'T8.59 delete_my_palm is idempotent');
END $$;

RESET ROLE;

-- ----------------------------------------------------------------------------
-- T11. Mandatory biometric authorization: setup, sequence, failure, replay,
--      expiry and one-time consumption (Carol, full verified payment)
-- ----------------------------------------------------------------------------
\echo '=== T11: mandatory biometric authorization ==='
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '77777777-7777-4777-8777-777777777777', false);

DO $$
DECLARE
  v_bob TEXT := public._test_facepay_id('22222222-2222-4222-8222-222222222222');
  v_r JSONB;
  v_intent JSONB;
  v_id UUID;
  v_challenge TEXT;
  v_key UUID := 'cccccccc-0000-4000-8000-000000000001';
BEGIN
  -- Consent and both templates are prerequisites before an intent can start.
  v_r := public.create_payment_intent(v_bob, 10, 'T11 mandatory biometric test', NULL);
  PERFORM public._test_assert(v_r ->> 'code' = 'CONSENT_REQUIRED', 'T11.1 intent creation requires biometric consent');

  v_r := public.give_biometric_consent('v1-t11');
  PERFORM public._test_assert(v_r ->> 'status' = 'success', 'T11.2 consent recorded for T11');

  v_r := public.create_payment_intent(v_bob, 10, 'T11 mandatory biometric test', NULL);
  PERFORM public._test_assert(v_r ->> 'code' = 'SETUP_REQUIRED', 'T11.3 intent creation requires face and palm enrollment');

  v_r := public.enroll_face(public._test_face_vector(1), 1, 3);
  PERFORM public._test_assert(v_r ->> 'status' = 'success', 'T11.4 face enrolled');

  v_r := public.create_payment_intent(v_bob, 10, 'T11 mandatory biometric test', NULL);
  PERFORM public._test_assert(v_r ->> 'code' = 'SETUP_REQUIRED', 'T11.5 intent creation still requires palm enrollment');

  v_r := public.enroll_palm(public._test_open_palm(), 1, 1);
  PERFORM public._test_assert(v_r ->> 'status' = 'success', 'T11.6 palm enrolled');

  v_r := public.create_payment_intent(v_bob, 10, 'T11 mandatory biometric test', NULL);
  PERFORM public._test_assert(v_r ->> 'status' = 'success', 'T11.7 intent created after full biometric setup');
  v_intent := v_r -> 'intent';
  v_id := (v_intent ->> 'id')::UUID;
  v_challenge := v_intent ->> 'challenge';
  PERFORM public._test_put('t11_intent', v_intent);

  -- Missing biometrics and out-of-order steps are rejected without moving funds.
  v_r := public.confirm_payment_intent(v_id, v_challenge, v_key);
  PERFORM public._test_assert(v_r ->> 'code' = 'BIOMETRIC_REQUIRED', 'T11.8 confirm without biometric proofs rejected');

  v_r := public.verify_payment_palm(v_id, public._test_open_palm());
  PERFORM public._test_assert(v_r ->> 'code' = 'BIOMETRIC_SEQUENCE', 'T11.9 palm before face rejected as sequence error');

  v_r := public.verify_payment_gesture(v_id, public._test_thumbs_up());
  PERFORM public._test_assert(v_r ->> 'code' = 'BIOMETRIC_SEQUENCE', 'T11.10 gesture before face rejected as sequence error');

  v_r := public.verify_payment_face(v_id, ARRAY[1.0, 2.0]);
  PERFORM public._test_assert(v_r ->> 'code' = 'INVALID_REQUEST', 'T11.11 malformed face embedding rejected');

  v_r := public.verify_payment_face(v_id, public._test_face_vector(2));
  PERFORM public._test_assert(v_r ->> 'code' = 'BIOMETRIC_FAILED', 'T11.12 failed face match rejected');
  v_r := public.verify_payment_palm(v_id, public._test_open_palm());
  PERFORM public._test_assert(v_r ->> 'code' = 'BIOMETRIC_SEQUENCE', 'T11.13 failed face did not record a proof');

  v_r := public.verify_payment_face(v_id, public._test_face_vector(1));
  PERFORM public._test_assert(v_r ->> 'status' = 'success' AND v_r ->> 'step' = 'face', 'T11.14 valid face proof recorded');

  v_r := public.verify_payment_palm(v_id, ARRAY[1.0, 2.0]);
  PERFORM public._test_assert(v_r ->> 'code' = 'INVALID_REQUEST', 'T11.15 malformed palm landmarks rejected');
  v_r := public.verify_payment_palm(v_id, public._test_fist());
  PERFORM public._test_assert(v_r ->> 'code' = 'BIOMETRIC_FAILED', 'T11.16 non-open palm rejected');
  v_r := public.verify_payment_palm(v_id, public._test_open_palm_mirror());
  PERFORM public._test_assert(v_r ->> 'code' = 'BIOMETRIC_FAILED', 'T11.17 mismatched palm rejected');

  v_r := public.verify_payment_palm(v_id, public._test_open_palm());
  PERFORM public._test_assert(v_r ->> 'status' = 'success' AND v_r ->> 'step' = 'palm', 'T11.18 valid palm proof recorded');

  v_r := public.verify_payment_gesture(v_id, ARRAY[1.0, 2.0]);
  PERFORM public._test_assert(v_r ->> 'code' = 'INVALID_REQUEST', 'T11.19 malformed gesture landmarks rejected');
  v_r := public.verify_payment_gesture(v_id, public._test_fist());
  PERFORM public._test_assert(v_r ->> 'code' = 'BIOMETRIC_FAILED', 'T11.20 invalid confirmation gesture rejected');

  v_r := public.verify_payment_gesture(v_id, public._test_thumbs_up());
  PERFORM public._test_assert(v_r ->> 'status' = 'success' AND v_r ->> 'gesture' = 'thumbs_up', 'T11.21 valid thumbs-up gesture proof recorded');

  -- Replay of each verification step is rejected.
  v_r := public.verify_payment_face(v_id, public._test_face_vector(1));
  PERFORM public._test_assert(v_r ->> 'code' = 'BIOMETRIC_REPLAY', 'T11.22 face proof replay rejected');
  v_r := public.verify_payment_palm(v_id, public._test_open_palm());
  PERFORM public._test_assert(v_r ->> 'code' = 'BIOMETRIC_REPLAY', 'T11.23 palm proof replay rejected');
  v_r := public.verify_payment_gesture(v_id, public._test_thumbs_up());
  PERFORM public._test_assert(v_r ->> 'code' = 'BIOMETRIC_REPLAY', 'T11.24 gesture proof replay rejected');

  -- Direct RPC/table bypass attempts fail and never move funds.
  BEGIN
    PERFORM public.transfer_fpc(v_bob, 10, 'cccccccc-0000-4000-8000-000000000099');
    RAISE EXCEPTION 'direct transfer unexpectedly succeeded';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  PERFORM public._test_assert(true, 'T11.25 direct transfer_fpc bypass is denied');

  PERFORM public._test_assert(public._test_balance(auth.uid()) = 1000, 'T11.26 Carol balance unchanged before confirmation');
  PERFORM public._test_assert(public._test_balance('22222222-2222-4222-8222-222222222222') = 650, 'T11.27 Bob balance unchanged before confirmation');
  PERFORM public._test_assert((SELECT count(*) FROM public.transactions WHERE from_user_id = auth.uid()) = 0, 'T11.28 no transaction exists before confirmation');
END $$;

-- Another customer cannot verify or confirm Carol's intent.
SELECT set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', false);
DO $$
DECLARE
  v_intent JSONB := public._test_get('t11_intent');
  v_id UUID := (v_intent ->> 'id')::UUID;
  v_r JSONB;
BEGIN
  v_r := public.verify_payment_face(v_id, public._test_face_vector(1));
  PERFORM public._test_assert(v_r ->> 'code' = 'NOT_FOUND', 'T11.29 another customer cannot verify face for this intent');
  v_r := public.verify_payment_palm(v_id, public._test_open_palm());
  PERFORM public._test_assert(v_r ->> 'code' = 'NOT_FOUND', 'T11.30 another customer cannot verify palm for this intent');
  v_r := public.verify_payment_gesture(v_id, public._test_thumbs_up());
  PERFORM public._test_assert(v_r ->> 'code' = 'NOT_FOUND', 'T11.31 another customer cannot verify gesture for this intent');
  v_r := public.confirm_payment_intent(v_id, v_intent ->> 'challenge', gen_random_uuid());
  PERFORM public._test_assert(v_r ->> 'code' = 'NOT_FOUND', 'T11.32 another customer cannot confirm this intent');
END $$;

-- Operator expires the face proof to exercise BIOMETRIC_EXPIRED (test only).
RESET ROLE;
UPDATE public.payment_biometric_verifications
   SET expires_at = now() - INTERVAL '1 second'
 WHERE intent_id = (public._test_get('t11_intent') ->> 'id')::UUID
   AND step = 'face';

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '77777777-7777-4777-8777-777777777777', false);
DO $$
DECLARE
  v_intent JSONB := public._test_get('t11_intent');
  v_id UUID := (v_intent ->> 'id')::UUID;
  v_challenge TEXT := v_intent ->> 'challenge';
  v_r JSONB;
BEGIN
  v_r := public.confirm_payment_intent(v_id, v_challenge, gen_random_uuid());
  PERFORM public._test_assert(v_r ->> 'code' = 'BIOMETRIC_EXPIRED' AND v_r ->> 'step' = 'face', 'T11.33 expired face proof blocks confirmation');
  PERFORM public._test_assert(public._test_balance(auth.uid()) = 1000, 'T11.34 expired proof confirm moved no funds');

  -- Repeating face deletes expired/later proofs; confirm requires all three again.
  v_r := public.verify_payment_face(v_id, public._test_face_vector(1));
  PERFORM public._test_assert(v_r ->> 'status' = 'success', 'T11.35 expired face proof can be replaced');
  v_r := public.confirm_payment_intent(v_id, v_challenge, gen_random_uuid());
  PERFORM public._test_assert(v_r ->> 'code' = 'BIOMETRIC_REQUIRED', 'T11.36 face replacement invalidated later palm/gesture proofs');

  v_r := public.verify_payment_palm(v_id, public._test_open_palm());
  PERFORM public._test_assert(v_r ->> 'status' = 'success', 'T11.37 palm proof re-recorded after face replacement');
END $$;

-- Operator expires the palm proof.
RESET ROLE;
UPDATE public.payment_biometric_verifications
   SET expires_at = now() - INTERVAL '1 second'
 WHERE intent_id = (public._test_get('t11_intent') ->> 'id')::UUID
   AND step = 'palm';

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '77777777-7777-4777-8777-777777777777', false);
DO $$
DECLARE
  v_intent JSONB := public._test_get('t11_intent');
  v_id UUID := (v_intent ->> 'id')::UUID;
  v_r JSONB;
BEGIN
  v_r := public.verify_payment_gesture(v_id, public._test_thumbs_up());
  PERFORM public._test_assert(v_r ->> 'code' = 'BIOMETRIC_EXPIRED' AND v_r ->> 'step' = 'palm', 'T11.38 expired palm proof blocks gesture verification');

  v_r := public.verify_payment_palm(v_id, public._test_open_palm());
  PERFORM public._test_assert(v_r ->> 'status' = 'success', 'T11.39 expired palm proof can be replaced');
  v_r := public.verify_payment_gesture(v_id, public._test_thumbs_up());
  PERFORM public._test_assert(v_r ->> 'status' = 'success', 'T11.40 gesture proof recorded after palm replacement');
END $$;

-- Operator expires the gesture proof.
RESET ROLE;
UPDATE public.payment_biometric_verifications
   SET expires_at = now() - INTERVAL '1 second'
 WHERE intent_id = (public._test_get('t11_intent') ->> 'id')::UUID
   AND step = 'gesture';

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '77777777-7777-4777-8777-777777777777', false);
DO $$
DECLARE
  v_intent JSONB := public._test_get('t11_intent');
  v_id UUID := (v_intent ->> 'id')::UUID;
  v_challenge TEXT := v_intent ->> 'challenge';
  v_key UUID := 'cccccccc-0000-4000-8000-000000000001';
  v_r JSONB;
  v_tx UUID;
  v_cnt INTEGER;
BEGIN
  v_r := public.confirm_payment_intent(v_id, v_challenge, gen_random_uuid());
  PERFORM public._test_assert(v_r ->> 'code' = 'BIOMETRIC_EXPIRED' AND v_r ->> 'step' = 'gesture', 'T11.41 expired gesture proof blocks confirmation');
  PERFORM public._test_assert(public._test_balance(auth.uid()) = 1000, 'T11.42 expired gesture confirm moved no funds');

  v_r := public.verify_payment_gesture(v_id, public._test_thumbs_up());
  PERFORM public._test_assert(v_r ->> 'status' = 'success', 'T11.43 expired gesture proof can be replaced');

  v_r := public.confirm_payment_intent(v_id, 'wrong-challenge', gen_random_uuid());
  PERFORM public._test_assert(v_r ->> 'code' = 'INTENT_STALE', 'T11.44 wrong challenge rejected after biometric proofs');
  PERFORM public._test_assert(public._test_balance(auth.uid()) = 1000, 'T11.45 wrong challenge did not consume proofs or move funds');

  v_r := public.confirm_payment_intent(v_id, v_challenge, v_key);
  PERFORM public._test_assert(v_r ->> 'status' = 'success' AND v_r ->> 'intent_status' = 'completed', 'T11.46 fully verified payment completes once');
  PERFORM public._test_assert((v_r ->> 'replayed')::BOOLEAN = false, 'T11.47 first confirmation not replayed');
  PERFORM public._test_assert((v_r ->> 'amount')::INTEGER = 10, 'T11.48 payment amount is 10');
  PERFORM public._test_assert((v_r ->> 'sender_balance')::INTEGER = 990, 'T11.49 Carol balance 1000 -> 990');
  PERFORM public._test_assert((v_r ->> 'recipient_balance')::INTEGER = 660, 'T11.50 Bob balance 650 -> 660');
  v_tx := (v_r ->> 'transaction_id')::UUID;
  PERFORM public._test_put('t11_tx', to_jsonb(v_tx));

  v_r := public.confirm_payment_intent(v_id, v_challenge, v_key);
  PERFORM public._test_assert(v_r ->> 'status' = 'success' AND (v_r ->> 'replayed')::BOOLEAN = true AND (v_r ->> 'transaction_id')::UUID = v_tx, 'T11.51 same-key replay returns original transaction');
  PERFORM public._test_assert(public._test_balance(auth.uid()) = 990, 'T11.52 replay did not debit Carol again');

  v_r := public.confirm_payment_intent(v_id, v_challenge, gen_random_uuid());
  PERFORM public._test_assert(v_r ->> 'code' = 'INTENT_ALREADY_USED', 'T11.53 completed intent rejects a new confirmation key');

  v_r := public.verify_payment_face(v_id, public._test_face_vector(1));
  PERFORM public._test_assert(v_r ->> 'code' = 'INTENT_ALREADY_USED', 'T11.54 consumed verification cannot be replayed on completed intent');

  SELECT count(*) INTO v_cnt FROM public.transactions WHERE from_user_id = auth.uid();
  PERFORM public._test_assert(v_cnt = 1, 'T11.55 Carol has exactly one transaction after replay attempts');
END $$;

-- Operator verifies one-time consumption and ledger entries for T11.
RESET ROLE;
DO $$
DECLARE
  v_intent_id UUID := (public._test_get('t11_intent') ->> 'id')::UUID;
  v_tx UUID := (public._test_get('t11_tx') #>> '{}')::UUID;
  v_cnt INTEGER;
  v_consumed INTEGER;
  v_entries INTEGER;
BEGIN
  SELECT count(*), count(*) FILTER (WHERE consumed_at IS NOT NULL)
    INTO v_cnt, v_consumed
    FROM public.payment_biometric_verifications WHERE intent_id = v_intent_id;
  PERFORM public._test_assert(v_cnt = 3 AND v_consumed = 3, 'T11.56 all three biometric proofs consumed exactly once');
  SELECT count(*) INTO v_entries FROM public.ledger_entries WHERE transaction_id = v_tx;
  PERFORM public._test_assert(v_entries = 2, 'T11.57 T11 payment wrote exactly two ledger entries');
  PERFORM public._test_assert((SELECT intent_id FROM public.transactions WHERE id = v_tx) = v_intent_id, 'T11.58 T11 transaction is linked to the intent');
END $$;

-- Carol removes her templates after T11 so only Alice/Bob remain enrolled.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '77777777-7777-4777-8777-777777777777', false);
DO $$
DECLARE
  v_r JSONB;
BEGIN
  v_r := public.delete_my_face();
  PERFORM public._test_assert(v_r ->> 'status' = 'success' AND (v_r ->> 'deleted_enrollments')::INTEGER >= 1 AND (v_r ->> 'deleted_palms')::INTEGER >= 1, 'T11.59 Carol biometric cleanup removes both templates');
  PERFORM public._test_assert(NOT (SELECT face_enrolled OR palm_enrolled FROM public.profiles WHERE id = auth.uid()), 'T11.60 Carol profile flags cleared after cleanup');
END $$;

RESET ROLE;

-- ----------------------------------------------------------------------------
-- T9. Participant receipts, admin read-only access, audit trail
-- ----------------------------------------------------------------------------
\echo '=== T9: receipts, admin read-only, audit ==='
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '', false);
DO $$
DECLARE
  v_r JSONB;
  v_tx UUID := (public._test_get('accept_tx') #>> '{}')::UUID;
BEGIN
  v_r := public.get_transaction_receipt(v_tx);
  PERFORM public._test_assert(v_r ->> 'code' = 'AUTH_REQUIRED', 'T9.1 unauthenticated receipt access rejected');
END $$;

-- Payer receipt view.
SELECT set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', false);
DO $$
DECLARE
  v_tx UUID := (public._test_get('accept_tx') #>> '{}')::UUID;
  v_ttx UUID := (public._test_get('accept_transfer_tx') #>> '{}')::UUID;
  v_r JSONB;
BEGIN
  v_r := public.get_transaction_receipt(v_tx);
  PERFORM public._test_assert(v_r ->> 'status' = 'success', 'T9.2 payer can read receipt');
  PERFORM public._test_assert(v_r -> 'transaction' ->> 'direction' = 'debit', 'T9.3 payer receipt direction debit');
  PERFORM public._test_assert(v_r -> 'transaction' ->> 'tx_status' = 'completed', 'T9.4 receipt transaction status completed');
  PERFORM public._test_assert((v_r -> 'transaction' ->> 'amount')::INTEGER = 300, 'T9.5 receipt amount 300');
  PERFORM public._test_assert(v_r -> 'transaction' ->> 'counterpart_name' = 'Test Cafe', 'T9.6 payer sees merchant business name');
  PERFORM public._test_assert(v_r -> 'transaction' ->> 'counterpart_facepay_id' = public._test_facepay_id('33333333-3333-4333-8333-333333333333'), 'T9.7 receipt shows counterpart FacePay ID');
  PERFORM public._test_assert(v_r -> 'transaction' ->> 'counterpart_role' = 'merchant', 'T9.8 receipt shows counterpart role');
  PERFORM public._test_assert((v_r -> 'transaction' ->> 'is_merchant_payment')::BOOLEAN = true, 'T9.9 receipt marks merchant payment');
  PERFORM public._test_assert(v_r -> 'transaction' ->> 'note' = 'Cafe order #1', 'T9.10 receipt shows bound note');
  PERFORM public._test_assert((v_r -> 'transaction' ->> 'reference') LIKE 'PI-%', 'T9.11 receipt uses intent reference');
  PERFORM public._test_assert(NOT ((v_r -> 'transaction') ?| ARRAY['challenge', 'intent_id', 'payer_user_id', 'email', 'phone']), 'T9.12 receipt omits internal fields');

  v_r := public.get_transaction_receipt(v_ttx);
  PERFORM public._test_assert(v_r -> 'transaction' ->> 'direction' = 'debit' AND v_r -> 'transaction' ->> 'counterpart_name' = 'Bob Test' AND v_r -> 'transaction' ->> 'counterpart_role' = 'customer', 'T9.13 customer-to-customer receipt shows counterpart');
  PERFORM public._test_assert((v_r -> 'transaction' ->> 'is_merchant_payment')::BOOLEAN = false, 'T9.14 customer transfer not marked merchant payment');
  PERFORM public._test_assert((v_r -> 'transaction' ->> 'reference') LIKE 'PI-%', 'T9.15 customer transfer receipt uses intent reference');
  PERFORM public._test_assert(v_r -> 'transaction' ->> 'note' = 'Acceptance transfer', 'T9.16 customer transfer receipt shows intent note');

  v_r := public.get_transaction_receipt('99999999-9999-4999-8999-999999999999');
  PERFORM public._test_assert(v_r ->> 'code' = 'NOT_FOUND', 'T9.17 unknown receipt returns NOT_FOUND');
END $$;

-- Merchant (payee) receipt view.
SELECT set_config('request.jwt.claim.sub', '33333333-3333-4333-8333-333333333333', false);
DO $$
DECLARE
  v_tx UUID := (public._test_get('accept_tx') #>> '{}')::UUID;
  v_r JSONB;
BEGIN
  v_r := public.get_transaction_receipt(v_tx);
  PERFORM public._test_assert(v_r -> 'transaction' ->> 'direction' = 'credit', 'T9.18 payee receipt direction credit');
  PERFORM public._test_assert(v_r -> 'transaction' ->> 'counterpart_name' = 'Alice Test', 'T9.19 merchant sees payer name');
  PERFORM public._test_assert(v_r -> 'transaction' ->> 'counterpart_facepay_id' = public._test_facepay_id('11111111-1111-4111-8111-111111111111'), 'T9.20 merchant sees payer FacePay ID');
  PERFORM public._test_assert(v_r -> 'transaction' ->> 'counterpart_role' = 'customer', 'T9.21 merchant receipt shows counterpart role');
END $$;

-- Bob sees his credit receipt but not Alice's merchant payment.
SELECT set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222222', false);
DO $$
DECLARE
  v_tx UUID := (public._test_get('accept_tx') #>> '{}')::UUID;
  v_ttx UUID := (public._test_get('accept_transfer_tx') #>> '{}')::UUID;
  v_r JSONB;
BEGIN
  v_r := public.get_transaction_receipt(v_ttx);
  PERFORM public._test_assert(v_r -> 'transaction' ->> 'direction' = 'credit' AND v_r -> 'transaction' ->> 'counterpart_name' = 'Alice Test', 'T9.22 customer payee receipt direction credit');
  PERFORM public._test_assert((v_r -> 'transaction' ->> 'amount')::INTEGER = 200, 'T9.23 Bob receipt amount 200');

  v_r := public.get_transaction_receipt(v_tx);
  PERFORM public._test_assert(v_r ->> 'code' = 'NOT_FOUND', 'T9.24 unrelated customer cannot read another payment receipt');

  -- Safe activity feed: only own transactions, only allowlisted fields.
  v_r := public.list_my_transactions(10);
  PERFORM public._test_assert(v_r ->> 'status' = 'success' AND jsonb_array_length(v_r -> 'transactions') = 4, 'T9.24a activity feed returns the four transactions of Bob');
  PERFORM public._test_assert(NOT EXISTS (
    SELECT 1 FROM jsonb_array_elements(v_r -> 'transactions') AS e
     WHERE e ->> 'direction' NOT IN ('debit', 'credit')
        OR (e ?| ARRAY['challenge', 'from_user_id', 'to_user_id', 'email', 'protected_embedding', 'protected_descriptor'])
  ), 'T9.24b activity feed entries expose only safe receipt fields');
  PERFORM public._test_assert(EXISTS (
    SELECT 1 FROM jsonb_array_elements(v_r -> 'transactions') AS e
     WHERE e ->> 'direction' = 'credit' AND (e ->> 'amount')::INTEGER = 200 AND e ->> 'counterpart_name' = 'Alice Test'
  ), 'T9.24c activity feed includes credit from Alice');
END $$;

-- Admin: read-only visibility across all tables + least-privilege enforcement.
SELECT set_config('request.jwt.claim.sub', '44444444-4444-4444-8444-444444444444', false);
DO $$
DECLARE
  v_r JSONB;
  v_cnt INTEGER;
  v_rows INTEGER;
  v_caught BOOLEAN;
  v_tx UUID := (public._test_get('accept_tx') #>> '{}')::UUID;
BEGIN
  PERFORM public._test_assert((SELECT count(*) FROM public.profiles) = 7, 'T9.25 admin can read all 7 profiles via RLS');
  SELECT count(*) INTO v_cnt FROM public.wallets;
  PERFORM public._test_assert(v_cnt = 7, 'T9.26 admin can read all 7 wallets');
  SELECT count(*) INTO v_cnt FROM public.transactions;
  PERFORM public._test_assert(v_cnt = 5, 'T9.27 admin can read all 5 committed transactions');
  SELECT count(*) INTO v_cnt FROM public.ledger_entries;
  PERFORM public._test_assert(v_cnt = 10, 'T9.28 admin can read all 10 ledger entries');
  SELECT count(*) INTO v_cnt FROM public.payment_intents;
  PERFORM public._test_assert(v_cnt = 12, 'T9.29 admin can read all 12 payment intents');
  SELECT count(*) INTO v_cnt FROM public.merchant_collection_requests;
  PERFORM public._test_assert(v_cnt >= 8, 'T9.30 admin can read all merchant collection requests');
  SELECT count(*) INTO v_cnt FROM public.audit_events;
  PERFORM public._test_assert(v_cnt > 20, 'T9.31 admin can read audit events');

  -- Admin reads are allowed; admin writes to protected data are not.
  v_r := public.get_payment_intent((public._test_get('accept_intent') ->> 'id')::UUID);
  PERFORM public._test_assert(v_r -> 'intent' ->> 'intent_status' = 'completed' AND v_r -> 'intent' ->> 'challenge' IS NULL, 'T9.32 admin can read intent status without challenge');

  v_r := public.get_transaction_receipt(v_tx);
  PERFORM public._test_assert(v_r -> 'transaction' ->> 'direction' = 'admin_view', 'T9.33 admin receipt uses non-participant view');

  UPDATE public.profiles SET full_name = 'Hacked by Admin' WHERE id = '11111111-1111-4111-8111-111111111111';
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  PERFORM public._test_assert(v_rows = 0, 'T9.34 admin cannot update another user profile');

  v_caught := false;
  BEGIN
    UPDATE public.profiles SET role = 'customer' WHERE id = auth.uid();
  EXCEPTION WHEN insufficient_privilege THEN
    v_caught := true;
  END;
  PERFORM public._test_assert(v_caught, 'T9.35 admin cannot change roles through the API');

  v_caught := false;
  BEGIN
    UPDATE public.wallets SET total_earned = 999999 WHERE user_id = auth.uid();
  EXCEPTION WHEN insufficient_privilege THEN
    v_caught := true;
  END;
  PERFORM public._test_assert(v_caught, 'T9.36 admin cannot write wallet balances directly');

  v_caught := false;
  BEGIN
    UPDATE public.transactions SET amount = 1 WHERE id = v_tx;
  EXCEPTION WHEN insufficient_privilege THEN
    v_caught := true;
  END;
  PERFORM public._test_assert(v_caught, 'T9.37 admin cannot modify transactions directly');

  v_caught := false;
  BEGIN
    DELETE FROM public.audit_events;
  EXCEPTION WHEN insufficient_privilege THEN
    v_caught := true;
  END;
  PERFORM public._test_assert(v_caught, 'T9.38 admin cannot delete audit events');

  -- Admin is not a payer or merchant.
  v_r := public.create_payment_intent(public._test_facepay_id('11111111-1111-4111-8111-111111111111'), 10, NULL, NULL);
  PERFORM public._test_assert(v_r ->> 'code' = 'FORBIDDEN_ROLE', 'T9.39 admin cannot create payment intents');

  v_r := public.create_collection_request(10, NULL, 15);
  PERFORM public._test_assert(v_r ->> 'code' = 'FORBIDDEN_ROLE', 'T9.40 admin cannot create merchant collection requests');

  v_r := public.enroll_face(ARRAY(SELECT 1.0::DOUBLE PRECISION FROM generate_series(1, 128)), 1, 3);
  PERFORM public._test_assert(v_r ->> 'code' IN ('FORBIDDEN_ROLE', 'CONSENT_REQUIRED'), 'T9.41 admin cannot enroll face demo');

  v_r := public.confirm_payment_intent((public._test_get('accept_intent') ->> 'id')::UUID, 'x', gen_random_uuid());
  PERFORM public._test_assert(v_r ->> 'code' = 'FORBIDDEN_ROLE', 'T9.42 admin cannot confirm payments');
END $$;

-- Attacker account (Mallory, tried to sign up as admin): still a plain customer
-- with no visibility into others' data and no privileged access.
SELECT set_config('request.jwt.claim.sub', '55555555-5555-4555-8555-555555555555', false);
DO $$
DECLARE
  v_cnt INTEGER;
  v_r JSONB;
BEGIN
  PERFORM public._test_assert((SELECT role FROM public.profiles WHERE id = auth.uid()) = 'customer', 'T9.43 attacker profile remains customer');
  PERFORM public._test_assert((SELECT count(*) FROM public.profiles) = 1, 'T9.44 attacker sees only own profile');
  SELECT count(*) INTO v_cnt FROM public.wallets;
  PERFORM public._test_assert(v_cnt = 1, 'T9.45 attacker sees only own wallet');
  SELECT count(*) INTO v_cnt FROM public.transactions;
  PERFORM public._test_assert(v_cnt = 0, 'T9.46 attacker sees zero transactions');
  SELECT count(*) INTO v_cnt FROM public.ledger_entries;
  PERFORM public._test_assert(v_cnt = 0, 'T9.47 attacker sees zero ledger entries');
  SELECT count(*) INTO v_cnt FROM public.payment_intents;
  PERFORM public._test_assert(v_cnt = 0, 'T9.48 attacker sees zero payment intents');
  SELECT count(*) INTO v_cnt FROM public.merchant_collection_requests;
  PERFORM public._test_assert(v_cnt = 0, 'T9.49 attacker sees zero merchant requests');
  SELECT count(*) INTO v_cnt FROM public.audit_events;
  PERFORM public._test_assert(v_cnt = 0, 'T9.50 attacker sees zero audit events');
  SELECT count(*) INTO v_cnt FROM public.face_enrollments;
  PERFORM public._test_assert(v_cnt = 0, 'T9.51 attacker sees zero face enrollments');

  v_r := public.get_payment_intent((public._test_get('accept_intent') ->> 'id')::UUID);
  PERFORM public._test_assert(v_r ->> 'code' = 'NOT_FOUND', 'T9.52 attacker cannot read victim intent');
  v_r := public.get_transaction_receipt((public._test_get('accept_tx') #>> '{}')::UUID);
  PERFORM public._test_assert(v_r ->> 'code' = 'NOT_FOUND', 'T9.53 attacker cannot read victim receipt');
  v_r := public.cancel_collection_request((public._test_get('accept_req') ->> 'id')::UUID);
  PERFORM public._test_assert(v_r ->> 'code' = 'NOT_FOUND', 'T9.54 attacker cannot cancel merchant request');
  v_r := public.cancel_payment_intent((public._test_get('accept_intent') ->> 'id')::UUID);
  PERFORM public._test_assert(v_r ->> 'code' = 'NOT_FOUND', 'T9.55 attacker cannot cancel victim intent');

  v_r := public.list_my_transactions(10);
  PERFORM public._test_assert(v_r ->> 'status' = 'success' AND jsonb_array_length(v_r -> 'transactions') = 0, 'T9.55a attacker activity feed is empty');
END $$;

RESET ROLE;

-- Audit-trail completeness and data minimisation (operator view).
DO $$
DECLARE
  v_types TEXT[];
  v_bad INTEGER;
  v_cnt INTEGER;
BEGIN
  SELECT array_agg(DISTINCT event_type) INTO v_types FROM public.audit_events;
  PERFORM public._test_assert(v_types @> ARRAY[
    'payment_intent.created', 'payment_intent.completed', 'payment_intent.failed',
    'payment_intent.cancelled', 'payment_intent.expired', 'payment_intent.confirm_denied',
    'transfer.completed', 'merchant_request.created', 'merchant_request.completed',
    'merchant_request.cancelled', 'biometric.consent_given', 'biometric.face_enrolled',
    'biometric.palm_enrolled', 'biometric.palm_deleted', 'biometric.deleted',
    'payment_biometric.face_verified', 'payment_biometric.palm_verified',
    'payment_biometric.gesture_verified', 'payment_biometric.face_denied',
    'payment_biometric.palm_denied', 'payment_biometric.gesture_denied'
  ], 'T9.56 audit trail includes all lifecycle and biometric event types');

  SELECT count(*) INTO v_bad FROM public.audit_events
   WHERE metadata::TEXT ILIKE '%challenge%'
      OR metadata::TEXT ILIKE '%protected_embedding%'
      OR metadata::TEXT ILIKE '%protected_descriptor%'
      OR metadata::TEXT ILIKE '%similarity%'
      OR metadata::TEXT ILIKE '%@test.local%';
  PERFORM public._test_assert(v_bad = 0, 'T9.57 audit metadata never stores challenges, templates, similarity or emails');

  SELECT count(*) INTO v_cnt FROM public.audit_events WHERE outcome = 'denied';
  PERFORM public._test_assert(v_cnt = 16, 'T9.58 denied attempts are audited (challenge, biometric, sequence and expiry failures)');

  SELECT count(*) INTO v_cnt FROM public.audit_events a
   WHERE a.actor_user_id = '55555555-5555-4555-8555-555555555555';
  PERFORM public._test_assert(v_cnt = 0, 'T9.59 attacker actions never executed privileged operations');

  SELECT count(*) INTO v_cnt FROM public.audit_events
   WHERE event_type = 'payment_intent.completed' AND outcome = 'success';
  PERFORM public._test_assert(v_cnt = 5, 'T9.60 exactly five completed intents were audited');

  SELECT count(*) INTO v_cnt FROM public.audit_events
   WHERE event_type = 'transfer.completed';
  PERFORM public._test_assert(v_cnt = 5, 'T9.61 all five committed transfers were audited');

  PERFORM public._test_assert(NOT EXISTS (
    SELECT 1 FROM public.profiles WHERE full_name = 'Hacked by Admin' OR full_name = 'Hacked Alice'
  ), 'T9.62 attempted profile tampering never persisted');
END $$;

-- ----------------------------------------------------------------------------
-- T10. Global invariants: wallets, ledger, intents, requests, idempotency
-- ----------------------------------------------------------------------------
\echo '=== T10: ledger and state invariants ==='
RESET ROLE;
DO $$
DECLARE
  v_bad INTEGER;
  v_cnt INTEGER;
  v_total BIGINT;
BEGIN
  -- Wallets: generated balance formula holds and no balance went negative.
  SELECT count(*) INTO v_bad FROM public.wallets
   WHERE balance <> total_earned - total_spent OR balance < 0;
  PERFORM public._test_assert(v_bad = 0, 'T10.1 every wallet balance = total_earned - total_spent and is non-negative');

  SELECT count(*) INTO v_cnt FROM public.wallets;
  PERFORM public._test_assert(v_cnt = 7, 'T10.2 exactly seven wallets exist');
  SELECT sum(balance) INTO v_total FROM public.wallets;
  PERFORM public._test_assert(v_total = 4500, 'T10.3 total FPC conserved at 4500 after operator baseline adjustments');

  -- Every transaction is completed, positive, and has exactly one matching
  -- debit entry (sender) and one matching credit entry (recipient).
  SELECT count(*) INTO v_bad
    FROM public.transactions t
   WHERE t.status <> 'completed'
      OR t.amount <= 0
      OR (SELECT count(*) FROM public.ledger_entries le WHERE le.transaction_id = t.id) <> 2
      OR (SELECT COALESCE(sum(le.amount), 0) FROM public.ledger_entries le
           WHERE le.transaction_id = t.id AND le.entry_type = 'debit') <> t.amount
      OR (SELECT COALESCE(sum(le.amount), 0) FROM public.ledger_entries le
           WHERE le.transaction_id = t.id AND le.entry_type = 'credit') <> t.amount
      OR (SELECT count(*) FROM public.ledger_entries le
           WHERE le.transaction_id = t.id AND le.entry_type = 'debit'
             AND le.user_id = t.from_user_id
             AND le.wallet_id = (SELECT w.id FROM public.wallets w WHERE w.user_id = t.from_user_id)) <> 1
      OR (SELECT count(*) FROM public.ledger_entries le
           WHERE le.transaction_id = t.id AND le.entry_type = 'credit'
             AND le.user_id = t.to_user_id
             AND le.wallet_id = (SELECT w.id FROM public.wallets w WHERE w.user_id = t.to_user_id)) <> 1;
  PERFORM public._test_assert(v_bad = 0, 'T10.4 every transaction has exactly one matching debit and credit ledger entry');

  -- No orphan or zero-value ledger entries.
  SELECT count(*) INTO v_bad
    FROM public.ledger_entries le
    LEFT JOIN public.transactions t ON t.id = le.transaction_id
   WHERE t.id IS NULL OR le.amount <= 0 OR le.wallet_id IS NULL OR le.user_id IS NULL;
  PERFORM public._test_assert(v_bad = 0, 'T10.5 no orphan or non-positive ledger entries');

  -- Merchant metadata on transactions matches recipient role.
  SELECT count(*) INTO v_bad
    FROM public.transactions t
    JOIN public.profiles p ON p.id = t.to_user_id
   WHERE (p.role = 'merchant') <> (t.merchant_id IS NOT NULL)
      OR (t.merchant_id IS NOT NULL AND t.merchant_id <> t.to_user_id);
  PERFORM public._test_assert(v_bad = 0, 'T10.6 transaction merchant_id set iff recipient is that merchant');

  -- Per-user reconciliation against known baseline balances.
  SELECT count(*) INTO v_bad
    FROM (VALUES
      ('11111111-1111-4111-8111-111111111111'::UUID, 1000),
      ('22222222-2222-4222-8222-222222222222'::UUID, 500),
      ('33333333-3333-4333-8333-333333333333'::UUID, 0),
      ('44444444-4444-4444-8444-444444444444'::UUID, 1000),
      ('55555555-5555-4555-8555-555555555555'::UUID, 1000),
      ('66666666-6666-4666-8666-666666666666'::UUID, 0),
      ('77777777-7777-4777-8777-777777777777'::UUID, 1000)
    ) AS baseline(uid, base_earned)
    JOIN public.wallets w ON w.user_id = baseline.uid
    LEFT JOIN (
      SELECT le.user_id,
             COALESCE(sum(le.amount) FILTER (WHERE le.entry_type = 'debit'), 0) AS debits,
             COALESCE(sum(le.amount) FILTER (WHERE le.entry_type = 'credit'), 0) AS credits
        FROM public.ledger_entries le
       GROUP BY le.user_id
    ) l ON l.user_id = baseline.uid
   WHERE w.total_spent <> COALESCE(l.debits, 0)
      OR w.total_earned <> baseline.base_earned + COALESCE(l.credits, 0)
      OR w.balance <> baseline.base_earned + COALESCE(l.credits, 0) - COALESCE(l.debits, 0);
  PERFORM public._test_assert(v_bad = 0, 'T10.7 per-user ledger totals reconcile with wallet totals and balances');

  PERFORM public._test_assert(public._test_balance('11111111-1111-4111-8111-111111111111') = 525, 'T10.8 final Alice balance = 525 (1000 - 200 - 300 + 25)');
  PERFORM public._test_assert(public._test_balance('22222222-2222-4222-8222-222222222222') = 660, 'T10.9 final Bob balance = 660 (500 + 200 - 25 - 25 + 10)');
  PERFORM public._test_assert(public._test_balance('33333333-3333-4333-8333-333333333333') = 325, 'T10.10 final merchant balance = 325 (300 + 25)');
  PERFORM public._test_assert(public._test_balance('44444444-4444-4444-8444-444444444444') = 1000, 'T10.11 admin balance untouched at 1000');
  PERFORM public._test_assert(public._test_balance('55555555-5555-4555-8555-555555555555') = 1000, 'T10.12 attacker balance untouched at 1000');
  PERFORM public._test_assert(public._test_balance('66666666-6666-4666-8666-666666666666') = 0, 'T10.13 second merchant balance unchanged at 0');
  PERFORM public._test_assert(public._test_balance('77777777-7777-4777-8777-777777777777') = 990, 'T10.13a final Carol balance = 990 (1000 - 10)');

  -- Intent <-> transaction consistency.
  SELECT count(*) INTO v_bad
    FROM public.transactions t
    JOIN public.payment_intents i ON i.id = t.intent_id
   WHERE i.status <> 'completed'
      OR i.completed_transaction_id IS DISTINCT FROM t.id
      OR i.amount <> t.amount
      OR i.payer_user_id <> t.from_user_id
      OR i.payee_user_id <> t.to_user_id;
  PERFORM public._test_assert(v_bad = 0, 'T10.14 intent-linked transactions match intent payer, payee, amount and status');

  SELECT count(*) INTO v_bad
    FROM public.payment_intents i
   WHERE (i.status = 'completed') <> (i.completed_transaction_id IS NOT NULL);
  PERFORM public._test_assert(v_bad = 0, 'T10.15 only completed intents hold a completed transaction');

  SELECT count(*) INTO v_bad
    FROM public.payment_intents i
   WHERE i.status = 'completed'
     AND NOT EXISTS (
       SELECT 1 FROM public.transactions t WHERE t.id = i.completed_transaction_id AND t.intent_id = i.id
     );
  PERFORM public._test_assert(v_bad = 0, 'T10.16 every completed intent has its matching transaction');

  SELECT count(*) INTO v_cnt FROM public.payment_intents WHERE status = 'completed';
  PERFORM public._test_assert(v_cnt = 5, 'T10.17 exactly five intents completed');

  SELECT count(*) INTO v_cnt FROM public.payment_intents;
  PERFORM public._test_assert(v_cnt = 12, 'T10.18 exactly twelve intents recorded across all paths');

  SELECT count(*) INTO v_cnt FROM public.payment_intents WHERE status = 'failed' AND failure_code IS NOT NULL;
  PERFORM public._test_assert(v_cnt = 3, 'T10.19 three failed intents carry machine-readable failure codes');

  SELECT count(*) INTO v_cnt FROM public.payment_intents WHERE status = 'expired';
  PERFORM public._test_assert(v_cnt = 3, 'T10.20 three intents expired');

  SELECT count(*) INTO v_cnt FROM public.payment_intents WHERE status = 'cancelled';
  PERFORM public._test_assert(v_cnt = 1, 'T10.21 one intent cancelled');

  SELECT count(*) INTO v_cnt FROM public.transactions WHERE intent_id IS NULL;
  PERFORM public._test_assert(v_cnt = 0, 'T10.22 no legacy intent-less transaction exists');

  -- Merchant request consistency.
  SELECT count(*) INTO v_bad
    FROM public.merchant_collection_requests r
   WHERE (r.status = 'completed') <> (r.completed_transaction_id IS NOT NULL);
  PERFORM public._test_assert(v_bad = 0, 'T10.23 only completed requests hold a completed transaction');

  SELECT count(*) INTO v_bad
    FROM public.merchant_collection_requests r
    JOIN public.transactions t ON t.id = r.completed_transaction_id
   WHERE t.merchant_id <> r.merchant_id OR t.to_user_id <> r.merchant_id OR t.amount <> r.amount;
  PERFORM public._test_assert(v_bad = 0, 'T10.24 completed request transaction matches merchant and request amount');

  SELECT count(*) INTO v_cnt FROM public.merchant_collection_requests WHERE status = 'completed';
  PERFORM public._test_assert(v_cnt = 1, 'T10.25 exactly one request completed');
  SELECT count(*) INTO v_cnt FROM public.merchant_collection_requests WHERE status = 'cancelled';
  PERFORM public._test_assert(v_cnt = 2, 'T10.26 exactly two requests cancelled');
  SELECT count(*) INTO v_cnt FROM public.merchant_collection_requests WHERE status = 'expired';
  PERFORM public._test_assert(v_cnt = 2, 'T10.27 exactly two requests expired');

  -- Idempotency uniqueness per sender is held at the table level.
  SELECT count(*) INTO v_bad
    FROM (SELECT from_user_id, idempotency_key FROM public.transactions
           GROUP BY from_user_id, idempotency_key HAVING count(*) > 1) d;
  PERFORM public._test_assert(v_bad = 0, 'T10.28 no duplicate (payer, idempotency_key) rows exist');

  -- Only Alice and Bob keep mandatory current templates; Carol removed hers.
  SELECT count(*) INTO v_cnt FROM public.face_enrollments;
  PERFORM public._test_assert(v_cnt = 2, 'T10.29 exactly two current face templates remain (Alice, Bob)');
  SELECT count(*) INTO v_cnt FROM public.palm_enrollments;
  PERFORM public._test_assert(v_cnt = 2, 'T10.29a exactly two current palm templates remain (Alice, Bob)');
  SELECT count(*) INTO v_cnt FROM public.profiles WHERE face_enrolled OR palm_enrolled;
  PERFORM public._test_assert(v_cnt = 2, 'T10.29b only enrolled customers have biometric profile flags set');
END $$;

-- Final evidence snapshot.
SELECT 'final_state' AS evidence,
       (SELECT count(*) FROM public.transactions) AS transactions,
       (SELECT count(*) FROM public.ledger_entries) AS ledger_entries,
       (SELECT sum(amount) FROM public.transactions) AS total_moved_fpc,
       (SELECT count(*) FROM public.payment_intents) AS intents,
       (SELECT count(*) FROM public.merchant_collection_requests) AS collection_requests,
       (SELECT count(*) FROM public.audit_events) AS audit_events;

