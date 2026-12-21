
-- 1. Announcements: staff only
DROP POLICY IF EXISTS "School staff can create announcements" ON public.announcements;
CREATE POLICY "School staff can create announcements"
ON public.announcements FOR INSERT TO authenticated
WITH CHECK (
  school_id = public.get_user_school_id(auth.uid())
  AND author_id = auth.uid()
  AND (public.has_role(auth.uid(), 'teacher'::user_role) OR public.has_role(auth.uid(), 'principal'::user_role))
);

-- 2. Notifications: staff only + target student in same school
DROP POLICY IF EXISTS "School staff can create notifications" ON public.notifications;
CREATE POLICY "School staff can create notifications"
ON public.notifications FOR INSERT TO authenticated
WITH CHECK (
  school_id = public.get_user_school_id(auth.uid())
  AND (public.has_role(auth.uid(), 'teacher'::user_role) OR public.has_role(auth.uid(), 'principal'::user_role))
  AND student_id IN (SELECT s.id FROM public.students s WHERE s.school_id = public.get_user_school_id(auth.uid()))
);

-- 3. Activity content: staff only
DROP POLICY IF EXISTS "Activity leaders can manage programs" ON public.activity_programs;
CREATE POLICY "Activity leaders can manage programs"
ON public.activity_programs FOR ALL TO authenticated
USING (school_id = public.get_user_school_id(auth.uid()) AND author_id = auth.uid()
  AND (public.has_role(auth.uid(), 'teacher'::user_role) OR public.has_role(auth.uid(), 'principal'::user_role)))
WITH CHECK (school_id = public.get_user_school_id(auth.uid()) AND author_id = auth.uid()
  AND (public.has_role(auth.uid(), 'teacher'::user_role) OR public.has_role(auth.uid(), 'principal'::user_role)));

DROP POLICY IF EXISTS "Activity leaders can manage plans" ON public.activity_plans;
CREATE POLICY "Activity leaders can manage plans"
ON public.activity_plans FOR ALL TO authenticated
USING (school_id = public.get_user_school_id(auth.uid()) AND author_id = auth.uid()
  AND (public.has_role(auth.uid(), 'teacher'::user_role) OR public.has_role(auth.uid(), 'principal'::user_role)))
WITH CHECK (school_id = public.get_user_school_id(auth.uid()) AND author_id = auth.uid()
  AND (public.has_role(auth.uid(), 'teacher'::user_role) OR public.has_role(auth.uid(), 'principal'::user_role)));

DROP POLICY IF EXISTS "Activity leaders can manage custom sections" ON public.activity_custom_sections;
CREATE POLICY "Activity leaders can manage custom sections"
ON public.activity_custom_sections FOR ALL TO authenticated
USING (school_id = public.get_user_school_id(auth.uid()) AND author_id = auth.uid()
  AND (public.has_role(auth.uid(), 'teacher'::user_role) OR public.has_role(auth.uid(), 'principal'::user_role)))
WITH CHECK (school_id = public.get_user_school_id(auth.uid()) AND author_id = auth.uid()
  AND (public.has_role(auth.uid(), 'teacher'::user_role) OR public.has_role(auth.uid(), 'principal'::user_role)));

DROP POLICY IF EXISTS "Activity leaders can manage custom items" ON public.activity_custom_items;
CREATE POLICY "Activity leaders can manage custom items"
ON public.activity_custom_items FOR ALL TO authenticated
USING (school_id = public.get_user_school_id(auth.uid()) AND author_id = auth.uid()
  AND (public.has_role(auth.uid(), 'teacher'::user_role) OR public.has_role(auth.uid(), 'principal'::user_role)))
WITH CHECK (school_id = public.get_user_school_id(auth.uid()) AND author_id = auth.uid()
  AND (public.has_role(auth.uid(), 'teacher'::user_role) OR public.has_role(auth.uid(), 'principal'::user_role)));

-- 4. Outstanding entries: staff only
DROP POLICY IF EXISTS "Activity leaders can manage entries" ON public.outstanding_entries;
CREATE POLICY "Activity leaders can manage entries"
ON public.outstanding_entries FOR ALL TO authenticated
USING (school_id = public.get_user_school_id(auth.uid())
  AND (public.has_role(auth.uid(), 'teacher'::user_role) OR public.has_role(auth.uid(), 'principal'::user_role)))
WITH CHECK (school_id = public.get_user_school_id(auth.uid())
  AND (public.has_role(auth.uid(), 'teacher'::user_role) OR public.has_role(auth.uid(), 'principal'::user_role)));

-- 5. Conversations: both participants must be in the same school
DROP POLICY IF EXISTS "Users can create conversations" ON public.conversations;
CREATE POLICY "Users can create conversations"
ON public.conversations FOR INSERT TO authenticated
WITH CHECK (
  (participant_1_id = auth.uid() OR participant_2_id = auth.uid())
  AND school_id = public.get_user_school_id(auth.uid())
  AND public.get_user_school_id(participant_1_id) = school_id
  AND public.get_user_school_id(participant_2_id) = school_id
);

-- 6. Teachers: cannot self-approve, only own national_id
DROP POLICY IF EXISTS "Authenticated users can request teacher access" ON public.teachers;
CREATE POLICY "Authenticated users can request teacher access"
ON public.teachers FOR INSERT TO authenticated
WITH CHECK (
  auth.uid() IS NOT NULL
  AND COALESCE(is_approved, false) = false
  AND national_id IN (SELECT p.national_id FROM public.profiles p WHERE p.user_id = auth.uid())
);

-- 7. Schools: hide invite secrets from non-principals via column privileges
REVOKE SELECT ON public.schools FROM authenticated, anon;
GRANT SELECT (id, name, code, school_level, monthly_tests_url, teacher_invite_token_expires_at, created_at, updated_at)
  ON public.schools TO authenticated;

CREATE OR REPLACE FUNCTION public.get_school_invite_info(_school_id uuid)
RETURNS TABLE(teacher_invite_token text, expires_at timestamptz, has_password boolean)
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT s.teacher_invite_token, s.teacher_invite_token_expires_at, s.invite_link_password_hash IS NOT NULL
  FROM public.schools s
  WHERE s.id = _school_id
    AND public.has_role(auth.uid(), 'principal'::user_role)
    AND public.get_user_school_id(auth.uid()) = _school_id
$$;

REVOKE ALL ON FUNCTION public.get_school_invite_info(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_school_invite_info(uuid) TO authenticated;
