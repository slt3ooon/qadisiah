import { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  User, KeyRound, CalendarDays, GraduationCap, AlertCircle,
  TrendingUp, Award, Clock, FileText, CheckCircle2, ShieldAlert,
  BookOpen, Copy, Check, Info, Sparkles, Brain
} from 'lucide-react';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Progress } from '@/components/ui/progress';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { SCHOOL_STUDENT_TABLE, supabase } from '@/integrations/supabase/client';
import { ResetPasswordModal } from '@/components/ResetPasswordModal';
import { StudentAIAdvisorCard } from '@/components/StudentAIAdvisorCard';
import {
  fetchSchoolTermSettings,
  fetchSystemHolidays,
  calculateFullAcademicYearStats,
  SchoolTermsConfig,
  HolidayInfo
} from '@/lib/termConfig';
import { toast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';

interface StudentProfileProps {
  studentId: string;
  studentName: string;
  studentGrade: string;
  studentClass: string;
  nationalIdLast4?: string;
  nationalId?: string;
  open: boolean;
  onClose: () => void;
  canChangePassword?: boolean;
  initialTab?: string;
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
  created_at?: string;
}

export function StudentProfile({
  studentId,
  studentName,
  studentGrade,
  studentClass,
  nationalIdLast4,
  nationalId,
  open,
  onClose,
  canChangePassword = false,
  initialTab = 'overview',
}: StudentProfileProps) {
  const [activeTab, setActiveTab] = useState<string>(initialTab);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [grades, setGrades] = useState<GradeRecord[]>([]);
  const [tickets, setTickets] = useState<any[]>([]);
  const [studentDetails, setStudentDetails] = useState<any>(null);
  const [hasPassword, setHasPassword] = useState<boolean>(false);
  const [termsConfig, setTermsConfig] = useState<SchoolTermsConfig | null>(null);
  const [systemHolidays, setSystemHolidays] = useState<HolidayInfo[]>([]);
  const [attendanceMode, setAttendanceMode] = useState<'full_year' | 'current_term' | 'explicit_db'>('full_year');
  const [isLoading, setIsLoading] = useState(false);
  const [isResetOpen, setIsResetOpen] = useState(false);
  const [copiedId, setCopiedId] = useState(false);

  useEffect(() => {
    if (open && initialTab) {
      setActiveTab(initialTab);
    }
  }, [open, initialTab]);

  useEffect(() => {
    if (!open || !studentId) return;
    setIsLoading(true);

    Promise.all([
      Promise.resolve(supabase.from(SCHOOL_STUDENT_TABLE).select('*').eq('id', studentId).maybeSingle()).catch(() => ({ data: null, error: null })),
      Promise.resolve(supabase.from('attendance_records').select('*').eq('student_id', studentId).order('date', { ascending: false })).catch(() => ({ data: [], error: null })),
      Promise.resolve(supabase.from('grade_records').select('*').eq('student_id', studentId).order('created_at', { ascending: false }).limit(100)).catch(() => ({ data: [], error: null })),
      Promise.resolve(supabase.from('student_tickets' as any).select('*').eq('student_id', studentId).order('created_at', { ascending: false }).limit(50)).catch(() => ({ data: [], error: null })),
      Promise.resolve(supabase.from('student_credentials' as any).select('student_id').eq('student_id', studentId).maybeSingle()).catch(() => ({ data: null, error: null })),
      fetchSystemHolidays().catch(() => []),
    ]).then(async ([stRes, attRes, gradeRes, ticketRes, credRes, sysHolidays]) => {
      const stData = stRes?.data ? {
        ...stRes.data,
        national_id: stRes.data.national_id || '',
      } : null;
      setStudentDetails(stData);

      let tCfg: SchoolTermsConfig | null = null;
      if (stRes?.data?.school_id) {
        try {
          tCfg = await fetchSchoolTermSettings(stRes.data.school_id);
          setTermsConfig(tCfg);
        } catch { /* ignore term config error */ }
      }
      setSystemHolidays(sysHolidays || []);
      setAttendance(attRes?.data || []);

      // Sort grades strictly descending (most recent first)
      const sortedGrades = ((gradeRes?.data || []) as any[]).sort((a: any, b: any) => {
        const tA = new Date(a.created_at || a.date).getTime();
        const tB = new Date(b.created_at || b.date).getTime();
        return tB - tA;
      });
      setGrades(sortedGrades);

      setTickets((ticketRes?.data as any[]) || []);
      setHasPassword(Boolean(credRes?.data));
    }).catch((err) => {
      console.warn('StudentProfile fetch error:', err);
    }).finally(() => setIsLoading(false));
  }, [open, studentId]);

  // Attendance Statistics (Full Academic Year ~180 days default)
  const fullYearStats = calculateFullAcademicYearStats(attendance, termsConfig, systemHolidays, studentDetails?.created_at, attendanceMode);
  const { absentDays, lateDays, presentDays, totalAcademicDays, attendanceRate, lateRate, absenceRate } = fullYearStats;
  const attendancePercentage = attendanceRate;

  // Filter attendance records by current academic year date range
  const yearStartDate = termsConfig?.academicYearStart || termsConfig?.dates?.term_1?.startDate || '';
  const yearEndDate = termsConfig?.academicYearEnd || termsConfig?.dates?.term_2?.endDate || '';
  const filteredAttendance = attendance.filter(a => {
    if (!a.date) return false;
    const dISO = a.date.split('T')[0];
    if (yearStartDate && dISO < yearStartDate) return false;
    if (yearEndDate && dISO > yearEndDate) return false;
    return true;
  });

  // Academic Statistics
  const subjects = [...new Set(grades.map(g => g.subject))];
  const subjectAverages = subjects.map(subject => {
    const subjectGrades = grades.filter(g => g.subject === subject);
    const totalMax = subjectGrades.reduce((s, g) => s + Number(g.max_grade || 100), 0);
    const totalCurrent = subjectGrades.reduce((s, g) => s + Number(g.current_grade || 0), 0);
    const avg = totalMax > 0 ? Math.round((totalCurrent / totalMax) * 100) : 100;
    return { subject, average: avg, count: subjectGrades.length };
  });

  const overallAvg = subjectAverages.length > 0
    ? Math.round(subjectAverages.reduce((sum, s) => sum + s.average, 0) / subjectAverages.length)
    : 100;

  const rawId = nationalId || studentDetails?.national_id || (nationalIdLast4 ? (nationalIdLast4.length === 10 ? nationalIdLast4 : `****${nationalIdLast4}`) : '');
  const nationalIdDisplay = rawId ? (rawId.startsWith('****') ? rawId : `****${rawId.slice(-4)}`) : (nationalIdLast4 ? `****${nationalIdLast4.slice(-4)}` : 'غير متوفر');

  const copyNationalId = () => {
    const textToCopy = rawId || studentName;
    if (!textToCopy) return;
    navigator.clipboard.writeText(textToCopy);
    setCopiedId(true);
    toast({
      title: 'تم النسخ بنجاح 📋',
      description: `تم نسخ هوية الطالب (${studentName}) إلى الحافظة.`,
    });
    setTimeout(() => setCopiedId(false), 2000);
  };

  return (
    <>
      <Dialog open={open} onOpenChange={(v) => { if (!v) onClose(); }}>
        <DialogContent className="max-w-3xl w-[96vw] sm:w-full max-h-[92vh] sm:max-h-[88vh] overflow-y-auto p-0 gap-0 overflow-hidden rounded-3xl border border-border/70 shadow-2xl">
          {/* Header Banner - Executive Sovereign Style */}
          <div className="relative gradient-hero p-5 sm:p-7 text-white overflow-hidden">
            <div className="absolute inset-0 dot-pattern opacity-20 pointer-events-none" />
            <div className="pointer-events-none absolute -top-12 -left-12 h-36 w-36 rounded-full bg-emerald-500/20 blur-3xl" />
            <div className="pointer-events-none absolute -bottom-10 -right-10 h-36 w-36 rounded-full bg-amber-500/20 blur-3xl" />

            <div className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3.5 sm:gap-4.5">
                {/* Avatar with luxury border */}
                <div className="relative flex h-14 w-14 sm:h-16 sm:w-16 items-center justify-center rounded-2xl bg-white/10 border border-white/25 backdrop-blur-md shrink-0 shadow-lg">
                  <GraduationCap className="h-7 w-7 sm:h-8 sm:w-8 text-amber-300" />
                  <span className="absolute -bottom-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-emerald-500 ring-2 ring-white text-[9px] font-bold">
                    ✓
                  </span>
                </div>

                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="text-xl sm:text-2xl font-black text-white tracking-tight">{studentName}</h2>
                    <Badge variant="outline" className="border-white/30 text-white bg-white/10 text-xs font-bold rounded-lg px-2.5 py-0.5">
                      {studentGrade} - فصل {studentClass}
                    </Badge>
                  </div>

                  <div className="text-xs text-white/80 mt-1.5 flex items-center gap-2.5 flex-wrap">
                    {/* Copyable ID */}
                    <button
                      type="button"
                      onClick={copyNationalId}
                      title="انقر لنسخ رقم الهوية"
                      className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 hover:bg-white/20 border border-white/20 px-2 py-0.5 transition-colors touch-manipulation"
                    >
                      <span>الهوية:</span>
                      <strong className="font-mono text-white text-xs">{nationalIdDisplay}</strong>
                      {copiedId ? (
                        <Check className="h-3 w-3 text-emerald-300" />
                      ) : (
                        <Copy className="h-3 w-3 text-white/70" />
                      )}
                    </button>

                    <span className="text-white/40 hidden sm:inline">•</span>

                    {/* Account status */}
                    <span className="inline-flex items-center gap-1">
                      <span className={cn(
                        "h-2 w-2 rounded-full",
                        hasPassword ? "bg-emerald-400 animate-pulse" : "bg-amber-400"
                      )} />
                      <strong className={hasPassword ? "text-emerald-300" : "text-amber-300"}>
                        {hasPassword ? "مفعل بكلمة مرور" : "بانتظار كلمة مرور"}
                      </strong>
                    </span>
                  </div>
                </div>
              </div>

              {canChangePassword && (
                <Button
                  variant="glass"
                  size="sm"
                  className="gap-2 rounded-xl text-white border-white/30 hover:bg-white/20 shrink-0 font-bold self-start sm:self-auto touch-manipulation active:scale-95 transition-transform"
                  onClick={() => setIsResetOpen(true)}
                >
                  <KeyRound className="h-4 w-4 text-amber-300" />
                  <span>تغيير كلمة المرور</span>
                </Button>
              )}
            </div>
          </div>

          {isLoading ? (
            <div className="flex flex-col items-center justify-center py-20 gap-3">
              <div className="animate-spin h-9 w-9 border-4 border-primary border-t-transparent rounded-full" />
              <p className="text-sm font-semibold text-muted-foreground animate-pulse">جاري تحميل سجلات وملف الطالب...</p>
            </div>
          ) : (
            <div className="p-4 sm:p-6 space-y-5">
              {/* Stitch Micro-Metric KPI Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3.5">
                {/* 1. Attendance Rate */}
                <div className="rounded-2xl border border-emerald-500/25 bg-emerald-500/5 dark:bg-emerald-500/10 p-3 sm:p-3.5 transition-all hover:border-emerald-500/40">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-muted-foreground">نسبة الانضباط</span>
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                  </div>
                  <p className="text-2xl sm:text-3xl font-black text-emerald-600 dark:text-emerald-400 mt-1">
                    {attendancePercentage}%
                  </p>
                  <p className="text-[10px] text-muted-foreground mt-0.5">
                    {attendancePercentage >= 90 ? 'انضباط ممتاز ✨' : attendancePercentage >= 75 ? 'انضباط جيد ⚠️' : 'بحاجة لمتابعة 🔴'}
                  </p>
                </div>

                {/* 2. Academic Average */}
                <div className="rounded-2xl border border-primary/25 bg-primary/5 dark:bg-primary/10 p-3 sm:p-3.5 transition-all hover:border-primary/40">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-muted-foreground">المعدل العام</span>
                    <TrendingUp className="h-4 w-4 text-primary" />
                  </div>
                  <p className="text-2xl sm:text-3xl font-black text-primary mt-1">
                    {overallAvg}%
                  </p>
                  <p className="text-[10px] text-muted-foreground mt-0.5">
                    عبر {subjects.length} مواد مسجلة
                  </p>
                </div>

                {/* 3. Absence Days */}
                <div className="rounded-2xl border border-rose-500/25 bg-rose-500/5 dark:bg-rose-500/10 p-3 sm:p-3.5 transition-all hover:border-rose-500/40">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-muted-foreground">أيام الغياب</span>
                    <AlertCircle className="h-4 w-4 text-rose-600 dark:text-rose-400" />
                  </div>
                  <p className="text-2xl sm:text-3xl font-black text-rose-600 dark:text-rose-400 mt-1">
                    {absentDays}
                  </p>
                  <p className="text-[10px] text-muted-foreground mt-0.5">
                    {absentDays === 0 ? 'لا يوجد غياب 👏' : `${lateDays} أيام تأخير`}
                  </p>
                </div>

                {/* 4. Tickets & Notes */}
                <div className="rounded-2xl border border-amber-500/25 bg-amber-500/5 dark:bg-amber-500/10 p-3 sm:p-3.5 transition-all hover:border-amber-500/40">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-muted-foreground">التذاكر والملاحظات</span>
                    <ShieldAlert className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                  </div>
                  <p className="text-2xl sm:text-3xl font-black text-amber-600 dark:text-amber-400 mt-1">
                    {tickets.length}
                  </p>
                  <p className="text-[10px] text-muted-foreground mt-0.5">
                    {tickets.filter(t => t.status === 'open').length} تذكرة مفتوحة
                  </p>
                </div>
              </div>

              {/* Detailed Content Tabs - Horizontally Scrollable on Mobile */}
              <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
                <TabsList className="flex items-center gap-1 overflow-x-auto no-scrollbar p-1 bg-muted/60 dark:bg-slate-800/60 rounded-2xl w-full border border-border/40">
                  <TabsTrigger
                    value="overview"
                    className="flex-1 shrink-0 rounded-xl px-3 py-2 text-xs font-bold whitespace-nowrap data-[state=active]:bg-card data-[state=active]:text-foreground data-[state=active]:shadow-xs transition-all"
                  >
                    نظرة عامة
                  </TabsTrigger>
                  <TabsTrigger
                    value="ai-advisor"
                    className="flex-1 shrink-0 rounded-xl px-3 py-2 text-xs font-bold whitespace-nowrap data-[state=active]:bg-card data-[state=active]:text-foreground data-[state=active]:shadow-xs transition-all flex items-center justify-center gap-1.5 text-primary"
                  >
                    <Brain className="h-3.5 w-3.5 text-primary animate-pulse" />
                    <span>مرآة ولي الأمر (AI)</span>
                  </TabsTrigger>
                  <TabsTrigger
                    value="attendance"
                    className="flex-1 shrink-0 rounded-xl px-3 py-2 text-xs font-bold whitespace-nowrap data-[state=active]:bg-card data-[state=active]:text-foreground data-[state=active]:shadow-xs transition-all"
                  >
                    الحضور ({filteredAttendance.length})
                  </TabsTrigger>
                  <TabsTrigger
                    value="academics"
                    className="flex-1 shrink-0 rounded-xl px-3 py-2 text-xs font-bold whitespace-nowrap data-[state=active]:bg-card data-[state=active]:text-foreground data-[state=active]:shadow-xs transition-all"
                  >
                    الدرجات ({grades.length})
                  </TabsTrigger>
                  <TabsTrigger
                    value="tickets"
                    className="flex-1 shrink-0 rounded-xl px-3 py-2 text-xs font-bold whitespace-nowrap data-[state=active]:bg-card data-[state=active]:text-foreground data-[state=active]:shadow-xs transition-all"
                  >
                    التذاكر ({tickets.length})
                  </TabsTrigger>
                </TabsList>

                {/* TAB 1: OVERVIEW */}
                <TabsContent value="overview" className="space-y-4 pt-3">
                  {/* Quick AI Advisor Banner */}
                  <div className="rounded-2xl border border-primary/30 bg-gradient-to-r from-primary/10 via-indigo-500/10 to-primary/5 p-3.5 sm:p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-xs">
                    <div className="flex items-center gap-3">
                      <div className="h-10 w-10 rounded-xl bg-primary/20 border border-primary/30 flex items-center justify-center shrink-0">
                        <Brain className="h-5 w-5 text-primary animate-pulse" />
                      </div>
                      <div>
                        <h4 className="font-bold text-sm text-foreground flex items-center gap-2">
                          <span>مرآة ولي الأمر · المستشار التربوي الذكي</span>
                          <Badge variant="outline" className="text-[10px] bg-primary/15 border-primary/30 text-primary font-bold">AI الذكاء الاصطناعي</Badge>
                        </h4>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          تحليل شامل لمستوى الطالب الأكاديمي وسجل الانضباط والتوصيات التربوية الأسبوعية.
                        </p>
                      </div>
                    </div>
                    <Button
                      size="sm"
                      onClick={() => setActiveTab('ai-advisor')}
                      className="gap-2 rounded-xl font-bold bg-primary hover:bg-primary/90 text-primary-foreground text-xs shrink-0 w-full sm:w-auto"
                    >
                      <Sparkles className="h-3.5 w-3.5 text-amber-300" />
                      <span>فتح تقرير الذكاء الاصطناعي</span>
                    </Button>
                  </div>
                  {/* Attendance Analytics */}
                  <Card className="border-border/60 rounded-2xl overflow-hidden shadow-xs">
                    <CardHeader className="p-4 sm:p-5 pb-3">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <CardTitle className="text-sm sm:text-base font-bold flex items-center gap-2">
                          <CalendarDays className="h-4 w-4 text-primary" />
                          تحليل الانضباط والحضور
                        </CardTitle>
                        <div className="flex items-center gap-2">
                          <Select value={attendanceMode} onValueChange={(v: any) => setAttendanceMode(v)}>
                            <SelectTrigger className="h-8 text-xs w-[160px] sm:w-[180px] rounded-xl font-medium">
                              <SelectValue placeholder="نطاق الحساب" />
                            </SelectTrigger>
                            <SelectContent className="rounded-xl">
                              <SelectItem value="full_year">🎓 السنة كاملة (~180 يوم)</SelectItem>
                              <SelectItem value="current_term">📅 الترم الحالي فقط</SelectItem>
                              <SelectItem value="explicit_db">📋 السجلات المسجلة</SelectItem>
                            </SelectContent>
                          </Select>
                          <Badge
                            variant={attendancePercentage >= 90 ? "success" : attendancePercentage >= 75 ? "warning" : "destructive"}
                            className="rounded-lg text-xs"
                          >
                            {attendancePercentage >= 90 ? "ممتاز ✨" : attendancePercentage >= 75 ? "جيد ⚠️" : "متابعة 🔴"}
                          </Badge>
                        </div>
                      </div>
                    </CardHeader>

                    <CardContent className="p-4 sm:p-5 pt-0 space-y-4">
                      <div className="space-y-1.5">
                        <div className="flex justify-between text-xs font-semibold">
                          <span className="text-muted-foreground">نسبة الإنجاز والانضباط</span>
                          <span className="font-mono text-emerald-600 dark:text-emerald-400 font-bold">{attendancePercentage}%</span>
                        </div>
                        <Progress value={attendancePercentage} className="h-2.5 rounded-full" />
                      </div>

                      <div className="grid grid-cols-3 gap-2 text-center text-xs font-semibold">
                        <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/10 p-2.5">
                          <p className="text-[10px] text-muted-foreground">حضور 🟢</p>
                          <p className="text-base font-black text-emerald-600 dark:text-emerald-400 mt-0.5">{presentDays} يوم</p>
                          <p className="text-[9px] text-muted-foreground">({attendancePercentage}%)</p>
                        </div>
                        <div className="rounded-xl border border-amber-500/25 bg-amber-500/10 p-2.5">
                          <p className="text-[10px] text-muted-foreground">تأخير ⏰</p>
                          <p className="text-base font-black text-amber-600 dark:text-amber-400 mt-0.5">{lateDays} يوم</p>
                          <p className="text-[9px] text-muted-foreground">({lateRate}%)</p>
                        </div>
                        <div className="rounded-xl border border-rose-500/25 bg-rose-500/10 p-2.5">
                          <p className="text-[10px] text-muted-foreground">غياب 🔴</p>
                          <p className="text-base font-black text-rose-600 dark:text-rose-400 mt-0.5">{absentDays} يوم</p>
                          <p className="text-[9px] text-muted-foreground">({absenceRate}%)</p>
                        </div>
                      </div>

                      <div className="rounded-xl bg-muted/40 p-3 border border-border/30 text-[11px] text-muted-foreground space-y-1">
                        <p className="flex items-center gap-1.5 font-medium text-foreground">
                          <Info className="h-3.5 w-3.5 text-primary shrink-0" />
                          <span>إجمالي أيام الدراسة الرسمية: <strong className="font-bold">{totalAcademicDays} يوم</strong></span>
                        </p>
                        <p className="text-[10px] text-muted-foreground">
                          * يتم استبعاد الإجازات المدرسية المعتمدة وعطلات نهاية الأسبوع تلقائياً من احتساب نسبة الغياب.
                        </p>
                      </div>
                    </CardContent>
                  </Card>

                  {/* Academic Subjects Summary */}
                  {subjectAverages.length > 0 && (
                    <Card className="border-border/60 rounded-2xl overflow-hidden shadow-xs">
                      <CardHeader className="p-4 sm:p-5 pb-3">
                        <CardTitle className="text-sm sm:text-base font-bold flex items-center gap-2">
                          <BookOpen className="h-4 w-4 text-primary" />
                          ملخص أداء المواد
                        </CardTitle>
                      </CardHeader>
                      <CardContent className="p-4 sm:p-5 pt-0 grid sm:grid-cols-2 gap-2.5">
                        {subjectAverages.map(sa => (
                          <div key={sa.subject} className="flex flex-col gap-2 rounded-xl border border-border/50 p-3 bg-muted/20">
                            <div className="flex items-center justify-between">
                              <span className="font-bold text-xs text-foreground">{sa.subject}</span>
                              <div className="flex items-center gap-1.5">
                                <Badge
                                  variant={sa.average >= 90 ? 'success' : sa.average >= 75 ? 'secondary' : 'destructive'}
                                  className="font-mono text-xs font-bold"
                                >
                                  {sa.average}%
                                </Badge>
                                <span className="text-[10px] text-muted-foreground">({sa.count})</span>
                              </div>
                            </div>
                            <Progress value={sa.average} className="h-1.5 rounded-full" />
                          </div>
                        ))}
                      </CardContent>
                    </Card>
                  )}
                </TabsContent>

                {/* TAB 2: ATTENDANCE HISTORY */}
                <TabsContent value="attendance" className="space-y-2.5 pt-3">
                  {filteredAttendance.length > 0 ? (
                    <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                      {filteredAttendance.map(a => {
                        const dateObj = new Date(a.date);
                        const arabicDate = isNaN(dateObj.getTime())
                          ? a.date
                          : dateObj.toLocaleDateString('ar-SA', { weekday: 'long', year: 'numeric', month: 'short', day: 'numeric' });

                        return (
                          <div
                            key={a.id}
                            className="flex items-center justify-between text-xs rounded-xl border border-border/50 p-3 bg-card hover:bg-muted/30 transition-colors"
                          >
                            <div className="flex items-center gap-2.5">
                              <div className={cn(
                                "h-8 w-8 rounded-lg flex items-center justify-center shrink-0 text-sm",
                                a.status === 'present' ? "bg-emerald-500/10 text-emerald-600" : a.status === 'absent' ? "bg-rose-500/10 text-rose-600" : "bg-amber-500/10 text-amber-600"
                              )}>
                                {a.status === 'present' ? '✓' : a.status === 'absent' ? '✗' : '⏰'}
                              </div>
                              <div>
                                <p className="font-medium text-foreground text-xs">{arabicDate}</p>
                                <p className="text-[10px] text-muted-foreground font-mono mt-0.5">{a.date?.split('T')[0]}</p>
                                {a.notes && <p className="text-[10px] text-muted-foreground italic mt-0.5">{a.notes}</p>}
                              </div>
                            </div>

                            <Badge
                              variant={a.status === 'present' ? 'success' : a.status === 'absent' ? 'destructive' : 'warning'}
                              className="text-xs font-bold rounded-lg px-2.5 py-0.5"
                            >
                              {a.status === 'present' ? 'حاضر ✅' : a.status === 'absent' ? 'غائب ❌' : 'متأخر ⏰'}
                            </Badge>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="text-center py-12 text-muted-foreground text-xs space-y-1">
                      <p className="font-semibold text-sm">لا توجد سجلات حضور مسجلة</p>
                      <p className="text-muted-foreground/70">لم يتم رصد حضور لهذا الطالب في النطاق المحدد.</p>
                    </div>
                  )}
                </TabsContent>

                {/* TAB 3: ACADEMIC GRADES */}
                <TabsContent value="academics" className="space-y-2.5 pt-3">
                  {grades.length > 0 ? (
                    <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                      {grades.map(g => (
                        <div
                          key={g.id}
                          className="flex items-center justify-between text-xs rounded-xl border border-border/50 p-3 bg-card hover:bg-muted/30 transition-colors"
                        >
                          <div className="space-y-1 min-w-0 pr-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <p className="font-bold text-foreground text-sm">{g.subject}</p>
                              {g.adjustment !== 0 && (
                                <Badge
                                  variant={g.adjustment > 0 ? 'success' : 'destructive'}
                                  className="text-[10px] font-mono font-bold px-1.5 py-0.2"
                                >
                                  {g.adjustment > 0 ? `+${g.adjustment}` : g.adjustment}
                                </Badge>
                              )}
                            </div>
                            <p className="text-[11px] text-muted-foreground">
                              {g.reason || 'تقييم درجات'} · <span className="font-mono">{new Date(g.date || (g as any).created_at).toLocaleDateString('ar-SA')}</span>
                            </p>
                            {g.notes && <p className="text-[10px] text-muted-foreground italic">{g.notes}</p>}
                          </div>

                          <div className="text-left shrink-0 pl-1">
                            <span className="font-mono font-black text-base text-primary">
                              {g.current_grade}
                            </span>
                            <span className="text-muted-foreground font-mono text-xs"> / {g.max_grade}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="text-center py-12 text-muted-foreground text-xs space-y-1">
                      <p className="font-semibold text-sm">لا توجد درجات مسجلة بعد</p>
                      <p className="text-muted-foreground/70">يمكن للمعلم إضافة تقييم أو تعديل درجات من تبويب تعديل الدرجات.</p>
                    </div>
                  )}
                </TabsContent>

                {/* TAB 4: TICKETS & BEHAVIOR */}
                <TabsContent value="tickets" className="space-y-2.5 pt-3">
                  {tickets.length > 0 ? (
                    <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
                      {tickets.map(t => {
                        const isOverdue = t.status === 'open' && (new Date().getTime() - new Date(t.created_at).getTime() >= 7 * 24 * 60 * 60 * 1000);
                        return (
                          <div
                            key={t.id}
                            className={cn(
                              "rounded-2xl border p-3.5 text-xs space-y-2 transition-colors",
                              isOverdue
                                ? "border-rose-500/40 bg-rose-500/5 dark:bg-rose-500/10"
                                : t.status === 'open'
                                ? "border-amber-500/40 bg-amber-500/5 dark:bg-amber-500/10"
                                : "border-border/60 bg-card"
                            )}
                          >
                            <div className="flex items-center justify-between flex-wrap gap-2">
                              <span className="font-bold text-foreground text-sm flex items-center gap-1.5">
                                <ShieldAlert className={cn(
                                  "h-4 w-4",
                                  isOverdue ? "text-rose-500" : "text-amber-500"
                                )} />
                                {t.title}
                              </span>
                              <div className="flex items-center gap-1.5">
                                {isOverdue && (
                                  <Badge variant="destructive" className="text-[10px] font-bold animate-pulse">
                                    ⚠️ معلقة +7 أيام
                                  </Badge>
                                )}
                                <Badge variant={t.status === 'open' ? 'warning' : 'success'} className="text-[10px] font-bold">
                                  {t.status === 'open' ? 'معلقة ⏳' : 'تمت المعالجة ✅'}
                                </Badge>
                              </div>
                            </div>

                            {t.content && t.content !== t.title && (
                              <p className="text-muted-foreground text-xs leading-relaxed">{t.content}</p>
                            )}

                            <div className="flex items-center justify-between pt-1 border-t border-border/20 text-[10px] text-muted-foreground">
                              <span>تاريخ التسجيل: {new Date(t.created_at).toLocaleDateString('ar-SA')}</span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="text-center py-12 text-muted-foreground text-xs space-y-1">
                      <p className="font-semibold text-sm">لا توجد ملاحظات أو تذاكر مسجلة</p>
                      <p className="text-muted-foreground/70">سجل الطالب نظيف وخالٍ من الملاحظات السلوكية.</p>
                    </div>
                  )}
                </TabsContent>

                {/* TAB 5: AI ADVISOR */}
                <TabsContent value="ai-advisor" className="space-y-4 pt-3">
                  <StudentAIAdvisorCard
                    student={{
                      id: studentId,
                      full_name: studentName,
                      grade: studentGrade,
                      class: studentClass,
                    }}
                    grades={grades}
                    attendanceStats={{
                      attendanceRate: attendancePercentage,
                      absentDays: absentDays,
                      lateDays: lateDays,
                      totalDays: totalAcademicDays || filteredAttendance.length || 1,
                    }}
                  />
                </TabsContent>
              </Tabs>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <ResetPasswordModal
        open={isResetOpen}
        onClose={() => setIsResetOpen(false)}
        target={{ type: 'student', id: studentId, name: studentName }}
        onSuccess={() => setHasPassword(true)}
      />
    </>
  );
}
