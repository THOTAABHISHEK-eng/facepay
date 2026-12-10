-- Secure FPC transfer function
-- Derives sender from auth.uid(), accepts recipient_facepay_id, amount, idempotency_key
CREATE OR REPLACE FUNCTION public.transfer_fpc(
  recipient_facepay_id TEXT,
  amount BIGINT,
  idempotency_key UUID
)
RETURNS JSON AS $$
DECLARE
  sender_uuid UUID;
  sender_facepay_id TEXT;
  recipient_uuid UUID;
  recipient_facepay_id_check TEXT;
  sender_wallet_id UUID;
  recipient_wallet_id UUID;
  sender_current_balance INTEGER;
  recipient_current_balance INTEGER;
  transfer_result JSON;
BEGIN
  -- Validate idempotency_key
  IF idempotency_key IS NULL THEN
    RETURN jsonb_build_object('status', 'error', 'message', 'Idempotency key required');
  END IF;

  -- Check for existing transfer with same idempotency key (enforced by unique constraint)
  PERFORM * FROM public.transactions WHERE idempotency_key = idempotency_key LIMIT 1;
  IF FOUND THEN
    RETURN jsonb_build_object('status', 'success', 'transaction_id', NULL::UUID, 'message', 'Idempotent: existing transfer already recorded');
  END IF;

  -- Require authenticated sender is a customer
  SELECT id, facepay_id INTO sender_uuid, sender_faceplay_id
  FROM public.profiles
  WHERE id = auth.uid() AND role = 'customer';

  IF sender_uuid IS NULL THEN
    RETURN jsonb_build_object('status', 'error', 'message', 'Only authenticated customers can send FPC');
  END IF;

  -- Resolve recipient by FacePay ID (customer or merchant permitted)
  SELECT id, facepay_id INTO recipient_uuid, recipient_faceplay_id_check
  FROM public.profiles
  WHERE facepay_id = recipient_facepay_id;

  IF recipient_uuid IS NULL THEN
    RETURN jsonb_build_object('status', 'error', 'message', 'Recipient not found');
  END IF;

  -- Reject self-transfer
  IF sender_uuid = recipient_uuid THEN
    RETURN jsonb_build_object('status', 'error', 'message', 'Cannot send FPC to yourself');
  END IF;

  -- Validate amount: must be positive
  IF amount IS NULL OR amount <= 0 THEN
    RETURN jsonb_build_object('status', 'error', 'message', 'Amount must be a positive integer');
  END IF;

  -- Get wallet IDs and current balances using deterministic lock order
  IF sender_uuid < recipient_uuid THEN
    PERFORM pg_advisory_xact_lock(sender_uuid::integer, 1);
    PERFORM pg_advisory_xact_lock(recipient_uuid::integer, 1);
  ELSE
    PERFORM pg_advisory_xact_lock(recipient_uuid::integer, 1);
    PERFORM pg_advisory_xact_lock(sender_uuid::integer, 1);
  END IF;

  -- Get wallet details and calculate balances (total_earned - total_spent)
  SELECT id, total_earned, total_spent INTO sender_wallet_id, sender_current_balance
  FROM public.wallets WHERE user_id = sender_uuid;

  SELECT id, total_earned, total_spent INTO recipient_wallet_id, recipient_current_balance
  FROM public.wallets WHERE user_id = recipient_uuid;

  IF sender_wallet_id IS NULL THEN
    RETURN jsonb_build_object('status', 'error', 'message', 'Sender wallet not found');
  END IF;

  IF recipient_wallet_id IS NULL THEN
    RETURN jsonb_build_object('status', 'error', 'message', 'Recipient wallet not found');
  END IF;

  -- Use derived balance from wallets table
  IF (sender_current_balance - sender_current_balance < amount) THEN
    -- Actually check: total_earned - total_spent < amount
    IF ((SELECT total_earned FROM public.wallets WHERE id = sender_wallet_id) - (SELECT total_spent FROM public.wallets WHERE id = sender_wallet_id) < amount) THEN
      RETURN jsonb_build_object('status', 'error', 'message', 'Insufficient FPC balance');
    END IF;
  END IF;

  -- Insert transaction with idempotency key
  INSERT INTO public.transactions (
    idempotency_key, from_user_id, to_user_id, merchant_id, amount, status, created_at
  ) VALUES (
    idempotency_key, sender_uuid, recipient_uuid, NULL, amount::INTEGER, 'pending', now()
  )
  RETURNING id, from_user_id, to_user_id, amount, status, created_at
  INTO transfer_result_json;

  -- Insert ledger entries: debit sender, credit recipient
  INSERT INTO public.ledger_entries (transaction_id, wallet_id, user_id, entry_type, amount, description)
  VALUES
    (transfer_result_json.id, sender_wallet_id, sender_uuid, 'debit', amount::INTEGER, 'FPC transfer to ' || recipient_facepay_id),
    (transfer_result_json.id, recipient_wallet_id, recipient_uuid, 'credit', amount::INTEGER, 'FPC transfer from ' || sender_faceplay_id);

  -- Update sender wallet: increase total_spent
  UPDATE public.wallets
  SET total_spent = total_spent + amount::INTEGER,
      updated_at = now()
  WHERE id = sender_wallet_id;

  -- Update recipient wallet: increase total_earned
  UPDATE public.wallets
  SET total_earned = total_earned + amount::INTEGER,
      updated_at = now()
  WHERE id = recipient_wallet_id;

  -- Update transaction status to success
  UPDATE public.transactions
  SET status = 'success'
  WHERE id = transfer_result_json.id;

  RETURN jsonb_build_object(
    'status', 'success',
    'transaction_id', transfer_result_json.id,
    'sender_facepay_id', sender_faceplay_id,
    'recipient_faceplay_id', recipient_facepay_id,
    'amount', amount::INTEGER,
    'message', 'FPC transfer completed successfully'
  );

EXCEPTION
  WHEN OTHERS THEN
    -- Any failure rolls back the entire transaction
    RETURN jsonb_build_object('status', 'error', 'message', SQLERRM);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- Revoke execution from PUBLIC; grant to authenticated via SECURITY DEFINER
REVOKE EXECUTE ON FUNCTION public.transfer_fpc() FROM public;
GRANT EXECUTE ON FUNCTION public.transfer_fpc() TO postgres;

COMMENT ON FUNCTION public.transfer_fpc(recipient_facepay_id TEXT, amount BIGINT, idempotency_key UUID) IS
  'Secure FPC transfer: sender from auth.uid(), recipient by FacePay ID, idempotency via unique key, wallets locked in user_id order';
```