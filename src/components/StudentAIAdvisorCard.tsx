import React, { useState, useEffect } from 'react';
import {
  Sparkles,
  Brain,
  Clock,
  AlertTriangle,
  RefreshCw,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Check,
  TrendingUp,
  FileCheck,
  Calendar,
  Share2,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { useToast } from '@/hooks/use-toast';
import {
  checkAIEligibility,
  getStoredStudentAnalysis,
  generateStudentAIAnalysis,
  type StudentAIContext,
  type StoredAIAnalysis,
} from '@/lib/geminiAdvisor';
import { RichMarkdownText } from '@/components/ui/RichMarkdownText';
import { cn } from '@/lib/utils';

interface StudentAIAdvisorCardProps {
  student: {
    id: string;
    full_name: string;
    grade: string;
    class: string;
  };
  grades: Array<{
    subject: string;
    original_grade: number;
    current_grade: number;
    adjustment: number;
    reason?: string | null;
    created_at?: string;
    date?: string;
  }>;
  attendanceStats: {
    attendanceRate: number | string;
    absentDays: number;
    lateDays: number;
    totalDays: number;
  };
}

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

export function StudentAIAdvisorCard({ student, grades, attendanceStats }: StudentAIAdvisorCardProps) {
  const { toast } = useToast();

  // Synchronously initialize from localStorage to prevent re-triggering analysis on entry
  const [analysis, setAnalysis] = useState<StoredAIAnalysis | null>(() => {
    if (typeof window !== 'undefined' && student?.id) {
      return getStoredStudentAnalysis(student.id);
    }
    return null;
  });

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isExpanded, setIsExpanded] = useState(true);
  const [copied, setCopied] = useState(false);

  const modificationsCount = grades.length;
  const firstGradeDate = grades.length > 0 ? (grades[grades.length - 1].created_at || grades[grades.length - 1].date) : null;

  // Strict weekly cooldown calculation
  const now = Date.now();
  const lastAnalysisTime = analysis?.generatedAt ? new Date(analysis.generatedAt).getTime() : 0;
  const isWithinWeeklyCooldown = Boolean(
    lastAnalysisTime && !isNaN(lastAnalysisTime) && (now - lastAnalysisTime < SEVEN_DAYS_MS)
  );
  const remainingDays = isWithinWeeklyCooldown
    ? Math.ceil((SEVEN_DAYS_MS - (now - lastAnalysisTime)) / (24 * 60 * 60 * 1000))
    : 0;

  const eligibility = checkAIEligibility(
    modificationsCount,
    analysis?.generatedAt,
    firstGradeDate
  );

  const handleCopy = () => {
    if (!analysis?.analysisText) return;
    navigator.clipboard.writeText(analysis.analysisText);
    setCopied(true);
    toast({
      title: 'تم نسخ تقرير المستشار التربوي 📋',
      description: 'يمكنك الآن مشاركة التقرير مع ولي الأمر عبر الواتساب أو حفظه.',
    });
    setTimeout(() => setCopied(false), 2000);
  };

  const runAnalysis = async () => {
    if (!student?.id || loading || isWithinWeeklyCooldown) return;
    setLoading(true);
    setErrorMsg(null);

    const context: StudentAIContext = {
      studentId: student.id,
      studentName: student.full_name,
      grade: student.grade,
      className: student.class,
      modificationsCount,
      firstModificationDate: firstGradeDate,
      grades: grades.map(g => ({
        subject: g.subject,
        originalGrade: g.original_grade,
        currentGrade: g.current_grade,
        adjustment: g.adjustment,
        reason: g.reason,
        date: g.date || g.created_at,
      })),
      attendanceStats: {
        attendanceRate: attendanceStats.attendanceRate,
        absentDays: attendanceStats.absentDays,
        lateDays: attendanceStats.lateDays,
        totalDays: attendanceStats.totalDays,
      },
    };

    const res = await generateStudentAIAnalysis(context);

    if (res.success && res.analysisText) {
      const newAnalysis: StoredAIAnalysis = {
        studentId: student.id,
        analysisText: res.analysisText,
        generatedAt: new Date().toISOString(),
        modificationsCount,
        modelUsed: res.modelUsed,
      };
      setAnalysis(newAnalysis);
    } else {
      setErrorMsg(res.errorMessage || 'تعذر على الذكاء الاصطناعي إجراء التحليل حالياً، يرجى المحاولة لاحقاً.');
    }
    setLoading(false);
  };

  // Rule: Only auto-run if student has > 10 modifications AND no analysis exists yet!
  useEffect(() => {
    if (modificationsCount > 10 && !analysis && !isWithinWeeklyCooldown && !loading && !errorMsg) {
      runAnalysis();
    }
  }, [modificationsCount, analysis, isWithinWeeklyCooldown, loading, errorMsg]);

  return (
    <Card className="relative overflow-hidden border-2 border-primary/25 bg-gradient-to-br from-card via-card to-primary/[0.04] shadow-lg rounded-3xl transition-all duration-300">
      {/* Top Ambient Glow Bar */}
      <div className="absolute top-0 inset-x-0 h-1.5 bg-gradient-to-r from-primary via-indigo-500 via-amber-400 to-emerald-500 shadow-sm" />

      <CardHeader className="p-4 sm:p-6 pb-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-tr from-primary via-indigo-600 to-indigo-700 text-white shadow-md shadow-primary/30">
              <Brain className="h-6 w-6 animate-pulse" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <CardTitle className="text-base sm:text-xl font-black text-foreground tracking-tight">
                  مرآة ولي الأمر · المستشار التربوي الذكي
                </CardTitle>
                <Badge variant="outline" className="border-primary/40 bg-primary/10 text-primary text-[11px] font-extrabold gap-1 py-0.5 px-2.5 shadow-2xs">
                  <Sparkles className="h-3 w-3" />
                  ذكاء اصطناعي موجه
                </Badge>
              </div>
              <CardDescription className="text-xs sm:text-sm mt-1 text-muted-foreground leading-relaxed">
                تشخيص أسبوعي استباقي لمستوى الطالب ورصد النواقص ونقاط القوة وخطة دعم منزلية لولي الأمر
              </CardDescription>
            </div>
          </div>

          <div className="flex items-center gap-2 self-end sm:self-auto flex-wrap justify-end">
            {/* Copy button when analysis exists */}
            {analysis && (
              <Button
                variant="outline"
                size="sm"
                onClick={handleCopy}
                className="gap-1.5 h-8 sm:h-9 text-xs font-bold rounded-xl border-border/70 hover:bg-muted/60 shadow-2xs transition-all"
                title="نسخ نص التقرير"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5 text-muted-foreground" />}
                <span>{copied ? 'تم النسخ!' : 'نسخ التقرير'}</span>
              </Button>
            )}

            {/* Run button ONLY appears if eligible AND not in cooldown */}
            {!isWithinWeeklyCooldown && eligibility.eligible && (
              <Button
                variant="default"
                size="sm"
                onClick={runAnalysis}
                disabled={loading}
                className="gap-1.5 h-8 sm:h-9 text-xs font-bold rounded-xl bg-primary hover:bg-primary/90 shadow-md shadow-primary/20"
              >
                <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
                <span>{loading ? 'جاري التحليل...' : 'توليد التحليل الأسبوعي'}</span>
              </Button>
            )}

            {analysis && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setIsExpanded(!isExpanded)}
                className="h-8 w-8 sm:h-9 sm:w-9 p-0 rounded-xl text-muted-foreground hover:text-foreground"
                aria-label={isExpanded ? 'طي التقرير' : 'توسيع التقرير'}
              >
                {isExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
              </Button>
            )}
          </div>
        </div>
      </CardHeader>

      <CardContent className="p-4 sm:p-6 pt-0 space-y-4">
        {/* Loading State with Sleek Multi-Step Animation */}
        {loading && (
          <div className="py-8 px-5 rounded-2xl border-2 border-primary/25 bg-gradient-to-b from-primary/[0.06] to-transparent text-center space-y-4 shadow-inner">
            <div className="relative mx-auto w-14 h-14 flex items-center justify-center">
              <div className="absolute inset-0 rounded-full border-4 border-primary/20 border-t-primary animate-spin" />
              <Brain className="h-6 w-6 text-primary animate-pulse" />
            </div>

            <div className="space-y-1">
              <p className="text-sm sm:text-base font-extrabold text-foreground">
                المستشار التربوي يحلل سجل الطالب بالذكاء الاصطناعي...
              </p>
              <p className="text-xs text-muted-foreground max-w-md mx-auto">
                يتم استخراج نمط الأداء ومقارنة الدرجات ونسبة المواظبة لصياغة خطة دعم منزلية موجهة.
              </p>
            </div>

            {/* Stepper Indicator */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 max-w-lg mx-auto pt-2 text-right">
              <div className="flex items-center gap-2 p-2 rounded-xl bg-card border border-primary/20 text-xs font-semibold text-primary">
                <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />
                <span>فحص كشف الدرجات والمواظبة</span>
              </div>
              <div className="flex items-center gap-2 p-2 rounded-xl bg-card border border-primary/40 text-xs font-semibold text-foreground animate-pulse">
                <RefreshCw className="h-3.5 w-3.5 text-primary animate-spin shrink-0" />
                <span>تشخيص النقص والمواد المتراجعة</span>
              </div>
              <div className="flex items-center gap-2 p-2 rounded-xl bg-muted/40 border border-border/40 text-xs font-medium text-muted-foreground">
                <Clock className="h-3.5 w-3.5 shrink-0" />
                <span>صياغة خطة الدعم لولي الأمر</span>
              </div>
            </div>
          </div>
        )}

        {/* Error State */}
        {errorMsg && !loading && (
          <div className="p-4 rounded-2xl border-2 border-destructive/30 bg-destructive/10 text-destructive flex flex-col sm:flex-row items-center justify-between gap-3 text-right">
            <div className="flex items-center gap-2.5">
              <AlertTriangle className="h-5 w-5 shrink-0" />
              <p className="text-xs sm:text-sm font-semibold">{errorMsg}</p>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={runAnalysis}
              className="text-xs font-bold border-destructive/40 hover:bg-destructive/20 text-destructive h-8 px-3 rounded-xl shrink-0"
            >
              إعادة المحاولة 🔄
            </Button>
          </div>
        )}

        {/* Not eligible: less than 5 modifications */}
        {!analysis && !loading && !errorMsg && eligibility.status === 'too_few_records' && (
          <div className="p-5 rounded-2xl border border-border/70 bg-muted/30 space-y-3">
            <div className="flex items-center justify-between text-xs font-bold text-muted-foreground">
              <span>جاهزية التحليل الأكاديمي</span>
              <span className="font-extrabold text-foreground">{modificationsCount} من 5 تعديلات</span>
            </div>
            <Progress value={Math.min(100, (modificationsCount / 5) * 100)} className="h-2.5 rounded-full" />
            <p className="text-xs text-muted-foreground leading-relaxed">
              💡 يتطلب تفعيل تقرير المستشار التربوي الذكي توفر 5 تعديلات درجات على الأقل في سجل الطالب لرصد نمط الأداء بدقة وموثوقية.
            </p>
          </div>
        )}

        {/* Not eligible: 5-10 modifications but awaiting 7-day maturation */}
        {!analysis && !loading && !errorMsg && eligibility.status === 'needs_time_wait' && (
          <div className="p-5 rounded-2xl border border-amber-500/30 bg-amber-500/10 space-y-2">
            <div className="flex items-center gap-2 text-amber-700 dark:text-amber-400 font-bold text-xs sm:text-sm">
              <Clock className="h-4 w-4" />
              <span>جاري تجميع المؤشرات الأكاديمية الأسبوعية</span>
            </div>
            <p className="text-xs text-muted-foreground leading-relaxed">
              {eligibility.message}
            </p>
          </div>
        )}

        {/* Ready to generate first analysis */}
        {!analysis && !loading && !errorMsg && eligibility.eligible && (
          <div className="p-6 rounded-2xl border-2 border-primary/30 bg-gradient-to-b from-primary/[0.05] to-transparent text-center space-y-3 shadow-inner">
            <div className="flex justify-center gap-2">
              <Badge variant="outline" className="bg-background text-primary border-primary/40 text-xs font-bold py-1 px-3">
                {modificationsCount > 10 ? 'أكثر من 10 تعديلات مسجلة جاهزة' : `${modificationsCount} تعديلات مسجلة جاهزة`}
              </Badge>
            </div>
            <p className="text-sm sm:text-base font-extrabold text-foreground">مؤشرات الأداء جاهزة الآن لإنشاء تقرير المرآة الأكاديمية</p>
            <p className="text-xs text-muted-foreground max-w-lg mx-auto leading-relaxed">
              اضغط على الزر أدناه لتوليد تقرير تشخيصي متكامل يوضح المواد المتراجعة والمتميزة وتوجيهات عملية لولي الأمر (تقرير واحد أسبوعياً).
            </p>
            <Button
              onClick={runAnalysis}
              className="gap-2 rounded-xl text-xs sm:text-sm font-bold shadow-md shadow-primary/25 bg-primary hover:bg-primary/90 h-10 px-5"
            >
              <Sparkles className="h-4 w-4" />
              توليد التقرير الذكي الآن
            </Button>
          </div>
        )}

        {/* Render Analysis Results with Rich Formatting */}
        {analysis && isExpanded && (
          <div className="space-y-4 pt-1">
            {/* KPI Metric Summary Bar */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 p-3 rounded-2xl bg-muted/40 border border-border/60">
              <div className="flex items-center gap-2.5 p-2 rounded-xl bg-card border border-border/40 shadow-2xs">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary shrink-0">
                  <TrendingUp className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-[10px] text-muted-foreground font-semibold">نسبة المواظبة</p>
                  <p className="text-xs sm:text-sm font-extrabold text-foreground">
                    {attendanceStats.attendanceRate}%
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2.5 p-2 rounded-xl bg-card border border-border/40 shadow-2xs">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 shrink-0">
                  <FileCheck className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-[10px] text-muted-foreground font-semibold">التعديلات المرصودة</p>
                  <p className="text-xs sm:text-sm font-extrabold text-foreground">
                    {modificationsCount} تعديلاً
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2.5 p-2 rounded-xl bg-card border border-border/40 shadow-2xs">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 shrink-0">
                  <Calendar className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-[10px] text-muted-foreground font-semibold">تاريخ الصدور</p>
                  <p className="text-xs sm:text-sm font-extrabold text-foreground">
                    {new Date(analysis.generatedAt).toLocaleDateString('ar-SA')}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2.5 p-2 rounded-xl bg-card border border-border/40 shadow-2xs">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400 shrink-0">
                  <Clock className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-[10px] text-muted-foreground font-semibold">التقرير القادم</p>
                  <p className="text-xs sm:text-sm font-extrabold text-foreground">
                    {isWithinWeeklyCooldown ? `بعد ${remainingDays} أيام` : 'متاح الآن'}
                  </p>
                </div>
              </div>
            </div>

            {/* Rich Formatted Markdown Content with Bespoke Themed Cards */}
            <RichMarkdownText content={analysis.analysisText} />
          </div>
        )}
      </CardContent>
    </Card>
  );
}
