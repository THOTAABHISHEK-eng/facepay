-- Add merchant_id column and generator functions
-- Format: MER-XXXXXXXX (readable unique identifier)
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS merchant_id TEXT;

DROP INDEX IF EXISTS public.profiles_merchant_id_unique;
CREATE UNIQUE INDEX IF NOT EXISTS profiles_merchant_id_unique
  ON public.profiles (merchant_id)
  WHERE role = 'merchant';

CREATE OR REPLACE FUNCTION public.generate_merchant_id()
RETURNS TEXT AS $$
DECLARE
  v_new_id TEXT;
  v_existing_count INTEGER;
BEGIN
  LOOP
    v_new_id := 'MER-' || UPPER(SUBSTRING(MD5(gen_random_uuid()::TEXT || clock_timestamp()::TEXT), 1, 8));

    SELECT COUNT(*) INTO v_existing_count
    FROM public.profiles
    WHERE merchant_id = v_new_id;

    IF v_existing_count = 0 THEN
      RETURN v_new_id;
    END IF;
  END LOOP;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.set_merchant_id_on_signup()
RETURNS TEXT AS $$
DECLARE
  v_merchant_id TEXT;
  v_user_uuid UUID := auth.uid();
BEGIN
  IF v_user_uuid IS NULL THEN
    RETURN NULL;
  END IF;

  SELECT p.merchant_id INTO v_merchant_id
  FROM public.profiles p
  WHERE p.id = v_user_uuid AND p.role = 'merchant';

  IF v_merchant_id IS NULL THEN
    v_merchant_id := public.generate_merchant_id();
    UPDATE public.profiles
    SET merchant_id = v_merchant_id, updated_at = now()
    WHERE id = v_user_uuid AND role = 'merchant';
  END IF;

  RETURN v_merchant_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

GRANT EXECUTE ON FUNCTION public.generate_merchant_id() TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_merchant_id_on_signup() TO authenticated;
