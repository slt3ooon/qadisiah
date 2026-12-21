-- Fix RLS policies on grade_records table for teachers and principals

DROP POLICY IF EXISTS "Teachers can manage grades" ON public.grade_records;
DROP POLICY IF EXISTS "Principals can manage grades" ON public.grade_records;
DROP POLICY IF EXISTS "Staff can manage grades" ON public.grade_records;

CREATE POLICY "Staff can manage grades" ON public.grade_records
  FOR ALL TO authenticated
  USING (
    student_id IN (
      SELECT s.id FROM public.students s 
      WHERE s.school_id = public.get_user_school_id(auth.uid())
    )
    OR public.has_role(auth.uid(), 'teacher'::user_role)
    OR public.has_role(auth.uid(), 'principal'::user_role)
  )
  WITH CHECK (
    student_id IN (
      SELECT s.id FROM public.students s 
      WHERE s.school_id = public.get_user_school_id(auth.uid())
    )
    OR public.has_role(auth.uid(), 'teacher'::user_role)
    OR public.has_role(auth.uid(), 'principal'::user_role)
  );
