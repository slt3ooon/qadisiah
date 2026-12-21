
-- 1. Add school_level to schools
ALTER TABLE public.schools ADD COLUMN school_level text NOT NULL DEFAULT 'high';

-- 2. Add position to teachers (وكيل شؤون الطلاب، وكيل الشؤون التعليمية والمدرسية، رائد النشاط)
ALTER TABLE public.teachers ADD COLUMN position text DEFAULT NULL;

-- 3. Create announcements table
CREATE TABLE public.announcements (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  author_id uuid NOT NULL,
  author_name text NOT NULL,
  author_position text,
  title text NOT NULL,
  content text NOT NULL,
  target_audience text NOT NULL DEFAULT 'all', -- 'teachers', 'students', 'all'
  attachments jsonb DEFAULT '[]'::jsonb,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);

ALTER TABLE public.announcements ENABLE ROW LEVEL SECURITY;

-- Principals and admins from same school can manage announcements
CREATE POLICY "School staff can create announcements"
  ON public.announcements FOR INSERT
  WITH CHECK (school_id = get_user_school_id(auth.uid()));

CREATE POLICY "School members can view announcements"
  ON public.announcements FOR SELECT
  USING (school_id = get_user_school_id(auth.uid()));

CREATE POLICY "Authors can update own announcements"
  ON public.announcements FOR UPDATE
  USING (author_id = auth.uid());

CREATE POLICY "Authors can delete own announcements"
  ON public.announcements FOR DELETE
  USING (author_id = auth.uid() OR has_role(auth.uid(), 'principal'::user_role));

-- 4. Fix security: Replace public schools SELECT with restricted view
-- Drop the overly permissive public SELECT policy
DROP POLICY IF EXISTS "Public can view schools" ON public.schools;

-- Create a view that hides teacher_invite_token
CREATE VIEW public.schools_public
WITH (security_invoker = on) AS
  SELECT id, name, code, school_level, created_at, updated_at
  FROM public.schools;

-- Allow authenticated users to see schools they belong to (for dashboard)
CREATE POLICY "Users can view their own school"
  ON public.schools FOR SELECT
  USING (id = get_user_school_id(auth.uid()));

-- 5. Create storage bucket for announcement attachments
INSERT INTO storage.buckets (id, name, public) VALUES ('announcements', 'announcements', true)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "School staff can upload announcement files"
  ON storage.objects FOR INSERT
  WITH CHECK (bucket_id = 'announcements' AND auth.uid() IS NOT NULL);

CREATE POLICY "Anyone can view announcement files"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'announcements');
