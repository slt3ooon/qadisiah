CREATE TABLE public.grade_components (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  name text NOT NULL,
  max_grade numeric NOT NULL DEFAULT 10,
  school_level text NOT NULL,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.grade_components TO authenticated;
GRANT ALL ON public.grade_components TO service_role;

ALTER TABLE public.grade_components ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated can view grade components"
ON public.grade_components FOR SELECT TO authenticated USING (true);

CREATE POLICY "Admins can insert grade components"
ON public.grade_components FOR INSERT TO authenticated
WITH CHECK (public.has_role(auth.uid(), 'admin'::user_role));

CREATE POLICY "Admins can update grade components"
ON public.grade_components FOR UPDATE TO authenticated
USING (public.has_role(auth.uid(), 'admin'::user_role))
WITH CHECK (public.has_role(auth.uid(), 'admin'::user_role));

CREATE POLICY "Admins can delete grade components"
ON public.grade_components FOR DELETE TO authenticated
USING (public.has_role(auth.uid(), 'admin'::user_role));

CREATE TRIGGER update_grade_components_updated_at
BEFORE UPDATE ON public.grade_components
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();