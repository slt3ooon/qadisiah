
-- Add teacher invite token to schools (unique per school for teacher registration links)
ALTER TABLE public.schools ADD COLUMN teacher_invite_token TEXT UNIQUE;

-- Generate tokens for existing schools
UPDATE public.schools SET teacher_invite_token = encode(gen_random_bytes(32), 'hex') WHERE teacher_invite_token IS NULL;

-- Make it NOT NULL after populating
ALTER TABLE public.schools ALTER COLUMN teacher_invite_token SET NOT NULL;

-- Set default for new schools
ALTER TABLE public.schools ALTER COLUMN teacher_invite_token SET DEFAULT encode(gen_random_bytes(32), 'hex');

-- Add password_hash to students (null means no password set yet)
ALTER TABLE public.students ADD COLUMN password_hash TEXT;

-- Remove duplicate students with same national_id (keep only first per school)
-- First, add a unique constraint for national_id + school_id to prevent future duplicates
ALTER TABLE public.students ADD CONSTRAINT students_national_id_school_id_unique UNIQUE (national_id, school_id);
