-- Create separate table for student credentials (password hashes)
CREATE TABLE IF NOT EXISTS public.student_credentials (
  student_id UUID PRIMARY KEY REFERENCES public.students(id) ON DELETE CASCADE,
  password_hash TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS with NO client-accessible policies (only service role can access)
ALTER TABLE public.student_credentials ENABLE ROW LEVEL SECURITY;

-- Migrate existing password hashes
INSERT INTO public.student_credentials (student_id, password_hash)
SELECT id, password_hash FROM public.students WHERE password_hash IS NOT NULL
ON CONFLICT (student_id) DO NOTHING;

-- Remove password_hash from students table  
ALTER TABLE public.students DROP COLUMN IF EXISTS password_hash;