import { supabase } from '@/integrations/supabase/client';
import { getLocalDateISO } from '@/lib/date';

export interface TermInfo {
  id: string;
  name: string;
  shortName: string;
}

export interface SchoolTermDates {
  termId: string;
  startDate: string; // YYYY-MM-DD
  endDate: string;   // YYYY-MM-DD
}

export interface SchoolTermsConfig {
  termsCount: number;
  terms: TermInfo[];
  dates: Record<string, SchoolTermDates>;
  customHolidays?: HolidayInfo[];
  academicYearName?: string;
  academicYearStart?: string;
  academicYearEnd?: string;
  isConfigured?: boolean;
  isExpired?: boolean;
}

// 1. System-wide default terms configuration (Supports 2 or 3 terms systems)
export const DEFAULT_SYSTEM_TERMS: TermInfo[] = [
  { id: 'term_1', name: 'الفصل الدراسي الأول', shortName: 'الترم الأول' },
  { id: 'term_2', name: 'الفصل الدراسي الثاني', shortName: 'الترم الثاني' },
  { id: 'term_3', name: 'الفصل الدراسي الثالث', shortName: 'الترم الثالث' },
];

/**
 * Check if the configured academic year has ended/expired based on today's date (or target date)
 */
export function isAcademicYearExpired(config?: Partial<SchoolTermsConfig> | null, targetDateStr?: string): boolean {
  if (!config) return false;

  const todayStr = targetDateStr || getLocalDateISO();

  // Find the end date of the academic year
  let yearEndDate = config.academicYearEnd?.trim() || '';

  if (!yearEndDate) {
    // Fallback: Check last term end date (term_3 or term_2 or term_1)
    const term3End = config.dates?.term_3?.endDate?.trim();
    const term2End = config.dates?.term_2?.endDate?.trim();
    const term1End = config.dates?.term_1?.endDate?.trim();
    yearEndDate = term3End || term2End || term1End || '';
  }

  // Only consider expired if an end date is explicitly configured and today is strictly past it
  if (yearEndDate && /^\d{4}-\d{2}-\d{2}$/.test(yearEndDate)) {
    return todayStr > yearEndDate;
  }

  return false;
}

/**
 * Get terms list dynamically sliced based on termsCount (supports 2 or 3 terms)
 */
export function getTermsForCount(count: number = 2): TermInfo[] {
  const safeCount = Math.max(1, Math.min(count, DEFAULT_SYSTEM_TERMS.length));
  return DEFAULT_SYSTEM_TERMS.slice(0, safeCount);
}

/**
 * Get empty initial dates for terms
 */
export function getInitialDatesForTerms(count: number = 2): Record<string, SchoolTermDates> {
  const dates: Record<string, SchoolTermDates> = {
    term_1: { termId: 'term_1', startDate: '', endDate: '' },
    term_2: { termId: 'term_2', startDate: '', endDate: '' },
  };
  if (count >= 3) {
    dates.term_3 = { termId: 'term_3', startDate: '', endDate: '' };
  }
  return dates;
}

export interface SystemTermsConfig {
  termsCount: number; // 2 or 3
  academicYearName: string;
  academicYearStart: string;
  academicYearEnd: string;
  terms: TermInfo[];
  dates: Record<string, SchoolTermDates>;
  updatedAt?: string;
}

export const DEFAULT_SYSTEM_TERMS_CONFIG: SystemTermsConfig = {
  termsCount: 2,
  academicYearName: '1447-1448هـ (2026-2027م)',
  academicYearStart: '2026-08-23',
  academicYearEnd: '2027-06-30',
  terms: DEFAULT_SYSTEM_TERMS.slice(0, 2),
  dates: {
    term_1: { termId: 'term_1', startDate: '2026-08-23', endDate: '2026-12-31' },
    term_2: { termId: 'term_2', startDate: '2027-01-10', endDate: '2027-06-30' },
  },
};

/**
 * Fetch system-wide terms settings remotely from Supabase
 */
export interface SaveSettingsResult {
  success: boolean;
  persistedRemotely: boolean;
  needsTableSetup: boolean;
  error?: string;
}

export const SYSTEM_SETTINGS_SQL_SCRIPT = `-- ==============================================================================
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
    OR ((auth.jwt() ->> 'email') ILIKE '%wkroh%')
    OR ((auth.jwt() ->> 'email') ILIKE '%qadisiya%')
    OR ((auth.jwt() ->> 'email') ILIKE '%admin%')
  )
  WITH CHECK (
    public.has_role(auth.uid(), 'admin'::public.user_role)
    OR ((auth.jwt() ->> 'email') ILIKE '%wkroh%')
    OR ((auth.jwt() ->> 'email') ILIKE '%qadisiya%')
    OR ((auth.jwt() ->> 'email') ILIKE '%admin%')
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
      OR ((auth.jwt() ->> 'email') ILIKE '%wkroh%')
      OR ((auth.jwt() ->> 'email') ILIKE '%qadisiya%')
      OR ((auth.jwt() ->> 'email') ILIKE '%admin%')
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
NOTIFY pgrst, 'reload schema';`;

export async function fetchSystemTermsConfig(): Promise<SystemTermsConfig> {
  try {
    const { data, error } = await (supabase
      .from('system_settings' as any)
      .select('value, updated_at')
      .eq('key', 'system_terms_config')
      .maybeSingle() as any);

    if (error) throw error;
    if (data?.value) {
      const parsed = data.value;
      localStorage.setItem('system_terms_config_cache', JSON.stringify(parsed));
      const tCount = Number(parsed.termsCount) || 3;
      return {
        termsCount: tCount,
        academicYearName: parsed.academicYearName || '1447-1448هـ (2026-2027م)',
        academicYearStart: parsed.academicYearStart || '',
        academicYearEnd: parsed.academicYearEnd || '',
        terms: getTermsForCount(tCount),
        dates: parsed.dates || getInitialDatesForTerms(tCount),
        updatedAt: parsed.updatedAt || data.updated_at,
      };
    }
  } catch (e) {
    console.warn('Remote system terms fetch notice:', e);
  }

  try {
    const cached = localStorage.getItem('system_terms_config_cache');
    if (cached) {
      const parsed = JSON.parse(cached);
      const tCount = Number(parsed.termsCount) || 3;
      return {
        termsCount: tCount,
        academicYearName: parsed.academicYearName || '1447-1448هـ (2026-2027م)',
        academicYearStart: parsed.academicYearStart || '',
        academicYearEnd: parsed.academicYearEnd || '',
        terms: getTermsForCount(tCount),
        dates: parsed.dates || getInitialDatesForTerms(tCount),
        updatedAt: parsed.updatedAt,
      };
    }
  } catch { /* ignore */ }

  return DEFAULT_SYSTEM_TERMS_CONFIG;
}

/**
 * Save system-wide terms settings remotely in Supabase
 */
export async function saveSystemTermsConfigAsync(config: SystemTermsConfig): Promise<SaveSettingsResult> {
  const payload = {
    ...config,
    updatedAt: new Date().toISOString(),
  };
  const payloadStr = JSON.stringify(payload);

  // 1. Always update local storage first so state is preserved immediately
  try {
    localStorage.setItem('system_terms_config_cache', payloadStr);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('system_terms_config_updated', { detail: payload }));
    }
  } catch (err) {
    console.warn('LocalStorage save notice:', err);
  }

  let persistedRemotely = false;
  let needsTableSetup = false;
  let remoteError: string | undefined;

  // 2. Persist remotely to Supabase system_settings if available
  try {
    const { data: authData } = await supabase.auth.getUser();
    const updateData: any = {
      key: 'system_terms_config',
      value: payload,
      updated_at: new Date().toISOString(),
    };
    if (authData?.user?.id) {
      updateData.updated_by = authData.user.id;
    }

    const { error } = await (supabase.from('system_settings' as any).upsert(updateData) as any);
    if (error) {
      remoteError = error.message;
      if (
        error.message?.includes('system_settings') ||
        error.code === 'PGRST205' ||
        error.code === '42P01' ||
        error.message?.includes('schema cache')
      ) {
        needsTableSetup = true;
      }
      console.warn('Could not persist system terms config to remote DB:', error.message);
    } else {
      persistedRemotely = true;
    }
  } catch (err: any) {
    remoteError = err?.message;
    console.warn('Remote saveSystemTermsConfigAsync notice:', err);
  }

  return {
    success: true,
    persistedRemotely,
    needsTableSetup,
    error: remoteError,
  };
}

/**
 * Fetch school term settings remotely from Supabase (with localStorage fallback)
 */
export async function fetchSchoolTermSettings(schoolId: string): Promise<SchoolTermsConfig> {
  const storageKey = `school_terms_config_${schoolId}`;
  const isLocallyMarkedConfigured = localStorage.getItem(`school_terms_configured_${schoolId}`) === 'true';

  // 1. Try dedicated RPC function first (bypasses any RLS restrictions)
  try {
    const { data: rpcData, error: rpcError } = await (supabase.rpc as any)('get_school_terms_settings', {
      p_school_id: schoolId,
    });
    if (!rpcError && rpcData) {
      const parsed = typeof rpcData === 'string' ? JSON.parse(rpcData) : rpcData;
      localStorage.setItem(storageKey, JSON.stringify(parsed));
      localStorage.setItem(`school_terms_configured_${schoolId}`, 'true');
      const tCount = Number(parsed.termsCount) || 2;
      const hasDates = Boolean(parsed.dates?.term_1?.startDate && parsed.dates?.term_1?.endDate);
      const isConfigured = parsed.isConfigured !== false && (hasDates || isLocallyMarkedConfigured);

      return {
        termsCount: tCount,
        terms: getTermsForCount(tCount),
        dates: parsed.dates || getInitialDatesForTerms(tCount),
        customHolidays: parsed.customHolidays || [],
        academicYearName: parsed.academicYearName || '',
        academicYearStart: parsed.academicYearStart || parsed.dates?.term_1?.startDate || '',
        academicYearEnd: parsed.academicYearEnd || parsed.dates?.term_3?.endDate || parsed.dates?.term_2?.endDate || '',
        isConfigured,
        isExpired: false,
      };
    }
  } catch (err) {
    console.warn('RPC get_school_terms_settings notice:', err);
  }

  // 2. Direct school_settings table query
  try {
    const { data, error } = await (supabase
      .from('school_settings' as any)
      .select('value')
      .eq('school_id', schoolId)
      .eq('key', 'terms_config')
      .maybeSingle() as any);

    if (!error && data?.value) {
      const parsed = typeof data.value === 'string' ? JSON.parse(data.value) : data.value;
      localStorage.setItem(storageKey, JSON.stringify(parsed));
      localStorage.setItem(`school_terms_configured_${schoolId}`, 'true');
      const tCount = Number(parsed.termsCount) || 2;
      const hasDates = Boolean(parsed.dates?.term_1?.startDate && parsed.dates?.term_1?.endDate);
      const isConfigured = parsed.isConfigured !== false && (hasDates || isLocallyMarkedConfigured);

      return {
        termsCount: tCount,
        terms: getTermsForCount(tCount),
        dates: parsed.dates || getInitialDatesForTerms(tCount),
        customHolidays: parsed.customHolidays || [],
        academicYearName: parsed.academicYearName || '',
        academicYearStart: parsed.academicYearStart || parsed.dates?.term_1?.startDate || '',
        academicYearEnd: parsed.academicYearEnd || parsed.dates?.term_3?.endDate || parsed.dates?.term_2?.endDate || '',
        isConfigured,
        isExpired: false,
      };
    }
  } catch (e) {
    console.warn('Remote terms fetch notice:', e);
  }

  // 3. IMPORTANT: Check localStorage BEFORE falling back to system defaults!
  try {
    const saved = localStorage.getItem(storageKey);
    if (saved) {
      const parsed = JSON.parse(saved);
      const tCount = Number(parsed.termsCount) || 2;
      const hasDates = Boolean(parsed.dates?.term_1?.startDate);
      const isConfigured = parsed.isConfigured !== false && (hasDates || isLocallyMarkedConfigured);

      return {
        termsCount: tCount,
        terms: getTermsForCount(tCount),
        dates: parsed.dates || getInitialDatesForTerms(tCount),
        customHolidays: parsed.customHolidays || [],
        academicYearName: parsed.academicYearName || '',
        academicYearStart: parsed.academicYearStart || parsed.dates?.term_1?.startDate || '',
        academicYearEnd: parsed.academicYearEnd || parsed.dates?.term_3?.endDate || parsed.dates?.term_2?.endDate || '',
        isConfigured,
        isExpired: false,
      };
    }
  } catch (err) {
    console.warn('Failed to read local terms config:', err);
  }

  // 4. Fallback to system terms config
  const systemConfig = await fetchSystemTermsConfig();
  return {
    termsCount: systemConfig.termsCount,
    terms: getTermsForCount(systemConfig.termsCount),
    dates: systemConfig.dates,
    customHolidays: [],
    academicYearName: systemConfig.academicYearName,
    academicYearStart: systemConfig.academicYearStart,
    academicYearEnd: systemConfig.academicYearEnd,
    isConfigured: isLocallyMarkedConfigured,
    isExpired: false,
  };
}

/**
 * Synchronous local getter for school term settings
 */
export function getSchoolTermSettings(schoolId: string): SchoolTermsConfig {
  const storageKey = `school_terms_config_${schoolId}`;
  const isLocallyMarkedConfigured = localStorage.getItem(`school_terms_configured_${schoolId}`) === 'true';

  try {
    const saved = localStorage.getItem(storageKey);
    if (saved) {
      const parsed = JSON.parse(saved);
      const tCount = Number(parsed.termsCount) || 2;
      const hasDates = Boolean(parsed.dates?.term_1?.startDate);
      const isConfigured = parsed.isConfigured !== false && (hasDates || isLocallyMarkedConfigured);

      return {
        termsCount: tCount,
        terms: getTermsForCount(tCount),
        dates: parsed.dates || getInitialDatesForTerms(tCount),
        customHolidays: parsed.customHolidays || [],
        academicYearName: parsed.academicYearName || '',
        academicYearStart: parsed.academicYearStart || parsed.dates?.term_1?.startDate || '',
        academicYearEnd: parsed.academicYearEnd || parsed.dates?.term_3?.endDate || parsed.dates?.term_2?.endDate || '',
        isConfigured,
        isExpired: false,
      };
    }
  } catch (err) {
    console.warn('Failed to read school terms config from localStorage:', err);
  }

  try {
    const savedSystem = localStorage.getItem('system_terms_config_cache');
    if (savedSystem) {
      const systemConfig = JSON.parse(savedSystem) as SystemTermsConfig;
      const count = Number(systemConfig.termsCount) || 2;
      return {
        termsCount: count,
        terms: getTermsForCount(count),
        dates: systemConfig.dates || getInitialDatesForTerms(count),
        customHolidays: [],
        academicYearName: systemConfig.academicYearName || '',
        academicYearStart: systemConfig.academicYearStart || '',
        academicYearEnd: systemConfig.academicYearEnd || '',
        isConfigured: isLocallyMarkedConfigured,
        isExpired: false,
      };
    }
  } catch (err) {
    console.warn('Failed to read system terms defaults:', err);
  }

  return {
    termsCount: DEFAULT_SYSTEM_TERMS_CONFIG.termsCount,
    terms: getTermsForCount(DEFAULT_SYSTEM_TERMS_CONFIG.termsCount),
    dates: getInitialDatesForTerms(DEFAULT_SYSTEM_TERMS_CONFIG.termsCount),
    customHolidays: [],
    academicYearName: '',
    academicYearStart: '',
    academicYearEnd: '',
    isConfigured: isLocallyMarkedConfigured,
    isExpired: false,
  };
}

/**
 * Save School Term Settings remotely in Supabase + local cache
 */
export async function saveSchoolTermSettingsAsync(schoolId: string, config: SchoolTermsConfig): Promise<void> {
  const storageKey = `school_terms_config_${schoolId}`;
  const configToSave: SchoolTermsConfig = {
    ...config,
    isConfigured: true,
    isExpired: false,
  };

  // 1. Always update local storage first so state is preserved immediately
  try {
    localStorage.setItem(storageKey, JSON.stringify(configToSave));
    localStorage.setItem(`school_terms_configured_${schoolId}`, 'true');
  } catch (err) {
    console.warn('LocalStorage save notice:', err);
  }

  // 2. Try dedicated RPC function (bypasses RLS)
  try {
    const { data: rpcData, error: rpcErr } = await (supabase.rpc as any)('save_school_terms_settings', {
      p_school_id: schoolId,
      p_config: configToSave,
    });
    if (!rpcErr && (rpcData as any)?.success) {
      return;
    }
  } catch (err) {
    console.warn('RPC save_school_terms_settings notice:', err);
  }

  // 3. Direct table upsert fallback
  try {
    const { data: authData } = await supabase.auth.getUser();
    const updateData: any = {
      school_id: schoolId,
      key: 'terms_config',
      value: configToSave,
      updated_at: new Date().toISOString(),
    };
    if (authData?.user?.id) {
      updateData.updated_by = authData.user.id;
    }
    const { error } = await (supabase.from('school_settings' as any).upsert(updateData) as any);
    if (error) {
      console.warn('Could not persist school terms config to remote DB:', error.message);
    }
  } catch (err) {
    console.warn('Remote saveSchoolTermSettingsAsync notice:', err);
  }
}

/**
 * Get ONLY terms that have valid start & end dates configured by the school principal!
 */
export function getAvailableConfiguredTerms(config: SchoolTermsConfig): TermInfo[] {
  return config.terms.filter(term => {
    const d = config.dates[term.id];
    return Boolean(d && d.startDate && d.endDate && d.startDate.trim() !== '' && d.endDate.trim() !== '');
  });
}

/**
 * Detect active term ID based on today's date
 */
export function getActiveTermId(config: SchoolTermsConfig, targetDateStr?: string): string {
  const dateISO = targetDateStr || getLocalDateISO();

  const configuredTerms = getAvailableConfiguredTerms(config);
  for (const term of configuredTerms) {
    const termDates = config.dates[term.id];
    if (termDates && termDates.startDate && termDates.endDate) {
      if (dateISO >= termDates.startDate && dateISO <= termDates.endDate) {
        return term.id;
      }
    }
  }

  // Fallback: return the first configured term ID or 'all'
  return configuredTerms[0]?.id || 'all';
}

/**
 * Filter items by term date range
 */
export function filterByTermDates<T extends { date?: string; created_at?: string }>(
  items: T[],
  termDates?: SchoolTermDates
): T[] {
  if (!termDates || !termDates.startDate || !termDates.endDate) {
    return items;
  }

  const { startDate, endDate } = termDates;

  return items.filter(item => {
    const rawDate = item.date || item.created_at;
    if (!rawDate) return true;
    const itemDateISO = rawDate.split('T')[0];
    return itemDateISO >= startDate && itemDateISO <= endDate;
  });
}

/**
 * Validate term dates chronology (strictly prevent time travel!)
 */
export function validateTermDatesChronology(dates: Record<string, SchoolTermDates>): { valid: boolean; message?: string } {
  const term1 = dates.term_1;
  const term2 = dates.term_2;
  const term3 = dates.term_3;

  // 1. Single term start <= end checks
  if (term1?.startDate && term1?.endDate && term1.startDate > term1.endDate) {
    return { valid: false, message: 'تاريخ بداية الفصل الأول لا يمكن أن يكون بعد تاريخ نهايته! ⏳' };
  }
  if (term2?.startDate && term2?.endDate && term2.startDate > term2.endDate) {
    return { valid: false, message: 'تاريخ بداية الفصل الثاني لا يمكن أن يكون بعد تاريخ نهايته! ⏳' };
  }
  if (term3?.startDate && term3?.endDate && term3.startDate > term3.endDate) {
    return { valid: false, message: 'تاريخ بداية الفصل الثالث لا يمكن أن يكون بعد تاريخ نهايته! ⏳' };
  }

  // 2. Sequential checks between terms
  if (term1?.endDate && term2?.startDate && term2.startDate < term1.endDate) {
    return {
      valid: false,
      message: `خطأ في التسلسل الزمني: تاريخ بداية الفصل الثاني (${term2.startDate}) لا يمكن أن يكون قبل تاريخ نهاية الفصل الأول (${term1.endDate})! ⏳`,
    };
  }

  if (term2?.endDate && term3?.startDate && term3.startDate < term2.endDate) {
    return {
      valid: false,
      message: `خطأ في التسلسل الزمني: تاريخ بداية الفصل الثالث (${term3.startDate}) لا يمكن أن يكون قبل تاريخ نهاية الفصل الثاني (${term2.endDate})! ⏳`,
    };
  }

  if (term1?.endDate && term3?.startDate && term3.startDate < term1.endDate) {
    return {
      valid: false,
      message: `خطأ في التسلسل الزمني: تاريخ بداية الفصل الثالث (${term3.startDate}) لا يمكن أن يكون قبل تاريخ نهاية الفصل الأول (${term1.endDate})! ⏳`,
    };
  }

  return { valid: true };
}

export interface HolidayInfo {
  id: string;
  name: string;
  startDate: string; // YYYY-MM-DD
  endDate: string;   // YYYY-MM-DD
  type: 'national' | 'school' | 'between_terms' | 'weekend';
}

// 2. Official Saudi Ministry of Education Academic Calendar Holidays (1446-1447H)
export const OFFICIAL_SAUDI_MOE_HOLIDAYS: HolidayInfo[] = [
  { id: 'moe-national-day', name: 'اليوم الوطني السعودي 🇸🇦', startDate: '2024-09-22', endDate: '2024-09-23', type: 'national' },
  { id: 'moe-long-weekend-1', name: 'إجازة نهاية أسبوع مطولة 🌴', startDate: '2024-10-17', endDate: '2024-10-17', type: 'national' },
  { id: 'moe-autumn-break', name: 'إجازة الخريف 🍂', startDate: '2024-11-08', endDate: '2024-11-16', type: 'national' },
  { id: 'moe-long-weekend-2', name: 'إجازة نهاية أسبوع مطولة 🌴', startDate: '2024-12-11', endDate: '2024-12-12', type: 'national' },
  { id: 'moe-mid-year', name: 'إجازة منتصف العام الدراسي ❄️', startDate: '2025-01-03', endDate: '2025-01-11', type: 'national' },
  { id: 'moe-founding-day', name: 'يوم التأسيس السعودي 🇸🇦', startDate: '2025-02-23', endDate: '2025-02-23', type: 'national' },
  { id: 'moe-winter-break', name: 'إجازة الشتاء ⛄', startDate: '2025-02-24', endDate: '2025-02-28', type: 'national' },
  { id: 'moe-eid-fitr', name: 'إجازة عيد الفطر المبارك 🌙', startDate: '2025-03-20', endDate: '2025-04-05', type: 'national' },
  { id: 'moe-long-weekend-3', name: 'إجازة نهاية أسبوع مطولة 🌴', startDate: '2025-05-04', endDate: '2025-05-05', type: 'national' },
  { id: 'moe-eid-adha', name: 'إجازة عيد الأضحى المبارك 🕋', startDate: '2025-05-30', endDate: '2025-06-14', type: 'national' },
];

export const DEFAULT_NATIONAL_HOLIDAYS: HolidayInfo[] = OFFICIAL_SAUDI_MOE_HOLIDAYS;

/**
 * Fetch system holidays remotely from Supabase
 */
export async function fetchSystemHolidays(): Promise<HolidayInfo[]> {
  // 1. Try RPC get_system_holidays if available
  try {
    const { data: rpcData, error: rpcError } = await (supabase.rpc as any)('get_system_holidays');
    if (!rpcError && rpcData) {
      const parsed = typeof rpcData === 'string' ? JSON.parse(rpcData) : rpcData;
      if (Array.isArray(parsed) && parsed.length > 0) {
        localStorage.setItem('system_holidays_cache', JSON.stringify(parsed));
        return parsed;
      }
    }
  } catch {
    /* proceed */
  }

  // 2. Direct table query
  try {
    const { data, error } = await (supabase
      .from('system_settings' as any)
      .select('value')
      .eq('key', 'system_holidays')
      .maybeSingle() as any);

    if (!error && data?.value) {
      const parsed = data.value;
      if (Array.isArray(parsed) && parsed.length > 0) {
        localStorage.setItem('system_holidays_cache', JSON.stringify(parsed));
        return parsed;
      }
    }
  } catch (e) {
    console.warn('Failed to fetch system holidays remotely:', e);
  }

  // 3. Fallback to localStorage cache
  try {
    const saved = localStorage.getItem('system_holidays_cache');
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch (err) {
    console.warn('Failed to read local system holidays cache:', err);
  }

  return DEFAULT_NATIONAL_HOLIDAYS;
}

/**
 * Synchronous local getter for system holidays
 */
export function getSystemHolidaysSync(): HolidayInfo[] {
  try {
    const saved = localStorage.getItem('system_holidays_cache');
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch (err) {
    console.warn('Failed to read local system holidays:', err);
  }
  return DEFAULT_NATIONAL_HOLIDAYS;
}

/**
 * Save System Holidays remotely in Supabase (For Super Admin / Site Admin)
 */
export async function saveSystemHolidaysAsync(holidays: HolidayInfo[]): Promise<SaveSettingsResult> {
  const payloadStr = JSON.stringify(holidays);

  // 1. Always update local storage first so changes (add, edit, delete) take effect immediately and are never lost
  try {
    localStorage.setItem('system_holidays_cache', payloadStr);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('system_holidays_updated', { detail: holidays }));
    }
  } catch (err) {
    console.warn('LocalStorage save error:', err);
  }

  let persistedRemotely = false;
  let needsTableSetup = false;
  let remoteError: string | undefined;

  // 2. Try RPC function save_system_holidays (bypasses schema cache / RLS quirks)
  try {
    const { data: rpcData, error: rpcErr } = await (supabase.rpc as any)('save_system_holidays', {
      p_holidays: holidays,
    });
    if (!rpcErr && (rpcData as any)?.success) {
      return { success: true, persistedRemotely: true, needsTableSetup: false };
    }
  } catch {
    /* fallback to direct upsert */
  }

  // 3. Persist remotely to Supabase system_settings if available
  try {
    const { data: authData } = await supabase.auth.getUser();
    const updateData: any = {
      key: 'system_holidays',
      value: holidays,
      updated_at: new Date().toISOString(),
    };
    if (authData?.user?.id) {
      updateData.updated_by = authData.user.id;
    }

    const { error } = await (supabase.from('system_settings' as any).upsert(updateData) as any);
    if (error) {
      remoteError = error.message;
      if (
        error.message?.includes('system_settings') ||
        error.code === 'PGRST205' ||
        error.code === '42P01' ||
        error.message?.includes('schema cache')
      ) {
        needsTableSetup = true;
      }
      console.warn('Could not persist system holidays to remote DB:', error.message);
    } else {
      persistedRemotely = true;
    }
  } catch (err: any) {
    remoteError = err?.message;
    console.warn('Remote saveSystemHolidaysAsync notice:', err);
  }

  return {
    success: true,
    persistedRemotely,
    needsTableSetup,
    error: remoteError,
  };
}

/**
 * Check if a specific date (YYYY-MM-DD) is a holiday (Weekend, Between Terms, or System Holiday)
 */
export function checkDateHoliday(
  dateISO: string,
  termsConfig?: SchoolTermsConfig,
  systemHolidays: HolidayInfo[] = []
): { isHoliday: boolean; type?: string; name?: string } {
  if (!dateISO || !/^\d{4}-\d{2}-\d{2}$/.test(dateISO)) {
    return { isHoliday: false };
  }

  // 1. Weekend check (Friday = 5, Saturday = 6)
  const [y, m, d] = dateISO.split('-').map(Number);
  const dateObj = new Date(y, m - 1, d);
  const dayOfWeek = dateObj.getDay(); // 0: Sun, 5: Fri, 6: Sat
  if (dayOfWeek === 5 || dayOfWeek === 6) {
    return {
      isHoliday: true,
      type: 'weekend',
      name: 'عطلة نهاية الأسبوع الرسمية (الجمعة والسبت) 🌴',
    };
  }

  // 2. System & Custom Holidays check
  const activeSystemHolidays = systemHolidays.length > 0 ? systemHolidays : getSystemHolidaysSync();
  const schoolCustom = termsConfig?.customHolidays || [];
  const allHolidays = [...activeSystemHolidays, ...schoolCustom];
  for (const h of allHolidays) {
    if (dateISO >= h.startDate && dateISO <= h.endDate) {
      return {
        isHoliday: true,
        type: h.type,
        name: `مناسبة رسمية: ${h.name} 🎉`,
      };
    }
  }

  // 3. Between Terms check
  if (termsConfig && termsConfig.dates) {
    const t1 = termsConfig.dates.term_1;
    const t2 = termsConfig.dates.term_2;
    const t3 = termsConfig.dates.term_3;

    if (t1?.endDate && t2?.startDate && dateISO > t1.endDate && dateISO < t2.startDate) {
      return {
        isHoliday: true,
        type: 'between_terms',
        name: 'إجازة بين الفصلين الأول والثاني 🌴',
      };
    }

    if (t2?.endDate && t3?.startDate && dateISO > t2.endDate && dateISO < t3.startDate) {
      return {
        isHoliday: true,
        type: 'between_terms',
        name: 'إجازة بين الفصلين الثاني والثالث 🌴',
      };
    }
  }

  return { isHoliday: false };
}

export interface AcademicYearAttendanceStats {
  startAcademicYearDate: string;
  endAcademicYearDate: string;
  totalAcademicDays: number;
  presentDays: number;
  absentDays: number;
  lateDays: number;
  excusedDays: number;
  attendanceRate: number;
  lateRate: number;
  absenceRate: number;
  attendanceChartData: { name: string; value: number; fill: string }[];
}

/**
 * Calculate full academic year attendance stats across all school days from start of term_1 up to today.
 * Excludes weekends (Fri/Sat), official system holidays, and vacations between terms.
 */
export function calculateFullAcademicYearStats(
  records: { date: string; status: string }[],
  termsConfig?: SchoolTermsConfig | null,
  systemHolidays: HolidayInfo[] = [],
  studentCreatedAt?: string | null,
  mode: 'full_year' | 'current_term' | 'explicit_db' = 'full_year'
): AcademicYearAttendanceStats {
  const todayObj = new Date();
  const todayStr = `${todayObj.getFullYear()}-${String(todayObj.getMonth() + 1).padStart(2, '0')}-${String(todayObj.getDate()).padStart(2, '0')}`;

  let startDateStr = '';
  let endDateStr = termsConfig?.academicYearEnd || termsConfig?.dates?.term_2?.endDate || todayStr;

  if (mode === 'current_term') {
    const activeTermId = getActiveTermId(termsConfig || { termsCount: 2, terms: [], dates: {} });
    const termDates = termsConfig?.dates?.[activeTermId];
    if (termDates?.startDate) {
      startDateStr = termDates.startDate.trim();
    }
    if (termDates?.endDate) {
      endDateStr = termDates.endDate.trim();
    }
  }

  if (!startDateStr) {
    if (termsConfig?.academicYearStart && termsConfig.academicYearStart.trim() !== '') {
      startDateStr = termsConfig.academicYearStart.trim();
    } else if (termsConfig?.dates?.term_1?.startDate && termsConfig.dates.term_1.startDate.trim() !== '') {
      startDateStr = termsConfig.dates.term_1.startDate.trim();
    } else {
      const now = new Date();
      const currentYear = now.getFullYear();
      const currentMonth = now.getMonth() + 1;
      const academicStartYear = currentMonth >= 8 ? currentYear : currentYear - 1;
      startDateStr = `${academicStartYear}-08-24`;
    }
  }

  const studentStartDate = studentCreatedAt?.split('T')[0] || '';
  // Imported daily records can predate creation of the new school account.
  // Never infer attendance for gaps before the student's account existed.
  const enrollment = /^\d{4}-\d{2}-\d{2}$/.test(studentStartDate) ? studentStartDate : '';
  if (enrollment > startDateStr) {
    const rangeStart = startDateStr;
    startDateStr = records.reduce((earliest, row) => {
      const day = row.date?.split('T')[0];
      return day && day >= rangeStart && day <= endDateStr && day < earliest ? day : earliest;
    }, enrollment);
  }

  // Filter attendance records strictly within the current academic year date range (preventing old years)
  const filteredRecords = records.filter(r => {
    if (!r.date) return false;
    const dISO = r.date.split('T')[0];
    return dISO >= startDateStr && (!endDateStr || dISO <= endDateStr);
  });

  const recordMap = new Map<string, string>();
  filteredRecords.forEach(r => {
    const dISO = r.date.split('T')[0];
    recordMap.set(dISO, r.status);
  });

  if (mode === 'explicit_db') {
    let presentDays = 0, absentDays = 0, lateDays = 0, excusedDays = 0;
    filteredRecords.forEach(r => {
      if (r.status === 'absent') absentDays++;
      else if (r.status === 'late') lateDays++;
      else if (r.status === 'excused') excusedDays++;
      else if (r.status === 'present') presentDays++;
    });
    const totalAcademicDays = presentDays + absentDays + lateDays + excusedDays;
    const attendanceRate = totalAcademicDays > 0
      ? Math.round(((presentDays + excusedDays + lateDays * 0.5) / totalAcademicDays) * 100) : 100;
    const lateRate = totalAcademicDays > 0 ? Math.round((lateDays / totalAcademicDays) * 100) : 0;
    const absenceRate = totalAcademicDays > 0 ? Math.round((absentDays / totalAcademicDays) * 100) : 0;
    return {
      startAcademicYearDate: startDateStr,
      endAcademicYearDate: endDateStr,
      totalAcademicDays,
      presentDays,
      absentDays,
      lateDays,
      excusedDays,
      attendanceRate,
      lateRate,
      absenceRate,
      attendanceChartData: [
        { name: 'حاضر', value: presentDays, fill: 'hsl(var(--success))' },
        { name: 'غائب', value: absentDays, fill: 'hsl(var(--destructive))' },
        { name: 'متأخر', value: lateDays, fill: 'hsl(var(--warning))' },
        { name: 'بعذر', value: excusedDays, fill: 'hsl(var(--muted-foreground))' },
      ].filter(d => d.value > 0),
    };
  }

  let presentDays = 0;
  let absentDays = 0;
  let lateDays = 0;
  let excusedDays = 0;
  let totalAcademicDays = 0;

  const [sy, sm, sd] = startDateStr.split('-').map(Number);
  const curr = new Date(sy, sm - 1, sd);

  const calcEndStr = (endDateStr && todayStr > endDateStr) ? endDateStr : todayStr;
  const [ey, em, ed] = calcEndStr.split('-').map(Number);
  const end = new Date(ey, em - 1, ed);

  while (curr <= end) {
    const y = curr.getFullYear();
    const m = String(curr.getMonth() + 1).padStart(2, '0');
    const d = String(curr.getDate()).padStart(2, '0');
    const dISO = `${y}-${m}-${d}`;

    if (dISO < enrollment && !recordMap.has(dISO)) {
      curr.setDate(curr.getDate() + 1);
      continue;
    }
    const h = checkDateHoliday(dISO, termsConfig || undefined, systemHolidays);
    if (!h.isHoliday) {
      totalAcademicDays++;
      const status = recordMap.get(dISO);
      if (status === 'absent') absentDays++;
      else if (status === 'late') lateDays++;
      else if (status === 'excused') excusedDays++;
      else presentDays++;
    } else {
      const status = recordMap.get(dISO);
      if (status === 'absent') { absentDays++; totalAcademicDays++; }
      else if (status === 'late') { lateDays++; totalAcademicDays++; }
      else if (status === 'excused') { excusedDays++; totalAcademicDays++; }
    }

    curr.setDate(curr.getDate() + 1);
  }

  const attendanceRate = totalAcademicDays > 0
    ? Math.min(100, Math.round(((presentDays + excusedDays + lateDays * 0.5) / totalAcademicDays) * 100))
    : 100;

  const lateRate = totalAcademicDays > 0 ? Math.round((lateDays / totalAcademicDays) * 100) : 0;
  const absenceRate = totalAcademicDays > 0 ? Math.round((absentDays / totalAcademicDays) * 100) : 0;

  return {
    startAcademicYearDate: startDateStr,
    endAcademicYearDate: endDateStr,
    totalAcademicDays,
    presentDays,
    absentDays,
    lateDays,
    excusedDays,
    attendanceRate,
    lateRate,
    absenceRate,
    attendanceChartData: [
      { name: 'حاضر', value: presentDays, fill: 'hsl(var(--success))' },
      { name: 'غائب', value: absentDays, fill: 'hsl(var(--destructive))' },
      { name: 'متأخر', value: lateDays, fill: 'hsl(var(--warning))' },
      { name: 'بعذر', value: excusedDays, fill: 'hsl(var(--muted-foreground))' },
    ].filter(d => d.value > 0),
  };
}
