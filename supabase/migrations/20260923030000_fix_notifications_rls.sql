-- ==============================================================================
-- Migration: Fix Notifications RLS & School Staff Access
-- Date: 2026-09-23
-- ==============================================================================

-- 1. Enable school staff (principals, teachers, admins) to view school notifications
DROP POLICY IF EXISTS "School staff can view school notifications" ON public.notifications;
CREATE POLICY "School staff can view school notifications"
ON public.notifications FOR SELECT TO authenticated
USING (
  school_id = public.get_user_school_id(auth.uid())
  OR public.has_role(auth.uid(), 'admin'::user_role)
  OR public.has_role(auth.uid(), 'principal'::user_role)
  OR public.has_role(auth.uid(), 'teacher'::user_role)
  OR student_id IN (
    SELECT s.id FROM public.students s WHERE s.user_id = auth.uid()
  )
);

-- 2. Enable school staff to update notifications (e.g. mark read, update metadata)
DROP POLICY IF EXISTS "School staff can update notifications" ON public.notifications;
CREATE POLICY "School staff can update notifications"
ON public.notifications FOR UPDATE TO authenticated
USING (
  school_id = public.get_user_school_id(auth.uid())
  OR public.has_role(auth.uid(), 'admin'::user_role)
  OR public.has_role(auth.uid(), 'principal'::user_role)
  OR student_id IN (
    SELECT s.id FROM public.students s WHERE s.user_id = auth.uid()
  )
)
WITH CHECK (
  school_id = public.get_user_school_id(auth.uid())
  OR public.has_role(auth.uid(), 'admin'::user_role)
  OR public.has_role(auth.uid(), 'principal'::user_role)
  OR student_id IN (
    SELECT s.id FROM public.students s WHERE s.user_id = auth.uid()
  )
);

-- 3. Enable school staff to delete notifications for their school
DROP POLICY IF EXISTS "School staff can delete notifications" ON public.notifications;
CREATE POLICY "School staff can delete notifications"
ON public.notifications FOR DELETE TO authenticated
USING (
  school_id = public.get_user_school_id(auth.uid())
  OR public.has_role(auth.uid(), 'admin'::user_role)
  OR public.has_role(auth.uid(), 'principal'::user_role)
);

-- 4. Grant full DML permissions on notifications to authenticated users
GRANT SELECT, INSERT, UPDATE, DELETE ON public.notifications TO authenticated;
