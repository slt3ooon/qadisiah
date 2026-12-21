
-- Update validate_teacher_assignment to handle "grade|section" format
CREATE OR REPLACE FUNCTION public.validate_teacher_assignment(_teacher_user_id uuid, _student_id uuid, _subject text DEFAULT NULL)
RETURNS boolean
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public'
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
  WHERE p.user_id = _teacher_user_id;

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

-- Add monthly_tests_url column to schools
ALTER TABLE public.schools ADD COLUMN IF NOT EXISTS monthly_tests_url text DEFAULT NULL;
