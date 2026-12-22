-- Experimental per-user hand-pose templates. These normalized landmark vectors
-- are pose templates, not validated identity biometrics or cryptographically encrypted data.
CREATE TABLE IF NOT EXISTS public.hand_gesture_enrollments (
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  gesture TEXT NOT NULL CHECK (gesture IN ('open_palm', 'fist', 'thumbs_up', 'peace')),
  embedding DOUBLE PRECISION[] NOT NULL,
  model_version INTEGER NOT NULL DEFAULT 1,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, gesture),
  CHECK (array_length(embedding, 1) = 16)
);

ALTER TABLE public.hand_gesture_enrollments ENABLE ROW LEVEL SECURITY;
-- Deliberately no direct table policies: templates are accessed via narrow RPCs only.
REVOKE ALL ON TABLE public.hand_gesture_enrollments FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public.enroll_my_hand_pose(
  p_gesture TEXT,
  p_embedding DOUBLE PRECISION[],
  p_model_version INTEGER DEFAULT 1
) RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE v_user UUID := auth.uid();
BEGIN
  IF v_user IS NULL THEN RETURN jsonb_build_object('status','error','message','Authentication required'); END IF;
  IF p_gesture NOT IN ('open_palm','fist','thumbs_up','peace') THEN
    RETURN jsonb_build_object('status','error','message','Unsupported hand pose');
  END IF;
  IF p_embedding IS NULL OR array_length(p_embedding,1) <> 16 OR EXISTS (
    SELECT 1 FROM unnest(p_embedding) AS e(value)
    WHERE value IS NULL OR value <> value OR abs(value) > 10
  ) THEN
    RETURN jsonb_build_object('status','error','message','Invalid hand template');
  END IF;
  INSERT INTO public.hand_gesture_enrollments(user_id,gesture,embedding,model_version,updated_at)
  VALUES (v_user,p_gesture,p_embedding,COALESCE(p_model_version,1),now())
  ON CONFLICT (user_id,gesture) DO UPDATE
    SET embedding=EXCLUDED.embedding, model_version=EXCLUDED.model_version, updated_at=now();
  RETURN jsonb_build_object('status','success','gesture',p_gesture);
END;
$$;

CREATE OR REPLACE FUNCTION public.verify_my_hand_pose(
  p_gesture TEXT,
  p_embedding DOUBLE PRECISION[]
) RETURNS JSONB
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
DECLARE v_user UUID := auth.uid(); v_similarity DOUBLE PRECISION;
BEGIN
  IF v_user IS NULL THEN RETURN jsonb_build_object('matched',false,'message','Authentication required'); END IF;
  IF p_gesture NOT IN ('open_palm','fist','thumbs_up','peace') OR p_embedding IS NULL OR array_length(p_embedding,1) <> 16 THEN
    RETURN jsonb_build_object('matched',false,'message','Invalid hand pose sample');
  END IF;
  SELECT CASE WHEN sqrt(sum(q*q))=0 OR sqrt(sum(e*e))=0 THEN 0.0
    ELSE sum(q*e)/(sqrt(sum(q*q))*sqrt(sum(e*e))) END
  INTO v_similarity
  FROM public.hand_gesture_enrollments h
  CROSS JOIN LATERAL unnest(p_embedding,h.embedding) AS t(q,e)
  WHERE h.user_id=v_user AND h.gesture=p_gesture
  GROUP BY h.user_id;
  IF v_similarity IS NULL THEN RETURN jsonb_build_object('matched',false,'similarity',0,'message','This hand pose is not enrolled'); END IF;
  RETURN jsonb_build_object('matched',v_similarity >= 0.92,'similarity',v_similarity,'gesture',p_gesture);
END;
$$;

CREATE OR REPLACE FUNCTION public.get_my_hand_pose_status()
RETURNS TEXT[] LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT COALESCE(array_agg(gesture ORDER BY gesture), ARRAY[]::TEXT[])
  FROM public.hand_gesture_enrollments WHERE user_id=auth.uid();
$$;

REVOKE ALL ON FUNCTION public.enroll_my_hand_pose(TEXT,DOUBLE PRECISION[],INTEGER) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.verify_my_hand_pose(TEXT,DOUBLE PRECISION[]) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_my_hand_pose_status() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.enroll_my_hand_pose(TEXT,DOUBLE PRECISION[],INTEGER) TO authenticated;
GRANT EXECUTE ON FUNCTION public.verify_my_hand_pose(TEXT,DOUBLE PRECISION[]) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_my_hand_pose_status() TO authenticated;
