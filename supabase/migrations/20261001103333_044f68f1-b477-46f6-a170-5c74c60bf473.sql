DROP POLICY IF EXISTS "Public read system settings" ON public.system_settings;
CREATE POLICY "Signed-in users read system settings" ON public.system_settings FOR SELECT TO authenticated USING (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "Principals and admins manage school settings" ON public.school_settings;
DROP POLICY IF EXISTS "School members read school settings" ON public.school_settings;
CREATE POLICY "School members read school settings" ON public.school_settings FOR SELECT TO authenticated
  USING (school_id = public.get_user_school_id(auth.uid()) OR public.has_role(auth.uid(), 'admin'::user_role));
CREATE POLICY "Principals and admins manage school settings" ON public.school_settings FOR ALL TO authenticated
  USING ((public.has_role(auth.uid(), 'principal'::user_role) AND school_id = public.get_user_school_id(auth.uid())) OR public.has_role(auth.uid(), 'admin'::user_role))
  WITH CHECK ((public.has_role(auth.uid(), 'principal'::user_role) AND school_id = public.get_user_school_id(auth.uid())) OR public.has_role(auth.uid(), 'admin'::user_role));