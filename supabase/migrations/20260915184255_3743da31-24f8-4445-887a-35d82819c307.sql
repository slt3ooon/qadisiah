-- 1) Notifications: teachers may only notify students they are assigned to
DROP POLICY IF EXISTS "School staff can create notifications" ON public.notifications;
CREATE POLICY "School staff can create notifications"
ON public.notifications
FOR INSERT
TO authenticated
WITH CHECK (
  school_id = public.get_user_school_id(auth.uid())
  AND student_id IN (SELECT s.id FROM public.students s WHERE s.school_id = public.get_user_school_id(auth.uid()))
  AND (
    public.has_role(auth.uid(), 'principal'::user_role)
    OR (
      public.has_role(auth.uid(), 'teacher'::user_role)
      AND public.validate_teacher_assignment(auth.uid(), student_id, NULL)
    )
  )
);

-- 2) Outstanding entries: only the category author or the principal may modify
DROP POLICY IF EXISTS "Activity leaders can manage entries" ON public.outstanding_entries;
CREATE POLICY "Activity leaders can manage entries"
ON public.outstanding_entries
FOR ALL
TO authenticated
USING (
  school_id = public.get_user_school_id(auth.uid())
  AND (
    public.has_role(auth.uid(), 'principal'::user_role)
    OR (
      public.has_role(auth.uid(), 'teacher'::user_role)
      AND category_id IN (
        SELECT c.id FROM public.outstanding_categories c
        WHERE c.author_id = auth.uid()
          AND c.school_id = public.get_user_school_id(auth.uid())
      )
    )
  )
)
WITH CHECK (
  school_id = public.get_user_school_id(auth.uid())
  AND (
    public.has_role(auth.uid(), 'principal'::user_role)
    OR (
      public.has_role(auth.uid(), 'teacher'::user_role)
      AND category_id IN (
        SELECT c.id FROM public.outstanding_categories c
        WHERE c.author_id = auth.uid()
          AND c.school_id = public.get_user_school_id(auth.uid())
      )
    )
  )
);

-- 3) Teachers self-service insert: block anyone already holding an approved record, cap payload size
DROP POLICY IF EXISTS "Authenticated users can request teacher access" ON public.teachers;
CREATE POLICY "Authenticated users can request teacher access"
ON public.teachers
FOR INSERT
TO authenticated
WITH CHECK (
  auth.uid() IS NOT NULL
  AND COALESCE(is_approved, false) = false
  AND school_id = public.get_user_school_id(auth.uid())
  AND national_id IN (SELECT p.national_id FROM public.profiles p WHERE p.user_id = auth.uid())
  AND COALESCE(array_length(subjects, 1), 0) <= 20
  AND COALESCE(array_length(classes, 1), 0) <= 40
  AND NOT EXISTS (
    SELECT 1 FROM public.teachers t
    WHERE t.national_id IN (SELECT p.national_id FROM public.profiles p WHERE p.user_id = auth.uid())
      AND t.is_approved = true
  )
);