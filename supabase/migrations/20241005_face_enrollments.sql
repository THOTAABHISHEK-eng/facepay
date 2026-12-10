-- Create face_enrollments table
-- Stores face biometric data as protected embeddings (never raw images)
CREATE TABLE public.face_enrollments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE NOT NULL,
  protected_embedding FLOAT[] NOT NULL, -- 128-dim embedding vector
  model_version INTEGER DEFAULT 1,
  sample_count INTEGER DEFAULT 3,
  is_current BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Enable RLS on face_enrollments table
ALTER TABLE public.face_enrollments ENABLE ROW LEVEL SECURITY;

-- Users can only view their own face enrollments
CREATE POLICY "Users view own face enrollments" ON face_enrollments
  FOR SELECT USING (auth.uid() = user_id);

-- No direct updates or deletes via normal APIs (handled via secure endpoints)
CREATE POLICY "No direct face data modifications" ON face_enrollments
  FOR ALL USING (false);