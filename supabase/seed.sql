-- ============================================================================
-- FacePay: Seed Demo Data
-- Run this in the Supabase SQL Editor AFTER reset_and_init.sql.
--
-- Creates 6 confirmed demo users (password for all: Password123!):
--   Admin:    admin@facepay.demo     (FP-ADMIN001)
--   Customer: alice@facepay.demo     (FP-ALICE001, 1000 FPC)
--   Customer: bob@facepay.demo       (FP-BOB00002,  500 FPC)
--   Customer: charlie@facepay.demo   (FP-CHARLIE3,  250 FPC)
--   Merchant: coffee@facepay.demo    (FP-COFFEE01, MER-COFFEE01, 200 FPC)
--   Merchant: books@facepay.demo     (FP-BOOKS002, MER-BOOKS002, 150 FPC)
-- ============================================================================

DO $$
DECLARE
  v_admin_id   UUID := '11111111-1111-4111-8111-111111111111';
  v_alice_id   UUID := '22222222-2222-4222-8222-222222222222';
  v_bob_id     UUID := '33333333-3333-4333-8333-333333333333';
  v_charlie_id UUID := '44444444-4444-4444-8444-444444444444';
  v_coffee_id  UUID := '55555555-5555-4555-8555-555555555555';
  v_books_id   UUID := '66666666-6666-4666-8666-666666666666';

  v_pw_hash TEXT := crypt('Password123!', gen_salt('bf'));

  v_alice_wallet   UUID;
  v_bob_wallet     UUID;
  v_charlie_wallet UUID;
  v_coffee_wallet  UUID;
  v_books_wallet   UUID;

  v_tx1 UUID := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1';
  v_tx2 UUID := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2';
  v_tx3 UUID := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3';
BEGIN
  -- 1. Insert auth.users (the on_auth_user_created trigger auto-creates profiles + wallets)
  INSERT INTO auth.users (
    id, instance_id, aud, role, email, encrypted_password,
    email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
    created_at, updated_at, confirmation_token, recovery_token, email_change_token_new, email_change
  ) VALUES
    (
      v_admin_id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
      'admin@facepay.demo', v_pw_hash, now(),
      '{"provider":"email","providers":["email"]}'::jsonb,
      '{"full_name":"FacePay Admin","phone":"+91-9000000001","role":"admin"}'::jsonb,
      now(), now(), '', '', '', ''
    ),
    (
      v_alice_id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
      'alice@facepay.demo', v_pw_hash, now(),
      '{"provider":"email","providers":["email"]}'::jsonb,
      '{"full_name":"Alice Sharma","phone":"+91-9000000002","role":"customer"}'::jsonb,
      now(), now(), '', '', '', ''
    ),
    (
      v_bob_id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
      'bob@facepay.demo', v_pw_hash, now(),
      '{"provider":"email","providers":["email"]}'::jsonb,
      '{"full_name":"Bob Verma","phone":"+91-9000000003","role":"customer"}'::jsonb,
      now(), now(), '', '', '', ''
    ),
    (
      v_charlie_id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
      'charlie@facepay.demo', v_pw_hash, now(),
      '{"provider":"email","providers":["email"]}'::jsonb,
      '{"full_name":"Charlie Reddy","phone":"+91-9000000004","role":"customer"}'::jsonb,
      now(), now(), '', '', '', ''
    ),
    (
      v_coffee_id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
      'coffee@facepay.demo', v_pw_hash, now(),
      '{"provider":"email","providers":["email"]}'::jsonb,
      '{"full_name":"Rohan Mehta","phone":"+91-9000000005","role":"merchant","business_name":"Brew & Bean Cafe","business_category":"Food & Beverage"}'::jsonb,
      now(), now(), '', '', '', ''
    ),
    (
      v_books_id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
      'books@facepay.demo', v_pw_hash, now(),
      '{"provider":"email","providers":["email"]}'::jsonb,
      '{"full_name":"Meera Nair","phone":"+91-9000000006","role":"merchant","business_name":"PageTurner Books","business_category":"Retail"}'::jsonb,
      now(), now(), '', '', '', ''
    )
  ON CONFLICT (id) DO NOTHING;

  -- 2. Insert auth.identities so email/password sign-in works
  INSERT INTO auth.identities (
    id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at
  )
  SELECT
    u.id,
    u.id,
    u.email,
    jsonb_build_object('sub', u.id::TEXT, 'email', u.email),
    'email',
    now(),
    now(),
    now()
  FROM auth.users u
  WHERE u.id IN (v_admin_id, v_alice_id, v_bob_id, v_charlie_id, v_coffee_id, v_books_id)
  ON CONFLICT DO NOTHING;

  -- 3. Assign deterministic FacePay IDs & Merchant IDs for easy testing
  UPDATE public.profiles SET facepay_id = 'FP-ADMIN001' WHERE id = v_admin_id;
  UPDATE public.profiles SET facepay_id = 'FP-ALICE001', face_enrolled = true WHERE id = v_alice_id;
  UPDATE public.profiles SET facepay_id = 'FP-BOB00002', face_enrolled = true WHERE id = v_bob_id;
  UPDATE public.profiles SET facepay_id = 'FP-CHARLIE3', face_enrolled = true WHERE id = v_charlie_id;
  UPDATE public.profiles SET facepay_id = 'FP-COFFEE01', merchant_id = 'MER-COFFEE01', face_enrolled = true WHERE id = v_coffee_id;
  UPDATE public.profiles SET facepay_id = 'FP-BOOKS002', merchant_id = 'MER-BOOKS002', face_enrolled = true WHERE id = v_books_id;

  -- 4. Seed sample 128-dim normalized face embeddings for face recognition testing
  INSERT INTO public.face_enrollments (user_id, protected_embedding, model_version, sample_count, is_current)
  VALUES
    (v_alice_id,   (SELECT array_agg(CASE WHEN i = 1 THEN 1.0::FLOAT8 ELSE 0.0::FLOAT8 END) FROM generate_series(1, 128) i), 1, 3, true),
    (v_bob_id,     (SELECT array_agg(CASE WHEN i = 2 THEN 1.0::FLOAT8 ELSE 0.0::FLOAT8 END) FROM generate_series(1, 128) i), 1, 3, true),
    (v_charlie_id, (SELECT array_agg(CASE WHEN i = 3 THEN 1.0::FLOAT8 ELSE 0.0::FLOAT8 END) FROM generate_series(1, 128) i), 1, 3, true),
    (v_coffee_id,  (SELECT array_agg(CASE WHEN i = 4 THEN 1.0::FLOAT8 ELSE 0.0::FLOAT8 END) FROM generate_series(1, 128) i), 1, 3, true),
    (v_books_id,   (SELECT array_agg(CASE WHEN i = 5 THEN 1.0::FLOAT8 ELSE 0.0::FLOAT8 END) FROM generate_series(1, 128) i), 1, 3, true)
  ON CONFLICT DO NOTHING;

  -- 5. Fetch wallet IDs
  SELECT id INTO v_alice_wallet   FROM public.wallets WHERE user_id = v_alice_id;
  SELECT id INTO v_bob_wallet     FROM public.wallets WHERE user_id = v_bob_id;
  SELECT id INTO v_charlie_wallet FROM public.wallets WHERE user_id = v_charlie_id;
  SELECT id INTO v_coffee_wallet  FROM public.wallets WHERE user_id = v_coffee_id;
  SELECT id INTO v_books_wallet   FROM public.wallets WHERE user_id = v_books_id;

  -- 6. Seed starting balances (Alice: 1000, Bob: 500, Charlie: 250, Coffee: 200, Books: 150)
  UPDATE public.wallets SET total_earned = 1000, total_spent = 0, updated_at = now() WHERE id = v_alice_wallet;
  UPDATE public.wallets SET total_earned = 500,  total_spent = 0, updated_at = now() WHERE id = v_bob_wallet;
  UPDATE public.wallets SET total_earned = 250,  total_spent = 0, updated_at = now() WHERE id = v_charlie_wallet;
  UPDATE public.wallets SET total_earned = 200,  total_spent = 0, updated_at = now() WHERE id = v_coffee_wallet;
  UPDATE public.wallets SET total_earned = 150,  total_spent = 0, updated_at = now() WHERE id = v_books_wallet;

  -- 7. Seed sample completed transactions with paired debit & credit ledger entries
  -- TX1: Alice -> Brew & Bean Cafe (120 FPC)
  INSERT INTO public.transactions (id, from_user_id, to_user_id, merchant_id, amount, status, face_match_confidence, gesture_verified, idempotency_key)
  VALUES (v_tx1, v_alice_id, v_coffee_id, v_coffee_id, 120, 'success', 0.96, true, 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1')
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.ledger_entries (transaction_id, wallet_id, user_id, entry_type, amount, description)
  VALUES
    (v_tx1, v_alice_wallet,  v_alice_id,  'debit',  120, 'FPC transfer to FP-COFFEE01'),
    (v_tx1, v_coffee_wallet, v_coffee_id, 'credit', 120, 'FPC transfer from FP-ALICE001')
  ON CONFLICT DO NOTHING;

  UPDATE public.wallets SET total_spent  = total_spent  + 120 WHERE id = v_alice_wallet;
  UPDATE public.wallets SET total_earned = total_earned + 120 WHERE id = v_coffee_wallet;

  -- TX2: Bob -> Charlie (50 FPC)
  INSERT INTO public.transactions (id, from_user_id, to_user_id, merchant_id, amount, status, face_match_confidence, gesture_verified, idempotency_key)
  VALUES (v_tx2, v_bob_id, v_charlie_id, NULL, 50, 'success', 0.94, true, 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2')
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.ledger_entries (transaction_id, wallet_id, user_id, entry_type, amount, description)
  VALUES
    (v_tx2, v_bob_wallet,     v_bob_id,     'debit',  50, 'FPC transfer to FP-CHARLIE3'),
    (v_tx2, v_charlie_wallet, v_charlie_id, 'credit', 50, 'FPC transfer from FP-BOB00002')
  ON CONFLICT DO NOTHING;

  UPDATE public.wallets SET total_spent  = total_spent  + 50 WHERE id = v_bob_wallet;
  UPDATE public.wallets SET total_earned = total_earned + 50 WHERE id = v_charlie_wallet;

  -- TX3: Charlie -> PageTurner Books (75 FPC)
  INSERT INTO public.transactions (id, from_user_id, to_user_id, merchant_id, amount, status, face_match_confidence, gesture_verified, idempotency_key)
  VALUES (v_tx3, v_charlie_id, v_books_id, v_books_id, 75, 'success', 0.92, true, 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb3')
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.ledger_entries (transaction_id, wallet_id, user_id, entry_type, amount, description)
  VALUES
    (v_tx3, v_charlie_wallet, v_charlie_id, 'debit',  75, 'FPC transfer to FP-BOOKS002'),
    (v_tx3, v_books_wallet,   v_books_id,   'credit', 75, 'FPC transfer from FP-CHARLIE3')
  ON CONFLICT DO NOTHING;

  UPDATE public.wallets SET total_spent  = total_spent  + 75 WHERE id = v_charlie_wallet;
  UPDATE public.wallets SET total_earned = total_earned + 75 WHERE id = v_books_wallet;
END $$;
