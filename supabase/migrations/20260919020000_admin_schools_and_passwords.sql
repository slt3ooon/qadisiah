-- ==============================================================================
-- Migration: 20260919020000_admin_schools_and_passwords.sql
-- Description: Grants permissions, policies, and RPC functions for admin 
--              to view schools, delete schools with cascade, and reset passwords
-- ==============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

-- 1. Ensure permissions for authenticated users on schools and helper functions
GRANT SELECT ON public.schools TO authenticated;
GRANT SELECT ON public.schools_public TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_user_school_id(uuid) TO authenticated, anon;

-- 2. Admin RLS policies on schools
DROP POLICY IF EXISTS "Admins can view all schools" ON public.schools;
CREATE POLICY "Admins can view all schools"
ON public.schools FOR SELECT TO authenticated
USING (
  public.has_role(auth.uid(), 'admin'::user_role)
  OR auth.uid() IN (SELECT id FROM auth.users WHERE email ILIKE '%wkroh%' OR email ILIKE '%qadisiya%')
  OR id = public.get_user_school_id(auth.uid())
);

DROP POLICY IF EXISTS "Admins can delete schools" ON public.schools;
CREATE POLICY "Admins can delete schools"
ON public.schools FOR DELETE TO authenticated
USING (
  public.has_role(auth.uid(), 'admin'::user_role)
  OR auth.uid() IN (SELECT id FROM auth.users WHERE email ILIKE '%wkroh%' OR email ILIKE '%qadisiya%')
);

-- 3. High-performance RPC function to get all schools with statistics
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

-- 4. Function to delete a school and all associated data with 1 call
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

  -- Verify caller is admin
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles WHERE user_id = v_caller_id AND role = 'admin'
  ) OR EXISTS (
    SELECT 1 FROM auth.users WHERE id = v_caller_id AND (email ILIKE '%wkroh%' OR email ILIKE '%qadisiya%')
  ) INTO v_is_admin;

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

-- 5. Function to reset principal password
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

  -- Verify caller is admin
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles WHERE user_id = v_caller_id AND role = 'admin'
  ) OR EXISTS (
    SELECT 1 FROM auth.users WHERE id = v_caller_id AND (email ILIKE '%wkroh%' OR email ILIKE '%qadisiya%')
  ) INTO v_is_admin;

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
    -- Fallback: check profile or teacher with position principal
    SELECT p.user_id INTO v_principal_user_id
    FROM public.teachers t
    JOIN public.profiles p ON p.national_id = t.national_id
    WHERE t.school_id = p_school_id AND t.position IN ('principal', 'مدير', 'مدير المدرسة')
    LIMIT 1;
  END IF;

  IF v_principal_user_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'لم يتم العثور على حساب مدير لهذه المدرسة');
  END IF;

  -- Update auth password
  UPDATE auth.users
  SET encrypted_password = extensions.crypt(trim(p_new_password), extensions.gen_salt('bf')),
      updated_at = now()
  WHERE id = v_principal_user_id;

  RETURN jsonb_build_object('success', true, 'message', 'تم تحديث كلمة مرور مدير المدرسة بنجاح');
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_get_schools() TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_delete_school(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_reset_principal_password(uuid, text) TO authenticated;
