-- Secure atomic FPC transfer function
-- Derives sender from auth.uid(), accepts recipient_facepay_id, amount, idempotency_key
-- Debits sender wallet + creates debit ledger entry, AND credits recipient wallet + creates credit ledger entry
DROP FUNCTION IF EXISTS public.transfer_fpc(TEXT, BIGINT, UUID);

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
  -- Validate idempotency_key
  IF transfer_fpc.idempotency_key IS NULL THEN
    RETURN jsonb_build_object('status', 'error', 'message', 'Idempotency key required');
  END IF;

  -- Check for existing transfer with same idempotency key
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

  -- Require authenticated sender
  IF v_sender_id IS NULL THEN
    RETURN jsonb_build_object('status', 'error', 'message', 'Authentication required');
  END IF;

  SELECT p.facepay_id, p.role INTO v_sender_facepay_id, v_sender_role
  FROM public.profiles p
  WHERE p.id = v_sender_id;

  IF v_sender_role IS NULL OR v_sender_role <> 'customer' THEN
    RETURN jsonb_build_object('status', 'error', 'message', 'Only authenticated customers can send FPC');
  END IF;

  -- Resolve recipient by FacePay ID (customer or merchant permitted)
  SELECT p.id, p.facepay_id, p.role INTO v_recipient_id, v_recipient_facepay_id, v_recipient_role
  FROM public.profiles p
  WHERE p.facepay_id = transfer_fpc.recipient_facepay_id;

  IF v_recipient_id IS NULL THEN
    RETURN jsonb_build_object('status', 'error', 'message', 'Recipient not found');
  END IF;

  -- Reject self-transfer
  IF v_sender_id = v_recipient_id THEN
    RETURN jsonb_build_object('status', 'error', 'message', 'Cannot send FPC to yourself');
  END IF;

  -- Validate amount: must be positive integer within 32-bit int range
  IF transfer_fpc.amount IS NULL OR transfer_fpc.amount <= 0 OR transfer_fpc.amount > 2147483647 THEN
    RETURN jsonb_build_object('status', 'error', 'message', 'Amount must be a positive integer');
  END IF;

  -- Lock both wallets in deterministic user_id order to prevent deadlocks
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

  -- Check sender balance
  v_sender_balance := v_sender_earned - v_sender_spent;
  IF v_sender_balance < transfer_fpc.amount THEN
    RETURN jsonb_build_object('status', 'error', 'message', 'Insufficient FPC balance');
  END IF;

  -- Set merchant_id on transaction if recipient is a merchant
  v_merchant_id := CASE WHEN v_recipient_role = 'merchant' THEN v_recipient_id ELSE NULL END;

  -- Insert transaction record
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

  -- Insert both ledger entries: debit sender AND credit recipient
  INSERT INTO public.ledger_entries (transaction_id, wallet_id, user_id, entry_type, amount, description)
  VALUES
    (v_tx_id, v_sender_wallet_id, v_sender_id, 'debit', transfer_fpc.amount::INTEGER, 'FPC transfer to ' || v_recipient_facepay_id),
    (v_tx_id, v_recipient_wallet_id, v_recipient_id, 'credit', transfer_fpc.amount::INTEGER, 'FPC transfer from ' || COALESCE(v_sender_facepay_id, v_sender_id::TEXT));

  -- Debit sender wallet (increase total_spent)
  UPDATE public.wallets
  SET total_spent = total_spent + transfer_fpc.amount::INTEGER,
      updated_at = now()
  WHERE id = v_sender_wallet_id
  RETURNING balance INTO v_sender_balance;

  -- Credit recipient wallet (increase total_earned)
  UPDATE public.wallets
  SET total_earned = total_earned + transfer_fpc.amount::INTEGER,
      updated_at = now()
  WHERE id = v_recipient_wallet_id
  RETURNING balance INTO v_recipient_balance;

  -- Mark transaction as success
  UPDATE public.transactions
  SET status = 'success'
  WHERE id = v_tx_id;

  -- Mark payment session as completed if provided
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

COMMENT ON FUNCTION public.transfer_fpc(TEXT, BIGINT, UUID, DOUBLE PRECISION, BOOLEAN, UUID) IS
  'Atomic FPC transfer: derives sender from auth.uid(), locks wallets in user_id order, writes debit+credit ledger entries, debits sender and credits recipient';
