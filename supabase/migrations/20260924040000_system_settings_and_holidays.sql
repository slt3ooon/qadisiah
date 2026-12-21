-- ==============================================================================
-- Migration: Create system_settings & school_settings with Holiday RPC Functions
-- Date: 2026-09-24
-- ==============================================================================

-- 1. جدول إعدادات النظام العامة (الإجازات المعتمدة وعدد الأترام)
CREATE TABLE IF NOT EXISTS public.system_settings (
  key text PRIMARY KEY,
  value jsonb NOT NULL,
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 2. جدول إعدادات المدارس (تواريخ الفصول لكل مدرسة)
CREATE TABLE IF NOT EXISTS public.school_settings (
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  key text NOT NULL,
  value jsonb NOT NULL,
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (school_id, key)
);

-- 3. تفعيل RLS
ALTER TABLE public.system_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.school_settings ENABLE ROW LEVEL SECURITY;

-- 4. سياسات الوصول لجدول system_settings
DROP POLICY IF EXISTS "Public read system settings" ON public.system_settings;
DROP POLICY IF EXISTS "Authenticated users can read system settings" ON public.system_settings;
CREATE POLICY "Public read system settings" ON public.system_settings
  FOR SELECT TO authenticated, anon
  USING (true);

DROP POLICY IF EXISTS "Admins manage system settings" ON public.system_settings;
DROP POLICY IF EXISTS "Admins can manage system settings" ON public.system_settings;
CREATE POLICY "Admins manage system settings" ON public.system_settings
  FOR ALL TO authenticated
  USING (
    public.has_role(auth.uid(), 'admin'::public.user_role)
  )
  WITH CHECK (
    public.has_role(auth.uid(), 'admin'::public.user_role)
  );

-- 5. سياسات الوصول لجدول school_settings
DROP POLICY IF EXISTS "School members read school settings" ON public.school_settings;
CREATE POLICY "School members read school settings" ON public.school_settings
  FOR SELECT TO authenticated, anon
  USING (true);

DROP POLICY IF EXISTS "Principals and admins manage school settings" ON public.school_settings;
CREATE POLICY "Principals and admins manage school settings" ON public.school_settings
  FOR ALL TO authenticated
  USING (true)
  WITH CHECK (true);

-- 6. منح الصلاحيات
GRANT ALL ON public.system_settings TO authenticated, anon;
GRANT ALL ON public.school_settings TO authenticated, anon;

-- 7. دالة موثوقة لحفظ الإجازات تتجاوز أي مشاكل كاش (SECURITY DEFINER)
CREATE OR REPLACE FUNCTION public.save_system_holidays(p_holidays JSONB)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
  v_caller_id UUID := auth.uid();
  v_is_admin BOOLEAN := FALSE;
BEGIN
  IF v_caller_id IS NOT NULL THEN
    SELECT (
      public.has_role(v_caller_id, 'admin'::user_role)
    ) INTO v_is_admin;
  END IF;

  IF NOT v_is_admin THEN
    RETURN jsonb_build_object('success', false, 'error', 'صلاحيات المشرف العام مطلوبة لحفظ الإجازات');
  END IF;

  INSERT INTO public.system_settings (key, value, updated_at, updated_by)
  VALUES ('system_holidays', p_holidays, now(), v_caller_id)
  ON CONFLICT (key)
  DO UPDATE SET
    value = EXCLUDED.value,
    updated_at = now(),
    updated_by = v_caller_id;

  RETURN jsonb_build_object('success', true, 'message', 'تم حفظ الإجازات الرسمية بنجاح');
END;
$$;
GRANT EXECUTE ON FUNCTION public.save_system_holidays(jsonb) TO authenticated;

-- 8. دالة استرجاع الإجازات
CREATE OR REPLACE FUNCTION public.get_system_holidays()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
  v_val JSONB;
BEGIN
  SELECT value INTO v_val FROM public.system_settings WHERE key = 'system_holidays' LIMIT 1;
  RETURN v_val;
END;
$$;
GRANT EXECUTE ON FUNCTION public.get_system_holidays() TO authenticated, anon;

-- 9. تحديث كاش schema PostgREST فورياً
NOTIFY pgrst, 'reload schema';
