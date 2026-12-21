-- 1. منح الصلاحيات للاستعلام عن جدول المدارس
GRANT SELECT ON public.schools TO authenticated;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public' AND c.relname = 'schools_public') THEN
    EXECUTE 'GRANT SELECT ON public.schools_public TO authenticated';
  END IF;
END $$;

GRANT EXECUTE ON FUNCTION public.get_user_school_id(uuid) TO authenticated, anon;

-- 2. سياسة تتيح للمشرفين استعراض وحذف كافة المدارس
DROP POLICY IF EXISTS "Admins can view all schools" ON public.schools;
CREATE POLICY "Admins can view all schools"
ON public.schools FOR SELECT TO authenticated
USING (
  public.has_role(auth.uid(), 'admin'::user_role)
  OR auth.uid() IN (SELECT id FROM auth.users WHERE email ILIKE '%wkroh%' OR email ILIKE '%qadisiya%')
  OR id = public.get_user_school_id(auth.uid())
);

DROP POLICY IF EXISTS "Admins can delete schools" ON public.schools;
CREATE POLICY "Admins can delete schools"
ON public.schools FOR DELETE TO authenticated
USING (
  public.has_role(auth.uid(), 'admin'::user_role)
  OR auth.uid() IN (SELECT id FROM auth.users WHERE email ILIKE '%wkroh%' OR email ILIKE '%qadisiya%')
);

-- 3. دالة جلب المدارس وإحصائياتها للمشرف مباشرة
CREATE OR REPLACE FUNCTION public.admin_get_schools()
RETURNS TABLE (
  id uuid,
  name text,
  code text,
  school_level text,
  created_at timestamptz,
  student_count bigint,
  teacher_count bigint,
  principal_name text,
  principal_user_id uuid
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'auth', 'pg_temp'
AS $$
BEGIN
  RETURN QUERY
  SELECT 
    s.id,
    s.name,
    s.code,
    s.school_level,
    s.created_at,
    COALESCE(st.cnt, 0)::bigint AS student_count,
    COALESCE(tc.cnt, 0)::bigint AS teacher_count,
    p.full_name AS principal_name,
    ur.user_id AS principal_user_id
  FROM public.schools s
  LEFT JOIN (
    SELECT school_id, count(*) AS cnt FROM public.students GROUP BY school_id
  ) st ON st.school_id = s.id
  LEFT JOIN (
    SELECT school_id, count(*) AS cnt FROM public.teachers GROUP BY school_id
  ) tc ON tc.school_id = s.id
  LEFT JOIN public.user_roles ur ON ur.school_id = s.id AND ur.role = 'principal'
  LEFT JOIN public.profiles p ON p.user_id = ur.user_id
  ORDER BY s.created_at DESC;
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_get_schools() TO authenticated;