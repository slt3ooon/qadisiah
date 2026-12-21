
-- Add invite link password hash to schools
ALTER TABLE public.schools ADD COLUMN IF NOT EXISTS invite_link_password_hash text DEFAULT NULL;

-- Make activities bucket private
UPDATE storage.buckets SET public = false WHERE id = 'activities';
