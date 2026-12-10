-- Create face_enrollments table
-- Stores face biometric data as protected embeddings (never raw images)
CREATE TABLE IF NOT EXISTS public.face_enrollments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
  protected_embedding DOUBLE PRECISION[] NOT NULL,
  model_version INTEGER NOT NULL DEFAULT 1,
  sample_count INTEGER NOT NULL DEFAULT 3,
  is_current BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Ensure only one active face enrollment per user
CREATE UNIQUE INDEX IF NOT EXISTS face_enrollments_one_current_per_user
  ON public.face_enrollments (user_id)
  WHERE is_current = true;

-- Enable RLS on face_enrollments table
ALTER TABLE public.face_enrollments ENABLE ROW LEVEL SECURITY;

-- Users can only view their own face enrollments
CREATE POLICY "Users view own face enrollments" ON public.face_enrollments
  FOR SELECT USING (auth.uid() = user_id);

-- Admins can view all face enrollments
CREATE POLICY "Admins view all face enrollments" ON public.face_enrollments
  FOR SELECT USING (public.is_admin());

-- Enroll or update the authenticated user's current face embedding
CREATE OR REPLACE FUNCTION public.enroll_face(
  p_embedding DOUBLE PRECISION[],
  p_model_version INTEGER DEFAULT 1,
  p_sample_count INTEGER DEFAULT 3
)
RETURNS JSONB AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_enrollment_id UUID;
BEGIN
  IF v_user_id IS NULL THEN
    RETURN jsonb_build_object('status', 'error', 'message', 'Authentication required');
  END IF;

  IF p_embedding IS NULL OR array_length(p_embedding, 1) IS NULL OR array_length(p_embedding, 1) = 0 THEN
    RETURN jsonb_build_object('status', 'error', 'message', 'Valid face embedding array is required');
  END IF;

  -- Mark any existing active enrollment as historical
  UPDATE public.face_enrollments
  SET is_current = false, updated_at = now()
  WHERE user_id = v_user_id AND is_current = true;

  -- Insert new active enrollment
  INSERT INTO public.face_enrollments (
    user_id, protected_embedding, model_version, sample_count, is_current
  ) VALUES (
    v_user_id, p_embedding, COALESCE(p_model_version, 1), COALESCE(p_sample_count, 3), true
  )
  RETURNING id INTO v_enrollment_id;

  -- Mark profile as face-enrolled
  UPDATE public.profiles
  SET face_enrolled = true,
      face_model_version = COALESCE(p_model_version, 1),
      updated_at = now()
  WHERE id = v_user_id;

  RETURN jsonb_build_object(
    'status', 'success',
    'enrollment_id', v_enrollment_id,
    'user_id', v_user_id
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- Recognize a user by face embedding (cosine similarity) and return their account info for payment
CREATE OR REPLACE FUNCTION public.match_face_embedding(
  p_embedding DOUBLE PRECISION[],
  p_threshold DOUBLE PRECISION DEFAULT 0.885,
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

GRANT EXECUTE ON FUNCTION public.enroll_face(DOUBLE PRECISION[], INTEGER, INTEGER) TO authenticated;
GRANT EXECUTE ON FUNCTION public.match_face_embedding(DOUBLE PRECISION[], DOUBLE PRECISION, INTEGER) TO authenticated;

CREATE OR REPLACE FUNCTION public.verify_my_face(
  p_embedding DOUBLE PRECISION[],
  p_threshold DOUBLE PRECISION DEFAULT 0.885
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

GRANT EXECUTE ON FUNCTION public.verify_my_face(DOUBLE PRECISION[], DOUBLE PRECISION) TO authenticated;
