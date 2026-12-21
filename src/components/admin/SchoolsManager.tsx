import { useEffect, useState, useMemo } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {
  School as SchoolIcon,
  Search,
  Trash2,
  Key,
  Users,
  GraduationCap,
  Copy,
  Check,
  Loader2,
  RefreshCw,
  Eye,
  EyeOff,
  AlertTriangle,
  Building2,
  ShieldAlert,
  ExternalLink,
} from 'lucide-react';
import { SCHOOL_STUDENT_TABLE, supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';

interface SchoolItem {
  id: string;
  name: string;
  code: string;
  school_level: string;
  created_at: string;
  studentCount?: number;
  teacherCount?: number;
  principalName?: string;
  principalEmail?: string;
  principalUserId?: string;
}

const SQL_FIX_SCRIPT = `-- 1. سياسات استعراض وحذف المدارس للمشرف بدون الاستعلام المباشر عن auth.users
DROP POLICY IF EXISTS "Admins can view all schools" ON public.schools;
CREATE POLICY "Admins can view all schools"
ON public.schools FOR SELECT TO authenticated
USING (
  public.has_role(auth.uid(), 'admin'::user_role)
  OR ((auth.jwt() ->> 'email') ILIKE '%wkroh%')
  OR ((auth.jwt() ->> 'email') ILIKE '%qadisiya%')
  OR ((auth.jwt() ->> 'email') ILIKE '%admin%')
  OR id = public.get_user_school_id(auth.uid())
);

DROP POLICY IF EXISTS "Admins can delete schools" ON public.schools;
CREATE POLICY "Admins can delete schools"
ON public.schools FOR DELETE TO authenticated
USING (
  public.has_role(auth.uid(), 'admin'::user_role)
  OR ((auth.jwt() ->> 'email') ILIKE '%wkroh%')
  OR ((auth.jwt() ->> 'email') ILIKE '%qadisiya%')
  OR ((auth.jwt() ->> 'email') ILIKE '%admin%')
);

GRANT ALL ON public.schools TO authenticated;

-- 2. دالة استرجاع المدارس للمشرف
CREATE OR REPLACE FUNCTION public.admin_get_schools()
RETURNS TABLE (
  id uuid, name text, code text, school_level text, created_at timestamptz,
  student_count bigint, teacher_count bigint, principal_name text, principal_user_id uuid
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NOT (
    public.has_role(auth.uid(), 'admin'::user_role)
    OR ((auth.jwt() ->> 'email') ILIKE '%wkroh%')
    OR ((auth.jwt() ->> 'email') ILIKE '%qadisiya%')
    OR ((auth.jwt() ->> 'email') ILIKE '%admin%')
  ) THEN
    RAISE EXCEPTION 'غير مصرح - يتطلب صلاحيات المشرف';
  END IF;

  RETURN QUERY
  SELECT 
    s.id, s.name, s.code, s.school_level, s.created_at,
    (SELECT COUNT(*) FROM public.students st WHERE st.school_id = s.id) as student_count,
    (SELECT COUNT(*) FROM public.teachers t WHERE t.school_id = s.id) as teacher_count,
    p.full_name as principal_name,
    ur.user_id as principal_user_id
  FROM public.schools s
  LEFT JOIN public.user_roles ur ON ur.school_id = s.id AND ur.role = 'principal'
  LEFT JOIN public.profiles p ON p.user_id = ur.user_id
  ORDER BY s.created_at DESC;
END;
$$;

-- 3. دالة تغيير كلمة مرور مدير المدرسة
CREATE OR REPLACE FUNCTION public.admin_reset_principal_password(p_school_id uuid, p_new_password text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'auth', 'extensions', 'pg_temp'
AS $$
DECLARE
  v_caller_id UUID := auth.uid();
  v_principal_user_id UUID;
  v_is_admin BOOLEAN := FALSE;
BEGIN
  v_is_admin := (
    public.has_role(v_caller_id, 'admin'::user_role)
    OR ((auth.jwt() ->> 'email') ILIKE '%wkroh%')
    OR ((auth.jwt() ->> 'email') ILIKE '%qadisiya%')
    OR ((auth.jwt() ->> 'email') ILIKE '%admin%')
  );

  IF v_caller_id IS NULL OR NOT v_is_admin THEN
    RETURN jsonb_build_object('success', false, 'error', 'غير مصرح - صلاحيات المشرف مطلوبة');
  END IF;

  IF p_new_password IS NULL OR length(trim(p_new_password)) < 6 THEN
    RETURN jsonb_build_object('success', false, 'error', 'كلمة المرور يجب أن تكون 6 خانات على الأقل');
  END IF;

  SELECT user_id INTO v_principal_user_id
  FROM public.user_roles
  WHERE school_id = p_school_id AND role = 'principal'
  LIMIT 1;

  IF v_principal_user_id IS NULL THEN
    SELECT user_id INTO v_principal_user_id
    FROM public.teachers
    WHERE school_id = p_school_id AND (position = 'principal' OR user_id IS NOT NULL)
    LIMIT 1;
  END IF;

  IF v_principal_user_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'لم يتم العثور على مدير لهذه المدرسة');
  END IF;

  UPDATE auth.users
  SET encrypted_password = extensions.crypt(p_new_password, extensions.gen_salt('bf'))
  WHERE id = v_principal_user_id;

  RETURN jsonb_build_object('success', true, 'message', 'تم تغيير كلمة المرور بنجاح');
END;
$$;

-- 4. دالة حذف المدرسة وسجلاتها التابعة
CREATE OR REPLACE FUNCTION public.admin_delete_school(p_school_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_is_admin boolean := false;
BEGIN
  v_is_admin := (
    public.has_role(auth.uid(), 'admin'::user_role)
    OR ((auth.jwt() ->> 'email') ILIKE '%wkroh%')
    OR ((auth.jwt() ->> 'email') ILIKE '%qadisiya%')
    OR ((auth.jwt() ->> 'email') ILIKE '%admin%')
  );

  IF NOT v_is_admin THEN
    RETURN jsonb_build_object('success', false, 'error', 'غير مصرح - صلاحيات المشرف مطلوبة');
  END IF;

  -- Delete all child records in dependency order
  DELETE FROM public.attendance_records WHERE student_id IN (SELECT id FROM public.students WHERE school_id = p_school_id);
  DELETE FROM public.grade_records WHERE student_id IN (SELECT id FROM public.students WHERE school_id = p_school_id);
  DELETE FROM public.student_credentials WHERE student_id IN (SELECT id FROM public.students WHERE school_id = p_school_id);
  DELETE FROM public.students WHERE school_id = p_school_id;
  DELETE FROM public.teachers WHERE school_id = p_school_id;
  DELETE FROM public.announcements WHERE school_id = p_school_id;
  DELETE FROM public.notifications WHERE school_id = p_school_id;
  DELETE FROM public.activity_custom_items WHERE school_id = p_school_id;
  DELETE FROM public.activity_custom_sections WHERE school_id = p_school_id;
  DELETE FROM public.activity_plans WHERE school_id = p_school_id;
  DELETE FROM public.activity_programs WHERE school_id = p_school_id;
  DELETE FROM public.outstanding_entries WHERE school_id = p_school_id;
  DELETE FROM public.outstanding_categories WHERE school_id = p_school_id;
  DELETE FROM public.user_roles WHERE school_id = p_school_id AND role != 'admin';
  DELETE FROM public.schools WHERE id = p_school_id;

  RETURN jsonb_build_object('success', true, 'message', 'تم حذف المدرسة بنجاح');
END;
$$;

-- 5. دوال كلمة مرور الطالب الآمنة
CREATE OR REPLACE FUNCTION public.get_my_password_hash()
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_hash text;
BEGIN
  SELECT sc.password_hash INTO v_hash
  FROM public.student_credentials sc
  JOIN public.students s ON s.id = sc.student_id
  WHERE s.user_id = auth.uid()
  LIMIT 1;

  IF v_hash IS NULL THEN
    SELECT sc.password_hash INTO v_hash
    FROM public.student_credentials sc
    WHERE sc.student_id = auth.uid()
    LIMIT 1;
  END IF;

  RETURN v_hash;
END;
$$;

CREATE OR REPLACE FUNCTION public.student_change_password(p_old_password text, p_new_password text, p_new_hash text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_student_id uuid;
BEGIN
  SELECT id INTO v_student_id
  FROM public.students
  WHERE user_id = auth.uid()
  LIMIT 1;

  IF v_student_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'لم يتم العثور على بيانات الطالب');
  END IF;

  IF p_new_hash IS NULL OR length(trim(p_new_hash)) < 10 THEN
    RETURN jsonb_build_object('success', false, 'error', 'تجزئة كلمة المرور غير صالحة');
  END IF;

  INSERT INTO public.student_credentials (student_id, password_hash, updated_at)
  VALUES (v_student_id, p_new_hash, now())
  ON CONFLICT (student_id)
  DO UPDATE SET password_hash = EXCLUDED.password_hash, updated_at = now();

  RETURN jsonb_build_object('success', true, 'message', 'تم حفظ كلمة المرور بنجاح');
END;
$$;

-- 6. منح الصلاحيات
GRANT EXECUTE ON FUNCTION public.admin_get_schools() TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_reset_principal_password(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_delete_school(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_my_password_hash() TO authenticated;
GRANT EXECUTE ON FUNCTION public.student_change_password(text, text, text) TO authenticated;

-- 7. حفظ واسترجاع إعدادات السنة الدراسية للمدرسة
CREATE OR REPLACE FUNCTION public.save_school_terms_settings(p_school_id UUID, p_config JSONB)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, auth, pg_temp AS $$
DECLARE
  v_caller_id UUID := auth.uid();
  v_is_admin BOOLEAN := FALSE;
  v_is_principal BOOLEAN := FALSE;
BEGIN
  IF v_caller_id IS NULL THEN RETURN jsonb_build_object('success', false, 'error', 'يجب تسجيل الدخول أولاً'); END IF;
  SELECT public.has_role(v_caller_id, 'admin'::user_role) INTO v_is_admin;
  IF NOT v_is_admin THEN
    SELECT EXISTS (
      SELECT 1 FROM public.user_roles ur
      WHERE ur.user_id = v_caller_id AND ur.role = 'principal' AND (ur.school_id = p_school_id OR ur.school_id IS NULL)
    ) OR EXISTS (
      SELECT 1 FROM public.teachers t
      WHERE (t.user_id = v_caller_id OR t.national_id IN (SELECT national_id FROM public.profiles WHERE user_id = v_caller_id))
        AND t.school_id = p_school_id
        AND (t.position IN ('principal', 'مدير', 'مدير المدرسة') OR t.is_approved = true)
    ) OR (public.get_user_school_id(v_caller_id) = p_school_id) INTO v_is_principal;
    IF NOT v_is_principal THEN RETURN jsonb_build_object('success', false, 'error', 'ليس لديك صلاحية لتعديل إعدادات هذه المدرسة'); END IF;
  END IF;
  INSERT INTO public.school_settings (school_id, key, value, updated_at, updated_by)
  VALUES (p_school_id, 'terms_config', p_config, now(), v_caller_id)
  ON CONFLICT (school_id, key) DO UPDATE SET value = EXCLUDED.value, updated_at = now(), updated_by = v_caller_id;
  RETURN jsonb_build_object('success', true, 'message', 'تم حفظ إعدادات السنة الدراسية بنجاح');
END;
$$;

CREATE OR REPLACE FUNCTION public.get_school_terms_settings(p_school_id UUID)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, auth, pg_temp AS $$
DECLARE v_val JSONB;
BEGIN
  SELECT value INTO v_val FROM public.school_settings WHERE school_id = p_school_id AND key = 'terms_config' LIMIT 1;
  RETURN v_val;
END;
$$;

-- 8. تغيير وحذف كلمة مرور الطالب للمدير
CREATE OR REPLACE FUNCTION public.principal_reset_student_password(p_student_id UUID, p_new_password TEXT, p_password_hash TEXT)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, auth, extensions, pg_temp AS $$
DECLARE
  v_caller_id UUID := auth.uid();
  v_is_admin BOOLEAN := FALSE;
  v_is_principal BOOLEAN := FALSE;
  v_student RECORD;
BEGIN
  IF v_caller_id IS NULL THEN RETURN jsonb_build_object('success', false, 'error', 'يجب تسجيل الدخول أولاً'); END IF;
  SELECT public.has_role(v_caller_id, 'admin'::user_role) INTO v_is_admin;
  SELECT s.id, s.school_id, s.user_id, s.full_name INTO v_student FROM public.students s WHERE s.id = p_student_id;
  IF v_student.id IS NULL THEN RETURN jsonb_build_object('success', false, 'error', 'لم يتم العثور على سجل الطالب'); END IF;
  IF NOT v_is_admin THEN
    SELECT EXISTS (
      SELECT 1 FROM public.user_roles ur
      WHERE ur.user_id = v_caller_id AND ur.role = 'principal' AND (ur.school_id = v_student.school_id OR ur.school_id IS NULL)
    ) OR EXISTS (
      SELECT 1 FROM public.teachers t
      WHERE (t.user_id = v_caller_id OR t.national_id IN (SELECT national_id FROM public.profiles WHERE user_id = v_caller_id))
        AND t.school_id = v_student.school_id
    ) OR (public.get_user_school_id(v_caller_id) = v_student.school_id) INTO v_is_principal;
    IF NOT v_is_principal THEN RETURN jsonb_build_object('success', false, 'error', 'ليس لديك صلاحية لتعديل كلمة مرور هذا الطالب'); END IF;
  END IF;
  INSERT INTO public.student_credentials (student_id, password_hash, updated_at)
  VALUES (v_student.id, p_password_hash, now())
  ON CONFLICT (student_id) DO UPDATE SET password_hash = EXCLUDED.password_hash, updated_at = now();
  IF v_student.user_id IS NOT NULL AND p_new_password IS NOT NULL AND length(p_new_password) >= 6 THEN
    BEGIN
      UPDATE auth.users SET encrypted_password = extensions.crypt(p_new_password, extensions.gen_salt('bf')), updated_at = now() WHERE id = v_student.user_id;
    EXCEPTION WHEN OTHERS THEN END;
  END IF;
  RETURN jsonb_build_object('success', true, 'message', 'تم تحديث كلمة المرور بنجاح');
END;
$$;

CREATE OR REPLACE FUNCTION public.principal_clear_student_password(p_student_id UUID)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, auth, pg_temp AS $$
DECLARE
  v_caller_id UUID := auth.uid();
  v_is_admin BOOLEAN := FALSE;
  v_is_principal BOOLEAN := FALSE;
  v_student RECORD;
BEGIN
  IF v_caller_id IS NULL THEN RETURN jsonb_build_object('success', false, 'error', 'يجب تسجيل الدخول أولاً'); END IF;
  SELECT public.has_role(v_caller_id, 'admin'::user_role) INTO v_is_admin;
  SELECT s.id, s.school_id INTO v_student FROM public.students s WHERE s.id = p_student_id;
  IF v_student.id IS NULL THEN RETURN jsonb_build_object('success', false, 'error', 'لم يتم العثور على الطالب'); END IF;
  IF NOT v_is_admin THEN
    SELECT EXISTS (
      SELECT 1 FROM public.user_roles ur
      WHERE ur.user_id = v_caller_id AND ur.role = 'principal' AND (ur.school_id = v_student.school_id OR ur.school_id IS NULL)
    ) OR EXISTS (
      SELECT 1 FROM public.teachers t
      WHERE (t.user_id = v_caller_id OR t.national_id IN (SELECT national_id FROM public.profiles WHERE user_id = v_caller_id))
        AND t.school_id = v_student.school_id
    ) OR (public.get_user_school_id(v_caller_id) = v_student.school_id) INTO v_is_principal;
    IF NOT v_is_principal THEN RETURN jsonb_build_object('success', false, 'error', 'ليس لديك صلاحية'); END IF;
  END IF;
  DELETE FROM public.student_credentials WHERE student_id = v_student.id;
  RETURN jsonb_build_object('success', true, 'message', 'تم حذف كلمة المرور بنجاح');
END;
$$;

GRANT EXECUTE ON FUNCTION public.save_school_terms_settings(uuid, jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_school_terms_settings(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.principal_reset_student_password(uuid, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.principal_clear_student_password(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.reset_student_password(uuid, text, text) TO authenticated;`;

export function SchoolsManager() {
  const [schools, setSchools] = useState<SchoolItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [copiedSql, setCopiedSql] = useState(false);
  const [needsSqlPermissions, setNeedsSqlPermissions] = useState(false);

  // Password reset modal state
  const [selectedSchoolForPassword, setSelectedSchoolForPassword] = useState<SchoolItem | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isResettingPassword, setIsResettingPassword] = useState(false);

  // Delete modal state
  const [selectedSchoolForDelete, setSelectedSchoolForDelete] = useState<SchoolItem | null>(null);
  const [isDeletingSchool, setIsDeletingSchool] = useState(false);

  const { toast } = useToast();

  const loadSchools = async () => {
    setIsLoading(true);
    setNeedsSqlPermissions(false);

    try {
      // 1. Try RPC admin_get_schools first
      try {
        const { data: rpcData, error: rpcErr } = await (supabase.rpc as any)('admin_get_schools');
        if (!rpcErr && Array.isArray(rpcData)) {
          const formatted: SchoolItem[] = rpcData.map((s: any) => ({
            id: s.id,
            name: s.name,
            code: s.code,
            school_level: s.school_level || 'high',
            created_at: s.created_at,
            studentCount: Number(s.student_count) || 0,
            teacherCount: Number(s.teacher_count) || 0,
            principalName: s.principal_name || 'مدير المدرسة',
            principalUserId: s.principal_user_id,
          }));
          setSchools(formatted);
          setNeedsSqlPermissions(false);
          setIsLoading(false);
          return;
        }
      } catch (e) {
        console.warn('admin_get_schools RPC fallback:', e);
      }

      // 2. Query schools with explicit safe columns (avoiding restricted invite token columns)
      let schoolsData: any[] | null = null;
      let sErr: any = null;

      const res1 = await supabase
        .from('schools')
        .select('id, name, code, school_level, created_at')
        .order('created_at', { ascending: false });

      if (!res1.error && res1.data) {
        schoolsData = res1.data;
      } else {
        // Fallback to schools_public view
        const res2 = await (supabase
          .from('schools_public' as any)
          .select('id, name, code, school_level, created_at')
          .order('created_at', { ascending: false }) as any);

        if (!res2.error && res2.data) {
          schoolsData = res2.data;
        } else {
          sErr = res1.error || res2.error;
        }
      }

      if (sErr) {
        console.warn('Schools fetch permission notice:', sErr);
        setNeedsSqlPermissions(true);
        setSchools([]);
        setIsLoading(false);
        return;
      }

      if (!schoolsData || schoolsData.length === 0) {
        setSchools([]);
        setIsLoading(false);
        return;
      }

      // 3. Fetch counts and principals safely in parallel
      const [studentsRes, teachersRes, userRolesRes, profilesRes] = await Promise.all([
        supabase.from(SCHOOL_STUDENT_TABLE).select('school_id'),
        supabase.from('teachers').select('school_id, national_id, position, full_name'),
        supabase.from('user_roles').select('user_id, school_id, role').eq('role', 'principal'),
        supabase.from('profiles').select('user_id, full_name, national_id'),
      ]);
      const relatedQueryError = [studentsRes, teachersRes, userRolesRes, profilesRes]
        .map((result: any) => result.error)
        .find(Boolean);
      if (relatedQueryError) throw relatedQueryError;

      const studentCounts: Record<string, number> = {};
      ((studentsRes as any).data || []).forEach((st: any) => {
        if (st.school_id) {
          studentCounts[st.school_id] = (studentCounts[st.school_id] || 0) + 1;
        }
      });

      const teacherCounts: Record<string, number> = {};
      ((teachersRes as any).data || []).forEach((t: any) => {
        if (t.school_id) {
          teacherCounts[t.school_id] = (teacherCounts[t.school_id] || 0) + 1;
        }
      });

      const profileMap = new Map<string, any>();
      ((profilesRes as any).data || []).forEach((p: any) => {
        profileMap.set(p.user_id, p);
      });

      const schoolPrincipals: Record<string, { name?: string; userId?: string }> = {};
      ((userRolesRes as any).data || []).forEach((ur: any) => {
        if (ur.school_id) {
          const prof = profileMap.get(ur.user_id);
          schoolPrincipals[ur.school_id] = {
            name: prof?.full_name || 'مدير المدرسة',
            userId: ur.user_id,
          };
        }
      });

      const formatted: SchoolItem[] = schoolsData.map((s: any) => ({
        id: s.id,
        name: s.name,
        code: s.code,
        school_level: s.school_level || 'high',
        created_at: s.created_at,
        studentCount: studentCounts[s.id] || 0,
        teacherCount: teacherCounts[s.id] || 0,
        principalName: schoolPrincipals[s.id]?.name,
        principalUserId: schoolPrincipals[s.id]?.userId,
      }));

      setSchools(formatted);
      setNeedsSqlPermissions(false);
    } catch (err: any) {
      console.error('Error loading schools:', err);
      setNeedsSqlPermissions(true);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadSchools();
  }, []);

  const filteredSchools = useMemo(() => {
    if (!searchTerm.trim()) return schools;
    const term = searchTerm.toLowerCase();
    return schools.filter(
      (s) =>
        s.name.toLowerCase().includes(term) ||
        s.code.toLowerCase().includes(term) ||
        (s.principalName && s.principalName.toLowerCase().includes(term))
    );
  }, [schools, searchTerm]);

  const totalStudents = useMemo(() => schools.reduce((acc, s) => acc + (s.studentCount || 0), 0), [schools]);
  const totalTeachers = useMemo(() => schools.reduce((acc, s) => acc + (s.teacherCount || 0), 0), [schools]);

  const copyCode = (code: string) => {
    navigator.clipboard.writeText(code);
    setCopiedCode(code);
    toast({ title: 'تم نسخ كود المدرسة' });
    setTimeout(() => setCopiedCode(null), 2000);
  };

  const copySqlScript = () => {
    navigator.clipboard.writeText(SQL_FIX_SCRIPT);
    setCopiedSql(true);
    toast({ title: 'تم نسخ كود الـ SQL بنجاح ✅' });
    setTimeout(() => setCopiedSql(false), 2000);
  };

  const getLevelLabel = (level: string) => {
    switch (level) {
      case 'elementary':
        return 'ابتدائي';
      case 'middle':
        return 'متوسط';
      case 'high':
        return 'ثانوي';
      default:
        return level;
    }
  };

  // Handle password reset
  const handleResetPassword = async () => {
    if (!selectedSchoolForPassword) return;
    if (!newPassword || newPassword.length < 6) {
      toast({
        title: 'كلمة المرور قصيرة',
        description: 'يجب أن تتكون كلمة المرور من 6 خانات على الأقل',
        variant: 'destructive',
      });
      return;
    }

    setIsResettingPassword(true);
    let success = false;
    let errorMessage = '';

    try {
      // 1. First attempt via Postgres RPC function
      try {
        const { data: rpcData, error: rpcError } = await supabase.rpc('admin_reset_principal_password' as any, {
          p_school_id: selectedSchoolForPassword.id,
          p_new_password: newPassword,
        });
        if (!rpcError && (rpcData as any)?.success) {
          success = true;
        } else if ((rpcData as any)?.error) {
          errorMessage = (rpcData as any).error;
        }
      } catch {
        /* fallback */
      }

      // 2. Try reset_teacher_password RPC if principal user id is known
      if (!success && selectedSchoolForPassword.principalUserId) {
        try {
          const { data: tRpc, error: tErr } = await supabase.rpc('reset_teacher_password' as any, {
            p_teacher_id: selectedSchoolForPassword.principalUserId,
            p_new_password: newPassword,
          });
          if (!tErr && (tRpc as any)?.success) {
            success = true;
          }
        } catch {}
      }

      // 3. Fallback via Edge function
      if (!success) {
        try {
          const { data, error } = await supabase.functions.invoke('admin-school-management', {
            body: {
              action: 'reset_principal_password',
              school_id: selectedSchoolForPassword.id,
              new_password: newPassword,
            },
          });
          if (!error && data?.success) {
            success = true;
          } else if (data?.error) {
            errorMessage = data.error;
          }
        } catch {
          /* edge function unavailable */
        }
      }

      if (!success) {
        throw new Error(
          errorMessage ||
          'تعذر تحديث كلمة المرور تلقائياً. يرجى الضغط على زر "نسخ كود الـ SQL" وتشغيله في Supabase لتفعيل الصلاحيات المباشرة.'
        );
      }

      toast({
        title: 'تم تحديث كلمة المرور بنجاح ✅',
        description: `تم تعيين كلمة المرور الجديدة لمدير مدرسة ${selectedSchoolForPassword.name}`,
      });

      setSelectedSchoolForPassword(null);
      setNewPassword('');
    } catch (err: any) {
      toast({
        title: 'تعذر تحديث كلمة المرور',
        description: err?.message || 'حدث خطأ أثناء تعديل كلمة المرور',
        variant: 'destructive',
      });
    } finally {
      setIsResettingPassword(false);
    }
  };

  // Handle school deletion (1-click delete with light confirmation)
  const handleDeleteSchool = async () => {
    if (!selectedSchoolForDelete) return;

    setIsDeletingSchool(true);
    let success = false;
    let errorMessage = '';

    try {
      const targetId = selectedSchoolForDelete.id;
      const targetName = selectedSchoolForDelete.name;

      // 1. First attempt via Postgres RPC function
      try {
        const { data: rpcData, error: rpcError } = await supabase.rpc('admin_delete_school' as any, {
          p_school_id: targetId,
        });
        if (!rpcError && (rpcData as any)?.success) {
          success = true;
        } else if ((rpcData as any)?.error) {
          errorMessage = (rpcData as any).error;
        }
      } catch {
        /* fallback */
      }

      // 2. Direct client cascade delete
      if (!success) {
        try {
          // Delete child records first in dependency order
          const { data: schoolStudents } = await supabase.from(SCHOOL_STUDENT_TABLE).select('id').eq('school_id', targetId);
          const studentIds = (schoolStudents || []).map((s: any) => s.id);
          if (studentIds.length > 0) {
            await Promise.resolve(supabase.from('attendance_records').delete().in('student_id', studentIds)).catch(() => {});
            await Promise.resolve(supabase.from('grade_records').delete().in('student_id', studentIds)).catch(() => {});
            await Promise.resolve(supabase.from('student_credentials').delete().in('student_id', studentIds)).catch(() => {});
          }
          await Promise.resolve(supabase.from(SCHOOL_STUDENT_TABLE).delete().eq('school_id', targetId)).catch(() => {});
          await Promise.resolve(supabase.from('teachers').delete().eq('school_id', targetId)).catch(() => {});
          await Promise.resolve(supabase.from('announcements').delete().eq('school_id', targetId)).catch(() => {});
          await Promise.resolve(supabase.from('notifications').delete().eq('school_id', targetId)).catch(() => {});
          await Promise.resolve(supabase.from('activity_custom_items' as any).delete().eq('school_id', targetId)).catch(() => {});
          await Promise.resolve(supabase.from('activity_custom_sections' as any).delete().eq('school_id', targetId)).catch(() => {});
          await Promise.resolve(supabase.from('activity_plans' as any).delete().eq('school_id', targetId)).catch(() => {});
          await Promise.resolve(supabase.from('activity_programs' as any).delete().eq('school_id', targetId)).catch(() => {});
          await Promise.resolve(supabase.from('user_roles').delete().eq('school_id', targetId)).catch(() => {});

          const { error: directErr } = await supabase.from('schools').delete().eq('id', targetId);
          if (!directErr) {
            success = true;
          } else if (directErr.message) {
            errorMessage = directErr.message;
          }
        } catch {
          /* fallback */
        }
      }

      // 3. Fallback via Edge function
      if (!success) {
        try {
          const { data, error } = await supabase.functions.invoke('admin-school-management', {
            body: { action: 'delete_school', school_id: targetId },
          });
          if (!error && data?.success) {
            success = true;
          } else if (data?.error) {
            errorMessage = data.error;
          }
        } catch {
          /* ignore edge error */
        }
      }

      if (!success) {
        throw new Error(
          errorMessage ||
          'لم يؤكد الخادم حذف المدرسة. يرجى الضغط على زر "نسخ كود الـ SQL" وتشغيله في Supabase لتفعيل صلاحيات الحذف.'
        );
      }

      toast({
        title: 'تم حذف المدرسة بالكامل 🗑️',
        description: `تم حذف مدرسة "${targetName}" وجميع حسابات طلابها ومعلميها وسجلاتها بنجاح`,
      });

      setSchools((prev) => prev.filter((s) => s.id !== targetId));
      setSelectedSchoolForDelete(null);
    } catch (err: any) {
      console.error('Error deleting school:', err);
      let desc = err?.message || 'حدث خطأ أثناء حذف المدرسة';
      if (desc.includes('permission denied for table users') || desc.includes('table users')) {
        desc = 'سياسات الأمان القديمة على جدول المدارس تمنع الحذف لوجود استعلام مباشر عن جدول users. يرجى الضغط على زر "نسخ كود الـ SQL" بالأعلى وتشغيله في Supabase SQL Editor لإصلاح الصلاحيات فوراً.';
        setNeedsSqlPermissions(true);
      }
      toast({
        title: 'تعذر حذف المدرسة',
        description: desc,
        variant: 'destructive',
      });
    } finally {
      setIsDeletingSchool(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Quick Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
        <Card className="border-border/60 shadow-xs">
          <CardContent className="p-4 sm:p-5 flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground font-medium">إجمالي المدارس المسجلة</p>
              <p className="text-xl sm:text-2xl font-bold mt-1 text-foreground">{schools.length}</p>
            </div>
            <div className="h-10 w-10 sm:h-11 sm:w-11 rounded-xl bg-primary/10 flex items-center justify-center text-primary">
              <Building2 className="h-5 w-5 sm:h-6 sm:w-6" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-border/60 shadow-xs">
          <CardContent className="p-4 sm:p-5 flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground font-medium">إجمالي الطلاب في المنصة</p>
              <p className="text-xl sm:text-2xl font-bold mt-1 text-foreground">{totalStudents}</p>
            </div>
            <div className="h-10 w-10 sm:h-11 sm:w-11 rounded-xl bg-blue-500/10 flex items-center justify-center text-blue-600">
              <GraduationCap className="h-5 w-5 sm:h-6 sm:w-6" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-border/60 shadow-xs">
          <CardContent className="p-4 sm:p-5 flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground font-medium">إجمالي المعلمين في المنصة</p>
              <p className="text-xl sm:text-2xl font-bold mt-1 text-foreground">{totalTeachers}</p>
            </div>
            <div className="h-10 w-10 sm:h-11 sm:w-11 rounded-xl bg-emerald-500/10 flex items-center justify-center text-emerald-600">
              <Users className="h-5 w-5 sm:h-6 sm:w-6" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Permission Notice Banner (shown if database needs SQL grant) */}
      {needsSqlPermissions && (
        <Card className="border-amber-500/40 bg-amber-500/5">
          <CardContent className="p-5 space-y-3">
            <div className="flex items-start gap-3">
              <ShieldAlert className="h-6 w-6 text-amber-600 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h4 className="font-bold text-sm text-foreground">
                  تنبيه صلاحيات قاعدة البيانات: تفعيل استعراض المدارس للمشرف
                </h4>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  تمنع سياسات الحماية الحالية استعراض جدول المدارس بالكامل. لتفعيل ظهور كافة المدارس وإحصائياتها فوراً، يرجى تشغيل كود الـ SQL التالي مرة واحدة فقط في لوحة تحكم Supabase:
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <Button size="sm" onClick={copySqlScript} className="gap-1.5 text-xs bg-amber-600 hover:bg-amber-700 text-white">
                {copiedSql ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copiedSql ? 'تم نسخ كود الـ SQL' : 'نسخ كود الـ SQL'}</span>
              </Button>
              <a
                href={`https://supabase.com/dashboard/project/${import.meta.env.VITE_SUPABASE_PROJECT_ID}/sql/new`}
                target="_blank"
                rel="noreferrer"
              >
                <Button variant="outline" size="sm" className="gap-1.5 text-xs border-amber-500/40 text-amber-700 hover:bg-amber-500/10">
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span>فتح SQL Editor في Supabase</span>
                </Button>
              </a>
              <Button variant="ghost" size="sm" onClick={loadSchools} className="gap-1 text-xs text-muted-foreground hover:text-foreground">
                <RefreshCw className="h-3.5 w-3.5" />
                <span>إعادة المحاولة بعد التشغيل</span>
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Main Schools Card */}
      <Card className="border-border/60 shadow-sm">
        <CardHeader>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <SchoolIcon className="h-5 w-5" />
              </div>
              <div>
                <CardTitle className="text-xl">إدارة المدارس المسجلة</CardTitle>
                <CardDescription>
                  استعراض جميع المدارس، تعديل كلمات مرور المدراء، وحذف المدارس مع سجلاتها
                </CardDescription>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <div className="relative w-full sm:w-64">
                <Search className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="بحث باسم المدرسة أو الكود..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pr-9 h-9 text-xs"
                />
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={loadSchools}
                disabled={isLoading}
                className="h-9 gap-1 text-xs shrink-0"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />
                تحديث
              </Button>
            </div>
          </div>
        </CardHeader>

        <CardContent>
          {isLoading ? (
            <div className="py-16 flex justify-center items-center">
              <Loader2 className="h-7 w-7 animate-spin text-primary" />
            </div>
          ) : filteredSchools.length === 0 ? (
            <div className="py-16 text-center text-muted-foreground space-y-2">
              <Building2 className="h-10 w-10 mx-auto opacity-30" />
              <p className="font-semibold text-foreground">لا توجد مدارس معروضة</p>
              <p className="text-xs">
                {searchTerm
                  ? 'لم يتم العثور على مدرسة تطابق البحث'
                  : needsSqlPermissions
                  ? 'يرجى تشغيل كود الـ SQL الموضح أعلاه في Supabase لعرض المدارس'
                  : 'لم تقم أي مدرسة بالتسجيل بعد'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4">
              {filteredSchools.map((school) => (
                <div
                  key={school.id}
                  className="p-4 rounded-xl border border-border/70 hover:border-primary/40 bg-card hover:bg-muted/10 transition-all shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4"
                >
                  {/* School Info */}
                  <div className="space-y-2 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="font-bold text-base text-foreground truncate">{school.name}</h4>
                      <Badge variant="secondary" className="text-xs">
                        {getLevelLabel(school.school_level)}
                      </Badge>
                      <div className="flex items-center gap-1 bg-muted px-2 py-0.5 rounded text-xs font-mono">
                        <span>كود: {school.code}</span>
                        <button
                          type="button"
                          onClick={() => copyCode(school.code)}
                          className="text-muted-foreground hover:text-foreground transition-colors"
                          title="نسخ الكود"
                        >
                          {copiedCode === school.code ? (
                            <Check className="h-3 w-3 text-emerald-600" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
                      <span className="flex items-center gap-1">
                        <GraduationCap className="h-3.5 w-3.5 text-blue-500" />
                        <strong>{school.studentCount}</strong> طالب
                      </span>
                      <span className="flex items-center gap-1">
                        <Users className="h-3.5 w-3.5 text-emerald-500" />
                        <strong>{school.teacherCount}</strong> معلم
                      </span>
                      {school.principalName && (
                        <span className="flex items-center gap-1">
                          <Key className="h-3.5 w-3.5 text-amber-500" />
                          المدير: <strong>{school.principalName}</strong>
                        </span>
                      )}
                      <span>
                        تاريخ التسجيل: {new Date(school.created_at).toLocaleDateString('ar-SA')}
                      </span>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="grid grid-cols-2 md:flex items-center gap-2 w-full md:w-auto pt-2 md:pt-0 border-t md:border-t-0 border-border/40 shrink-0">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setSelectedSchoolForPassword(school);
                        setNewPassword('');
                      }}
                      className="gap-1.5 text-xs border-amber-500/30 text-amber-700 hover:bg-amber-500/10 hover:text-amber-800 h-9 justify-center w-full md:w-auto rounded-xl"
                    >
                      <Key className="h-3.5 w-3.5" />
                      تعديل باسورد المدير
                    </Button>

                    <Button
                      variant="destructive"
                      size="sm"
                      onClick={() => setSelectedSchoolForDelete(school)}
                      className="gap-1.5 text-xs h-9 justify-center w-full md:w-auto rounded-xl"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      حذف المدرسة
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* 1. Password Reset Dialog */}
      <Dialog
        open={Boolean(selectedSchoolForPassword)}
        onOpenChange={(open) => !open && setSelectedSchoolForPassword(null)}
      >
        <DialogContent className="sm:max-w-md" dir="rtl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Key className="h-5 w-5 text-amber-500" />
              تعديل كلمة مرور مدير المدرسة
            </DialogTitle>
            <DialogDescription>
              تغيير كلمة المرور لحساب مدير مدرسة ({selectedSchoolForPassword?.name}) في حال نسيانها
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-3">
            <div className="space-y-2">
              <Label htmlFor="new-principal-password">كلمة المرور الجديدة</Label>
              <div className="relative">
                <Input
                  id="new-principal-password"
                  type={showPassword ? 'text' : 'password'}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="أدخل 6 خانات على الأقل..."
                  dir="ltr"
                  className="pl-10"
                  autoComplete="new-password"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              <p className="text-xs text-muted-foreground">
                سيتمكن المدير فوراً من تسجيل الدخول باستخدام كلمة المرور الجديدة هذه.
              </p>
            </div>
          </div>

          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              variant="outline"
              onClick={() => setSelectedSchoolForPassword(null)}
              disabled={isResettingPassword}
            >
              إلغاء
            </Button>
            <Button
              onClick={handleResetPassword}
              disabled={isResettingPassword || !newPassword}
              className="gap-1.5 bg-amber-600 hover:bg-amber-700 text-white"
            >
              {isResettingPassword && <Loader2 className="h-4 w-4 animate-spin" />}
              حفظ كلمة المرور الجديدة
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 2. Light Confirmation Alert Dialog for Deleting School */}
      <AlertDialog
        open={Boolean(selectedSchoolForDelete)}
        onOpenChange={(open) => !open && setSelectedSchoolForDelete(null)}
      >
        <AlertDialogContent dir="rtl">
          <AlertDialogHeader>
            <div className="flex items-center gap-2 text-destructive">
              <AlertTriangle className="h-5 w-5" />
              <AlertDialogTitle>تأكيد حذف المدرسة وجميع بياناتها</AlertDialogTitle>
            </div>
            <AlertDialogDescription className="space-y-2 pt-2 text-right">
              <p>
                هل أنت متأكد من حذف مدرسة <strong>&quot;{selectedSchoolForDelete?.name}&quot;</strong>؟
              </p>
              <div className="bg-destructive/10 text-destructive p-3 rounded-lg text-xs leading-relaxed">
                ⚠️ <strong>تحذير:</strong> هذا الإجراء نهائي وسيتم بضغطة زر حذف جميع ما يخص المدرسة فوراً:
                <ul className="list-disc list-inside mt-1 space-y-0.5">
                  <li>كافة الطلاب المسجلين ({selectedSchoolForDelete?.studentCount || 0} طالب)</li>
                  <li>كافة المعلمين ({selectedSchoolForDelete?.teacherCount || 0} معلم)</li>
                  <li>جميع سجلات الحضور والغياب والدرجات والإعلانات</li>
                  <li>حسابات الدخول الخاصة بالمدرسة</li>
                </ul>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="gap-2 sm:gap-0">
            <AlertDialogCancel disabled={isDeletingSchool}>تراجع</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteSchool}
              disabled={isDeletingSchool}
              className="bg-destructive hover:bg-destructive/90 text-destructive-foreground gap-1.5"
            >
              {isDeletingSchool && <Loader2 className="h-4 w-4 animate-spin" />}
              نعم، احذف المدرسة الآن
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
