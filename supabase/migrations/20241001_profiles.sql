-- Create profiles table
-- Stores user profile information and face enrollment status
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID REFERENCES auth.users ON DELETE CASCADE PRIMARY KEY,
  full_name TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  phone TEXT,
  role TEXT NOT NULL CHECK (role IN ('customer', 'merchant', 'admin')),
  face_enrolled BOOLEAN DEFAULT false,
  face_model_version INTEGER DEFAULT 1,
  sample_count INTEGER DEFAULT 3,
  is_current BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),
  merchant_id TEXT -- Unique merchant identifier format: MER-XXXXXXXXXX,
  facepay_id TEXT -- Unique FacePay identifier format: FP-XXXXXXXXXX
);

-- Enable RLS on profiles table
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- Customers can read and update their own profile
CREATE POLICY "Customers view own profile" ON profiles
  FOR SELECT USING (auth.uid() = id);

CREATE POLICY "Customers update own profile" ON profiles
  FOR UPDATE USING (auth.uid() = id);

-- Merchants can read and update their own profile
CREATE POLICY "Merchants view own profile" ON profiles
  FOR SELECT USING (auth.uid() = id);

CREATE POLICY "Merchants update own profile" ON profiles
  FOR UPDATE USING (auth.uid() = id);

-- Admins have full access (provisioned separately)
CREATE POLICY "Admins full access" ON profiles
  FOR ALL USING (auth.role() = 'admin');

-- Merchants can view their own merchant_id
CREATE POLICY "Merchants view own merchant_id" ON profiles
  FOR SELECT USING (auth.role() = 'merchant' AND auth.uid() = id);

-- Users can view their own facepay_id
CREATE POLICY "Users view own facepay_id" ON profiles
  FOR SELECT USING (auth.uid() = id);