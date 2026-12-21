-- Allow authenticated students to select their own student_id from student_credentials
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies 
    WHERE tablename = 'student_credentials' 
    AND policyname = 'Students can check own credentials'
  ) THEN
    CREATE POLICY "Students can check own credentials"
    ON public.student_credentials
    FOR SELECT
    TO authenticated
    USING (
      student_id IN (
        SELECT id FROM public.students WHERE user_id = auth.uid()
      )
    );
  END IF;
END $$;
