DROP POLICY IF EXISTS "Authenticated can insert schools during signup" ON public.schools;

DROP POLICY IF EXISTS "Authenticated can view grade components" ON public.grade_components;
CREATE POLICY "School members can view grade components"
ON public.grade_components FOR SELECT TO authenticated
USING (EXISTS (SELECT 1 FROM public.user_roles ur WHERE ur.user_id = auth.uid()));

DROP POLICY IF EXISTS "Anyone can view subjects" ON public.subjects;
CREATE POLICY "School members can view subjects"
ON public.subjects FOR SELECT TO authenticated
USING (EXISTS (SELECT 1 FROM public.user_roles ur WHERE ur.user_id = auth.uid()));
REVOKE SELECT ON public.subjects FROM anon;