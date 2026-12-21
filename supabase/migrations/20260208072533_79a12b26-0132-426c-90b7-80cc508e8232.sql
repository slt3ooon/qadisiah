
-- Add user_id column to students for proper auth linkage
ALTER TABLE public.students ADD COLUMN IF NOT EXISTS user_id uuid;
CREATE INDEX IF NOT EXISTS idx_students_user_id ON public.students(user_id);

-- ===== FIX STUDENTS TABLE POLICIES =====
-- Remove overly broad policy that lets any school user see all students
DROP POLICY IF EXISTS "Students can view themselves" ON public.students;

-- Students can only view their own record (via user_id)
CREATE POLICY "Students can view own record" ON public.students
  FOR SELECT USING (user_id = auth.uid());

-- Teachers can view students in their school (role-checked)
CREATE POLICY "Teachers can view school students" ON public.students
  FOR SELECT USING (
    has_role(auth.uid(), 'teacher'::user_role) 
    AND school_id = get_user_school_id(auth.uid())
  );

-- ===== FIX TEACHERS TABLE POLICIES =====
-- Remove overly broad policy
DROP POLICY IF EXISTS "Teachers can view themselves" ON public.teachers;

-- Teachers can only view their own record
CREATE POLICY "Teachers can view own record" ON public.teachers
  FOR SELECT USING (
    national_id IN (
      SELECT profiles.national_id FROM profiles WHERE profiles.user_id = auth.uid()
    )
  );

-- Principals can view all teachers in their school
CREATE POLICY "Principals can view school teachers" ON public.teachers
  FOR SELECT USING (
    has_role(auth.uid(), 'principal'::user_role) 
    AND school_id = get_user_school_id(auth.uid())
  );

-- ===== FIX ATTENDANCE RECORDS POLICIES =====
DROP POLICY IF EXISTS "School users can view attendance" ON public.attendance_records;
DROP POLICY IF EXISTS "Students can view their attendance" ON public.attendance_records;
DROP POLICY IF EXISTS "Teachers can manage attendance" ON public.attendance_records;

-- Students can only view their own attendance
CREATE POLICY "Students can view own attendance" ON public.attendance_records
  FOR SELECT USING (
    student_id IN (SELECT id FROM students WHERE user_id = auth.uid())
  );

-- Teachers can manage attendance (role-checked)
CREATE POLICY "Teachers can manage attendance" ON public.attendance_records
  FOR ALL USING (
    has_role(auth.uid(), 'teacher'::user_role) 
    AND student_id IN (
      SELECT id FROM students WHERE school_id = get_user_school_id(auth.uid())
    )
  );

-- Principals can view attendance
CREATE POLICY "Principals can view attendance" ON public.attendance_records
  FOR SELECT USING (
    has_role(auth.uid(), 'principal'::user_role) 
    AND student_id IN (
      SELECT id FROM students WHERE school_id = get_user_school_id(auth.uid())
    )
  );

-- ===== FIX GRADE RECORDS POLICIES =====
DROP POLICY IF EXISTS "School users can view grades" ON public.grade_records;
DROP POLICY IF EXISTS "Students can view their grades" ON public.grade_records;
DROP POLICY IF EXISTS "Teachers can manage grades" ON public.grade_records;

-- Students can only view their own grades
CREATE POLICY "Students can view own grades" ON public.grade_records
  FOR SELECT USING (
    student_id IN (SELECT id FROM students WHERE user_id = auth.uid())
  );

-- Teachers can manage grades (role-checked)
CREATE POLICY "Teachers can manage grades" ON public.grade_records
  FOR ALL USING (
    has_role(auth.uid(), 'teacher'::user_role) 
    AND student_id IN (
      SELECT id FROM students WHERE school_id = get_user_school_id(auth.uid())
    )
  );

-- Principals can view grades
CREATE POLICY "Principals can view grades" ON public.grade_records
  FOR SELECT USING (
    has_role(auth.uid(), 'principal'::user_role) 
    AND student_id IN (
      SELECT id FROM students WHERE school_id = get_user_school_id(auth.uid())
    )
  );
