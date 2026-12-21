
-- 1) grade_records: role-scoped policy (supersedes any OR'd school-membership policy)
DROP POLICY IF EXISTS "Staff can manage grades" ON public.grade_records;
DROP POLICY IF EXISTS "Teachers can manage grades" ON public.grade_records;

CREATE POLICY "Teachers can manage grades" ON public.grade_records
  FOR ALL TO authenticated
  USING (
    (public.has_role(auth.uid(), 'teacher'::user_role)
      AND public.validate_teacher_assignment(auth.uid(), student_id, subject))
    OR (public.has_role(auth.uid(), 'principal'::user_role)
      AND student_id IN (SELECT s.id FROM public.students s WHERE s.school_id = public.get_user_school_id(auth.uid())))
  )
  WITH CHECK (
    (public.has_role(auth.uid(), 'teacher'::user_role)
      AND public.validate_teacher_assignment(auth.uid(), student_id, subject))
    OR (public.has_role(auth.uid(), 'principal'::user_role)
      AND student_id IN (SELECT s.id FROM public.students s WHERE s.school_id = public.get_user_school_id(auth.uid())))
  );

-- 2) conversations: derive participant display names server-side
CREATE OR REPLACE FUNCTION public.resolve_participant_name(_user_id uuid, _fallback text)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    (SELECT s.full_name FROM public.students s WHERE s.user_id = _user_id LIMIT 1),
    (SELECT p.full_name FROM public.profiles p WHERE p.user_id = _user_id LIMIT 1),
    _fallback
  )
$$;

REVOKE ALL ON FUNCTION public.resolve_participant_name(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.resolve_participant_name(uuid, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.set_conversation_participant_names()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  NEW.participant_1_name := public.resolve_participant_name(NEW.participant_1_id, NEW.participant_1_name);
  NEW.participant_2_name := public.resolve_participant_name(NEW.participant_2_id, NEW.participant_2_name);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS set_conversation_participant_names ON public.conversations;
CREATE TRIGGER set_conversation_participant_names
  BEFORE INSERT ON public.conversations
  FOR EACH ROW EXECUTE FUNCTION public.set_conversation_participant_names();

-- 3) student_credentials: approved same-school staff only
DROP POLICY IF EXISTS "Principals and Counselors can manage student_credentials" ON public.student_credentials;

CREATE POLICY "Approved school staff can manage student_credentials"
ON public.student_credentials
FOR ALL
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.students s
    WHERE s.id = student_credentials.student_id
      AND s.school_id = public.get_user_school_id(auth.uid())
      AND (
        public.has_role(auth.uid(), 'principal'::user_role)
        OR EXISTS (
          SELECT 1 FROM public.teachers t
          JOIN public.profiles p ON p.national_id = t.national_id
          WHERE p.user_id = auth.uid()
            AND t.is_approved = true
            AND t.school_id = s.school_id
        )
      )
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.students s
    WHERE s.id = student_credentials.student_id
      AND s.school_id = public.get_user_school_id(auth.uid())
      AND (
        public.has_role(auth.uid(), 'principal'::user_role)
        OR EXISTS (
          SELECT 1 FROM public.teachers t
          JOIN public.profiles p ON p.national_id = t.national_id
          WHERE p.user_id = auth.uid()
            AND t.is_approved = true
            AND t.school_id = s.school_id
        )
      )
  )
);

-- 4) teachers self-registration: cannot self-assign a leadership position
DROP POLICY IF EXISTS "Authenticated users can request teacher access" ON public.teachers;

CREATE POLICY "Authenticated users can request teacher access"
ON public.teachers
FOR INSERT
TO authenticated
WITH CHECK (
  auth.uid() IS NOT NULL
  AND COALESCE(is_approved, false) = false
  AND school_id = public.get_user_school_id(auth.uid())
  AND national_id IN (SELECT p.national_id FROM public.profiles p WHERE p.user_id = auth.uid())
  AND COALESCE(array_length(subjects, 1), 0) <= 20
  AND COALESCE(array_length(classes, 1), 0) <= 40
  AND COALESCE(position, 'teacher') NOT IN ('principal', 'مدير', 'مدير المدرسة', 'وكيل', 'admin')
  AND NOT EXISTS (
    SELECT 1 FROM public.teachers t
    WHERE t.national_id IN (SELECT p.national_id FROM public.profiles p WHERE p.user_id = auth.uid())
      AND t.is_approved = true
  )
);

-- 5) password reset RPCs: school-scoped + approval-gated
CREATE OR REPLACE FUNCTION public.reset_teacher_password(p_teacher_id uuid, p_new_password text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'auth', 'extensions'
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

  IF p_new_password IS NULL OR length(p_new_password) < 4 THEN
    RETURN jsonb_build_object('success', false, 'error', 'كلمة المرور يجب أن تكون 4 أحرف على الأقل');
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

CREATE OR REPLACE FUNCTION public.reset_student_password(p_student_id uuid, p_password_hash text, p_new_password text DEFAULT NULL::text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'auth', 'extensions'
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

  IF p_password_hash IS NULL OR length(p_password_hash) < 5 THEN
    RETURN jsonb_build_object('success', false, 'error', 'رمز كلمة المرور غير صالح');
  END IF;

  INSERT INTO public.student_credentials (student_id, password_hash, updated_at)
  VALUES (p_student_id, p_password_hash, now())
  ON CONFLICT (student_id)
  DO UPDATE SET password_hash = EXCLUDED.password_hash, updated_at = now();

  IF v_student_user_id IS NOT NULL AND p_new_password IS NOT NULL AND length(p_new_password) > 0 THEN
    UPDATE auth.users
    SET encrypted_password = extensions.crypt(p_new_password, extensions.gen_salt('bf')),
        updated_at = now()
    WHERE id = v_student_user_id;
  END IF;

  RETURN jsonb_build_object('success', true);
END;
$$;

REVOKE ALL ON FUNCTION public.reset_teacher_password(uuid, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.reset_student_password(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reset_teacher_password(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.reset_student_password(uuid, text, text) TO authenticated;
