-- Add facepay_id column, generator, and auth.users signup trigger
-- Format: FP-XXXXXXXX (readable unique identifier)
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS facepay_id TEXT;

DROP INDEX IF EXISTS public.profiles_facepay_id_unique;
CREATE UNIQUE INDEX IF NOT EXISTS profiles_facepay_id_unique
  ON public.profiles (facepay_id);

CREATE OR REPLACE FUNCTION public.generate_facepay_id()
RETURNS TEXT AS $$
DECLARE
  v_new_id TEXT;
  v_existing_count INTEGER;
BEGIN
  LOOP
    v_new_id := 'FP-' || UPPER(SUBSTRING(MD5(gen_random_uuid()::TEXT || clock_timestamp()::TEXT), 1, 8));

    SELECT COUNT(*) INTO v_existing_count
    FROM public.profiles
    WHERE facepay_id = v_new_id;

    IF v_existing_count = 0 THEN
      RETURN v_new_id;
    END IF;
  END LOOP;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.set_facepay_id_on_signup()
RETURNS TEXT AS $$
DECLARE
  v_facepay_id TEXT;
  v_user_uuid UUID := auth.uid();
BEGIN
  IF v_user_uuid IS NULL THEN
    RETURN NULL;
  END IF;

  SELECT p.facepay_id INTO v_facepay_id
  FROM public.profiles p
  WHERE p.id = v_user_uuid;

  IF v_facepay_id IS NULL THEN
    v_facepay_id := public.generate_facepay_id();
    UPDATE public.profiles
    SET facepay_id = v_facepay_id, updated_at = now()
    WHERE id = v_user_uuid;
  END IF;

  RETURN v_facepay_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- Automatically create profile (with facepay_id and optional merchant_id) and wallet on auth.users signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
DECLARE
  v_role TEXT;
  v_full_name TEXT;
  v_phone TEXT;
  v_business_name TEXT;
  v_business_category TEXT;
  v_facepay_id TEXT;
  v_merchant_id TEXT;
BEGIN
  v_role := COALESCE(NEW.raw_user_meta_data ->> 'role', 'customer');
  IF v_role NOT IN ('customer', 'merchant', 'admin') THEN
    v_role := 'customer';
  END IF;

  v_full_name := COALESCE(
    NULLIF(TRIM(NEW.raw_user_meta_data ->> 'full_name'), ''),
    SPLIT_PART(COALESCE(NEW.email, 'User'), '@', 1)
  );
  v_phone := NEW.raw_user_meta_data ->> 'phone';
  v_business_name := NEW.raw_user_meta_data ->> 'business_name';
  v_business_category := NEW.raw_user_meta_data ->> 'business_category';

  v_facepay_id := public.generate_facepay_id();
  IF v_role = 'merchant' THEN
    v_merchant_id := public.generate_merchant_id();
  ELSE
    v_merchant_id := NULL;
  END IF;

  INSERT INTO public.profiles (
    id, full_name, email, phone, role, business_name, business_category, merchant_id, facepay_id
  ) VALUES (
    NEW.id, v_full_name, NEW.email, v_phone, v_role, v_business_name, v_business_category, v_merchant_id, v_facepay_id
  )
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.wallets (user_id, total_earned, total_spent)
  VALUES (NEW.id, 1000, 0)
  ON CONFLICT (user_id) DO NOTHING;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

GRANT EXECUTE ON FUNCTION public.generate_facepay_id() TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_facepay_id_on_signup() TO authenticated;

COMMENT ON COLUMN public.profiles.facepay_id IS 'Unique FacePay user identifier format: FP-XXXXXXXX';
