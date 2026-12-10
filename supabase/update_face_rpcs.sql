-- Non-destructive update for face recognition & verification RPCs (safe to run without dropping data)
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

GRANT EXECUTE ON FUNCTION public.match_face_embedding(DOUBLE PRECISION[], DOUBLE PRECISION, INTEGER) TO authenticated;
GRANT EXECUTE ON FUNCTION public.verify_my_face(DOUBLE PRECISION[], DOUBLE PRECISION) TO authenticated;
