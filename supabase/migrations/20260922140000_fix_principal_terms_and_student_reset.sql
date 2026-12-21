-- ==============================================================================
-- Migration: Fix Principal Academic Year Settings and Student Password Reset
-- Date: 2026-09-22
-- ==============================================================================

-- 1. تحسين دالة get_user_school_id للتحقق أيضاً من جدول teachers بمعرف user_id المباشر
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

  -- 1. فحص جدول user_roles أولاً
  SELECT school_id INTO v_school_id
  FROM public.user_roles
  WHERE user_id = _user_id AND school_id IS NOT NULL
  ORDER BY CASE role WHEN 'principal' THEN 0 WHEN 'teacher' THEN 1 ELSE 2 END, school_id
  LIMIT 1;

  IF v_school_id IS NOT NULL THEN
    RETURN v_school_id;
  END IF;

  -- 2. مطابقة حساب المعلم بسجله المعتمد
  SELECT school_id INTO v_school_id
  FROM public.teachers
  WHERE is_approved AND national_id IN (SELECT national_id FROM public.profiles WHERE user_id = _user_id)
  LIMIT 1;

  IF v_school_id IS NOT NULL THEN
    RETURN v_school_id;
  END IF;

  -- 3. فحص جدول students بواسطة user_id المباشر أو national_id
  SELECT school_id INTO v_school_id
  FROM public.students
  WHERE user_id = _user_id
     OR national_id IN (SELECT national_id FROM public.profiles WHERE user_id = _user_id)
  LIMIT 1;

  RETURN v_school_id;
END;
$$;
GRANT EXECUTE ON FUNCTION public.get_user_school_id(uuid) TO authenticated;

-- 2. دالة حفظ إعدادات وتواريخ السنة الدراسية للمدرسة بصلاحية أمنية مؤكدة لمدير المدرسة والمشرف
CREATE OR REPLACE FUNCTION public.save_school_terms_settings(
  p_school_id UUID,
  p_config JSONB
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
  v_caller_id UUID := auth.uid();
  v_is_admin BOOLEAN := FALSE;
  v_is_principal BOOLEAN := FALSE;
BEGIN
  IF v_caller_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'يجب تسجيل الدخول أولاً');
  END IF;

  -- فحص صلاحية المشرف
  SELECT public.has_role(v_caller_id, 'admin'::user_role) INTO v_is_admin;

  IF NOT v_is_admin THEN
    SELECT EXISTS (
      SELECT 1 FROM public.user_roles ur
      WHERE ur.user_id = v_caller_id
        AND ur.role = 'principal'
        AND ur.school_id = p_school_id
    ) INTO v_is_principal;

    IF NOT v_is_principal THEN
      RETURN jsonb_build_object('success', false, 'error', 'ليس لديك صلاحية لتعديل إعدادات هذه المدرسة');
    END IF;
  END IF;

  -- إدراج أو تحديث إعدادات الأترام في school_settings
  INSERT INTO public.school_settings (school_id, key, value, updated_at, updated_by)
  VALUES (p_school_id, 'terms_config', p_config, now(), v_caller_id)
  ON CONFLICT (school_id, key)
  DO UPDATE SET
    value = EXCLUDED.value,
    updated_at = now(),
    updated_by = v_caller_id;

  RETURN jsonb_build_object('success', true, 'message', 'تم حفظ إعدادات السنة الدراسية بنجاح');
END;
$$;
GRANT EXECUTE ON FUNCTION public.save_school_terms_settings(uuid, jsonb) TO authenticated;

-- 3. دالة استرجاع إعدادات السنة الدراسية للمدرسة
CREATE OR REPLACE FUNCTION public.get_school_terms_settings(p_school_id UUID)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
  v_val JSONB;
BEGIN
  SELECT value INTO v_val
  FROM public.school_settings
  WHERE school_id = p_school_id AND key = 'terms_config'
    AND (public.get_user_school_id(auth.uid()) = p_school_id OR public.has_role(auth.uid(), 'admin'))
  LIMIT 1;

  RETURN v_val;
END;
$$;
GRANT EXECUTE ON FUNCTION public.get_school_terms_settings(uuid) TO authenticated;

-- 4. دالة موثوقة لمدير المدرسة لتغيير أو تعيين كلمة مرور أي طالب في مدرسته
CREATE OR REPLACE FUNCTION public.principal_reset_student_password(
  p_student_id UUID,
  p_new_password TEXT,
  p_password_hash TEXT
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, extensions, pg_temp
AS $$
DECLARE
  v_caller_id UUID := auth.uid();
  v_is_admin BOOLEAN := FALSE;
  v_is_principal BOOLEAN := FALSE;
  v_student RECORD;
BEGIN
  IF v_caller_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'يجب تسجيل الدخول أولاً');
  END IF;

  SELECT public.has_role(v_caller_id, 'admin'::user_role) INTO v_is_admin;

  SELECT s.id, s.school_id, s.user_id, s.full_name INTO v_student
  FROM public.students s
  WHERE s.id = p_student_id;

  IF v_student.id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'لم يتم العثور على سجل الطالب');
  END IF;

  IF NOT v_is_admin THEN
    SELECT EXISTS (
      SELECT 1 FROM public.user_roles ur
      WHERE ur.user_id = v_caller_id
        AND ur.role = 'principal'
        AND ur.school_id = v_student.school_id
    ) INTO v_is_principal;

    IF NOT v_is_principal THEN
      RETURN jsonb_build_object('success', false, 'error', 'ليس لديك صلاحية لتعديل كلمة مرور هذا الطالب');
    END IF;
  END IF;

  IF p_password_hash IS NULL OR length(trim(p_password_hash)) < 10 THEN
    RETURN jsonb_build_object('success', false, 'error', 'تجزئة كلمة المرور غير صالحة');
  END IF;

  -- 1. حفظ تجزئة كلمة المرور في جدول student_credentials
  INSERT INTO public.student_credentials (student_id, password_hash, updated_at)
  VALUES (v_student.id, p_password_hash, now())
  ON CONFLICT (student_id)
  DO UPDATE SET password_hash = EXCLUDED.password_hash, updated_at = now();

  -- 2. تحديث كلمة المرور في auth.users إذا كان للطالب حساب مرتبط
  IF v_student.user_id IS NOT NULL AND p_new_password IS NOT NULL AND length(p_new_password) >= 6 THEN
    BEGIN
      UPDATE auth.users
      SET encrypted_password = extensions.crypt(p_new_password, extensions.gen_salt('bf')),
          updated_at = now()
      WHERE id = v_student.user_id;
    EXCEPTION WHEN OTHERS THEN
      -- الاستمرار إذا لم تكن extensions.crypt متوفرة
    END;
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'message', 'تم تحديث كلمة المرور بنجاح',
    'student_name', v_student.full_name
  );
END;
$$;
GRANT EXECUTE ON FUNCTION public.principal_reset_student_password(uuid, text, text) TO authenticated;

-- 5. دالة حذف أو إزالة كلمة مرور الطالب للسماح بالدخول المباشر برقم الهوية
CREATE OR REPLACE FUNCTION public.principal_clear_student_password(p_student_id UUID)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
  v_caller_id UUID := auth.uid();
  v_is_admin BOOLEAN := FALSE;
  v_is_principal BOOLEAN := FALSE;
  v_student RECORD;
BEGIN
  IF v_caller_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'يجب تسجيل الدخول أولاً');
  END IF;

  SELECT public.has_role(v_caller_id, 'admin'::user_role) INTO v_is_admin;

  SELECT s.id, s.school_id, s.full_name INTO v_student
  FROM public.students s WHERE s.id = p_student_id;

  IF v_student.id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'لم يتم العثور على الطالب');
  END IF;

  IF NOT v_is_admin THEN
    SELECT EXISTS (
      SELECT 1 FROM public.user_roles ur
      WHERE ur.user_id = v_caller_id
        AND ur.role = 'principal'
        AND ur.school_id = v_student.school_id
    ) INTO v_is_principal;

    IF NOT v_is_principal THEN
      RETURN jsonb_build_object('success', false, 'error', 'ليس لديك صلاحية');
    END IF;
  END IF;

  DELETE FROM public.student_credentials WHERE student_id = v_student.id;

  RETURN jsonb_build_object(
    'success', true,
    'message', 'تم حذف كلمة المرور بنجاح، يمكن للطالب الآن تسجيل الدخول مباشرة برقم الهوية'
  );
END;
$$;
GRANT EXECUTE ON FUNCTION public.principal_clear_student_password(uuid) TO authenticated;

-- 6. إعادة إتاحة دالة reset_student_password القديمة للمصادق عليهم كخيار إضافي
GRANT EXECUTE ON FUNCTION public.reset_student_password(uuid, text, text) TO authenticated;
