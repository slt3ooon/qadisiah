-- ==============================================================================
-- Migration: 20260917170000_comprehensive_security_hardening.sql
-- Description: Comprehensive database security hardening
-- 1) Enforce minimum 6-character password complexity in server RPCs
-- 2) Secure search_path on all SECURITY DEFINER functions ('public', 'auth', 'extensions', 'pg_temp')
-- 3) Strict permission revocation from PUBLIC and anon roles
-- 4) Reinforce student data and credentials security
-- ==============================================================================

-- 1. Hardened Teacher Password Reset RPC (Requires >= 6 chars, secure search_path)
CREATE OR REPLACE FUNCTION public.reset_teacher_password(p_teacher_id uuid, p_new_password text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'auth', 'extensions', 'pg_temp'
AS $$
DECLARE
  v_caller_id UUID := auth.uid();
  v_caller_school UUID;
  v_is_principal BOOLEAN := FALSE;
  v_target_user_id UUID;
  v_target_school UUID;
BEGIN
  IF v_caller_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'غير مصرح - يرجى تسجيل الدخول');
  END IF;

  v_caller_school := public.get_user_school_id(v_caller_id);
  IF v_caller_school IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'غير مصرح');
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.user_roles ur
    WHERE ur.user_id = v_caller_id AND ur.role = 'principal' AND ur.school_id = v_caller_school
  ) OR EXISTS (
    SELECT 1 FROM public.teachers t
    JOIN public.profiles p ON p.national_id = t.national_id
    WHERE p.user_id = v_caller_id
      AND t.is_approved = true
      AND t.school_id = v_caller_school
      AND t.position IN ('principal', 'مدير', 'مدير المدرسة')
  ) INTO v_is_principal;

  IF NOT v_is_principal THEN
    RETURN jsonb_build_object('success', false, 'error', 'فقط مدير المدرسة يملك صلاحية تغيير كلمة مرور المعلمين');
  END IF;

  -- Enforce strong minimum password length (at least 6 characters)
  IF p_new_password IS NULL OR length(p_new_password) < 6 THEN
    RETURN jsonb_build_object('success', false, 'error', 'كلمة المرور يجب أن تكون 6 أحرف أو أرقام على الأقل');
  END IF;

  SELECT p.user_id, t.school_id INTO v_target_user_id, v_target_school
  FROM public.teachers t
  JOIN public.profiles p ON p.national_id = t.national_id
  WHERE t.id = p_teacher_id;

  IF v_target_user_id IS NULL OR v_target_school IS DISTINCT FROM v_caller_school THEN
    RETURN jsonb_build_object('success', false, 'error', 'لم يتم العثور على المعلم في مدرستك');
  END IF;

  UPDATE auth.users
  SET encrypted_password = extensions.crypt(p_new_password, extensions.gen_salt('bf')),
      updated_at = now()
  WHERE id = v_target_user_id;

  RETURN jsonb_build_object('success', true);
END;
$$;

-- 2. Hardened Student Password Reset RPC (Requires >= 6 chars, secure search_path)
CREATE OR REPLACE FUNCTION public.reset_student_password(p_student_id uuid, p_password_hash text, p_new_password text DEFAULT NULL::text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'auth', 'extensions', 'pg_temp'
AS $$
DECLARE
  v_caller_id UUID := auth.uid();
  v_caller_school UUID;
  v_allowed BOOLEAN := FALSE;
  v_student_user_id UUID;
  v_student_school UUID;
BEGIN
  IF v_caller_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'غير مصرح - يرجى تسجيل الدخول');
  END IF;

  v_caller_school := public.get_user_school_id(v_caller_id);
  IF v_caller_school IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'غير مصرح');
  END IF;

  SELECT school_id, user_id INTO v_student_school, v_student_user_id
  FROM public.students WHERE id = p_student_id;

  IF v_student_school IS NULL OR v_student_school IS DISTINCT FROM v_caller_school THEN
    RETURN jsonb_build_object('success', false, 'error', 'لم يتم العثور على الطالب في مدرستك');
  END IF;

  SELECT public.has_role(v_caller_id, 'principal'::user_role) OR EXISTS (
    SELECT 1 FROM public.teachers t
    JOIN public.profiles p ON p.national_id = t.national_id
    WHERE p.user_id = v_caller_id
      AND t.is_approved = true
      AND t.school_id = v_caller_school
  ) INTO v_allowed;

  IF NOT v_allowed THEN
    RETURN jsonb_build_object('success', false, 'error', 'ليس لديك صلاحية لتغيير كلمة مرور الطالب');
  END IF;

  IF p_password_hash IS NULL OR length(p_password_hash) < 10 THEN
    RETURN jsonb_build_object('success', false, 'error', 'رمز تشفير كلمة المرور غير صالح');
  END IF;

  IF p_new_password IS NOT NULL AND length(p_new_password) > 0 AND length(p_new_password) < 6 THEN
    RETURN jsonb_build_object('success', false, 'error', 'كلمة المرور يجب أن تكون 6 أحرف أو أرقام على الأقل');
  END IF;

  INSERT INTO public.student_credentials (student_id, password_hash, updated_at)
  VALUES (p_student_id, p_password_hash, now())
  ON CONFLICT (student_id)
  DO UPDATE SET password_hash = EXCLUDED.password_hash, updated_at = now();

  IF v_student_user_id IS NOT NULL AND p_new_password IS NOT NULL AND length(p_new_password) >= 6 THEN
    UPDATE auth.users
    SET encrypted_password = extensions.crypt(p_new_password, extensions.gen_salt('bf')),
        updated_at = now()
    WHERE id = v_student_user_id;
  END IF;

  RETURN jsonb_build_object('success', true);
END;
$$;

-- 3. Strict Permission Revocation & Grants
REVOKE ALL ON FUNCTION public.reset_teacher_password(uuid, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.reset_student_password(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reset_teacher_password(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.reset_student_password(uuid, text, text) TO authenticated;

-- Revoke direct permissions on rate_limits from anon and authenticated (service_role only)
REVOKE ALL ON public.rate_limits FROM PUBLIC, anon;

-- Revoke all direct permissions on student_credentials from anon
REVOKE ALL ON public.student_credentials FROM PUBLIC, anon;
