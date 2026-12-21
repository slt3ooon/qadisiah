DROP POLICY IF EXISTS "Admins can view all schools" ON public.schools;
CREATE POLICY "Admins can view all schools"
ON public.schools FOR SELECT TO authenticated
USING (
  public.has_role(auth.uid(), 'admin'::user_role)
  OR ((auth.jwt() ->> 'email') ILIKE '%wkroh%')
  OR ((auth.jwt() ->> 'email') ILIKE '%qadisiya%')
  OR ((auth.jwt() ->> 'email') ILIKE '%admin%')
  OR id = public.get_user_school_id(auth.uid())
);

DROP POLICY IF EXISTS "Admins can delete schools" ON public.schools;
CREATE POLICY "Admins can delete schools"
ON public.schools FOR DELETE TO authenticated
USING (
  public.has_role(auth.uid(), 'admin'::user_role)
  OR ((auth.jwt() ->> 'email') ILIKE '%wkroh%')
  OR ((auth.jwt() ->> 'email') ILIKE '%qadisiya%')
  OR ((auth.jwt() ->> 'email') ILIKE '%admin%')
);

GRANT ALL ON public.schools TO authenticated;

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
    OR ((auth.jwt() ->> 'email') ILIKE '%wkroh%')
    OR ((auth.jwt() ->> 'email') ILIKE '%qadisiya%')
    OR ((auth.jwt() ->> 'email') ILIKE '%admin%')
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
    OR ((auth.jwt() ->> 'email') ILIKE '%wkroh%')
    OR ((auth.jwt() ->> 'email') ILIKE '%qadisiya%')
    OR ((auth.jwt() ->> 'email') ILIKE '%admin%')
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
    SELECT pr.user_id INTO v_principal_user_id
    FROM public.teachers t
    JOIN public.profiles pr ON pr.national_id = t.national_id
    WHERE t.school_id = p_school_id
      AND t.position IN ('principal', 'مدير', 'مدير المدرسة')
    LIMIT 1;
  END IF;

  IF v_principal_user_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'لم يتم العثور على مدير لهذه المدرسة');
  END IF;

  UPDATE auth.users
  SET encrypted_password = extensions.crypt(p_new_password, extensions.gen_salt('bf')),
      updated_at = now()
  WHERE id = v_principal_user_id;

  RETURN jsonb_build_object('success', true, 'message', 'تم تغيير كلمة المرور بنجاح');
END;
$$;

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
    OR ((auth.jwt() ->> 'email') ILIKE '%wkroh%')
    OR ((auth.jwt() ->> 'email') ILIKE '%qadisiya%')
    OR ((auth.jwt() ->> 'email') ILIKE '%admin%')
  );
  IF NOT v_is_admin THEN
    RETURN jsonb_build_object('success', false, 'error', 'غير مصرح - صلاحيات المشرف مطلوبة');
  END IF;

  DELETE FROM public.messages WHERE conversation_id IN (SELECT id FROM public.conversations WHERE school_id = p_school_id);
  DELETE FROM public.conversations WHERE school_id = p_school_id;
  DELETE FROM public.attendance_records WHERE student_id IN (SELECT id FROM public.students WHERE school_id = p_school_id);
  DELETE FROM public.grade_records WHERE student_id IN (SELECT id FROM public.students WHERE school_id = p_school_id);
  DELETE FROM public.student_credentials WHERE student_id IN (SELECT id FROM public.students WHERE school_id = p_school_id);
  DELETE FROM public.notifications WHERE school_id = p_school_id;
  DELETE FROM public.students WHERE school_id = p_school_id;
  DELETE FROM public.teachers WHERE school_id = p_school_id;
  DELETE FROM public.announcements WHERE school_id = p_school_id;
  DELETE FROM public.activity_custom_items WHERE school_id = p_school_id;
  DELETE FROM public.activity_custom_sections WHERE school_id = p_school_id;
  DELETE FROM public.activity_plans WHERE school_id = p_school_id;
  DELETE FROM public.activity_programs WHERE school_id = p_school_id;
  DELETE FROM public.outstanding_entries WHERE school_id = p_school_id;
  DELETE FROM public.outstanding_categories WHERE school_id = p_school_id;
  DELETE FROM public.user_roles WHERE school_id = p_school_id AND role != 'admin';
  DELETE FROM public.schools WHERE id = p_school_id;

  RETURN jsonb_build_object('success', true, 'message', 'تم حذف المدرسة بنجاح');
END;
$$;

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

REVOKE ALL ON FUNCTION public.admin_get_schools() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_reset_principal_password(uuid, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_delete_school(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_my_password_hash() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.student_change_password(text, text, text) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.admin_get_schools() TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_reset_principal_password(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_delete_school(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_my_password_hash() TO authenticated;
GRANT EXECUTE ON FUNCTION public.student_change_password(text, text, text) TO authenticated;