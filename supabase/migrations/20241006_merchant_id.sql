-- Add merchant_id column to profiles table
-- Format: MER-XXXXXXXXXX (readable unique identifier)
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS merchant_id TEXT;

-- Add UNIQUE constraint on merchant_id (partial: only for merchants)
CREATE UNIQUE INDEX IF NOT EXISTS "profiles_merchant_id_unique" ON public.profiles (merchant_id) WHERE role = 'merchant';

-- Update RLS policy to allow merchants to view their merchant_id
CREATE POLICY "Merchants view own merchant_id" ON profiles
  FOR SELECT USING (auth.role() = 'merchant' AND auth.uid() = id);