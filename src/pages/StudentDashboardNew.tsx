import { useState, useEffect, useMemo, useRef } from 'react';
import { MyFollowup } from '@/features/school-life/YearWork';
import { StudentSchoolPanel } from '@/features/school-life/StudentSchoolPanel';
import { meanGrade, noticeTarget } from '@/lib/studentRecords';
import type { Tables } from '@/integrations/supabase/types';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { CalendarDays, TrendingUp, TrendingDown, Minus, FileText, User, BarChart3, Lock, Loader2, Bell, Sparkles, BellOff, BellRing, MessageCircle, GraduationCap, Search, Brain } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Header } from '@/components/Header';
import { StatusBadge } from '@/components/StatusBadge';
import { Tabs, TabsContent } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { SCHOOL_STUDENT_TABLE, supabase, SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from '@/integrations/supabase/client';
import { toast as showToast, useToast } from '@/hooks/use-toast';
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, ResponsiveContainer, BarChart, Bar, PieChart, Pie, Cell, Tooltip } from 'recharts';
import { SubjectGradesTable } from '@/components/SubjectGradesTable';
import { checkDateHoliday, fetchSchoolTermSettings, fetchSystemHolidays, calculateFullAcademicYearStats, SchoolTermsConfig, HolidayInfo } from '@/lib/termConfig';
import { hydrateAnnouncementRows, safeHttpUrl } from '@/lib/storage';
import { verifyPassword, hashPassword } from '@/lib/passwordUtils';
import { getStudentPushAvailability, subscribeStudentPush, unsubscribeStudentPush, type StudentPushAvailability } from '@/lib/studentPush';
import RubberSegment from '@/components/ui/RubberSegment';
import { MobileTabNav } from '@/components/MobileTabNav';
import { useTheme } from '@/components/ThemeProvider';
import { StudentAIAdvisorCard } from '@/components/StudentAIAdvisorCard';
import { AbsenceExcuseDialog } from '@/components/AbsenceExcuseDialog';
import { fetchSchoolAbsenceExcuses, type AbsenceExcuse } from '@/lib/absenceExcuses';
import { getPositionLabel } from '@/lib/schoolConfig';


interface StudentData {
  id: string;
  national_id: string;
  full_name: string;
  grade: string;
  class: string;
  school_id: string;
  created_at?: string;
}

interface AttendanceRecord {
  id: string;
  date: string;
  status: string;
  notes: string | null;
}

interface GradeRecord {
  id: string;
  subject: string;
  date: string;
  original_grade: number;
  current_grade: number;
  max_grade: number;
  adjustment: number;
  reason: string | null;
  notes: string | null;
}

interface NotificationRecord {
  metadata: Tables<'notifications'>['metadata'];
  id: string;
  title: string;
  message: string;
  type: string;
  is_read: boolean;
  created_at: string;
}

interface TeacherContact {
  userId: string;
  name: string;
  subjects: string[];
  position: string | null;
}

const COLORS = ['hsl(var(--success))', 'hsl(var(--destructive))', 'hsl(var(--warning))', 'hsl(var(--primary))'];

const formatDateSafe = (d: any): string => {
  if (!d) return '';
  const dt = new Date(d);
  return isNaN(dt.getTime()) ? '' : dt.toLocaleDateString('ar-SA');
};

export default function StudentDashboardNew() {
  const { resolvedTheme, theme } = useTheme();
  const isDark = resolvedTheme === 'dark' || theme === 'dark';
  const [searchParams, setSearchParams] = useSearchParams();
  const tabFromUrl = searchParams.get('tab');
  const [activeTab, setActiveTabState] = useState(tabFromUrl || 'overview');

  useEffect(() => {
    if (tabFromUrl && tabFromUrl !== activeTab) {
      setActiveTabState(tabFromUrl);
    }
  }, [tabFromUrl]);

  useEffect(() => {
    const handleCustomTab = (e: any) => {
      if (e.detail && typeof e.detail === 'string') {
        setActiveTabState(e.detail);
        if (e.detail === 'announcements') markNotificationsRead();
      }
    };
    window.addEventListener('khofi:set-tab', handleCustomTab);
    return () => window.removeEventListener('khofi:set-tab', handleCustomTab);
  }, []);

  const setActiveTab = (newTab: string) => {
    setActiveTabState(newTab);
    setSearchParams(prev => {
      const next = new URLSearchParams(prev);
      next.set('tab', newTab);
      return next;
    }, { replace: true });
  };
  const [attendanceMode, setAttendanceMode] = useState<'full_year' | 'current_term' | 'explicit_db'>('full_year');
  const [student, setStudent] = useState<StudentData | null>(null);
  const studentId = student?.id;
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [grades, setGrades] = useState<GradeRecord[]>([]);
  const [announcements, setAnnouncements] = useState<any[]>([]);
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [selectedSubject, setSelectedSubject] = useState<string>('all');
  const [termsConfig, setTermsConfig] = useState<SchoolTermsConfig | null>(null);
  const [systemHolidays, setSystemHolidays] = useState<HolidayInfo[]>([]);
  const [monthlyTestsUrl, setMonthlyTestsUrl] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isPasswordDialogOpen, setIsPasswordDialogOpen] = useState(false);
  const [hasPassword, setHasPassword] = useState(false);
  const [currentPasswordHash, setCurrentPasswordHash] = useState<string | null>(null);
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [isSettingPassword, setIsSettingPassword] = useState(false);
  const [notifPermission, setNotifPermission] = useState<StudentPushAvailability>(getStudentPushAvailability);
  const [pushEnabled, setPushEnabled] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const [pushError, setPushError] = useState('');
  const [showPushIntro, setShowPushIntro] = useState(false);
  const pushRequestInFlight = useRef(false);
  const [schoolTeachers, setSchoolTeachers] = useState<TeacherContact[]>([]);
  const [teacherSearch, setTeacherSearch] = useState('');
  const [isLoadingTeachers, setIsLoadingTeachers] = useState(false);
  const [selectedProgressSubject, setSelectedProgressSubject] = useState<string>('');
  const [attendanceFilter, setAttendanceFilter] = useState<'all' | 'absent' | 'late' | 'present' | 'excused'>('all');
  const [excuseModalOpen, setExcuseModalOpen] = useState(false);
  const [selectedAbsenceDate, setSelectedAbsenceDate] = useState<string>('');
  const [selectedAttendanceId, setSelectedAttendanceId] = useState<string | undefined>(undefined);
  const [studentExcuses, setStudentExcuses] = useState<AbsenceExcuse[]>([]);
  const navigate = useNavigate();
  const { toast } = useToast();

  // Refresh the status when the student returns from browser site settings.
  useEffect(() => {
    const refreshPermission = () => setNotifPermission(getStudentPushAvailability());
    window.addEventListener('focus', refreshPermission);
    return () => window.removeEventListener('focus', refreshPermission);
  }, []);

  const requestNotifPermission = async () => {
    const status = getStudentPushAvailability();
    if (status !== 'default') {
      setNotifPermission(status);
      if (status !== 'granted') return;
    }

    setPushBusy(true);
    pushRequestInFlight.current = true;
    setPushError('');
    try {
      // This must be the first awaited operation in the click handler.
      const permission = status === 'granted' ? status : await Notification.requestPermission();
      setNotifPermission(permission);
      if (permission !== 'granted') {
        setPushEnabled(false);
        return;
      }
      await subscribeStudentPush();
      setPushEnabled(true);
      setPushError('');
      toast({
        title: 'تم تفعيل إشعارات الجهاز بنجاح 🔔',
        description: 'ستصلك التنبيهات الفورية عند رصد أو تعديل الدرجات والملاحظات.',
      });
    } catch (error) {
      if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        setPushEnabled(true);
        setPushError('');
        toast({
          title: 'تم تفعيل إشعارات المتصفح بنجاح 🔔',
          description: 'تم السماح بإشعارات كشوفي على هذا الجهاز.',
        });
      } else {
        setPushEnabled(false);
        setPushError(error instanceof Error ? error.message : 'تعذّر تفعيل إشعارات الجهاز. حاول مرة أخرى.');
      }
    } finally {
      pushRequestInFlight.current = false;
      setPushBusy(false);
    }
  };

  useEffect(() => {
    if (!studentId) return;
    const currentPerm = typeof Notification !== 'undefined' ? Notification.permission : 'default';
    if (currentPerm === 'granted') {
      setPushEnabled(true);
      setNotifPermission('granted');
      if (!pushRequestInFlight.current) {
        void subscribeStudentPush()
          .then(() => { setPushEnabled(true); setPushError(''); })
          .catch(() => { setPushEnabled(true); });
      }
    }
  }, [studentId, notifPermission]);

  useEffect(() => {
    if (studentId && notifPermission === 'default' &&
        sessionStorage.getItem(`khofi_push_intro_dismissed_${studentId}`) !== 'true') {
      setShowPushIntro(true);
    }
  }, [studentId, notifPermission]);

  const closePushIntro = () => {
    if (studentId) sessionStorage.setItem(`khofi_push_intro_dismissed_${studentId}`, 'true');
    setShowPushIntro(false);
  };

  useEffect(() => {
    const checkAuth = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        navigate('/auth?type=student');
        return;
      }

      const { data: studentData, error } = await (supabase
        .from(SCHOOL_STUDENT_TABLE)
        .select('*') as any)
        .eq('user_id', session.user.id)
        .maybeSingle();

      if (error || !studentData) {
        await supabase.auth.signOut();
        navigate('/auth?type=student', { replace: true });
        return;
      }

      setStudent(studentData as any);

      // Check hasPassword from localStorage first
      const localHasPassword = localStorage.getItem(`student_has_password_${studentData.id}`) === 'true';
      if (localHasPassword) {
        setHasPassword(true);
      }

      // Check via RPC get_my_password_hash directly from Postgres
      Promise.resolve(
        supabase.rpc('get_my_password_hash' as any)
      )
        .then(({ data: hash, error: rpcErr }: any) => {
          if (!rpcErr && typeof hash === 'string' && hash.length > 0) {
            setHasPassword(true);
            setCurrentPasswordHash(hash);
            localStorage.setItem(`student_has_password_${studentData.id}`, 'true');
          } else if (!rpcErr && hash === null) {
            setHasPassword(false);
            setCurrentPasswordHash(null);
            localStorage.removeItem(`student_has_password_${studentData.id}`);
          }
        })
        .catch(() => { /* ignore */ });

      // Fallback: check via student-set-password edge function
      Promise.resolve(
        supabase.functions.invoke('student-set-password', {
          body: { action: 'check' },
        })
      ).then(({ data: passwordStatus, error: passwordStatusError }: any) => {
        if (!passwordStatusError && passwordStatus?.hasPassword !== undefined) {
          const exists = Boolean(passwordStatus.hasPassword);
          setHasPassword(exists);
          if (exists) {
            localStorage.setItem(`student_has_password_${studentData.id}`, 'true');
          } else {
            setCurrentPasswordHash(null);
            localStorage.removeItem(`student_has_password_${studentData.id}`);
          }
        }
      }).catch(() => { /* ignore */ });

      fetchData(studentData.id, studentData.school_id);
      fetchTeachers(studentData.school_id);
    };

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (!session) {
        navigate('/auth?type=student');
      }
    });

    checkAuth();

    return () => subscription.unsubscribe();
  }, [navigate, toast]);

  const fetchData = async (studentId: string, schoolId: string) => {
    try {
      const [attendanceRes, gradesRes, announcementsRes, notificationsRes, schoolRes, tCfg, sysHolidays] = await Promise.all([
        Promise.resolve(supabase.from('attendance_records').select('*').eq('student_id', studentId).order('date', { ascending: false })).catch(() => ({ data: [], error: null })),
        Promise.resolve(supabase.from('grade_records').select('*').eq('student_id', studentId).order('created_at', { ascending: false })).catch(() => ({ data: [], error: null })),
        Promise.resolve(supabase.from('announcements').select('*').eq('school_id', schoolId).in('target_audience', ['all', 'students']).order('created_at', { ascending: false }).limit(20)).catch(() => ({ data: [], error: null })),
        Promise.resolve(supabase.from('notifications' as any).select('*').eq('student_id', studentId).order('created_at', { ascending: false }).limit(50)).catch(() => ({ data: [], error: null })),
        Promise.resolve(supabase.from('schools').select('monthly_tests_url').eq('id', schoolId).maybeSingle()).catch(() => ({ data: null, error: null })),
        fetchSchoolTermSettings(schoolId).catch(() => null),
        fetchSystemHolidays().catch(() => []),
      ]);

      setAttendance(attendanceRes?.data || []);

      // Sort grades strictly descending (newest first down to oldest)
      const sortedGrades = ((gradesRes?.data || []) as any[]).sort((a: any, b: any) => {
        const tA = new Date(a.created_at || a.date).getTime();
        const tB = new Date(b.created_at || b.date).getTime();
        return tB - tA;
      });
      setGrades(sortedGrades);

      if (tCfg) setTermsConfig(tCfg);
      setSystemHolidays(sysHolidays || []);
      setMonthlyTestsUrl(safeHttpUrl((schoolRes?.data as any)?.monthly_tests_url));
      if (announcementsRes?.data) {
        setAnnouncements(await hydrateAnnouncementRows((announcementsRes.data as any[]) || []));
      }
      
      const newNotifs = (notificationsRes?.data as NotificationRecord[]) || [];
      setNotifications(newNotifs);

      // Load absence excuses for this student
      fetchSchoolAbsenceExcuses(schoolId).then((all) => {
        setStudentExcuses(all.filter(e => e.student_id === studentId));
      }).catch(() => {});
      
    } catch (error) {
      console.error('Error fetching data:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const markNotificationsRead = async () => {
    const unreadIds = notifications.filter(n => !n.is_read).map(n => n.id);
    if (unreadIds.length === 0) return;
    setNotifications(prev => prev.map(n => (n.is_read ? n : { ...n, is_read: true })));
    const { error } = await (supabase.from('notifications' as any).update({ is_read: true } as any).in('id', unreadIds) as any);
    if (error) {
      const failedIds = new Set(unreadIds);
      setNotifications(prev => prev.map(n => (failedIds.has(n.id) ? { ...n, is_read: false } : n)));
      toast({ title: 'تعذر تحديث الإشعارات', description: 'لم تُحفظ حالة القراءة.', variant: 'destructive' });
    }
  };


  const fetchTeachers = async (schoolId: string) => {
    setIsLoadingTeachers(true);
    try {
      const { data: teachers } = await supabase
        .from('teachers')
        .select('full_name, national_id, subjects, position')
        .eq('school_id', schoolId)
        .eq('is_approved', true);

      if (teachers) {
        const contactsList: TeacherContact[] = [];
        for (const t of teachers) {
          // Use security definer function to bypass profiles RLS
          const { data: uid } = await supabase.rpc('get_user_id_by_national_id', { _national_id: t.national_id });
          if (uid) {
            contactsList.push({
              userId: uid,
              name: t.full_name,
              subjects: t.subjects || [],
              position: t.position,
            });
          }
        }
        setSchoolTeachers(contactsList);
      }
    } catch (error) {
      console.error('Error fetching teachers:', error);
    } finally {
      setIsLoadingTeachers(false);
    }
  };

  const handleLogout = async () => {
    try { await unsubscribeStudentPush(); } catch (error) { console.warn('Could not remove push subscription:', error); }
    await supabase.auth.signOut();
    navigate('/');
  };

  const handleSetPassword = async () => {
    if (hasPassword && !oldPassword) {
      toast({ title: 'خطأ', description: 'يرجى إدخال كلمة المرور القديمة', variant: 'destructive' });
      return;
    }
    if (!newPassword || newPassword.length < 6) {
      toast({ title: 'خطأ', description: 'كلمة المرور الجديدة يجب أن تكون 6 أحرف أو أرقام على الأقل', variant: 'destructive' });
      return;
    }
    if (newPassword !== confirmNewPassword) {
      toast({ title: 'خطأ', description: 'كلمتا المرور الجديدتان غير متطابقتين', variant: 'destructive' });
      return;
    }

    setIsSettingPassword(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        toast({ title: 'خطأ', description: 'انتهت الجلسة، يرجى إعادة تسجيل الدخول', variant: 'destructive' });
        return;
      }

      // 1. Direct client-side verification if we have current hash or can retrieve it via RPC:
      let resolvedHash = currentPasswordHash;
      if (hasPassword && !resolvedHash) {
        try {
          const { data: rpcHash } = await supabase.rpc('get_my_password_hash' as any);
          if (rpcHash && typeof rpcHash === 'string') {
            resolvedHash = rpcHash;
            setCurrentPasswordHash(rpcHash);
          }
        } catch {
          /* proceed */
        }
      }

      if (hasPassword && resolvedHash) {
        const isOldCorrect = await verifyPassword(oldPassword.trim(), resolvedHash);
        if (!isOldCorrect) {
          toast({
            title: 'خطأ في كلمة المرور 🔒',
            description: 'كلمة المرور القديمة غير صحيحة',
            variant: 'destructive',
          });
          setIsSettingPassword(false);
          return;
        }
      }

      // 2. Call student-set-password edge function
      let resData: any = null;
      let fetchSuccess = false;
      try {
        const res = await fetch(
          `${SUPABASE_URL}/functions/v1/student-set-password`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              apikey: SUPABASE_PUBLISHABLE_KEY,
              Authorization: `Bearer ${session.access_token}`,
            },
            body: JSON.stringify({
              action: 'set',
              student_id: student?.id,
              hasPassword,
              oldPassword: hasPassword ? oldPassword : (oldPassword || undefined),
              password: newPassword,
            }),
          }
        );
        try { resData = await res.json(); } catch { resData = {}; }
        if (res.ok && !resData?.error) {
          fetchSuccess = true;
        }
      } catch {
        fetchSuccess = false;
      }

      // 3. Handle Edge function response and fallback
      if (!fetchSuccess) {
        if (resData?.error) {
          const errorMsg = resData.error;
          toast({ title: 'خطأ 🔒', description: errorMsg, variant: 'destructive' });
          return;
        }
        // Edge function network failure: try RPC fallback
        try {
          const newHash = await hashPassword(newPassword);
          const { data: rpcSetData, error: rpcSetErr } = await supabase.rpc('student_change_password' as any, {
            p_old_password: oldPassword,
            p_new_password: newPassword,
            p_new_hash: newHash,
          });
          if (!rpcSetErr && (rpcSetData as any)?.success) {
            fetchSuccess = true;
            setCurrentPasswordHash(newHash);
          } else if ((rpcSetData as any)?.error) {
            toast({ title: 'خطأ 🔒', description: (rpcSetData as any).error, variant: 'destructive' });
            return;
          }
        } catch {
          /* ignore */
        }
      }

      if (!fetchSuccess) {
        toast({ title: 'تعذر حفظ كلمة المرور', description: resData?.error || 'حدث خطأ أثناء حفظ كلمة المرور', variant: 'destructive' });
        return;
      }

      toast({ 
        title: 'تم بنجاح! 🔒', 
        description: hasPassword ? 'تم تغيير كلمة المرور بنجاح.' : 'تم تعيين كلمة المرور بنجاح. ستحتاجها في المرة القادمة لتسجيل الدخول.' 
      });
      setHasPassword(true);
      if (student?.id) {
        localStorage.setItem(`student_has_password_${student.id}`, 'true');
      }
      setIsPasswordDialogOpen(false);
      setOldPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
    } catch (error: any) {
      toast({ title: 'خطأ', description: error?.message || 'حدث خطأ أثناء الاتصال بالخادم', variant: 'destructive' });
    } finally {
      setIsSettingPassword(false);
    }
  };

  const filteredGrades = selectedSubject === 'all'
    ? grades 
    : grades.filter(g => g.subject === selectedSubject);

  const studentSubjects = [...new Set(grades.map(g => g.subject))];

  // إحصائيات الحضور بالسنة الدراسية حسب النطاق المختار
  const fullYearStats = calculateFullAcademicYearStats(attendance, termsConfig, systemHolidays, student?.created_at, attendanceMode);
  const stats = fullYearStats;
  const attendanceChartData = fullYearStats.attendanceChartData;

  // فلترة سجلات الحضور لتشمل السنة الدراسية الحالية فقط وتستبعد السنوات القديمة
  const yearStartDate = stats.startAcademicYearDate;
  const yearEndDate = stats.endAcademicYearDate;
  const filteredAttendance = attendance.filter(a => {
    if (!a.date) return false;
    const dISO = a.date.split('T')[0];
    if (yearStartDate && dISO < yearStartDate) return false;
    if (yearEndDate && dISO > yearEndDate) return false;
    return true;
  });

  // دمج التنبيهات والإعلانات وإشعارات الدرجات في قائمة موحدة مرتبة زمنياً
  const unifiedFeed = useMemo(() => {
    const items: Array<{
      id: string;
      kind: 'notification' | 'announcement';
      title: string;
      content: string;
      date: string;
      target?: ReturnType<typeof noticeTarget>;
      badgeText: string;
      badgeVariant: 'default' | 'secondary' | 'outline' | 'destructive';
      badgeClass?: string;
      author?: string;
      attachments?: any[];
      is_read?: boolean;
    }> = [];

    notifications.forEach(n => {
      const target = noticeTarget(n);
      const isTicket = n.type === 'ticket' || (n.title && n.title.includes('سلوكي'));
      items.push({
        id: `notif-${n.id}`,
        kind: 'notification',
        title: n.title,
        content: n.message,
        date: n.created_at,
        target,
        badgeText: isTicket ? 'ملاحظة سلوكية' : target.label,
        badgeVariant: isTicket ? 'destructive' : 'outline',
        badgeClass: isTicket ? 'border-destructive/40 text-destructive bg-destructive/10' : 'border-primary/40 text-primary bg-primary/10',
        is_read: n.is_read,
      });
    });

    announcements.forEach(a => {
      items.push({
        id: `ann-${a.id}`,
        kind: 'announcement',
        title: a.title,
        content: a.content,
        date: a.created_at,
        badgeText: 'إعلان مدرسي 📢',
        badgeVariant: 'secondary',
        badgeClass: 'bg-muted text-muted-foreground border-border/50',
        author: a.author_name || 'إدارة المدرسة',
        attachments: a.attachments || [],
        is_read: true,
      });
    });

    return items.sort((a, b) => {
      const tA = a.date ? new Date(a.date).getTime() : 0;
      const tB = b.date ? new Date(b.date).getTime() : 0;
      return tB - tA;
    });
  }, [notifications, announcements]);

  // بيانات تطور الدرجات لكل مادة
  const getGradeProgressData = (subject: string) => {
    return grades
      .filter(g => g.subject === subject)
      .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
      .map(g => ({
        date: new Date(g.date).toLocaleDateString('ar-SA', { month: 'short', day: 'numeric' }),
        grade: g.current_grade,
        maxGrade: g.max_grade,
      }));
  };

  // متوسط الدرجات لكل مادة
  const subjectAverages = studentSubjects.map(subject => {
    const subjectGrades = grades.filter(g => g.subject === subject);
    const avg = meanGrade(subjectGrades);
    return {
      subject,
      average: avg === null ? null : Math.round(avg),
    };
  });

  if (isLoading || !student) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="animate-spin h-8 w-8 border-4 border-primary border-t-transparent rounded-full" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <Header 
        user={{ name: student.full_name, role: 'student' }} 
        onLogout={handleLogout}
      />
      <Dialog open={showPushIntro} onOpenChange={(open) => { if (!open) closePushIntro(); }}>
        <DialogContent dir="rtl" className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><BellRing className="h-5 w-5 text-primary" />فعّل إشعارات جهازك</DialogTitle>
            <DialogDescription>
              اضغط الزر ليعرض المتصفح طلب الإذن الرسمي. بعد التفعيل، يمكن أن تصلك تنبيهات عند تحديث درجتك أو ملاحظاتك حتى لو أغلقت الموقع.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col-reverse sm:flex-row gap-2 pt-2">
            <Button variant="outline" onClick={closePushIntro}>لاحقًا</Button>
            <Button onClick={() => { void requestNotifPermission(); closePushIntro(); }}>
              <Bell className="h-4 w-4 ml-2" />تفعيل إشعارات الجهاز
            </Button>
          </div>
        </DialogContent>
      </Dialog>
      
      <div className="container px-3 sm:px-6 py-4 sm:py-8 pb-28 sm:pb-12">
        {(notifPermission === 'default' || (notifPermission === 'granted' && !pushEnabled)) && (
          <div className="mb-6 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center gap-3 shadow-sm" role="status">
            <BellRing className="h-7 w-7 text-amber-600 shrink-0" />
            <div className="flex-1">
              <p className="font-bold text-foreground">فعّل إشعارات جهازك</p>
              <p className="text-sm text-muted-foreground mt-1">
                {notifPermission === 'default'
                  ? 'اضغط الزر للموافقة على طلب المتصفح الرسمي، ثم تصلك تنبيهات الدرجات والملاحظات عند إغلاق الموقع.'
                  : 'سمحت للمتصفح بالإشعارات؛ أكمل اشتراك هذا الجهاز لتصلك التنبيهات.'}
              </p>
              {pushError && <p role="alert" className="text-sm text-destructive mt-1">{pushError}</p>}
            </div>
            <Button onClick={() => { void requestNotifPermission(); closePushIntro(); }} disabled={pushBusy} className="shrink-0 gap-2">
              {pushBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Bell className="h-4 w-4" />}
              {pushBusy ? 'جارٍ التفعيل' : 'تفعيل إشعارات الجهاز'}
            </Button>
          </div>
        )}
        {notifPermission === 'granted' && pushEnabled && (
          <div className="mb-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 flex items-center justify-between gap-3 shadow-xs animate-fade-in">
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
              <p className="text-xs sm:text-sm font-bold text-emerald-700 dark:text-emerald-300">
                إشعارات الجهاز مفعلة بنجاح 🔔
              </p>
            </div>
            <span className="text-[11px] text-emerald-600/80 dark:text-emerald-400/80 font-medium hidden sm:inline">
              ستصلك التنبيهات الفورية عند رصد أي درجات أو ملاحظات
            </span>
          </div>
        )}
        {notifPermission === 'denied' && (
          <div className="mb-6 rounded-2xl border border-destructive/30 bg-destructive/8 px-4 py-3 sm:px-5 sm:py-4 flex items-center gap-3 sm:gap-4">
            <BellOff className="h-6 w-6 sm:h-8 sm:w-8 text-destructive shrink-0" />
            <div className="flex-1">
              <p className="font-bold text-destructive text-sm sm:text-base">إشعارات المتصفح محظورة</p>
              <p className="text-xs sm:text-sm text-destructive/80 mt-0.5">افتح إعدادات الموقع من رمز القفل بجانب العنوان، وغيّر إذن الإشعارات إلى «سماح»، ثم ارجع لهذه الصفحة.</p>
            </div>
          </div>
        )}
        {(notifPermission === 'unsupported' || notifPermission === 'insecure' || notifPermission === 'embedded') && (
          <div className="mb-6 rounded-2xl border border-border bg-muted/50 px-4 py-3 sm:px-5 sm:py-4 flex items-center gap-3 sm:gap-4">
            <BellOff className="h-6 w-6 sm:h-8 sm:w-8 text-muted-foreground shrink-0" />
            <div className="flex-1">
              <p className="font-bold text-foreground text-sm sm:text-base">تعذّر تفعيل إشعارات المتصفح</p>
              <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
                {notifPermission === 'unsupported'
                  ? 'هذا المتصفح لا يدعم إشعارات Push. على iPhone أضف الموقع إلى الشاشة الرئيسية وافتحه منها، أو تابع التنبيهات داخل حسابك.'
                  : notifPermission === 'embedded'
                    ? 'افتح موقع كشوفي مباشرة في تبويب المتصفح لتتمكن من قبول طلب الإشعارات الرسمي.'
                    : 'افتح الموقع عبر اتصال آمن HTTPS لتتمكن من طلب إذن الإشعارات.'}
              </p>
            </div>
          </div>
        )}
        {/* بروفايل الطالب */}
        <Card className="mb-6 sm:mb-8 animate-fade-in gradient-hero border-0 relative overflow-hidden shadow-xl rounded-2xl sm:rounded-3xl">
          <div className="absolute bottom-0 left-0 right-0 h-[1px] bg-gradient-to-r from-transparent via-white/40 to-transparent"></div>
          <CardContent className="p-4 sm:p-6 md:p-8">
            <div className="flex flex-col md:flex-row md:items-center gap-5 sm:gap-8">
              <div className="flex items-center gap-3.5 sm:gap-5">
                <div className="flex h-14 w-14 sm:h-20 sm:w-20 items-center justify-center rounded-2xl bg-white/10 border border-white/20 backdrop-blur-sm shrink-0">
                  <User className="h-7 w-7 sm:h-10 sm:w-10 text-white" />
                </div>
                <div className="min-w-0">
                  <h1 className="text-xl sm:text-3xl font-bold text-white truncate">{student.full_name}</h1>
                  <p className="text-white/70 font-medium text-xs sm:text-base mt-0.5 sm:mt-1">
                    {student.grade} - الفصل {student.class}
                  </p>
                  <Dialog 
                    open={isPasswordDialogOpen} 
                    onOpenChange={(open) => {
                      setIsPasswordDialogOpen(open);
                      if (!open) {
                        setOldPassword('');
                        setNewPassword('');
                        setConfirmNewPassword('');
                      }
                    }}
                  >
                    <DialogTrigger asChild>
                      <Button variant="glass" size="sm" className="mt-2 sm:mt-3 gap-1.5 text-xs text-white border-white/30 bg-white/10 hover:bg-white/20 h-8 rounded-xl">
                        <Lock className="h-3.5 w-3.5" />
                        {hasPassword ? 'تغيير كلمة المرور' : 'تعيين كلمة مرور'}
                      </Button>
                    </DialogTrigger>
                    <DialogContent>
                      <DialogHeader>
                        <DialogTitle>{hasPassword ? 'تغيير كلمة المرور' : 'تعيين كلمة مرور'}</DialogTitle>
                        <DialogDescription>
                          {hasPassword 
                            ? 'أدخل كلمة المرور القديمة والجديدة لتحديث كلمة المرور لحسابك' 
                            : 'أضف كلمة مرور لحسابك لحماية بياناتك'}
                        </DialogDescription>
                      </DialogHeader>
                      <div className="space-y-4 py-4">
                        {hasPassword && (
                          <div className="space-y-2">
                            <Label>كلمة المرور القديمة</Label>
                            <Input 
                              type="password" 
                              placeholder="أدخل كلمة المرور القديمة" 
                              value={oldPassword} 
                              onChange={(e) => setOldPassword(e.target.value)} 
                              dir="ltr" 
                            />
                          </div>
                        )}
                        <div className="space-y-2">
                          <Label>{hasPassword ? 'كلمة المرور الجديدة' : 'كلمة المرور'}</Label>
                          <Input 
                            type="password" 
                            placeholder="أدخل كلمة المرور (6 أحرف أو أرقام على الأقل)" 
                            value={newPassword} 
                            onChange={(e) => setNewPassword(e.target.value)} 
                            dir="ltr" 
                          />
                        </div>
                        <div className="space-y-2">
                          <Label>{hasPassword ? 'تأكيد كلمة المرور الجديدة' : 'تأكيد كلمة المرور'}</Label>
                          <Input 
                            type="password" 
                            placeholder={hasPassword ? "أعد إدخال كلمة المرور الجديدة" : "أعد إدخال كلمة المرور"} 
                            value={confirmNewPassword} 
                            onChange={(e) => setConfirmNewPassword(e.target.value)} 
                            dir="ltr" 
                          />
                        </div>
                        <Button onClick={handleSetPassword} className="w-full" disabled={isSettingPassword}>
                          {isSettingPassword ? <Loader2 className="h-4 w-4 animate-spin ml-2" /> : null}
                          {hasPassword ? 'تحديث كلمة المرور' : 'حفظ كلمة المرور'}
                        </Button>
                      </div>
                    </DialogContent>
                  </Dialog>
                </div>
              </div>
              
              {/* ملخص سريع */}
              <div className="flex-1 grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-4 md:mr-auto">
                <div className="text-center p-3 sm:p-4 rounded-xl sm:rounded-2xl border border-success/30 bg-success/10 backdrop-blur-sm">
                  <p className="text-2xl sm:text-3xl font-black text-success">{stats.presentDays}</p>
                  <p className="text-xs sm:text-sm font-medium text-white/80 mt-0.5 sm:mt-1">أيام حضور</p>
                </div>
                <div className="text-center p-3 sm:p-4 rounded-xl sm:rounded-2xl border border-destructive/30 bg-destructive/10 backdrop-blur-sm">
                  <p className="text-2xl sm:text-3xl font-black text-destructive">{stats.absentDays}</p>
                  <p className="text-xs sm:text-sm font-medium text-white/80 mt-0.5 sm:mt-1">أيام غياب</p>
                </div>
                <div className="text-center p-3 sm:p-4 rounded-xl sm:rounded-2xl border border-warning/30 bg-warning/10 backdrop-blur-sm">
                  <p className="text-2xl sm:text-3xl font-black text-warning">{stats.lateDays}</p>
                  <p className="text-xs sm:text-sm font-medium text-white/80 mt-0.5 sm:mt-1">أيام تأخر</p>
                </div>
                <div className="text-center p-3 sm:p-4 rounded-xl sm:rounded-2xl border border-primary/30 bg-primary/10 backdrop-blur-sm">
                  <p className="text-2xl sm:text-3xl font-black text-primary">
                    {stats.attendanceRate}%
                  </p>
                  <p className="text-xs sm:text-sm font-medium text-white/80 mt-0.5 sm:mt-1">نسبة الحضور</p>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* التبويبات */}
        <Tabs
          value={activeTab}
          onValueChange={(v) => {
            setActiveTab(v);
            if (v === 'announcements') markNotificationsRead();
          }}
          className="animate-fade-in"
          style={{ animationDelay: '0.1s' }}
        >
          <div className="flex flex-col gap-3 mb-6">
            {/* Mobile Tab Nav */}
            <div className="sm:hidden flex items-center justify-between gap-2 bg-card p-2 rounded-2xl border border-border/60 shadow-xs">
              <MobileTabNav
                items={[
                  { value: 'overview', label: 'نظرة عامة', icon: <BarChart3 className="h-3.5 w-3.5" /> },
                  { value: 'advisor', label: 'المستشار الذكي (AI)', icon: <Brain className="h-3.5 w-3.5 text-primary" /> },
                  { value: 'attendance', label: 'سجل الحضور', icon: <CalendarDays className="h-3.5 w-3.5" /> },
                  { value: 'grades', label: 'درجات الكشف', icon: <FileText className="h-3.5 w-3.5" /> },
                  {
                    value: 'announcements',
                    label: 'التنبيهات',
                    icon: <Bell className="h-3.5 w-3.5" />,
                    badge: notifications.filter(n => !n.is_read).length > 0 ? notifications.filter(n => !n.is_read).length : undefined,
                  },
                  { value: 'teachers', label: 'المعلمين', icon: <GraduationCap className="h-3.5 w-3.5" /> },
                ]}
                value={activeTab}
                onChange={(val) => {
                  setActiveTab(val);
                  if (val === 'announcements') markNotificationsRead();
                }}
                activeColorClass="bg-blue-600 text-white shadow-xs"
              />
            </div>

            {/* Mobile Quick Actions Row */}
            <div className="sm:hidden flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
              <Button
                variant={activeTab === 'advisor' ? 'default' : 'outline'}
                size="sm"
                onClick={() => setActiveTab('advisor')}
                className="gap-1.5 rounded-xl font-bold text-xs h-9 shrink-0 active:scale-95 transition-transform bg-primary/10 hover:bg-primary/20 text-primary border-primary/30"
              >
                <Brain className="h-3.5 w-3.5 animate-pulse text-primary" />
                المستشار الذكي (AI)
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => navigate('/activities')}
                className="gap-1.5 rounded-xl font-semibold border-border/60 hover:bg-muted/80 text-xs h-9 shrink-0 active:scale-95 transition-transform"
              >
                <Sparkles className="h-3.5 w-3.5 text-amber-500" />
                الأنشطة
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => navigate('/chat')}
                className="gap-1.5 rounded-xl font-semibold border-border/60 hover:bg-muted/80 text-xs h-9 shrink-0 active:scale-95 transition-transform"
              >
                <MessageCircle className="h-3.5 w-3.5 text-primary" />
                المحادثات
              </Button>
            </div>

            {/* Desktop Tab Nav */}
            <div className="hidden sm:flex sm:items-center sm:justify-between gap-3">
              <div className="w-full sm:w-auto overflow-x-auto pb-1 no-scrollbar">
                <RubberSegment
                  className="border border-border/50 shadow-sm"
                  items={[
                    { value: 'overview', label: 'نظرة عامة', icon: <BarChart3 className="h-4 w-4" /> },
                    {
                      value: 'advisor',
                      label: (
                        <span className="flex items-center gap-1.5 font-bold">
                          <Sparkles className="h-3.5 w-3.5 text-amber-400 animate-pulse" />
                          <span>مرآة ولي الأمر (AI)</span>
                        </span>
                      ),
                      icon: <Brain className="h-4 w-4 text-primary" />
                    },
                    { value: 'attendance', label: 'سجل الحضور', icon: <CalendarDays className="h-4 w-4" /> },
                    { value: 'grades', label: 'درجات الكشف', icon: <FileText className="h-4 w-4" /> },
                    {
                      value: 'announcements',
                      label: (
                        <span className="flex items-center gap-1.5">
                          <span>التنبيهات</span>
                          {notifications.filter(n => !n.is_read).length > 0 && (
                            <Badge variant="destructive" className="h-4 px-1 text-[10px] font-bold">
                              {notifications.filter(n => !n.is_read).length}
                            </Badge>
                          )}
                        </span>
                      ),
                      icon: <Bell className="h-4 w-4" />
                    },
                    { value: 'teachers', label: 'المعلمين', icon: <GraduationCap className="h-4 w-4" /> },
                  ]}
                  value={activeTab}
                  onChange={(val) => {
                    setActiveTab(val);
                    if (val === 'announcements') markNotificationsRead();
                  }}
                  size="md"
                  radius={12}
                  inset={3}
                  equalSlots={false}
                  stretch={100}
                  squash={3}
                  speed={1}
                  glide={75}
                  trackColor={isDark ? 'rgba(255, 255, 255, 0.05)' : 'rgba(0, 0, 0, 0.04)'}
                  thumbColor={isDark ? '#3b82f6' : '#1d4ed8'}
                  textColor={isDark ? '#94a3b8' : '#64748b'}
                  activeTextColor="#ffffff"
                  draggable
                />
              </div>

              <div className="flex items-center gap-2 self-end sm:self-auto shrink-0">
                <Button
                  variant="default"
                  size="sm"
                  onClick={() => setActiveTab('advisor')}
                  className="gap-2 rounded-xl font-bold bg-gradient-to-r from-primary via-indigo-600 to-indigo-700 hover:from-primary/90 hover:to-indigo-700/90 text-white shadow-md shadow-primary/25 text-xs sm:text-sm h-9 px-3.5"
                >
                  <Brain className="h-4 w-4 animate-pulse text-amber-300" />
                  <span>مرآة ولي الأمر (AI)</span>
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => navigate('/activities')}
                  className="gap-1.5 rounded-xl font-semibold border-border/60 hover:bg-muted/80 text-xs sm:text-sm h-9"
                >
                  <Sparkles className="h-4 w-4 text-amber-500" />
                  الأنشطة
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => navigate('/chat')}
                  className="gap-1.5 rounded-xl font-semibold border-border/60 hover:bg-muted/80 text-xs sm:text-sm h-9"
                >
                  <MessageCircle className="h-4 w-4 text-primary" />
                  المحادثات
                </Button>
              </div>
            </div>
        </div>

          {/* نظرة عامة */}
          <TabsContent value="overview" className="space-y-6">
            <StudentSchoolPanel />
            {/* Quick AI Advisor Desktop Callout */}
            <div className="rounded-2xl border border-primary/30 bg-gradient-to-r from-primary/10 via-indigo-500/10 to-primary/5 p-4 sm:p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-sm">
              <div className="flex items-center gap-3.5">
                <div className="h-12 w-12 rounded-2xl bg-primary/20 border border-primary/30 flex items-center justify-center shrink-0">
                  <Brain className="h-6 w-6 text-primary animate-pulse" />
                </div>
                <div>
                  <h3 className="font-bold text-base sm:text-lg text-foreground flex items-center gap-2">
                    <span>مرآة ولي الأمر · المستشار التربوي الذكي</span>
                    <Badge variant="outline" className="text-xs bg-primary/15 border-primary/30 text-primary font-bold">AI الذكاء الاصطناعي</Badge>
                  </h3>
                  <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
                    التحليل الأكاديمي الشامل وسجل انضباط الطالب وتوصيات الذكاء الاصطناعي المحدثة أسبوعياً.
                  </p>
                </div>
              </div>
              <Button
                size="sm"
                onClick={() => setActiveTab('advisor')}
                className="gap-2 rounded-xl font-bold bg-primary hover:bg-primary/90 text-primary-foreground text-xs sm:text-sm h-10 px-4 shrink-0 w-full sm:w-auto shadow-sm"
              >
                <Sparkles className="h-4 w-4 text-amber-300" />
                <span>عرض تحليل الذكاء الاصطناعي (AI)</span>
              </Button>
            </div>

            <div className="grid gap-6 md:grid-cols-2">
              {/* رسم بياني للحضور */}
              <Card variant="elevated">
                <CardHeader>
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <div>
                      <CardTitle className="flex items-center gap-2">
                        <TrendingUp className="h-5 w-5 text-primary" />
                        توزيع الحضور
                      </CardTitle>
                      <CardDescription>نسبة الحضور والتأخير والغياب</CardDescription>
                    </div>
                    <Select value={attendanceMode} onValueChange={(v: any) => setAttendanceMode(v)}>
                      <SelectTrigger className="h-8 text-xs w-[175px]">
                        <SelectValue placeholder="نطاق الحساب" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="full_year">🎓 السنة الدراسية كاملة (~180 يوم)</SelectItem>
                        <SelectItem value="current_term">📅 الترم الحالي فقط</SelectItem>
                        <SelectItem value="explicit_db">📋 السجلات المسجلة فعلياً</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  {attendanceChartData.length > 0 ? (
                    <>
                      <div className="h-56">
                        <ResponsiveContainer width="100%" height="100%">
                          <PieChart>
                            <Pie
                              data={attendanceChartData}
                              cx="50%"
                              cy="50%"
                              innerRadius={55}
                              outerRadius={75}
                              paddingAngle={5}
                              dataKey="value"
                              label={({ name, value }) => `${name}: ${value}`}
                            >
                              {attendanceChartData.map((entry, index) => (
                                <Cell key={`cell-${index}`} fill={entry.fill} />
                              ))}
                            </Pie>
                          </PieChart>
                        </ResponsiveContainer>
                      </div>

                      {/* نسبة الحضور ونسبة التأخير ونسبة الغياب */}
                      <div className="grid grid-cols-3 gap-2 text-center pt-2 border-t border-border/50">
                        <div className="rounded-xl border border-success/30 bg-success/10 p-2">
                          <p className="text-[11px] font-semibold text-muted-foreground">نسبة الحضور 🟢</p>
                          <p className="text-lg font-black text-success mt-0.5">{stats.attendanceRate}%</p>
                        </div>
                        <div className="rounded-xl border border-warning/30 bg-warning/10 p-2">
                          <p className="text-[11px] font-semibold text-muted-foreground">نسبة التأخير ⏰</p>
                          <p className="text-lg font-black text-warning mt-0.5">{stats.lateRate}%</p>
                        </div>
                        <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-2">
                          <p className="text-[11px] font-semibold text-muted-foreground">نسبة الغياب 🔴</p>
                          <p className="text-lg font-black text-destructive mt-0.5">{stats.absenceRate}%</p>
                        </div>
                      </div>

                      <p className="text-xs text-muted-foreground text-center pt-1 border-t border-border/20">
                        🌴 أيام الانضباط بالسنة الدراسية: <strong className="text-foreground">{stats.presentDays} يوم حضور ومستحق</strong> (🟢 {stats.presentDays} حضور • 🔴 {stats.absentDays} غياب • ⏰ {stats.lateDays} تأخير) من أصل {stats.totalAcademicDays} يوم دراسي رسمياً.
                      </p>
                    </>
                  ) : (
                    <p className="text-center text-muted-foreground py-8">لا توجد بيانات حضور مسجلة بعد</p>
                  )}
                </CardContent>
              </Card>

              {/* متوسط الدرجات */}
              <Card variant="elevated">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <BarChart3 className="h-5 w-5 text-primary" />
                    متوسط الدرجات
                  </CardTitle>
                  <CardDescription>متوسط درجاتك في كل مادة</CardDescription>
                </CardHeader>
                <CardContent>
                  {subjectAverages.length > 0 ? (
                    <div className="h-64">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={subjectAverages} layout="vertical">
                          <CartesianGrid strokeDasharray="3 3" />
                          <XAxis type="number" domain={[0, 100]} />
                          <YAxis dataKey="subject" type="category" width={80} />
                          <Bar 
                            dataKey="average" 
                            fill="hsl(var(--primary))" 
                            radius={[0, 4, 4, 0]}
                            label={{ position: 'right', fill: 'hsl(var(--foreground))' }}
                          />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  ) : (
                    <p className="text-center text-muted-foreground py-8">لا توجد بيانات</p>
                  )}
                </CardContent>
              </Card>

              {/* تطور درجات المواد */}
              <Card variant="elevated">
                <CardHeader className="p-4 sm:p-6">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                    <div>
                      <CardTitle className="text-lg flex items-center gap-2">
                        <TrendingUp className="h-5 w-5 text-primary" />
                        تطور درجات المواد
                      </CardTitle>
                      <CardDescription className="text-xs sm:text-sm mt-0.5">متابعة التغير في درجات المادة مع كل تقييم</CardDescription>
                    </div>
                    {studentSubjects.length > 0 && (
                      <Select 
                        value={selectedProgressSubject || studentSubjects[0]} 
                        onValueChange={setSelectedProgressSubject}
                      >
                        <SelectTrigger className="w-full sm:w-48 h-9 text-xs font-semibold rounded-xl bg-background">
                          <SelectValue placeholder="اختر المادة" />
                        </SelectTrigger>
                        <SelectContent>
                          {studentSubjects.map(sub => (
                            <SelectItem key={sub} value={sub}>{sub}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                  </div>
                </CardHeader>
                <CardContent className="p-4 sm:p-6 pt-0">
                  {(() => {
                    const currentSub = selectedProgressSubject || studentSubjects[0];
                    const chartData = currentSub ? getGradeProgressData(currentSub) : [];
                    if (!currentSub || chartData.length === 0) {
                      return (
                        <p className="text-center text-muted-foreground py-8 text-sm">
                          {currentSub ? `لا توجد تعديلات درجات مسجلة لمادة ${currentSub} بعد` : 'لا توجد مواد مسجلة'}
                        </p>
                      );
                    }
                    return (
                      <div className="h-52">
                        <ResponsiveContainer width="100%" height="100%">
                          <LineChart data={chartData}>
                            <CartesianGrid strokeDasharray="3 3" />
                            <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                            <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                            <Tooltip contentStyle={{ backgroundColor: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: '8px' }} />
                            <Line 
                              type="monotone" 
                              dataKey="grade" 
                              name="الدرجة"
                              stroke="hsl(var(--primary))" 
                              strokeWidth={2.5}
                              dot={{ fill: 'hsl(var(--primary))', r: 4 }}
                            />
                          </LineChart>
                        </ResponsiveContainer>
                      </div>
                    );
                  })()}
                </CardContent>
              </Card>
            </div>

            {/* مرآة ولي الأمر والمستشار الأكاديمي الذكي بالذكاء الاصطناعي - يظهر في آخر النظرة العامة */}
            {student && (
              <div className="mt-6">
                <StudentAIAdvisorCard
                  student={{
                    id: student.id,
                    full_name: student.full_name,
                    grade: student.grade,
                    class: student.class,
                  }}
                  grades={grades}
                  attendanceStats={{
                    attendanceRate: stats.attendanceRate,
                    absentDays: stats.absentDays,
                    lateDays: stats.lateDays,
                    totalDays: stats.totalAcademicDays,
                  }}
                />
              </div>
            )}
          </TabsContent>

          {/* تبويب مخصص لمرآة ولي الأمر والمستشار التربوي الذكي بالذكاء الاصطناعي */}
          <TabsContent value="advisor" className="space-y-6">
            {student && (
              <StudentAIAdvisorCard
                student={{
                  id: student.id,
                  full_name: student.full_name,
                  grade: student.grade,
                  class: student.class,
                }}
                grades={grades}
                attendanceStats={{
                  attendanceRate: stats.attendanceRate,
                  absentDays: stats.absentDays,
                  lateDays: stats.lateDays,
                  totalDays: stats.totalAcademicDays,
                }}
              />
            )}
          </TabsContent>

          {/* سجل الحضور */}
          <TabsContent value="attendance">
            <Card className="rounded-2xl border border-border/60 shadow-sm overflow-hidden">
              <CardHeader className="p-4 sm:p-6">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div>
                    <CardTitle className="text-lg sm:text-xl font-bold">سجل الحضور والغياب للسنة الدراسية الحالية</CardTitle>
                    <CardDescription className="text-xs sm:text-sm mt-0.5">تفاصيل حضورك اليومي في السنة الحالية</CardDescription>
                  </div>
                  <Select value={attendanceFilter} onValueChange={(v: any) => setAttendanceFilter(v)}>
                    <SelectTrigger className="w-full sm:w-48 h-9 text-xs font-semibold rounded-xl bg-background">
                      <SelectValue placeholder="تصفية السجل" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">جميع الأيام ({filteredAttendance.length})</SelectItem>
                      <SelectItem value="absent">أيام الغياب فقط 🔴 ({filteredAttendance.filter(r => r.status === 'absent').length})</SelectItem>
                      <SelectItem value="excused">الغياب بعذر ({filteredAttendance.filter(r => r.status === 'excused').length})</SelectItem>
                      <SelectItem value="late">أيام التأخر فقط ⏰ ({filteredAttendance.filter(r => r.status === 'late').length})</SelectItem>
                      <SelectItem value="present">أيام الحضور فقط 🟢 ({filteredAttendance.filter(r => r.status === 'present').length})</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </CardHeader>
              <CardContent className="p-4 sm:p-6 pt-0">
                {filteredAttendance.length === 0 ? (
                  <p className="text-center text-muted-foreground py-8">لا توجد سجلات حضور للسنة الدراسية الحالية</p>
                ) : (
                  <div className="space-y-2">
                    {filteredAttendance
                      .filter(r => attendanceFilter === 'all' || r.status === attendanceFilter)
                      .map((record) => {
                        const dateStr = record.date?.split('T')[0];
                        const excuse = studentExcuses.find(e => e.absence_date === dateStr);
                        const isAbsent = record.status === 'absent';
                        const isExcused = record.status === 'excused';

                        return (
                          <div 
                            key={record.id} 
                            className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl border border-border/50 px-3.5 py-2.5 sm:px-4 sm:py-3 hover:bg-muted/40 transition-colors"
                          >
                            <div className="flex items-center gap-2.5 sm:gap-3 flex-wrap">
                              <div className="font-mono-numbers text-xs sm:text-sm font-medium" dir="ltr">
                                {dateStr}
                              </div>
                              <StatusBadge status={record.status as any} />

                              {/* Excuse status badges */}
                              {excuse?.status === 'pending' && (
                                <Badge variant="outline" className="bg-amber-500/10 text-amber-600 border-amber-500/30 text-[11px] font-bold">
                                  عذر قيد المراجعة ⏳
                                </Badge>
                              )}
                              {isExcused && (
                                <Badge variant="outline" className="bg-emerald-500/10 text-emerald-600 border-emerald-500/30 text-[11px] font-bold">
                                  تم تبرير الغياب ✅
                                </Badge>
                              )}
                              {excuse?.status === 'rejected' && isAbsent && (
                                <div className="grid gap-1 text-sm">
                                  <Badge variant="outline" className="w-fit border-destructive/30 bg-destructive/10 text-destructive">عذر مرفوض</Badge>
                                  {excuse.review_notes && <p className="[overflow-wrap:anywhere]">سبب الرفض — {excuse.review_notes}</p>}
                                </div>
                              )}
                            </div>

                            <div className="flex items-center gap-2 justify-between sm:justify-end">
                              {record.notes && (
                                <p className="text-xs sm:text-sm text-muted-foreground truncate max-w-[140px] sm:max-w-xs">{record.notes}</p>
                              )}

                              {/* Absence excuse trigger button */}
                              {isAbsent && student && (
                                excuse?.status === 'pending' ? (
                                  <span className="text-[11px] text-amber-600 font-medium">بانتظار اعتماد الإدارة</span>
                                ) : (
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => {
                                      setSelectedAbsenceDate(dateStr);
                                      setSelectedAttendanceId(record.id);
                                      setExcuseModalOpen(true);
                                    }}
                                    className="h-7 text-xs px-2.5 rounded-lg border-primary/40 text-primary hover:bg-primary/10 gap-1 font-semibold"
                                  >
                                    <FileText className="h-3.5 w-3.5" />
                                    <span>{excuse?.status === 'rejected' ? 'إعادة رفع عذر' : 'تقديم عذر إلكتروني'}</span>
                                  </Button>
                                )
                              )}
                            </div>
                          </div>
                        );
                      })}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* درجات الكشف */}
          <TabsContent value="grades">
            <MyFollowup />
            <Card className="mb-6 rounded-2xl border border-border/60 shadow-sm overflow-hidden">
              <CardHeader className="p-4 sm:p-6">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div>
                    <CardTitle className="text-lg sm:text-xl font-bold">درجات الكشف</CardTitle>
                    <CardDescription className="text-xs sm:text-sm mt-0.5">تعديلات الدرجات (زيادة / نقصان) من المعلم</CardDescription>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
                    <Select value={selectedSubject} onValueChange={setSelectedSubject}>
                      <SelectTrigger className="w-full sm:w-44 h-9 text-xs font-semibold rounded-xl bg-background">
                        <SelectValue placeholder="اختر المادة" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">جميع المواد</SelectItem>
                        {studentSubjects.map((subject) => (
                          <SelectItem key={subject} value={subject}>{subject}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {monthlyTestsUrl ? (
                      <Button variant="outline" size="sm" className="gap-1.5 h-9 text-xs rounded-xl font-semibold border-border/60 hover:bg-muted/80 shrink-0" asChild>
                        <a href={monthlyTestsUrl} target="_blank" rel="noopener noreferrer">
                          <BarChart3 className="h-3.5 w-3.5 text-primary" />
                          <span>الامتحانات الشهرية</span>
                        </a>
                      </Button>
                    ) : (
                      <Button variant="outline" size="sm" className="gap-1.5 h-9 text-xs rounded-xl font-semibold border-border/60 opacity-60 shrink-0" disabled title="لم تضف المدرسة رابط الدرجات الشهرية">
                        <BarChart3 className="h-3.5 w-3.5" />
                        <span>الامتحانات الشهرية</span>
                      </Button>
                    )}
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                {/* رسم بياني خطي لتطور التعديلات */}
                {filteredGrades.length > 0 && (
                  <div className="mb-6">
                    <h4 className="text-sm font-medium text-muted-foreground mb-3">تطور الدرجات</h4>
                    <div className="h-64">
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={filteredGrades
                          .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
                          .map(g => ({
                            date: new Date(g.date).toLocaleDateString('ar-SA', { month: 'short', day: 'numeric' }),
                            الدرجة: g.current_grade,
                            التعديل: g.adjustment,
                            subject: g.subject,
                          }))
                        }>
                          <CartesianGrid strokeDasharray="3 3" />
                          <XAxis dataKey="date" />
                          <YAxis />
                          <Tooltip 
                            contentStyle={{ backgroundColor: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: '8px', direction: 'rtl' }}
                            labelStyle={{ color: 'hsl(var(--foreground))' }}
                          />
                          <Line type="monotone" dataKey="الدرجة" stroke="hsl(var(--primary))" strokeWidth={2} dot={{ fill: 'hsl(var(--primary))' }} />
                          <Line type="monotone" dataKey="التعديل" stroke="hsl(var(--warning))" strokeWidth={2} dot={{ fill: 'hsl(var(--warning))' }} strokeDasharray="5 5" />
                        </LineChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>

            <SubjectGradesTable schoolId={student.school_id} grades={grades} />



            <Card>
              <CardHeader>
                <CardTitle>تفاصيل التعديلات</CardTitle>
              </CardHeader>
              <CardContent>
                {filteredGrades.length === 0 ? (
                  <p className="text-center text-muted-foreground py-8">لا توجد سجلات درجات</p>
                ) : (
                  <div className="space-y-4">
                    {filteredGrades.map((record) => (
                      <div 
                        key={record.id} 
                        className="rounded-xl border border-border/60 p-4 hover:border-primary/20 hover:bg-muted/30 transition-all duration-200"
                      >
                        <div className="flex items-start justify-between mb-3">
                          <div>
                            <Badge variant="secondary" className="mb-2">{record.subject}</Badge>
                            <div className="text-sm text-muted-foreground">
                              {new Date(record.date).toLocaleDateString('ar-SA')}
                            </div>
                          </div>
                          <div className="text-left">
                            <div className="flex items-center justify-end gap-2 mb-1">
                              <span className="text-2xl font-bold">{record.current_grade}</span>
                              <span className="text-muted-foreground">/ {record.max_grade}</span>
                            </div>
                            {record.adjustment !== 0 && (
                              <div className={`flex items-center justify-center gap-1 text-sm ${
                                record.adjustment > 0 
                                  ? 'text-success bg-success/10 border border-success/20 rounded-lg px-2 py-0.5 w-fit ml-auto' 
                                  : 'text-destructive bg-destructive/10 border border-destructive/20 rounded-lg px-2 py-0.5 w-fit ml-auto'
                              }`}>
                                {record.adjustment > 0 ? (
                                  <TrendingUp className="h-3.5 w-3.5" />
                                ) : (
                                  <TrendingDown className="h-3.5 w-3.5" />
                                )}
                                <span className="font-medium">{record.adjustment > 0 ? '+' : ''}{record.adjustment}</span>
                              </div>
                            )}
                            {record.adjustment === 0 && (
                              <div className="flex items-center gap-1 text-sm text-muted-foreground">
                                <Minus className="h-4 w-4" />
                                <span>بدون تعديل</span>
                              </div>
                            )}
                          </div>
                        </div>
                        {record.reason && (
                          <p className="text-sm text-muted-foreground border-t pt-3">
                            <span className="font-medium">السبب: </span>{record.reason}
                          </p>
                        )}
                        {record.notes && (
                          <p className="text-sm text-primary mt-2">
                            <span className="font-medium">ملاحظة المعلم: </span>{record.notes}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* التنبيهات والإعلانات وإشعارات الدرجات بخانة واحدة موحدة */}
          <TabsContent value="announcements">
            <Card variant="elevated">
              <CardHeader>
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div>
                    <CardTitle className="flex items-center gap-2 text-xl font-bold">
                      <Bell className="h-5 w-5 text-primary" />
                      <span>التنبيهات والإعلانات وإشعارات الدرجات ({unifiedFeed.length})</span>
                    </CardTitle>
                    <CardDescription>كافة الإعلانات المدرسية وتحديثات درجاتك والملاحظات السلوكية في مكان واحد</CardDescription>
                  </div>
                  {notifications.some(n => !n.is_read) && (
                    <Badge variant="destructive" className="text-xs font-bold animate-pulse">
                      {notifications.filter(n => !n.is_read).length} تنبيه جديد
                    </Badge>
                  )}
                </div>
              </CardHeader>
              <CardContent>
                {unifiedFeed.length === 0 ? (
                  <div className="text-center py-12 text-muted-foreground">
                    <Bell className="h-10 w-10 mx-auto text-muted-foreground/30 mb-3" />
                    <p className="font-bold text-base">لا توجد تنبيهات أو إعلانات مسجلة حالياً</p>
                    <p className="text-xs opacity-75 mt-1">ستظهر هنا كافة إعلانات المدرسة وتحديثات درجاتك فور صدورها.</p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {unifiedFeed.map((item) => (
                      <div
                        key={item.id}
                        className={`rounded-2xl border p-5 transition-all duration-200 ${
                          item.kind === 'notification' && !item.is_read
                            ? 'border-2 border-primary/50 bg-primary/5 shadow-sm'
                            : 'border-border/60 hover:border-primary/20 hover:bg-muted/30 bg-card'
                        }`}
                      >
                        <div className="flex items-start justify-between flex-wrap gap-2 mb-2">
                          <div className="flex items-center flex-wrap gap-2">
                            {item.kind === 'notification' && !item.is_read && (
                              <div className="h-2.5 w-2.5 rounded-full bg-primary shrink-0 animate-ping" />
                            )}
                            <Badge variant={item.badgeVariant} className={`text-xs font-bold ${item.badgeClass || ''}`}>
                              {item.badgeText}
                            </Badge>
                            {item.author && (
                              <Badge variant="outline" className="text-xs">
                                {item.author}
                              </Badge>
                            )}
                            <h4 className="font-bold text-foreground text-base mr-1">{item.title}</h4>
                          </div>
                          <span className="text-xs text-muted-foreground bg-muted/60 px-2.5 py-1 rounded-full">
                            {formatDateSafe(item.date)}
                          </span>
                        </div>

                        <p className="text-sm text-foreground whitespace-pre-wrap leading-relaxed mt-2 pr-1">
                          {item.content}
                        </p>

                        {item.target?.path && <Link className="mt-3 inline-flex text-sm font-semibold text-primary underline underline-offset-4"
                          to={item.target.path}>{item.target.action}</Link>}
                        {item.attachments && item.attachments.length > 0 && (
                          <div className="flex flex-wrap gap-2 mt-4 pt-3 border-t border-border/40">
                            {item.attachments.map((att: any, i: number) => (
                              <a
                                key={i}
                                href={att.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 text-xs font-medium text-primary underline bg-primary/5 hover:bg-primary/10 px-3 py-1.5 rounded-xl transition-colors"
                              >
                                📎 {att.name}
                              </a>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
          {/* المعلمين */}
          <TabsContent value="teachers">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <GraduationCap className="h-5 w-5" />
                  معلمو المدرسة
                </CardTitle>
                <CardDescription>تواصل مع معلميك مباشرة</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="relative mb-4">
                  <Search className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder="ابحث عن معلم..."
                    value={teacherSearch}
                    onChange={(e) => setTeacherSearch(e.target.value)}
                    className="pr-10"
                  />
                </div>
                {isLoadingTeachers ? (
                  <div className="flex items-center justify-center py-8">
                    <Loader2 className="h-6 w-6 animate-spin text-primary" />
                  </div>
                ) : (
                  (() => {
                    const filtered = teacherSearch.trim()
                      ? schoolTeachers.filter(t => t.name.toLowerCase().includes(teacherSearch.trim().toLowerCase()))
                      : schoolTeachers;
                    return filtered.length === 0 ? (
                      <p className="text-center text-muted-foreground py-8">لا يوجد معلمين</p>
                    ) : (
                      <div className="space-y-2">
                        {filtered.map(teacher => (
                          <div key={teacher.userId} className="flex items-center gap-3 rounded-xl border border-border/60 p-3 hover:border-success/30 hover:bg-success/5 transition-all duration-200">
                            <div className="h-11 w-11 rounded-xl bg-success/10 border border-success/20 flex items-center justify-center shrink-0">
                              <GraduationCap className="h-5 w-5 text-success" />
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="font-medium text-sm truncate">{teacher.name}</p>
                              <div className="flex items-center gap-1 flex-wrap">
                                <Badge variant={teacher.position && teacher.position !== 'teacher' ? "default" : "outline"} className="text-[10px] h-4">
                                  {getPositionLabel(teacher.position)}
                                </Badge>
                                {teacher.subjects.slice(0, 3).map(s => (
                                  <Badge key={s} variant="secondary" className="text-[10px] h-4">{s}</Badge>
                                ))}
                              </div>
                            </div>
                            <Button
                              size="icon"
                              variant="ghost"
                              className="h-9 w-9 shrink-0 text-primary hover:text-primary hover:bg-primary/10"
                              onClick={() => navigate(`/chat?with=${teacher.userId}&name=${encodeURIComponent(teacher.name)}&type=teacher`)}
                            >
                              <MessageCircle className="h-5 w-5" />
                            </Button>
                          </div>
                        ))}
                      </div>
                    );
                  })()
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>

        {/* Absence Excuse Dialog */}
        {student && selectedAbsenceDate && (
          <AbsenceExcuseDialog
            open={excuseModalOpen}
            onOpenChange={setExcuseModalOpen}
            student={{
              id: student.id,
              full_name: student.full_name,
              national_id: student.national_id,
              grade: student.grade,
              class: student.class,
              school_id: student.school_id,
            }}
            absenceDate={selectedAbsenceDate}
            attendanceId={selectedAttendanceId}
            onSuccess={() => {
              if (student.school_id) {
                fetchData(student.id, student.school_id);
              }
            }}
          />
        )}
      </div>
    </div>
  );
}
