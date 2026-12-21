
-- 1. Create validate_teacher_assignment function for DB-level authorization
CREATE OR REPLACE FUNCTION public.validate_teacher_assignment(
  _teacher_user_id uuid,
  _student_id uuid,
  _subject text DEFAULT NULL
)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  teacher_rec RECORD;
  student_class text;
BEGIN
  -- Get teacher data
  SELECT t.classes, t.subjects, t.school_id INTO teacher_rec
  FROM teachers t
  INNER JOIN profiles p ON p.national_id = t.national_id
  WHERE p.user_id = _teacher_user_id;

  IF NOT FOUND THEN
    RETURN FALSE;
  END IF;

  -- Get student class
  SELECT class INTO student_class
  FROM students
  WHERE id = _student_id AND school_id = teacher_rec.school_id;

  IF NOT FOUND THEN
    RETURN FALSE;
  END IF;

  -- Check class assignment (if teacher has classes assigned)
  IF teacher_rec.classes IS NOT NULL AND array_length(teacher_rec.classes, 1) > 0 THEN
    IF NOT (student_class = ANY(teacher_rec.classes)) THEN
      RETURN FALSE;
    END IF;
  END IF;

  -- Check subject if provided (if teacher has subjects assigned)
  IF _subject IS NOT NULL AND teacher_rec.subjects IS NOT NULL AND array_length(teacher_rec.subjects, 1) > 0 THEN
    IF NOT (_subject = ANY(teacher_rec.subjects)) THEN
      RETURN FALSE;
    END IF;
  END IF;

  RETURN TRUE;
END;
$$;

-- 2. Update RLS policies for grade_records to validate teacher assignment
DROP POLICY IF EXISTS "Teachers can manage grades" ON public.grade_records;
CREATE POLICY "Teachers can manage grades" ON public.grade_records
  FOR ALL USING (
    has_role(auth.uid(), 'teacher'::user_role)
    AND validate_teacher_assignment(auth.uid(), student_id, subject)
  );

-- 3. Update RLS policies for attendance_records to validate teacher assignment
DROP POLICY IF EXISTS "Teachers can manage attendance" ON public.attendance_records;
CREATE POLICY "Teachers can manage attendance" ON public.attendance_records
  FOR ALL USING (
    has_role(auth.uid(), 'teacher'::user_role)
    AND validate_teacher_assignment(auth.uid(), student_id, NULL)
  );

-- 4. Add teacher invite token expiration
ALTER TABLE public.schools ADD COLUMN IF NOT EXISTS teacher_invite_token_expires_at TIMESTAMPTZ DEFAULT (NOW() + INTERVAL '30 days');

-- 5. Create function to regenerate teacher invite token
CREATE OR REPLACE FUNCTION public.refresh_teacher_invite_token(_school_id uuid)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  new_token text;
BEGIN
  -- Verify caller is principal of this school
  IF NOT (
    has_role(auth.uid(), 'principal'::user_role) 
    AND get_user_school_id(auth.uid()) = _school_id
  ) THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  new_token := encode(extensions.gen_random_bytes(32), 'hex');
  
  UPDATE public.schools
  SET teacher_invite_token = new_token,
      teacher_invite_token_expires_at = NOW() + INTERVAL '30 days'
  WHERE id = _school_id;

  RETURN new_token;
END;
$$;

-- 6. Secure announcements bucket - make private and update policies
UPDATE storage.buckets SET public = false WHERE id = 'announcements';

DROP POLICY IF EXISTS "Anyone can view announcement files" ON storage.objects;
CREATE POLICY "School members can view announcement files"
  ON storage.objects FOR SELECT
  USING (
    bucket_id = 'announcements' 
    AND auth.uid() IS NOT NULL
    AND (storage.foldername(name))[1]::uuid = get_user_school_id(auth.uid())
  );
