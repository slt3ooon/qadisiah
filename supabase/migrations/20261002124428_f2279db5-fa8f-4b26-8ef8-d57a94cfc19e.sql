DROP POLICY IF EXISTS "Signed-in users read system settings" ON public.system_settings;
CREATE POLICY "School members read shared system settings" ON public.system_settings
FOR SELECT TO authenticated
USING (
  public.has_role(auth.uid(), 'admin')
  OR (
    key IN ('system_terms_config', 'system_holidays')
    AND EXISTS (SELECT 1 FROM public.user_roles ur WHERE ur.user_id = auth.uid())
  )
);