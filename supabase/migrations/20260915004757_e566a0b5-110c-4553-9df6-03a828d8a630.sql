REVOKE EXECUTE ON FUNCTION public.reset_teacher_password(UUID, TEXT) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.reset_student_password(UUID, TEXT, TEXT) FROM PUBLIC, anon;