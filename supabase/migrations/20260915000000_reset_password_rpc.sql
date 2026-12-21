-- =========================================================
--  سكربت تمكين تغيير كلمات المرور للمدير والموجه الطلابي
--  قم بنسخ هذا السكربت وتشغيله في Supabase SQL Editor
-- =========================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

-- 1. إضافة سياسة RLS لجدول student_credentials تسمح للمعلمين والمدراء بتحديث كلمات مرور الطلاب
DROP POLICY IF EXISTS "Principals and Counselors can manage student_credentials" ON public.student_credentials;
CREATE POLICY "Principals and Counselors can manage student_credentials"
ON public.student_credentials
FOR ALL
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.teachers t
    JOIN public.profiles p ON p.national_id = t.national_id
    WHERE p.user_id = auth.uid()
  ) OR EXISTS (
    SELECT 1 FROM public.user_roles ur
    WHERE ur.user_id = auth.uid() AND ur.role = 'principal'
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.teachers t
    JOIN public.profiles p ON p.national_id = t.national_id
    WHERE p.user_id = auth.uid()
  ) OR EXISTS (
    SELECT 1 FROM public.user_roles ur
    WHERE ur.user_id = auth.uid() AND ur.role = 'principal'
  )
);

-- 2. دالة RPC لتغيير كلمة مرور المعلم (خاصة بالمدير فقط)
CREATE OR REPLACE FUNCTION public.reset_teacher_password(
  p_teacher_id UUID,
  p_new_password TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, extensions
AS $$
DECLARE
  v_caller_id UUID := auth.uid();
  v_is_principal BOOLEAN := FALSE;
  v_target_user_id UUID;
BEGIN
  IF v_caller_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'غير مصرح - يرجى تسجيل الدخول');
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.user_roles ur
    WHERE ur.user_id = v_caller_id AND ur.role = 'principal'
  ) OR EXISTS (
    SELECT 1 FROM public.teachers t
    JOIN public.profiles p ON p.national_id = t.national_id
    WHERE p.user_id = v_caller_id AND (t.position = 'principal' OR t.position = 'مدير' OR t.position = 'مدير المدرسة')
  ) INTO v_is_principal;

  IF NOT v_is_principal THEN
    RETURN jsonb_build_object('success', false, 'error', 'فقط مدير المدرسة يملك صلاحية تغيير كلمة مرور المعلمين');
  END IF;

  IF p_new_password IS NULL OR length(p_new_password) < 4 THEN
    RETURN jsonb_build_object('success', false, 'error', 'كلمة المرور يجب أن تكون 4 أحرف على الأقل');
  END IF;

  SELECT p.user_id INTO v_target_user_id
  FROM public.teachers t
  JOIN public.profiles p ON p.national_id = t.national_id
  WHERE t.id = p_teacher_id;
  IF v_target_user_id IS NULL THEN
    v_target_user_id := p_teacher_id;
  END IF;

  UPDATE auth.users
  SET encrypted_password = extensions.crypt(p_new_password, extensions.gen_salt('bf')),
      updated_at = now()
  WHERE id = v_target_user_id;

  RETURN jsonb_build_object('success', true);
END;
$$;

GRANT EXECUTE ON FUNCTION public.reset_teacher_password(UUID, TEXT) TO authenticated;

-- 3. دالة RPC لتغيير كلمة مرور الطالب (خاصة بالمدير والموجه)
CREATE OR REPLACE FUNCTION public.reset_student_password(
  p_student_id UUID,
  p_password_hash TEXT,
  p_new_password TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, extensions
AS $$
DECLARE
  v_caller_id UUID := auth.uid();
  v_is_principal BOOLEAN := FALSE;
  v_is_counselor BOOLEAN := FALSE;
  v_student_user_id UUID;
BEGIN
  IF v_caller_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'غير مصرح - يرجى تسجيل الدخول');
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.user_roles ur
    WHERE ur.user_id = v_caller_id AND ur.role = 'principal'
  ) OR EXISTS (
    SELECT 1 FROM public.teachers t
    JOIN public.profiles p ON p.national_id = t.national_id
    WHERE p.user_id = v_caller_id AND (t.position = 'principal' OR t.position = 'مدير' OR t.position = 'مدير المدرسة')
  ) INTO v_is_principal;

  SELECT EXISTS (
    SELECT 1 FROM public.teachers t
    JOIN public.profiles p ON p.national_id = t.national_id
    WHERE p.user_id = v_caller_id
  ) INTO v_is_counselor;

  IF NOT (v_is_principal OR v_is_counselor) THEN
    RETURN jsonb_build_object('success', false, 'error', 'ليس لديك صلاحية لتغيير كلمة مرور الطالب');
  END IF;

  IF p_password_hash IS NULL OR length(p_password_hash) < 5 THEN
    RETURN jsonb_build_object('success', false, 'error', 'رمز كلمة المرور غير صالح');
  END IF;

  INSERT INTO public.student_credentials (student_id, password_hash, updated_at)
  VALUES (p_student_id, p_password_hash, now())
  ON CONFLICT (student_id)
  DO UPDATE SET password_hash = EXCLUDED.password_hash, updated_at = now();

  SELECT user_id INTO v_student_user_id FROM public.students WHERE id = p_student_id;

  IF v_student_user_id IS NOT NULL AND p_new_password IS NOT NULL AND length(p_new_password) > 0 THEN
    UPDATE auth.users
    SET encrypted_password = extensions.crypt(p_new_password, extensions.gen_salt('bf')),
        updated_at = now()
    WHERE id = v_student_user_id;
  END IF;

  RETURN jsonb_build_object('success', true);
END;
$$;

GRANT EXECUTE ON FUNCTION public.reset_student_password(UUID, TEXT, TEXT) TO authenticated;
