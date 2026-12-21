-- Migration: Fix attendance, student tickets, and admin functions
-- Date: 2026-09-22

-- 1. Ensure student_tickets table exists with proper columns and policies
CREATE TABLE IF NOT EXISTS public.student_tickets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  teacher_id uuid REFERENCES public.teachers(id) ON DELETE SET NULL,
  subject text,
  ticket_type text NOT NULL DEFAULT 'behavior_pledge',
  title text NOT NULL,
  content text,
  status text NOT NULL DEFAULT 'open',
  resolved_at timestamptz,
  resolved_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.student_tickets ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "School members can view student tickets" ON public.student_tickets;
CREATE POLICY "School members can view student tickets"
ON public.student_tickets FOR SELECT TO authenticated
USING (
  school_id = public.get_user_school_id(auth.uid())
  OR student_id IN (SELECT id FROM public.students WHERE user_id = auth.uid())
  OR public.has_role(auth.uid(), 'admin'::user_role)
);

DROP POLICY IF EXISTS "Staff can manage student tickets" ON public.student_tickets;
CREATE POLICY "Staff can manage student tickets"
ON public.student_tickets FOR ALL TO authenticated
USING (
  school_id = public.get_user_school_id(auth.uid())
  OR public.has_role(auth.uid(), 'admin'::user_role)
)
WITH CHECK (
  school_id = public.get_user_school_id(auth.uid())
  OR public.has_role(auth.uid(), 'admin'::user_role)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.student_tickets TO authenticated;

-- 2. Fix attendance_records RLS to allow school teachers and staff to manage attendance
DROP POLICY IF EXISTS "Teachers can manage attendance" ON public.attendance_records;
DROP POLICY IF EXISTS "Staff can manage attendance" ON public.attendance_records;

CREATE POLICY "Staff can manage attendance" ON public.attendance_records
FOR ALL TO authenticated
USING (
  student_id IN (SELECT id FROM public.students WHERE school_id = public.get_user_school_id(auth.uid()))
  OR public.has_role(auth.uid(), 'teacher'::user_role)
  OR public.has_role(auth.uid(), 'principal'::user_role)
  OR public.has_role(auth.uid(), 'admin'::user_role)
)
WITH CHECK (
  student_id IN (SELECT id FROM public.students WHERE school_id = public.get_user_school_id(auth.uid()))
  OR public.has_role(auth.uid(), 'teacher'::user_role)
  OR public.has_role(auth.uid(), 'principal'::user_role)
  OR public.has_role(auth.uid(), 'admin'::user_role)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.attendance_records TO authenticated;

-- 3. Fix save_attendance_batch RPC (remove invalid profiles.school_id join)
CREATE OR REPLACE FUNCTION public.save_attendance_batch(p_date date, p_records jsonb)
RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
  v_school uuid := public.get_user_school_id(auth.uid());
  v_teacher_id uuid;
  v_record jsonb;
  v_student_id uuid;
  v_status text;
  v_count integer := 0;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  IF jsonb_typeof(p_records) <> 'array' THEN
    RAISE EXCEPTION 'Invalid attendance batch';
  END IF;

  -- Get teacher id if user is a teacher
  SELECT t.id INTO v_teacher_id
  FROM public.teachers t
  WHERE t.user_id = auth.uid()
  LIMIT 1;

  IF v_teacher_id IS NULL THEN
    SELECT t.id INTO v_teacher_id
    FROM public.teachers t
    JOIN public.profiles p ON p.national_id = t.national_id
    WHERE p.user_id = auth.uid()
    LIMIT 1;
  END IF;

  FOR v_record IN SELECT value FROM jsonb_array_elements(p_records)
  LOOP
    v_student_id := (v_record->>'student_id')::uuid;
    v_status := v_record->>'status';

    IF v_status = 'present' THEN
      DELETE FROM public.attendance_records
      WHERE student_id = v_student_id AND date = p_date;
    ELSE
      INSERT INTO public.attendance_records (student_id, teacher_id, date, status)
      VALUES (v_student_id, v_teacher_id, p_date, v_status)
      ON CONFLICT (student_id, date) DO UPDATE
      SET status = EXCLUDED.status,
          teacher_id = COALESCE(EXCLUDED.teacher_id, attendance_records.teacher_id);
    END IF;
    v_count := v_count + 1;
  END LOOP;

  RETURN v_count;
END;
$$;

GRANT EXECUTE ON FUNCTION public.save_attendance_batch(date, jsonb) TO authenticated;

-- 4. Fix admin_reset_principal_password to look in user_roles and teachers
CREATE OR REPLACE FUNCTION public.admin_reset_principal_password(p_school_id uuid, p_new_password text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'auth', 'extensions', 'pg_temp'
AS $$
DECLARE
  v_caller_id UUID := auth.uid();
  v_principal_user_id UUID;
BEGIN
  IF v_caller_id IS NULL OR NOT public.has_role(v_caller_id, 'admin'::user_role) THEN
    RETURN jsonb_build_object('success', false, 'error', 'غير مصرح - صلاحيات المشرف مطلوبة');
  END IF;

  IF p_new_password IS NULL OR length(trim(p_new_password)) < 6 THEN
    RETURN jsonb_build_object('success', false, 'error', 'كلمة المرور يجب أن تكون 6 خانات على الأقل');
  END IF;

  SELECT user_id INTO v_principal_user_id
  FROM public.user_roles
  WHERE school_id = p_school_id AND role = 'principal'
  LIMIT 1;

  IF v_principal_user_id IS NULL THEN
    SELECT user_id INTO v_principal_user_id
    FROM public.teachers
    WHERE school_id = p_school_id AND (position = 'principal' OR user_id IS NOT NULL)
    LIMIT 1;
  END IF;

  IF v_principal_user_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'لم يتم العثور على مدير لهذه المدرسة');
  END IF;

  UPDATE auth.users
  SET encrypted_password = extensions.crypt(p_new_password, extensions.gen_salt('bf'))
  WHERE id = v_principal_user_id;

  RETURN jsonb_build_object('success', true, 'message', 'تم تغيير كلمة المرور بنجاح');
END;
$$;

-- 5. Fix admin_delete_school with clean cascading deletes
CREATE OR REPLACE FUNCTION public.admin_delete_school(p_school_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'auth', 'pg_temp'
AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin'::user_role) THEN
    RETURN jsonb_build_object('success', false, 'error', 'غير مصرح - صلاحيات المشرف مطلوبة');
  END IF;

  DELETE FROM public.attendance_records WHERE student_id IN (SELECT id FROM public.students WHERE school_id = p_school_id);
  DELETE FROM public.grade_records WHERE student_id IN (SELECT id FROM public.students WHERE school_id = p_school_id);
  DELETE FROM public.student_credentials WHERE student_id IN (SELECT id FROM public.students WHERE school_id = p_school_id);
  DELETE FROM public.students WHERE school_id = p_school_id;
  DELETE FROM public.teachers WHERE school_id = p_school_id;
  DELETE FROM public.announcements WHERE school_id = p_school_id;
  DELETE FROM public.notifications WHERE school_id = p_school_id;
  DELETE FROM public.user_roles WHERE school_id = p_school_id AND role != 'admin';
  DELETE FROM public.schools WHERE id = p_school_id;

  RETURN jsonb_build_object('success', true, 'message', 'تم حذف المدرسة بنجاح');
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_reset_principal_password(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_delete_school(uuid) TO authenticated;
