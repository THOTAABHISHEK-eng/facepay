-- Add facepay_id column to profiles table
-- Format: FP-XXXXXXXXXX (readable unique identifier)
-- Added after merchant_id column
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS facepay_id TEXT;

-- Add UNIQUE constraint on facepay_id (for all users)
DROP INDEX IF EXISTS "profiles_facepay_id_unique";
CREATE UNIQUE INDEX IF NOT EXISTS "profiles_facepay_id_unique" ON public.profiles (facepay_id);

-- Create RPC function to generate FacePay ID
-- Format: FP- + 8 random alphanumeric characters
CREATE OR REPLACE FUNCTION public.generate_facepay_id()
RETURNS TEXT AS $$
DECLARE
  new_id TEXT;
  existing_count INTEGER;
BEGIN
  LOOP
    -- Generate: FP- + 8 random alphanumeric chars
    new_id := 'FP-' || SUBSTRING(MD5(RANDOM()::TEXT), 1, 8);
    
    -- Check if this ID already exists
    SELECT COUNT(*) INTO existing_count
    FROM public.profiles
    WHERE facepay_id = new_id;
    
    -- If not existing, use this ID
    IF existing_count = 0 THEN
      RETURN new_id;
    END IF;
    
    -- Try again with a new random value
    CONTINUE;
  END LOOP;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Create RPC function to set FacePay ID during signup
CREATE OR REPLACE FUNCTION public.set_facepay_id_on_signup()
RETURNS VOID AS $$
DECLARE
  facepay_id TEXT;
  user_uuid UUID := auth.uid();
BEGIN
  -- Only set FacePay ID if the user doesn't have one yet
  SELECT facepay_id INTO facepay_id
  FROM public.profiles
  WHERE id = user_uuid;
  
  -- If user doesn't have a FacePay ID yet, generate one
  IF facepay_id IS NULL THEN
    facepay_id := public.generate_facepay_id();
    UPDATE public.profiles
    SET facepay_id = facepay_id
    WHERE id = user_uuid;
  END IF;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Grant execution permissions
GRANT EXECUTE ON FUNCTION public.generate_facepay_id() TO public;
GRANT EXECUTE ON FUNCTION public.set_facepay_id_on_signup() TO public;

-- Comment for documentation
COMMENT ON COLUMN public.profiles.facepay_id IS 'Unique FacePay user identifier format: FP-XXXXXXXXXX';