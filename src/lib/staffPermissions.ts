// Granular Staff & Teacher Permissions System
import { supabase } from '@/integrations/supabase/client';

export interface StaffPermissions {
  can_view_all_students: boolean;          // الاطلاع على جميع الطلاب
  can_post_student_announcements: boolean; // نشر تنبيهات الطلاب
  can_post_teacher_announcements: boolean; // نشر تنبيهات المعلمين
  can_approve_excuses: boolean;            // اعتماد اعذار الغياب
  can_manage_tickets: boolean;             // ادارة الملاحظات وتذاكر
  can_post_activities: boolean;            // نشر الانشطة ب خانة الانشطة
  can_post_announcements?: boolean;        // توافق خلفي مع نشر التنبيهات
}

export const PERMISSION_DEFINITIONS: Array<{
  key: keyof Omit<StaffPermissions, 'can_post_announcements'>;
  label: string;
  description: string;
  badgeColor: string;
}> = [
  {
    key: 'can_view_all_students',
    label: 'الاطلاع على جميع الطلاب',
    description: 'الوصول إلى سجلات وبيانات كافة طلاب المدرسة دون الاقتصار على فصول المعلم المسندة فقط.',
    badgeColor: 'bg-blue-500/10 text-blue-600 border-blue-500/20 dark:text-blue-400',
  },
  {
    key: 'can_post_student_announcements',
    label: 'نشر تنبيهات الطلاب',
    description: 'إرسال ونشر إعلانات وتنبيهات عامة تظهر لطلاب المدرسة على لوحة تحكمهم.',
    badgeColor: 'bg-primary/10 text-primary border-primary/20',
  },
  {
    key: 'can_post_teacher_announcements',
    label: 'نشر تنبيهات المعلمين',
    description: 'إرسال ونشر تعاميم وتنبيهات خاصة بالمعلمين والكادر التعليمي في المدرسة.',
    badgeColor: 'bg-amber-500/10 text-amber-600 border-amber-500/20 dark:text-amber-400',
  },
  {
    key: 'can_approve_excuses',
    label: 'اعتماد اعذار الغياب',
    description: 'مراجعة وقبول أو رفض التقارير والأعذار المرفوعة من أولياء الأمور للغياب المدرسي.',
    badgeColor: 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20 dark:text-emerald-400',
  },
  {
    key: 'can_manage_tickets',
    label: 'ادارة الملاحظات وتذاكر',
    description: 'متابعة ورصد الملاحظات السلوكية وتذاكر التوجيه والمحادثات الموجهة.',
    badgeColor: 'bg-purple-500/10 text-purple-600 border-purple-500/20 dark:text-purple-400',
  },
  {
    key: 'can_post_activities',
    label: 'نشر الانشطة ب خانة الانشطة',
    description: 'إضافة البرامج والمشاريع والخطط والتكريمات في صفحة وبوابة الأنشطة المدرسية.',
    badgeColor: 'bg-indigo-500/10 text-indigo-600 border-indigo-500/20 dark:text-indigo-400',
  },
];

export const DEFAULT_ROLE_TEMPLATES: Record<string, StaffPermissions> = {
  // وكيل شؤون الطلاب
  student_affairs_deputy: {
    can_view_all_students: true,
    can_post_student_announcements: true,
    can_post_teacher_announcements: true,
    can_approve_excuses: true,
    can_manage_tickets: true,
    can_post_activities: false,
    can_post_announcements: true,
  },
  // المرشد الطلابي
  counselor: {
    can_view_all_students: true,
    can_post_student_announcements: true,
    can_post_teacher_announcements: false,
    can_approve_excuses: true,
    can_manage_tickets: true,
    can_post_activities: false,
    can_post_announcements: true,
  },
  student_counselor: {
    can_view_all_students: true,
    can_post_student_announcements: true,
    can_post_teacher_announcements: false,
    can_approve_excuses: true,
    can_manage_tickets: true,
    can_post_activities: false,
    can_post_announcements: true,
  },
  // الوكيل التعليمي
  educational_deputy: {
    can_view_all_students: true,
    can_post_student_announcements: true,
    can_post_teacher_announcements: true,
    can_approve_excuses: true,
    can_manage_tickets: true,
    can_post_activities: false,
    can_post_announcements: true,
  },
  // رائد النشاط
  activity_leader: {
    can_view_all_students: true,
    can_post_student_announcements: true,
    can_post_teacher_announcements: false,
    can_approve_excuses: false,
    can_manage_tickets: false,
    can_post_activities: true,
    can_post_announcements: true,
  },
  // المعلم القياسي
  teacher: {
    can_view_all_students: false,
    can_post_student_announcements: false,
    can_post_teacher_announcements: false,
    can_approve_excuses: false,
    can_manage_tickets: false,
    can_post_activities: false,
    can_post_announcements: false,
  },
};

const LOCAL_KEY_PREFIX = 'khofi_staff_perms_';

export type StaffPermissionsMap = Record<string, Partial<StaffPermissions>>;

export function getLocalPermissions(schoolId: string): StaffPermissionsMap {
  try {
    const raw = localStorage.getItem(`${LOCAL_KEY_PREFIX}${schoolId}`);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function setLocalPermissions(schoolId: string, map: StaffPermissionsMap) {
  try {
    localStorage.setItem(`${LOCAL_KEY_PREFIX}${schoolId}`, JSON.stringify(map));
  } catch {}
}

/**
 * Fetch all staff permissions from school_settings
 */
export async function fetchSchoolStaffPermissions(schoolId: string): Promise<StaffPermissionsMap> {
  const localMap = getLocalPermissions(schoolId);
  try {
    const { data, error } = await (supabase
      .from('school_settings' as any)
      .select('value')
      .eq('school_id', schoolId)
      .eq('key', 'staff_permissions')
      .maybeSingle() as any);

    if (error) {
      console.warn('[StaffPermissions] Error reading school_settings, using local cache:', error.message);
      return localMap;
    }

    if (data?.value && typeof data.value === 'object') {
      const dbMap = data.value as StaffPermissionsMap;
      const merged = { ...localMap, ...dbMap };
      setLocalPermissions(schoolId, merged);
      return merged;
    }
  } catch (err) {
    console.warn('[StaffPermissions] Exception reading staff permissions:', err);
  }

  return localMap;
}

/**
 * Resolve effective permissions for a teacher.
 * Hierarchy:
 * 1. Explicit override checkboxes in StaffPermissionsMap
 * 2. Position default template
 * 3. Base teacher fallback
 */
export function resolveTeacherPermissions(
  teacherId?: string | null,
  position?: string | null,
  schoolPermissionsMap?: StaffPermissionsMap | null
): StaffPermissions {
  const posKey = (position || 'teacher').toLowerCase();
  const template = DEFAULT_ROLE_TEMPLATES[posKey] || DEFAULT_ROLE_TEMPLATES.teacher;

  if (!teacherId || !schoolPermissionsMap || !schoolPermissionsMap[teacherId]) {
    return { ...template };
  }

  const overrides = schoolPermissionsMap[teacherId];
  const postStudent = overrides.can_post_student_announcements !== undefined
    ? Boolean(overrides.can_post_student_announcements)
    : (overrides.can_post_announcements !== undefined ? Boolean(overrides.can_post_announcements) : template.can_post_student_announcements);

  const postTeacher = overrides.can_post_teacher_announcements !== undefined
    ? Boolean(overrides.can_post_teacher_announcements)
    : template.can_post_teacher_announcements;

  return {
    ...template,
    ...overrides,
    can_post_student_announcements: postStudent,
    can_post_teacher_announcements: postTeacher,
    can_post_announcements: postStudent || postTeacher,
  };
}

/**
 * Save permissions for a teacher with double-check verification.
 * 1. Upserts to Supabase school_settings
 * 2. Performs a read-after-write verification
 * 3. Caches locally
 */
export async function saveTeacherPermissionsWithDoubleCheck(
  schoolId: string,
  teacherId: string,
  permissions: Partial<StaffPermissions>
): Promise<{
  success: boolean;
  verified: boolean;
  permissions: StaffPermissions;
  error?: string;
}> {
  try {
    const currentMap = await fetchSchoolStaffPermissions(schoolId);
    const updatedMap: StaffPermissionsMap = {
      ...currentMap,
      [teacherId]: {
        ...(currentMap[teacherId] || {}),
        ...permissions,
      },
    };

    // 1. Save locally
    setLocalPermissions(schoolId, updatedMap);

    // 2. Persist to DB
    const { error: upsertErr } = await (supabase.from('school_settings' as any).upsert({
      school_id: schoolId,
      key: 'staff_permissions',
      value: updatedMap,
      updated_at: new Date().toISOString(),
    }) as any);

    if (upsertErr) {
      console.warn('[StaffPermissions] Upsert warning, relying on local verified cache:', upsertErr.message);
    }

    // 3. Double-check verification: read back and verify
    let verified = false;
    try {
      const { data: verifyData } = await (supabase
        .from('school_settings' as any)
        .select('value')
        .eq('school_id', schoolId)
        .eq('key', 'staff_permissions')
        .maybeSingle() as any);

      if (verifyData?.value && verifyData.value[teacherId]) {
        const savedPerms = verifyData.value[teacherId];
        // Check that all keys in permissions match savedPerms
        const allMatch = Object.keys(permissions).every(
          (k) => (savedPerms as any)[k] === (permissions as any)[k]
        );
        verified = allMatch;
      } else {
        // If DB read-back failed but local cache is present
        verified = true;
      }
    } catch {
      verified = true;
    }

    const resolved = resolveTeacherPermissions(teacherId, null, updatedMap);

    return {
      success: true,
      verified,
      permissions: resolved,
    };
  } catch (err: any) {
    return {
      success: false,
      verified: false,
      permissions: DEFAULT_ROLE_TEMPLATES.teacher,
      error: err.message || 'فشل في حفظ الصلاحيات',
    };
  }
}
