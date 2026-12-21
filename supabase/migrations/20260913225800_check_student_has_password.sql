-- Create SECURITY DEFINER function to check if student has set a password
CREATE OR REPLACE FUNCTION public.check_student_has_password(_student_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM public.student_credentials WHERE student_id = _student_id
  );
END;
$$;
