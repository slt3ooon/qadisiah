-- Migration: 20260922130000_fix_admin_delete_and_student_password.sql
-- Fix: Remove auth.users direct queries from public.schools RLS policies to eliminate "permission denied for table users"
-- Fix: Add student password RPCs for secure verification and changes

-- 1. إصلاح سياسات جدول المدارس (استبدال استعلام auth.users بالاعتماد على auth.jwt() و has_role)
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

GRANT ALL ON public.schools TO authenticated;

-- 2. دالة استرجاع المدارس للمشرف العام
CREATE OR REPLACE FUNCTION public.admin_get_schools()
RETURNS TABLE (
  id uuid, name text, code text, school_level text, created_at timestamptz,
  student_count bigint, teacher_count bigint, principal_name text, principal_user_id uuid
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NOT (
    public.has_role(auth.uid(), 'admin'::user_role)
  ) THEN
    RAISE EXCEPTION 'غير مصرح - يتطلب صلاحيات المشرف';
  END IF;

  RETURN QUERY
  SELECT 
    s.id, s.name, s.code, s.school_level, s.created_at,
    (SELECT COUNT(*) FROM public.students st WHERE st.school_id = s.id) as student_count,
    (SELECT COUNT(*) FROM public.teachers t WHERE t.school_id = s.id) as teacher_count,
    p.full_name as principal_name,
    ur.user_id as principal_user_id
  FROM public.schools s
  LEFT JOIN public.user_roles ur ON ur.school_id = s.id AND ur.role = 'principal'
  LEFT JOIN public.profiles p ON p.user_id = ur.user_id
  ORDER BY s.created_at DESC;
END;
$$;

-- 3. دالة حذف المدرسة وكافة سجلاتها التابعة
CREATE OR REPLACE FUNCTION public.admin_delete_school(p_school_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_is_admin boolean := false;
BEGIN
  v_is_admin := (
    public.has_role(auth.uid(), 'admin'::user_role)
  );

  IF NOT v_is_admin THEN
    RETURN jsonb_build_object('success', false, 'error', 'غير مصرح - صلاحيات المشرف مطلوبة');
  END IF;

  -- حذف كافة السجلات التابعة بالترتيب لمنع تعارض المفاتيح الأجنبية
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

-- 4. دالة تغيير كلمة مرور مدير المدرسة
CREATE OR REPLACE FUNCTION public.admin_reset_principal_password(p_school_id uuid, p_new_password text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'auth', 'extensions', 'pg_temp'
AS $$
DECLARE
  v_caller_id UUID := auth.uid();
  v_principal_user_id UUID;
  v_is_admin BOOLEAN := FALSE;
BEGIN
  v_is_admin := (
    public.has_role(v_caller_id, 'admin'::user_role)
  );

  IF v_caller_id IS NULL OR NOT v_is_admin THEN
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
    RETURN jsonb_build_object('success', false, 'error', 'لم يتم العثور على مدير لهذه المدرسة');
  END IF;

  UPDATE auth.users
  SET encrypted_password = extensions.crypt(p_new_password, extensions.gen_salt('bf'))
  WHERE id = v_principal_user_id;

  RETURN jsonb_build_object('success', true, 'message', 'تم تغيير كلمة المرور بنجاح');
END;
$$;

-- 5. دوال جلب وتعيين كلمة مرور الطالب
CREATE OR REPLACE FUNCTION public.get_my_password_hash()
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_hash text;
BEGIN
  SELECT sc.password_hash INTO v_hash
  FROM public.student_credentials sc
  JOIN public.students s ON s.id = sc.student_id
  WHERE s.user_id = auth.uid()
  LIMIT 1;

  IF v_hash IS NULL THEN
    SELECT sc.password_hash INTO v_hash
    FROM public.student_credentials sc
    WHERE sc.student_id = auth.uid()
    LIMIT 1;
  END IF;

  RETURN v_hash;
END;
$$;

CREATE OR REPLACE FUNCTION public.student_change_password(p_old_password text, p_new_password text, p_new_hash text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_student_id uuid;
BEGIN
  SELECT id INTO v_student_id
  FROM public.students
  WHERE user_id = auth.uid()
  LIMIT 1;

  IF v_student_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'لم يتم العثور على بيانات الطالب');
  END IF;

  IF p_new_hash IS NULL OR length(trim(p_new_hash)) < 10 THEN
    RETURN jsonb_build_object('success', false, 'error', 'تجزئة كلمة المرور غير صالحة');
  END IF;

  INSERT INTO public.student_credentials (student_id, password_hash, updated_at)
  VALUES (v_student_id, p_new_hash, now())
  ON CONFLICT (student_id)
  DO UPDATE SET password_hash = EXCLUDED.password_hash, updated_at = now();

  RETURN jsonb_build_object('success', true, 'message', 'تم حفظ كلمة المرور بنجاح');
END;
$$;

-- 6. منح الصلاحيات
GRANT EXECUTE ON FUNCTION public.admin_get_schools() TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_reset_principal_password(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_delete_school(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_my_password_hash() TO authenticated;
GRANT EXECUTE ON FUNCTION public.student_change_password(text, text, text) TO authenticated;
