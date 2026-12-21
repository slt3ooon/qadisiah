
-- Custom activity sections (like Programs/Plans but user-created)
CREATE TABLE public.activity_custom_sections (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  school_id UUID NOT NULL REFERENCES public.schools(id),
  author_id UUID NOT NULL,
  name TEXT NOT NULL,
  section_type TEXT NOT NULL DEFAULT 'blog', -- 'blog' or 'files'
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.activity_custom_sections ENABLE ROW LEVEL SECURITY;

CREATE POLICY "School members can view custom sections"
ON public.activity_custom_sections FOR SELECT
USING (school_id = get_user_school_id(auth.uid()));

CREATE POLICY "Activity leaders can manage custom sections"
ON public.activity_custom_sections FOR ALL
USING (school_id = get_user_school_id(auth.uid()) AND author_id = auth.uid());

CREATE POLICY "Principals can manage custom sections"
ON public.activity_custom_sections FOR ALL
USING (has_role(auth.uid(), 'principal'::user_role) AND school_id = get_user_school_id(auth.uid()));

-- Items inside custom sections
CREATE TABLE public.activity_custom_items (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  section_id UUID NOT NULL REFERENCES public.activity_custom_sections(id) ON DELETE CASCADE,
  school_id UUID NOT NULL REFERENCES public.schools(id),
  author_id UUID NOT NULL,
  author_name TEXT NOT NULL,
  title TEXT NOT NULL,
  content TEXT,
  file_url TEXT,
  file_name TEXT,
  images JSONB DEFAULT '[]'::jsonb,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.activity_custom_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "School members can view custom items"
ON public.activity_custom_items FOR SELECT
USING (school_id = get_user_school_id(auth.uid()));

CREATE POLICY "Activity leaders can manage custom items"
ON public.activity_custom_items FOR ALL
USING (school_id = get_user_school_id(auth.uid()) AND author_id = auth.uid());

CREATE POLICY "Principals can manage custom items"
ON public.activity_custom_items FOR ALL
USING (has_role(auth.uid(), 'principal'::user_role) AND school_id = get_user_school_id(auth.uid()));
