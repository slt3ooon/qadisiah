
-- 1. Fix privilege escalation: Remove the dangerous self-insert policy on user_roles
DROP POLICY IF EXISTS "Users can insert their own role" ON public.user_roles;

-- 2. Fix activities storage: Drop existing overly-permissive policies and recreate with school-scoping
DROP POLICY IF EXISTS "School members can view activity files" ON storage.objects;
DROP POLICY IF EXISTS "School members can upload activity files" ON storage.objects;
DROP POLICY IF EXISTS "Authors can update activity files" ON storage.objects;
DROP POLICY IF EXISTS "Authors can delete activity files" ON storage.objects;

-- Recreate with proper school-scoping (matching announcements pattern)
CREATE POLICY "School members can view activity files"
ON storage.objects FOR SELECT
USING (
  bucket_id = 'activities'
  AND auth.uid() IS NOT NULL
  AND ((storage.foldername(name))[1])::uuid = get_user_school_id(auth.uid())
);

CREATE POLICY "School members can upload activity files"
ON storage.objects FOR INSERT
WITH CHECK (
  bucket_id = 'activities'
  AND auth.uid() IS NOT NULL
  AND ((storage.foldername(name))[1])::uuid = get_user_school_id(auth.uid())
);

CREATE POLICY "Authors can update activity files"
ON storage.objects FOR UPDATE
USING (
  bucket_id = 'activities'
  AND auth.uid() IS NOT NULL
  AND ((storage.foldername(name))[1])::uuid = get_user_school_id(auth.uid())
);

CREATE POLICY "Authors can delete activity files"
ON storage.objects FOR DELETE
USING (
  bucket_id = 'activities'
  AND auth.uid() IS NOT NULL
  AND ((storage.foldername(name))[1])::uuid = get_user_school_id(auth.uid())
);
