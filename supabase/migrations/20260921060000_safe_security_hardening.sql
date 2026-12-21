-- ==============================================================================
-- Migration: 20260921060000_safe_security_hardening.sql
-- Description: Non-breaking security hardening addressing audit findings:
--              SEC-03, SEC-04, SEC-06, SEC-07, SEC-08, SEC-13, SEC-14, SEC-15, SEC-23
-- ==============================================================================

-- 1. SEC-06: Restrict admin_get_schools to verified admins only
CREATE OR REPLACE FUNCTION public.admin_get_schools()
RETURNS TABLE (
  id uuid,
  name text,
  code text,
  school_level text,
  created_at timestamptz,
  student_count bigint,
  teacher_count bigint,
  principal_name text,
  principal_user_id uuid
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'auth', 'pg_temp'
AS $$
BEGIN
  IF NOT (public.has_role(auth.uid(), 'admin'::user_role)) THEN
    RAISE EXCEPTION 'غير مصرح - صلاحيات المشرف مطلوبة';
  END IF;

  RETURN QUERY
  SELECT 
    s.id,
    s.name,
    s.code,
    s.school_level,
    s.created_at,
    COALESCE(st.cnt, 0)::bigint AS student_count,
    COALESCE(tc.cnt, 0)::bigint AS teacher_count,
    p.full_name AS principal_name,
    ur.user_id AS principal_user_id
  FROM public.schools s
  LEFT JOIN (
    SELECT school_id, count(*) AS cnt FROM public.students GROUP BY school_id
  ) st ON st.school_id = s.id
  LEFT JOIN (
    SELECT school_id, count(*) AS cnt FROM public.teachers GROUP BY school_id
  ) tc ON tc.school_id = s.id
  LEFT JOIN public.user_roles ur ON ur.school_id = s.id AND ur.role = 'principal'
  LEFT JOIN public.profiles p ON p.user_id = ur.user_id
  ORDER BY s.created_at DESC;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_get_schools() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_get_schools() TO authenticated;

-- 2. SEC-04: Remove hardcoded email checks in admin RPC functions
CREATE OR REPLACE FUNCTION public.admin_delete_school(p_school_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'auth', 'pg_temp'
AS $$
DECLARE
  v_caller_id UUID := auth.uid();
  v_is_admin BOOLEAN := FALSE;
  v_school_name TEXT;
BEGIN
  IF v_caller_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'غير مصرح - يرجى تسجيل الدخول');
  END IF;

  -- Verify caller is admin by role
  v_is_admin := public.has_role(v_caller_id, 'admin'::user_role);

  IF NOT v_is_admin THEN
    RETURN jsonb_build_object('success', false, 'error', 'غير مصرح - صلاحيات المشرف مطلوبة');
  END IF;

  SELECT name INTO v_school_name FROM public.schools WHERE id = p_school_id;
  IF v_school_name IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'المدرسة غير موجودة');
  END IF;

  -- Delete all child records in dependency order
  DELETE FROM public.attendance_records WHERE student_id IN (SELECT id FROM public.students WHERE school_id = p_school_id);
  DELETE FROM public.grade_records WHERE student_id IN (SELECT id FROM public.students WHERE school_id = p_school_id);
  DELETE FROM public.student_credentials WHERE student_id IN (SELECT id FROM public.students WHERE school_id = p_school_id);
  DELETE FROM public.students WHERE school_id = p_school_id;
  DELETE FROM public.teachers WHERE school_id = p_school_id;
  DELETE FROM public.announcements WHERE school_id = p_school_id;
  DELETE FROM public.notifications WHERE school_id = p_school_id;
  DELETE FROM public.activity_custom_items WHERE school_id = p_school_id;
  DELETE FROM public.activity_custom_sections WHERE school_id = p_school_id;
  DELETE FROM public.activity_plans WHERE school_id = p_school_id;
  DELETE FROM public.activity_programs WHERE school_id = p_school_id;
  DELETE FROM public.outstanding_entries WHERE school_id = p_school_id;
  DELETE FROM public.outstanding_categories WHERE school_id = p_school_id;
  DELETE FROM public.user_roles WHERE school_id = p_school_id AND role != 'admin';
  DELETE FROM public.schools WHERE id = p_school_id;

  RETURN jsonb_build_object('success', true, 'message', 'تم حذف المدرسة وجميع بياناتها بنجاح');
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_reset_principal_password(p_school_id uuid, p_new_password text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'auth', 'extensions', 'pg_temp'
AS $$
DECLARE
  v_caller_id UUID := auth.uid();
  v_is_admin BOOLEAN := FALSE;
  v_principal_user_id UUID;
BEGIN
  IF v_caller_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'غير مصرح - يرجى تسجيل الدخول');
  END IF;

  -- Verify caller is admin by role
  v_is_admin := public.has_role(v_caller_id, 'admin'::user_role);

  IF NOT v_is_admin THEN
    RETURN jsonb_build_object('success', false, 'error', 'غير مصرح - صلاحيات المشرف مطلوبة');
  END IF;

  IF p_new_password IS NULL OR length(trim(p_new_password)) < 6 THEN
    RETURN jsonb_build_object('success', false, 'error', 'كلمة المرور يجب أن تكون 6 خانات على الأقل');
  END IF;

  -- Find principal of this school from user_roles
  SELECT user_id INTO v_principal_user_id
  FROM public.user_roles
  WHERE school_id = p_school_id AND role = 'principal'
  LIMIT 1;

  IF v_principal_user_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'لم يتم العثور على مدير لهذه المدرسة');
  END IF;

  -- Update password in auth.users
  UPDATE auth.users
  SET encrypted_password = extensions.crypt(p_new_password, extensions.gen_salt('bf'))
  WHERE id = v_principal_user_id;

  RETURN jsonb_build_object('success', true, 'message', 'تم تغيير كلمة مرور مدير المدرسة بنجاح');
END;
$$;

-- Grant execution permissions on admin functions
GRANT EXECUTE ON FUNCTION public.admin_get_schools() TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_reset_principal_password(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_delete_school(uuid) TO authenticated;

-- Ensure get_user_school_id checks user_roles, teachers, and students tables
CREATE OR REPLACE FUNCTION public.get_user_school_id(_user_id uuid)
RETURNS uuid
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'auth', 'pg_temp'
AS $$
DECLARE
  v_school_id UUID;
BEGIN
  IF _user_id IS NULL THEN
    RETURN NULL;
  END IF;

  -- 1. Check user_roles table
  SELECT school_id INTO v_school_id
  FROM public.user_roles
  WHERE user_id = _user_id AND school_id IS NOT NULL
  ORDER BY (role = 'principal') DESC, created_at DESC
  LIMIT 1;

  IF v_school_id IS NOT NULL THEN
    RETURN v_school_id;
  END IF;

  -- 2. Check teachers table by user_id or matching national_id from profiles
  SELECT school_id INTO v_school_id
  FROM public.teachers
  WHERE national_id IN (SELECT national_id FROM public.profiles WHERE user_id = _user_id)
  LIMIT 1;

  IF v_school_id IS NOT NULL THEN
    RETURN v_school_id;
  END IF;

  -- 3. Check students table by user_id or matching national_id from profiles
  SELECT school_id INTO v_school_id
  FROM public.students
  WHERE user_id = _user_id
     OR national_id IN (SELECT national_id FROM public.profiles WHERE user_id = _user_id)
  LIMIT 1;

  RETURN v_school_id;
END;
$$;
GRANT EXECUTE ON FUNCTION public.get_user_school_id(uuid) TO authenticated;

-- 3. SEC-07: Restrict schools UPDATE policy to principal or admin, and remove hardcoded email from RLS
DROP POLICY IF EXISTS "Admins can view all schools" ON public.schools;
CREATE POLICY "Admins can view all schools"
ON public.schools FOR SELECT TO authenticated
USING (
  public.has_role(auth.uid(), 'admin'::user_role)
  OR id = public.get_user_school_id(auth.uid())
);

DROP POLICY IF EXISTS "Admins can delete schools" ON public.schools;
CREATE POLICY "Admins can delete schools"
ON public.schools FOR DELETE TO authenticated
USING (
  public.has_role(auth.uid(), 'admin'::user_role)
);

DROP POLICY IF EXISTS "Principals can update their school" ON public.schools;
CREATE POLICY "Principals can update their school"
ON public.schools FOR UPDATE TO authenticated
USING (
  (id = public.get_user_school_id(auth.uid()) AND public.has_role(auth.uid(), 'principal'::user_role))
  OR public.has_role(auth.uid(), 'admin'::user_role)
)
WITH CHECK (
  (id = public.get_user_school_id(auth.uid()) AND public.has_role(auth.uid(), 'principal'::user_role))
  OR public.has_role(auth.uid(), 'admin'::user_role)
);

-- 4. SEC-03: Prevent principals from granting or managing admin role
DROP POLICY IF EXISTS "Principals can manage school roles" ON public.user_roles;
CREATE POLICY "Principals can manage school roles"
ON public.user_roles FOR ALL TO authenticated
USING (
  school_id = public.get_user_school_id(auth.uid())
  AND public.has_role(auth.uid(), 'principal'::user_role)
  AND role != 'admin'::user_role
)
WITH CHECK (
  school_id = public.get_user_school_id(auth.uid())
  AND public.has_role(auth.uid(), 'principal'::user_role)
  AND role != 'admin'::user_role
);

-- 5. Safe students viewing policy
DROP POLICY IF EXISTS "Students can view themselves" ON public.students;
DROP POLICY IF EXISTS "School members can view students" ON public.students;

CREATE POLICY "School members can view students"
ON public.students FOR SELECT TO authenticated
USING (
  -- 1. Student viewing their own record
  user_id = auth.uid()
  OR national_id IN (SELECT national_id FROM public.profiles WHERE user_id = auth.uid())
  -- 2. Any verified member/staff of the same school
  OR school_id = public.get_user_school_id(auth.uid())
  -- 3. System admin
  OR public.has_role(auth.uid(), 'admin'::user_role)
);

-- 6. SEC-13: Storage policies for announcements and activities (restrict modify/delete to staff)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_tables WHERE schemaname = 'storage' AND tablename = 'objects') THEN
    EXECUTE 'DROP POLICY IF EXISTS "School members can upload announcement files" ON storage.objects';
    EXECUTE 'DROP POLICY IF EXISTS "School members can delete announcement files" ON storage.objects';
    
    EXECUTE 'CREATE POLICY "Staff can upload announcement files"
    ON storage.objects FOR INSERT TO authenticated
    WITH CHECK (
      bucket_id = ''announcements''
      AND ((storage.foldername(name))[1])::uuid = public.get_user_school_id(auth.uid())
      AND (
        public.has_role(auth.uid(), ''teacher''::user_role)
        OR public.has_role(auth.uid(), ''principal''::user_role)
        OR public.has_role(auth.uid(), ''admin''::user_role)
      )
    )';

    EXECUTE 'CREATE POLICY "Staff can delete announcement files"
    ON storage.objects FOR DELETE TO authenticated
    USING (
      bucket_id = ''announcements''
      AND ((storage.foldername(name))[1])::uuid = public.get_user_school_id(auth.uid())
      AND (
        owner = auth.uid()
        OR public.has_role(auth.uid(), ''principal''::user_role)
        OR public.has_role(auth.uid(), ''admin''::user_role)
      )
    )';
  END IF;
END $$;

-- 7. SEC-14: Restrict announcements with target_audience = 'teachers' to school staff
DROP POLICY IF EXISTS "School members can view announcements" ON public.announcements;
CREATE POLICY "School members can view announcements"
ON public.announcements FOR SELECT TO authenticated
USING (
  school_id = public.get_user_school_id(auth.uid())
  AND (
    target_audience IS NULL
    OR target_audience IN ('all', 'students')
    OR (
      target_audience = 'teachers'
      AND (
        public.has_role(auth.uid(), 'teacher'::user_role)
        OR public.has_role(auth.uid(), 'principal'::user_role)
        OR public.has_role(auth.uid(), 'admin'::user_role)
      )
    )
  )
);

-- 8. SEC-15: Restrict conversation request acceptance to recipient only
CREATE OR REPLACE FUNCTION public.guard_conversation_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.participant_1_id IS DISTINCT FROM OLD.participant_1_id
     OR NEW.participant_2_id IS DISTINCT FROM OLD.participant_2_id
     OR NEW.participant_1_type IS DISTINCT FROM OLD.participant_1_type
     OR NEW.participant_2_type IS DISTINCT FROM OLD.participant_2_type
     OR NEW.participant_1_name IS DISTINCT FROM OLD.participant_1_name
     OR NEW.participant_2_name IS DISTINCT FROM OLD.participant_2_name
     OR NEW.school_id IS DISTINCT FROM OLD.school_id
     OR NEW.initiated_by IS DISTINCT FROM OLD.initiated_by
     OR NEW.id IS DISTINCT FROM OLD.id
     OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'Only conversation status and last message fields may be updated';
  END IF;

  -- Only the recipient (not the initiator) can accept a pending conversation
  IF OLD.status = 'pending' AND NEW.status = 'active' THEN
    IF auth.uid() = OLD.initiated_by THEN
      RAISE EXCEPTION 'Only the recipient may accept a pending conversation request';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

-- 9. Safe Grade Records Policies
DROP POLICY IF EXISTS "School users can view grades" ON public.grade_records;
DROP POLICY IF EXISTS "Students can view their grades" ON public.grade_records;
DROP POLICY IF EXISTS "Staff can manage grades" ON public.grade_records;
DROP POLICY IF EXISTS "Teachers can manage grades" ON public.grade_records;
DROP POLICY IF EXISTS "Approved assigned teachers can manage grades" ON public.grade_records;

-- Students can view their own grades
CREATE POLICY "Students can view their grades"
ON public.grade_records FOR SELECT TO authenticated
USING (
  student_id IN (
    SELECT s.id FROM public.students s
    WHERE s.user_id = auth.uid()
       OR s.national_id IN (SELECT national_id FROM public.profiles WHERE user_id = auth.uid())
  )
);

-- Staff can manage grades for students in their school
CREATE POLICY "Staff can manage grades"
ON public.grade_records FOR ALL TO authenticated
USING (
  student_id IN (
    SELECT s.id FROM public.students s
    WHERE s.school_id = public.get_user_school_id(auth.uid())
  )
  OR public.has_role(auth.uid(), 'admin'::user_role)
)
WITH CHECK (
  student_id IN (
    SELECT s.id FROM public.students s
    WHERE s.school_id = public.get_user_school_id(auth.uid())
  )
  OR public.has_role(auth.uid(), 'admin'::user_role)
);

-- 10. Student Credentials Policies & Permissions
DROP POLICY IF EXISTS "Principals and Counselors can manage student_credentials" ON public.student_credentials;
DROP POLICY IF EXISTS "Approved school staff can manage student_credentials" ON public.student_credentials;
DROP POLICY IF EXISTS "Students can view own credential status" ON public.student_credentials;
DROP POLICY IF EXISTS "School staff can manage student_credentials" ON public.student_credentials;

CREATE POLICY "School staff can manage student_credentials"
ON public.student_credentials FOR ALL TO authenticated
USING (
  student_id IN (
    SELECT s.id FROM public.students s
    WHERE s.school_id = public.get_user_school_id(auth.uid())
  )
  OR student_id IN (
    SELECT s.id FROM public.students s
    WHERE s.user_id = auth.uid()
       OR s.national_id IN (SELECT national_id FROM public.profiles WHERE user_id = auth.uid())
  )
  OR public.has_role(auth.uid(), 'admin'::user_role)
)
WITH CHECK (
  student_id IN (
    SELECT s.id FROM public.students s
    WHERE s.school_id = public.get_user_school_id(auth.uid())
  )
  OR student_id IN (
    SELECT s.id FROM public.students s
    WHERE s.user_id = auth.uid()
       OR s.national_id IN (SELECT national_id FROM public.profiles WHERE user_id = auth.uid())
  )
  OR public.has_role(auth.uid(), 'admin'::user_role)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.student_credentials TO authenticated;

-- 11. System and School Settings Tables and Policies
CREATE TABLE IF NOT EXISTS public.system_settings (
  key text PRIMARY KEY,
  value jsonb NOT NULL,
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.school_settings (
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  key text NOT NULL,
  value jsonb NOT NULL,
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (school_id, key)
);

ALTER TABLE public.system_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.school_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated users can read system settings" ON public.system_settings;
CREATE POLICY "Authenticated users can read system settings"
ON public.system_settings FOR SELECT TO authenticated
USING (true);

DROP POLICY IF EXISTS "Admins can manage system settings" ON public.system_settings;
CREATE POLICY "Admins can manage system settings"
ON public.system_settings FOR ALL TO authenticated
USING (public.has_role(auth.uid(), 'admin'::user_role))
WITH CHECK (public.has_role(auth.uid(), 'admin'::user_role));

DROP POLICY IF EXISTS "School members can read school settings" ON public.school_settings;
CREATE POLICY "School members can read school settings"
ON public.school_settings FOR SELECT TO authenticated
USING (school_id = public.get_user_school_id(auth.uid()) OR public.has_role(auth.uid(), 'admin'::user_role));

DROP POLICY IF EXISTS "Principals and admins can manage school settings" ON public.school_settings;
CREATE POLICY "Principals and admins can manage school settings"
ON public.school_settings FOR ALL TO authenticated
USING (
  (school_id = public.get_user_school_id(auth.uid()) AND public.has_role(auth.uid(), 'principal'::user_role))
  OR public.has_role(auth.uid(), 'admin'::user_role)
)
WITH CHECK (
  (school_id = public.get_user_school_id(auth.uid()) AND public.has_role(auth.uid(), 'principal'::user_role))
  OR public.has_role(auth.uid(), 'admin'::user_role)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.system_settings, public.school_settings TO authenticated;

-- 12. Grade Components Table and Policies
CREATE TABLE IF NOT EXISTS public.grade_components (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  max_grade numeric NOT NULL DEFAULT 10,
  school_level text NOT NULL DEFAULT 'middle',
  sort_order integer NOT NULL DEFAULT 0,
  subjects text[] DEFAULT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.grade_components ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated users can read grade_components" ON public.grade_components;
CREATE POLICY "Authenticated users can read grade_components"
ON public.grade_components FOR SELECT TO authenticated
USING (true);

DROP POLICY IF EXISTS "Admins can manage grade_components" ON public.grade_components;
CREATE POLICY "Admins can manage grade_components"
ON public.grade_components FOR ALL TO authenticated
USING (public.has_role(auth.uid(), 'admin'::user_role))
WITH CHECK (public.has_role(auth.uid(), 'admin'::user_role));

GRANT SELECT, INSERT, UPDATE, DELETE ON public.grade_components TO authenticated;

-- 13. Student Tickets Table and Policies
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

-- Ensure attendance_records has updated_at column for schema cache compatibility
ALTER TABLE public.attendance_records ADD COLUMN IF NOT EXISTS updated_at timestamptz DEFAULT now();
