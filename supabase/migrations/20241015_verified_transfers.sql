-- Bind enrolled face and hand-pose comparisons to the atomic transfer RPC.
-- This is stronger than separate browser-side verify/transfer calls, but is not
-- a substitute for trusted capture or presentation-attack-resistant biometrics.

CREATE OR REPLACE FUNCTION public.transfer_fpc_verified(
  recipient_facepay_id TEXT,
  amount BIGINT,
  idempotency_key UUID,
  p_face_embedding DOUBLE PRECISION[],
  p_hand_gesture TEXT,
  p_hand_embedding DOUBLE PRECISION[],
  p_gesture_verified BOOLEAN DEFAULT false
) RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_user UUID := auth.uid();
  v_face_similarity DOUBLE PRECISION;
  v_hand_similarity DOUBLE PRECISION;
  v_existing_sender UUID;
  v_existing_recipient UUID;
  v_existing_amount INTEGER;
  v_recipient UUID;
  v_result JSONB;
BEGIN
  IF v_user IS NULL THEN RETURN jsonb_build_object('status','error','message','Authentication required'); END IF;
  IF idempotency_key IS NULL THEN RETURN jsonb_build_object('status','error','message','Idempotency key required'); END IF;
  IF p_face_embedding IS NULL OR array_length(p_face_embedding,1) <> 128 OR EXISTS (
    SELECT 1 FROM unnest(p_face_embedding) AS x(value) WHERE value IS NULL OR abs(value)>10
  ) THEN RETURN jsonb_build_object('status','error','message','Invalid face sample'); END IF;
  IF p_hand_gesture NOT IN ('open_palm','fist','thumbs_up','peace') OR p_hand_embedding IS NULL OR array_length(p_hand_embedding,1) <> 16 OR EXISTS (
    SELECT 1 FROM unnest(p_hand_embedding) AS x(value) WHERE value IS NULL OR abs(value)>10
  ) THEN RETURN jsonb_build_object('status','error','message','Invalid enrolled hand-pose sample'); END IF;

  -- Never disclose or replay another user's idempotent transfer.
  SELECT t.from_user_id,t.to_user_id,t.amount INTO v_existing_sender,v_existing_recipient,v_existing_amount
  FROM public.transactions t WHERE t.idempotency_key=transfer_fpc_verified.idempotency_key LIMIT 1;
  IF v_existing_sender IS NOT NULL THEN
    SELECT p.id INTO v_recipient FROM public.profiles p WHERE p.facepay_id=transfer_fpc_verified.recipient_facepay_id;
    IF v_existing_sender<>v_user OR v_existing_recipient IS DISTINCT FROM v_recipient OR v_existing_amount<>transfer_fpc_verified.amount THEN
      RETURN jsonb_build_object('status','error','message','Idempotency key was already used for a different transfer');
    END IF;
  END IF;

  SELECT CASE WHEN sqrt(sum(q*q))=0 OR sqrt(sum(e*e))=0 THEN 0.0
    ELSE sum(q*e)/(sqrt(sum(q*q))*sqrt(sum(e*e))) END
  INTO v_face_similarity
  FROM public.face_enrollments fe
  CROSS JOIN LATERAL unnest(p_face_embedding,fe.protected_embedding) AS t(q,e)
  WHERE fe.user_id=v_user AND fe.is_current=true
    AND array_length(fe.protected_embedding,1)=128
  GROUP BY fe.id LIMIT 1;
  IF v_face_similarity IS NULL OR v_face_similarity<0.92 THEN
    RETURN jsonb_build_object('status','error','message','Face did not match the current account enrollment','face_similarity',COALESCE(v_face_similarity,0));
  END IF;

  SELECT CASE WHEN sqrt(sum(q*q))=0 OR sqrt(sum(e*e))=0 THEN 0.0
    ELSE sum(q*e)/(sqrt(sum(q*q))*sqrt(sum(e*e))) END
  INTO v_hand_similarity
  FROM public.hand_gesture_enrollments h
  CROSS JOIN LATERAL unnest(p_hand_embedding,h.embedding) AS t(q,e)
  WHERE h.user_id=v_user AND h.gesture=p_hand_gesture
    AND array_length(h.embedding,1)=16
  GROUP BY h.user_id,h.gesture LIMIT 1;
  IF v_hand_similarity IS NULL OR v_hand_similarity<0.92 THEN
    RETURN jsonb_build_object('status','error','message','Hand pose did not match the current account enrollment','hand_similarity',COALESCE(v_hand_similarity,0));
  END IF;

  v_result := public.transfer_fpc(
    transfer_fpc_verified.recipient_facepay_id,
    transfer_fpc_verified.amount,
    transfer_fpc_verified.idempotency_key,
    v_face_similarity,
    COALESCE(transfer_fpc_verified.p_gesture_verified,false),
    NULL
  );
  RETURN v_result || jsonb_build_object('face_similarity',v_face_similarity,'hand_similarity',v_hand_similarity,'biometrics_matched',true);
END;
$$;

-- Authenticated clients must use the owner-bound biometric transfer endpoint.
REVOKE ALL ON FUNCTION public.transfer_fpc(TEXT,BIGINT,UUID,DOUBLE PRECISION,BOOLEAN,UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.transfer_fpc_verified(TEXT,BIGINT,UUID,DOUBLE PRECISION[],TEXT,DOUBLE PRECISION[],BOOLEAN) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.transfer_fpc_verified(TEXT,BIGINT,UUID,DOUBLE PRECISION[],TEXT,DOUBLE PRECISION[],BOOLEAN) TO authenticated;
