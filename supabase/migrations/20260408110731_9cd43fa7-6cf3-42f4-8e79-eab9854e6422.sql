
-- 1. Allow students to view approved teachers in their school
CREATE POLICY "Students can view school teachers"
ON public.teachers FOR SELECT TO authenticated
USING (
  has_role(auth.uid(), 'student'::user_role)
  AND school_id = get_user_school_id(auth.uid())
  AND is_approved = true
);

-- 2. Function to get teacher user_id from national_id (avoids profiles RLS)
CREATE OR REPLACE FUNCTION public.get_user_id_by_national_id(_national_id text)
RETURNS uuid
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT user_id FROM public.profiles WHERE national_id = _national_id LIMIT 1
$$;

-- 3. Chat settings table
CREATE TABLE public.chat_settings (
  user_id uuid PRIMARY KEY,
  dms_disabled boolean NOT NULL DEFAULT false,
  require_approval boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.chat_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone authenticated can view chat settings"
ON public.chat_settings FOR SELECT TO authenticated
USING (true);

CREATE POLICY "Users can insert own settings"
ON public.chat_settings FOR INSERT TO authenticated
WITH CHECK (user_id = auth.uid());

CREATE POLICY "Users can update own settings"
ON public.chat_settings FOR UPDATE TO authenticated
USING (user_id = auth.uid());
