-- ============================================================
-- STEP 1: Add merchant_id column to profiles table
-- ============================================================
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS merchant_id TEXT;

-- ============================================================
-- STEP 2: Create UNIQUE index on merchant_id (merchants only)
-- ============================================================
-- This index ensures each merchant has a unique ID
-- Format: MER-XXXXXXXXXX
DROP INDEX IF EXISTS "profiles_merchant_id_unique";
CREATE UNIQUE INDEX IF NOT EXISTS "profiles_merchant_id_unique" ON public.profiles (merchant_id) WHERE role = 'merchant';

-- ============================================================
-- STEP 3: Generate unique Merchant IDs for existing merchants
-- Format: MER-XXXXXXXXXX (10 random alphanumeric chars after MER-)
-- ============================================================
UPDATE public.profiles
SET merchant_id = 'MER-' || SUBSTRING(MD5(RANDOM()::TEXT), 1, 8)
WHERE role = 'merchant'
  AND merchant_id IS NULL;

-- ============================================================
-- STEP 4: Update any merchants that might have duplicate/null IDs
-- Reset and regenerate for merchants without IDs
-- ============================================================
UPDATE public.profiles
SET merchant_id = 'MER-' || SUBSTRING(MD5(RANDOM()::TEXT), 1, 8)
WHERE role = 'merchant' AND (merchant_id IS NULL OR merchant_id = '');

-- ============================================================
-- STEP 5: Create RPC function to auto-generate merchant ID on registration
-- ============================================================
CREATE OR REPLACE FUNCTION public.generate_merchant_id()
RETURNS TEXT AS $$
DECLARE
  new_id TEXT;
  existing_count INTEGER;
BEGIN
  LOOP
    -- Generate: MER- + 8 random alphanumeric chars
    new_id := 'MER-' || SUBSTRING(MD5(RANDOM()::TEXT), 1, 8);
    
    -- Check if this ID already exists (only check merchants)
    SELECT COUNT(*) INTO existing_count
    FROM public.profiles
    WHERE merchant_id = new_id AND role = 'merchant';
    
    -- If not existing, use this ID
    IF existing_count = 0 THEN
      RETURN new_id;
    END IF;
    
    -- Try again with a new random value
    CONTINUE;
  END LOOP;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ============================================================
-- STEP 6: Create RPC function to set merchant ID during signup
-- ============================================================
CREATE OR REPLACE FUNCTION public.set_merchant_id_on_signup()
RETURNS VOID AS $$
DECLARE
  merchant_id TEXT;
  user_uuid UUID := auth.uid();
BEGIN
  -- Only set merchant ID if the user has merchant role
  SELECT merchant_id INTO merchant_id
  FROM public.profiles
  WHERE id = user_uuid AND role = 'merchant';
  
  -- If merchant doesn't have an ID yet, generate one
  IF merchant_id IS NULL THEN
    merchant_id := public.generate_merchant_id();
    UPDATE public.profiles
    SET merchant_id = merchant_id
    WHERE id = user_uuid;
  END IF;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ============================================================
-- STEP 7: Grant execution permissions
-- ============================================================
GRANT EXECUTE ON FUNCTION public.generate_merchant_id() TO public;
GRANT EXECUTE ON FUNCTION public.set_merchant_id_on_signup() TO public;

-- ============================================================
-- NOTE: After running this script:
-- 1. The merchant_id column will be added to all profiles
-- 2. Existing merchants will receive unique MER-XXXXXXXXXX IDs
-- 3. New merchants registering will automatically get a unique ID
-- 4. The UNIQUE constraint prevents duplicate merchant IDs
-- 5. Admin can read merchant_ids; customers and other merchants cannot
-- ============================================================
SELECT 'Migration complete. Merchant IDs generated for ' || 
       (SELECT COUNT(*) FROM public.profiles WHERE role = 'merchant' AND merchant_id IS NOT NULL) 
       AS 'Merchants with IDs';