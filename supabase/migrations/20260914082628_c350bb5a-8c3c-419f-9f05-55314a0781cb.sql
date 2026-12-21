-- 1) outstanding_categories: require teacher/principal role (matches sibling activity tables)
DROP POLICY IF EXISTS "Activity leaders can manage categories" ON public.outstanding_categories;
CREATE POLICY "Activity leaders can manage categories"
  ON public.outstanding_categories FOR ALL TO authenticated
  USING (
    school_id = get_user_school_id(auth.uid())
    AND author_id = auth.uid()
    AND (has_role(auth.uid(), 'teacher'::user_role) OR has_role(auth.uid(), 'principal'::user_role))
  )
  WITH CHECK (
    school_id = get_user_school_id(auth.uid())
    AND author_id = auth.uid()
    AND (has_role(auth.uid(), 'teacher'::user_role) OR has_role(auth.uid(), 'principal'::user_role))
  );

-- 2) conversations: server-side enforcement of initial status / DM settings
CREATE OR REPLACE FUNCTION public.validate_conversation_creation(_initiator uuid, _target uuid, _status text)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_dms_disabled boolean;
  v_require_approval boolean;
BEGIN
  IF _status NOT IN ('active', 'pending') THEN
    RETURN false;
  END IF;

  SELECT COALESCE(cs.dms_disabled, false), COALESCE(cs.require_approval, true)
  INTO v_dms_disabled, v_require_approval
  FROM (SELECT 1) x
  LEFT JOIN public.chat_settings cs ON cs.user_id = _target;

  -- Principals can always start active conversations (supervision)
  IF public.has_role(_initiator, 'principal'::user_role) THEN
    RETURN _status = 'active';
  END IF;

  -- No one else may message a user who disabled DMs
  IF v_dms_disabled THEN
    RETURN false;
  END IF;

  -- Students always require approval
  IF public.has_role(_initiator, 'student'::user_role) THEN
    RETURN _status = 'pending';
  END IF;

  -- Teachers/staff: pending when the target requires approval
  IF v_require_approval THEN
    RETURN _status = 'pending';
  END IF;

  RETURN true;
END;
$$;

DROP POLICY IF EXISTS "Users can create conversations" ON public.conversations;
CREATE POLICY "Users can create conversations"
  ON public.conversations FOR INSERT TO authenticated
  WITH CHECK (
    (participant_1_id = auth.uid() OR participant_2_id = auth.uid())
    AND school_id = get_user_school_id(auth.uid())
    AND get_user_school_id(participant_1_id) = school_id
    AND get_user_school_id(participant_2_id) = school_id
    AND initiated_by = auth.uid()
    AND public.validate_conversation_creation(
      auth.uid(),
      CASE WHEN participant_1_id = auth.uid() THEN participant_2_id ELSE participant_1_id END,
      status
    )
  );

-- 3) schools: hide invite token / password hash columns from regular members
REVOKE SELECT ON public.schools FROM authenticated;
GRANT SELECT (id, name, code, school_level, monthly_tests_url, created_at, updated_at) ON public.schools TO authenticated;

-- 4) teachers: scope self-service inserts to the caller's own school
DROP POLICY IF EXISTS "Authenticated users can request teacher access" ON public.teachers;
CREATE POLICY "Authenticated users can request teacher access"
  ON public.teachers FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() IS NOT NULL
    AND COALESCE(is_approved, false) = false
    AND school_id = get_user_school_id(auth.uid())
    AND national_id IN (SELECT p.national_id FROM public.profiles p WHERE p.user_id = auth.uid())
  );

-- 5) validate_teacher_assignment: only approved teachers count
CREATE OR REPLACE FUNCTION public.validate_teacher_assignment(_teacher_user_id uuid, _student_id uuid, _subject text DEFAULT NULL::text)
RETURNS boolean
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  teacher_rec RECORD;
  student_grade text;
  student_class text;
  student_school uuid;
  class_entry text;
  class_parts text[];
  found_match boolean := false;
BEGIN
  SELECT t.classes, t.subjects, t.school_id INTO teacher_rec
  FROM teachers t
  INNER JOIN profiles p ON p.national_id = t.national_id
  WHERE p.user_id = _teacher_user_id
    AND t.is_approved = true;

  IF NOT FOUND THEN RETURN FALSE; END IF;

  SELECT s.grade, s.class, s.school_id INTO student_grade, student_class, student_school
  FROM students s
  WHERE s.id = _student_id AND s.school_id = teacher_rec.school_id;

  IF student_grade IS NULL THEN RETURN FALSE; END IF;

  IF teacher_rec.classes IS NOT NULL AND array_length(teacher_rec.classes, 1) > 0 THEN
    FOREACH class_entry IN ARRAY teacher_rec.classes LOOP
      class_parts := string_to_array(class_entry, '|');
      IF array_length(class_parts, 1) = 2 THEN
        IF class_parts[1] = student_grade AND class_parts[2] = student_class THEN
          found_match := true;
          EXIT;
        END IF;
      ELSE
        IF class_entry = student_class THEN
          found_match := true;
          EXIT;
        END IF;
      END IF;
    END LOOP;
    IF NOT found_match THEN RETURN FALSE; END IF;
  END IF;

  IF _subject IS NOT NULL AND teacher_rec.subjects IS NOT NULL AND array_length(teacher_rec.subjects, 1) > 0 THEN
    IF NOT (_subject = ANY(teacher_rec.subjects)) THEN
      RETURN FALSE;
    END IF;
  END IF;

  RETURN TRUE;
END;
$$;