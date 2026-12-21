
-- Activity Programs (blog-style posts by activity leader)
CREATE TABLE public.activity_programs (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  school_id UUID NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  author_id UUID NOT NULL,
  author_name TEXT NOT NULL,
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  images JSONB DEFAULT '[]'::jsonb,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.activity_programs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "School members can view programs"
  ON public.activity_programs FOR SELECT
  USING (school_id = get_user_school_id(auth.uid()));

CREATE POLICY "Activity leaders can manage programs"
  ON public.activity_programs FOR ALL
  USING (school_id = get_user_school_id(auth.uid()) AND author_id = auth.uid());

CREATE POLICY "Principals can manage programs"
  ON public.activity_programs FOR ALL
  USING (has_role(auth.uid(), 'principal'::user_role) AND school_id = get_user_school_id(auth.uid()));

-- Outstanding Student Categories
CREATE TABLE public.outstanding_categories (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  school_id UUID NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  author_id UUID NOT NULL,
  name TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.outstanding_categories ENABLE ROW LEVEL SECURITY;

CREATE POLICY "School members can view categories"
  ON public.outstanding_categories FOR SELECT
  USING (school_id = get_user_school_id(auth.uid()));

CREATE POLICY "Activity leaders can manage categories"
  ON public.outstanding_categories FOR ALL
  USING (school_id = get_user_school_id(auth.uid()) AND author_id = auth.uid());

CREATE POLICY "Principals can manage categories"
  ON public.outstanding_categories FOR ALL
  USING (has_role(auth.uid(), 'principal'::user_role) AND school_id = get_user_school_id(auth.uid()));

-- Outstanding Student Entries
CREATE TABLE public.outstanding_entries (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  category_id UUID NOT NULL REFERENCES public.outstanding_categories(id) ON DELETE CASCADE,
  school_id UUID NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  student_name TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.outstanding_entries ENABLE ROW LEVEL SECURITY;

CREATE POLICY "School members can view entries"
  ON public.outstanding_entries FOR SELECT
  USING (school_id = get_user_school_id(auth.uid()));

CREATE POLICY "Activity leaders can manage entries"
  ON public.outstanding_entries FOR ALL
  USING (school_id = get_user_school_id(auth.uid()));

CREATE POLICY "Principals can manage entries"
  ON public.outstanding_entries FOR ALL
  USING (has_role(auth.uid(), 'principal'::user_role) AND school_id = get_user_school_id(auth.uid()));

-- Activity Plans (file uploads with title/text)
CREATE TABLE public.activity_plans (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  school_id UUID NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  author_id UUID NOT NULL,
  author_name TEXT NOT NULL,
  title TEXT NOT NULL,
  content TEXT,
  file_url TEXT,
  file_name TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.activity_plans ENABLE ROW LEVEL SECURITY;

CREATE POLICY "School members can view plans"
  ON public.activity_plans FOR SELECT
  USING (school_id = get_user_school_id(auth.uid()));

CREATE POLICY "Activity leaders can manage plans"
  ON public.activity_plans FOR ALL
  USING (school_id = get_user_school_id(auth.uid()) AND author_id = auth.uid());

CREATE POLICY "Principals can manage plans"
  ON public.activity_plans FOR ALL
  USING (has_role(auth.uid(), 'principal'::user_role) AND school_id = get_user_school_id(auth.uid()));

-- Storage bucket for activity files
INSERT INTO storage.buckets (id, name, public) VALUES ('activities', 'activities', true);

CREATE POLICY "School members can view activity files"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'activities');

CREATE POLICY "Authenticated users can upload activity files"
  ON storage.objects FOR INSERT
  WITH CHECK (bucket_id = 'activities' AND auth.uid() IS NOT NULL);

CREATE POLICY "Users can delete own activity files"
  ON storage.objects FOR DELETE
  USING (bucket_id = 'activities' AND auth.uid() IS NOT NULL);
