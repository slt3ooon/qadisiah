import { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Wrench, Sparkles, RefreshCw, Trophy, XCircle, ShieldAlert, BookOpen, Filter, Play, Save, Clock, Users, ArrowRight, LayoutGrid } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Header } from '@/components/Header';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { SCHOOL_STUDENT_TABLE, supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { subjectsByLevel, formatTeacherClass, matchesTeacherClass } from '@/lib/schoolConfig';
import { enqueueOfflineAction } from '@/lib/offlineSync';
import { getLocalDateISO } from '@/lib/date';

interface StudentItem {
  id: string;
  full_name: string;
  grade: string;
  class: string;
}

interface UserProfile {
  name: string;
  role: 'teacher' | 'principal' | 'school' | 'student';
  id?: string;
  teacher_db_id?: string;
  school_id?: string;
  national_id?: string;
  subjects?: string[];
  classes?: string[];
}

const DEFAULT_GRADE_COMPONENTS = [
  'المشاركة الصفية',
  'الواجبات والمهام',
  'السلوك والمواظبة',
  'الاختبارات والتقييم الشفهي',
  'الأنشطة المدرسية',
];

const WHEEL_COLORS = [
  '#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', 
  '#ec4899', '#06b6d4', '#84cc16', '#f97316', '#6366f1',
  '#14b8a6', '#d97706', '#0284c7', '#7c3aed', '#db2777'
];

export default function ToolsPage() {
  const navigate = useNavigate();
  const { toast } = useToast();

  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isAccessDenied, setIsAccessDenied] = useState(false);

  // معرف الأداة النشطة حالياً (null تعني عرض قائمة جميع الأدوات)
  const [activeToolId, setActiveToolId] = useState<string | null>(null);

  // الطلاب والمواد والبنود
  const [allStudents, setAllStudents] = useState<StudentItem[]>([]);
  const [availableSubjects, setAvailableSubjects] = useState<string[]>([]);
  const [gradeComponents, setGradeComponents] = useState<string[]>(DEFAULT_GRADE_COMPONENTS);
  const [componentsMaxMap, setComponentsMaxMap] = useState<Record<string, number>>({});
  const [selectedClass, setSelectedClass] = useState<string>('');
  const [selectedSubject, setSelectedSubject] = useState<string>('');

  // استبعاد الطلاب مؤقتاً أثناء التدوير
  const [excludedIds, setExcludedIds] = useState<string[]>([]);

  // حالة العجلة
  const [isSpinning, setIsSpinning] = useState(false);
  const [selectedStudent, setSelectedStudent] = useState<StudentItem | null>(null);
  const [wheelRotation, setWheelRotation] = useState<number>(0);
  
  // خيارات التقييم للطالب الفائز
  const [selectedComponent, setSelectedComponent] = useState<string>(DEFAULT_GRADE_COMPONENTS[0]);
  const [pointsToAdd, setPointsToAdd] = useState<number>(1);
  const [customGradeNotes, setCustomGradeNotes] = useState<string>('');
  const [isSaving, setIsSaving] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // 1. فحص الصلاحيات والجلسة
  useEffect(() => {
    let isMounted = true;

    async function checkAuth() {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session) {
          toast({ title: 'تنبيه', description: 'يرجى تسجيل الدخول أولاً', variant: 'destructive' });
          navigate('/auth?type=teacher', { replace: true });
          return;
        }

        const userId = session.user.id;
        const { data: roleData } = await supabase
          .from('user_roles')
          .select('role, school_id')
          .eq('user_id', userId)
          .maybeSingle();

        const role = roleData?.role as 'teacher' | 'principal' | 'school' | 'student' | undefined;

        // إذا كان طالب: طرد فوري وإغلاق الصفحة
        if (role === 'student') {
          if (isMounted) {
            setIsAccessDenied(true);
            setIsLoading(false);
          }
          toast({ 
            title: 'غير مصرح 🚫', 
            description: 'صفحة الأدوات مخصصة للمعلمين وإدارة المدرسة فقط.', 
            variant: 'destructive' 
          });
          navigate('/student-dashboard-new', { replace: true });
          return;
        }

        let schoolId = roleData?.school_id;

        // جلب ملف الشخصي
        const { data: profile } = await supabase
          .from('profiles')
          .select('full_name, national_id')
          .eq('user_id', userId)
          .maybeSingle();

        let name = profile?.full_name || 'مستخدم المدرسة';
        let teacherDbId: string | undefined;
        let teacherSubjects: string[] = [];
        let teacherClasses: string[] = [];

        if (profile?.national_id) {
          const { data: teacherData } = await supabase
            .from('teachers')
            .select('*')
            .eq('national_id', profile.national_id)
            .maybeSingle();

          if (teacherData) {
            teacherDbId = teacherData.id;
            if (!schoolId) schoolId = teacherData.school_id;
            name = teacherData.full_name;
            teacherSubjects = teacherData.subjects || [];
            teacherClasses = teacherData.classes || [];
          }
        }

        // جلب بيانات المدرسة والمواد والبنود
        let subList: string[] = teacherSubjects;
        let compList: any[] = [];

        if (schoolId) {
          const { data: schoolData } = await supabase
            .from('schools')
            .select('school_level')
            .eq('id', schoolId)
            .maybeSingle();

          const lvl = schoolData?.school_level;
          if (lvl) {
            const levelSubs = subjectsByLevel[lvl as keyof typeof subjectsByLevel] || [];
            subList = teacherSubjects.length > 0 ? teacherSubjects : levelSubs;

            const { data: compsData } = await (supabase
              .from('grade_components' as any)
              .select('name, max_grade, school_level, subjects')
              .eq('school_level', lvl)
              .order('sort_order', { ascending: true }) as any);

            if (compsData && compsData.length > 0) {
              compList = compsData;
            }
          }

          // جلب الطلاب وتقييدهم بالفصول المسندة للمعلم
          const { data: studentsData } = await supabase
            .from(SCHOOL_STUDENT_TABLE)
            .select('id, full_name, grade, class')
            .eq('school_id', schoolId)
            .order('full_name');

          let filteredStudents = studentsData || [];
          if (role === 'teacher' && teacherClasses.length > 0) {
            filteredStudents = filteredStudents.filter(s =>
              teacherClasses.some(tc => matchesTeacherClass(s.grade, s.class, tc))
            );
          }

          if (isMounted) {
            setAllStudents(filteredStudents);
          }
        }

        // جلب البنود العامة في حال عدم العثور على بنود للمرحلة
        if (compList.length === 0) {
          const { data: allComps } = await (supabase
            .from('grade_components' as any)
            .select('name, max_grade, school_level, subjects')
            .order('sort_order', { ascending: true }) as any);
          if (allComps && allComps.length > 0) {
            compList = allComps;
          }
        }

        if (compList.length > 0) {
          const compNames = Array.from(new Set(compList.map((c: any) => c.name).filter(Boolean)));
          const maxMap: Record<string, number> = {};
          compList.forEach((c: any) => {
            if (c.name) maxMap[c.name] = Number(c.max_grade) || 10;
          });
          if (isMounted) {
            setGradeComponents(compNames);
            setComponentsMaxMap(maxMap);
            if (compNames.length > 0) setSelectedComponent(compNames[0]);
          }
        }

        if (subList.length === 0) {
          subList = ['المشاركة الصفية', 'السلوك والمواظبة', 'الواجبات'];
        }

        if (isMounted) {
          setUserProfile({
            id: userId,
            teacher_db_id: teacherDbId,
            name,
            role: role || 'teacher',
            school_id: schoolId,
            national_id: profile?.national_id,
            subjects: teacherSubjects,
            classes: teacherClasses,
          });
          setAvailableSubjects(subList);
          if (subList.length > 0) setSelectedSubject(subList[0]);
          setIsLoading(false);
        }

      } catch (err) {
        console.error('Error in auth check:', err);
        if (isMounted) setIsLoading(false);
      }
    }

    checkAuth();
    return () => { isMounted = false; };
  }, [navigate, toast]);

  // الفصول المتاحة للتصفية (للمعلم تكون فصوله المسندة فقط)
  const classOptions = useMemo(() => {
    if (userProfile?.role === 'teacher' && userProfile?.classes && userProfile.classes.length > 0) {
      return userProfile.classes.map(tc => formatTeacherClass(tc));
    }
    const set = new Set<string>();
    allStudents.forEach(s => {
      if (s.grade && s.class) set.add(`${s.grade} - ${s.class}`);
    });
    return Array.from(set).sort();
  }, [allStudents, userProfile]);

  // الضبط التلقائي للفصل الأول عند تجهيز الخيارات
  useEffect(() => {
    if (classOptions.length > 0 && (!selectedClass || !classOptions.includes(selectedClass))) {
      setSelectedClass(classOptions[0]);
    }
  }, [classOptions, selectedClass]);

  // الطلاب المتاحون للعجلة (حسب الفصل المحدد والاستبعاد المؤقت)
  const activeStudents = useMemo(() => {
    let list = allStudents;
    if (selectedClass) {
      list = list.filter(s => {
        const rawLabel = `${s.grade} - ${s.class}`;
        const formattedLabel = `${s.grade} - فصل ${s.class}`;
        return rawLabel === selectedClass || formattedLabel === selectedClass || (selectedClass.includes(s.grade) && selectedClass.includes(s.class));
      });
    }
    return list.filter(s => !excludedIds.includes(s.id));
  }, [allStudents, selectedClass, excludedIds]);

  // 2. رسم العجلة الدوارة على الـ Canvas عند فتح الأداة
  const drawWheel = useCallback((rotationAngle: number) => {
    if (activeToolId !== 'wheel') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const width = canvas.width;
    const height = canvas.height;
    const centerX = width / 2;
    const centerY = height / 2;
    const radius = Math.min(centerX, centerY) - 15;

    ctx.clearRect(0, 0, width, height);

    if (activeStudents.length === 0) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(centerX, centerY, radius, 0, 2 * Math.PI);
      ctx.fillStyle = '#1e293b';
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#3b82f6';
      ctx.stroke();

      ctx.fillStyle = '#94a3b8';
      ctx.font = 'bold 16px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('لا يوجد طلاب متاحون', centerX, centerY);
      ctx.restore();
      return;
    }

    const numSlices = activeStudents.length;
    const sliceAngle = (2 * Math.PI) / numSlices;

    ctx.save();
    ctx.translate(centerX, centerY);

    // رسم القطاعات
    for (let i = 0; i < numSlices; i++) {
      const startAngle = i * sliceAngle + rotationAngle;
      const endAngle = (i + 1) * sliceAngle + rotationAngle;
      const color = WHEEL_COLORS[i % WHEEL_COLORS.length];

      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, radius, startAngle, endAngle);
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();

      ctx.lineWidth = 2;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.4)';
      ctx.stroke();

      ctx.save();
      const textAngle = startAngle + sliceAngle / 2;
      ctx.rotate(textAngle);
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffffff';
      
      const fontSize = numSlices > 25 ? 10 : numSlices > 15 ? 12 : 14;
      ctx.font = `bold ${fontSize}px Cairo, sans-serif`;
      
      const name = activeStudents[i].full_name;
      const shortName = name.length > 18 ? name.slice(0, 16) + '..' : name;
      ctx.fillText(shortName, radius - 25, 0);
      ctx.restore();
    }

    // الدائرة المركزية
    ctx.beginPath();
    ctx.arc(0, 0, 32, 0, 2 * Math.PI);
    ctx.fillStyle = '#0f172a';
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#3b82f6';
    ctx.stroke();

    ctx.fillStyle = '#f59e0b';
    ctx.font = 'bold 20px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('🎯', 0, 2);

    ctx.restore();

    // رسم المؤشر العلوي
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(centerX - 14, centerY - radius - 10);
    ctx.lineTo(centerX + 14, centerY - radius - 10);
    ctx.lineTo(centerX, centerY - radius + 15);
    ctx.closePath();
    ctx.fillStyle = '#ef4444';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
    ctx.restore();

  }, [activeStudents, activeToolId]);

  // إعادة رسم العجلة عند فتح الأداة أو الدوران
  useEffect(() => {
    if (activeToolId === 'wheel') {
      const timer = setTimeout(() => {
        drawWheel(wheelRotation);
      }, 50);
      return () => clearTimeout(timer);
    }
  }, [drawWheel, wheelRotation, activeToolId]);

  // 3. تدوير العجلة لترشيح طالب عشوائياً
  const spinWheel = () => {
    if (isSpinning || activeStudents.length === 0) return;

    setIsSpinning(true);
    setSelectedStudent(null);

    const winnerIndex = Math.floor(Math.random() * activeStudents.length);
    const numSlices = activeStudents.length;
    const sliceAngle = (2 * Math.PI) / numSlices;

    const pointerAngle = -Math.PI / 2;
    const winnerSliceCenter = winnerIndex * sliceAngle + sliceAngle / 2;
    
    const extraRotations = 6 * 2 * Math.PI;
    const targetRotation = pointerAngle - winnerSliceCenter + extraRotations;

    const startRotation = wheelRotation % (2 * Math.PI);
    const totalRotationChange = targetRotation - startRotation;
    
    const startTime = performance.now();
    const duration = 4000;

    const animate = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(elapsed / duration, 1);
      
      const easeOut = 1 - Math.pow(1 - progress, 3);
      const currentRotation = startRotation + totalRotationChange * easeOut;

      setWheelRotation(currentRotation);

      if (progress < 1) {
        requestAnimationFrame(animate);
      } else {
        setIsSpinning(false);
        const winner = activeStudents[winnerIndex];
        setSelectedStudent(winner);

        toast({
          title: `🎉 وقع الاختيار على: ${winner.full_name}`,
          description: 'حدد البند ومقدار الدرجات المراد إضافتها ثم احفظ التقييم.',
        });
      }
    };

    requestAnimationFrame(animate);
  };

  // 4. حفظ التقييم في البند المحدد مباشرة (مع إضافة الدرجة على الرصيد السابق للطالب)
  const handleSaveGrade = async (gradeValue: number) => {
    if (!selectedStudent || !userProfile || !selectedSubject) {
      toast({ title: 'خطأ', description: 'يرجى التأكد من اختيار مادة وطالب', variant: 'destructive' });
      return;
    }

    setIsSaving(true);
    try {
      const today = getLocalDateISO();
      const targetReason = selectedComponent || 'المشاركة الصفية';

      // جلب آخر تقييم مسبق للطالب في هذا البند والمادة لحساب الدرجة التراكمية الصحيحة
      const { data: existingRecs } = await supabase
        .from('grade_records')
        .select('current_grade, max_grade')
        .eq('student_id', selectedStudent.id)
        .eq('subject', selectedSubject)
        .eq('reason', targetReason)
        .order('created_at', { ascending: false })
        .limit(1);

      let prevGrade = 0;
      let componentMax = componentsMaxMap[targetReason] || 10;

      if (existingRecs && existingRecs.length > 0) {
        prevGrade = Number(existingRecs[0].current_grade) || 0;
        componentMax = Number(existingRecs[0].max_grade) || componentMax;
      } else if (!componentsMaxMap[targetReason]) {
        // جلب النهاية العظمى للبند من قاعدة البيانات كخيار احتياطي
        const { data: compInfo } = await (supabase
          .from('grade_components' as any)
          .select('max_grade')
          .eq('name', targetReason)
          .limit(1) as any);
        if (compInfo && compInfo.length > 0 && compInfo[0].max_grade) {
          componentMax = Number(compInfo[0].max_grade);
        }
      }

      const newCumulativeGrade = Math.min(componentMax, Math.max(0, prevGrade + gradeValue));
      const defaultNote = gradeValue > 0 
        ? `إضافة +${gradeValue} درجة في ${targetReason} (الرصيد السابق: ${prevGrade} ← الجديد: ${newCumulativeGrade})` 
        : `لم يجب عند السؤال العشوائي في ${targetReason}`;

      const row = {
        student_id: selectedStudent.id,
        teacher_id: userProfile.teacher_db_id || null,
        subject: selectedSubject,
        date: today,
        original_grade: prevGrade,
        current_grade: newCumulativeGrade,
        max_grade: componentMax,
        adjustment: gradeValue,
        reason: targetReason,
        notes: customGradeNotes.trim() || defaultNote,
      };

      if (!navigator.onLine) {
        await enqueueOfflineAction(
          'GRADE_INSERT',
          row,
          `تقييم ${selectedStudent.full_name} (+${gradeValue} في ${targetReason})`
        );
        toast({
          title: 'تم التقييم أوفلاين 📶',
          description: `الطالب: ${selectedStudent.full_name} • حُفظ التقييم محلياً وسيجري رفعه تلقائياً.`,
        });
        setExcludedIds(prev => [...prev, selectedStudent.id]);
        setSelectedStudent(null);
        setCustomGradeNotes('');
        setIsSaving(false);
        return;
      }

      const { error } = await supabase.from('grade_records').insert([row]);
      if (error) throw error;

      toast({
        title: 'تم تسجيل التقييم بنجاح ✅',
        description: `الطالب: ${selectedStudent.full_name} • ${selectedSubject} • ${targetReason}: (+${gradeValue} درجة) أصبح الإجمالي ${newCumulativeGrade}/${componentMax}`,
      });

      setExcludedIds(prev => [...prev, selectedStudent.id]);
      setSelectedStudent(null);
      setCustomGradeNotes('');
    } catch (err: any) {
      const isNetError = !navigator.onLine || String(err?.message || '').toLowerCase().includes('failed to fetch');
      if (isNetError && selectedStudent) {
        const targetReason = selectedComponent || 'المشاركة الصفية';
        const row = {
          student_id: selectedStudent.id,
          teacher_id: userProfile?.teacher_db_id || null,
          subject: selectedSubject,
          date: getLocalDateISO(),
          original_grade: 0,
          current_grade: pointsToAdd,
          max_grade: 10,
          adjustment: pointsToAdd,
          reason: targetReason,
          notes: customGradeNotes.trim() || `تقييم عجلة الاختيار العشوائي (+${pointsToAdd})`,
        };
        await enqueueOfflineAction('GRADE_INSERT', row, `تقييم ${selectedStudent.full_name}`);
        toast({
          title: 'تم التقييم أوفلاين 📶',
          description: `تعثرت الشبكة. حُفظ التقييم محلياً وسيجري رفعه عند عودة الاتصال.`,
        });
        setExcludedIds(prev => [...prev, selectedStudent.id]);
        setSelectedStudent(null);
        setCustomGradeNotes('');
      } else {
        console.error('Error saving grade:', err);
        toast({ title: 'خطأ في الحفظ', description: err.message || 'تعذر حفظ السجل في قاعدة البيانات', variant: 'destructive' });
      }
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <div className="animate-spin h-10 w-10 border-4 border-primary border-t-transparent rounded-full" />
          <p className="text-sm text-muted-foreground animate-pulse">جاري التحقق وتجهيز الأدوات...</p>
        </div>
      </div>
    );
  }

  if (isAccessDenied) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4">
        <Card variant="glass" className="max-w-md text-center p-6 border-destructive/30">
          <ShieldAlert className="mx-auto h-12 w-12 text-destructive mb-3" />
          <CardTitle className="text-xl text-destructive mb-2">غير مصرح بالدخول</CardTitle>
          <CardDescription className="mb-4">هذه الصفحة مخصصة لمدير المدرسة والمعلمين فقط.</CardDescription>
          <Button onClick={() => navigate('/student-dashboard-new')}>العودة للوحة الطالب</Button>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background pb-12">
      <Header user={userProfile ? { name: userProfile.name, role: userProfile.role } : undefined} />

      <div className="container max-w-6xl py-8 px-4 sm:px-6">
        
        {/* شريط العنوان وزر العودة */}
        <div className="mb-8 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div>
            <h1 className="flex items-center gap-3 text-2xl sm:text-3xl font-extrabold tracking-tight text-foreground">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <Wrench className="h-6 w-6" />
              </div>
              أدوات التقييم والتفاعل المدرسي
            </h1>
            <p className="text-sm text-muted-foreground mt-1">
              اختر الأداة المناسبة لتقييم وتفاعل الفصل من قائمة الأدوات المتاحة
            </p>
          </div>

          {activeToolId && (
            <Button
              variant="outline"
              onClick={() => setActiveToolId(null)}
              className="gap-2 self-start md:self-auto font-bold border-primary/30 text-primary hover:bg-primary/5 shadow-sm"
            >
              <ArrowRight className="h-4 w-4" />
              العودة لقائمة جميع الأدوات
            </Button>
          )}
        </div>

        {/* 1. قائمة جميع الأدوات المطوية في البداية (عند عدم اختيار أداة) */}
        {!activeToolId ? (
          <div className="space-y-6 animate-fade-in">
            <div className="flex items-center gap-2 text-sm font-semibold text-muted-foreground border-b border-border/40 pb-3">
              <LayoutGrid className="h-4 w-4 text-primary" />
              <span>الأدوات المتاحة للمعلم والمعلمة:</span>
            </div>

            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {/* بطاقة أداة: العجلة العشوائية للطلاب */}
              <Card className="group relative overflow-hidden border-2 border-primary/30 bg-card hover:border-primary transition-all duration-300 shadow-md hover:shadow-xl rounded-2xl flex flex-col justify-between">
                <div className="h-1.5 gradient-primary w-full" />
                <CardHeader className="pt-6">
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-500 group-hover:scale-110 transition-transform duration-300">
                      <Trophy className="h-7 w-7" />
                    </div>
                    <Badge variant="outline" className="bg-emerald-500/10 text-emerald-600 border-emerald-500/30 font-bold text-xs px-2.5 py-1">
                      مفعلة ✅
                    </Badge>
                  </div>
                  <CardTitle className="text-xl font-bold text-foreground">
                    العجلة العشوائية للطلاب
                  </CardTitle>
                  <CardDescription className="text-xs leading-relaxed text-muted-foreground mt-2">
                    اختيار طالب عشوائياً بالسؤال التفاعلي وتمرير الدرجات والمشاركات مباشرة في قاعدة البيانات.
                  </CardDescription>
                </CardHeader>
                
                <CardContent className="pb-6 pt-2">
                  <Button 
                    variant="hero" 
                    size="lg"
                    onClick={() => setActiveToolId('wheel')}
                    className="w-full gap-2 font-bold shadow-md hover:gap-3 transition-all duration-200"
                  >
                    <Play className="h-5 w-5 fill-current" />
                    فتح الأداة 🎡
                  </Button>
                </CardContent>
              </Card>
            </div>
          </div>
        ) : (
          /* 2. واجهة أداة العجلة العشوائية المفتوحة بالكامل */
          <div className="animate-fade-in space-y-6">
            
            {/* شريط توضيحي للأداة المفتوحة */}
            <div className="flex items-center justify-between p-4 rounded-2xl bg-primary/10 border border-primary/20">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary text-white">
                  <Trophy className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-foreground">العجلة العشوائية للطلاب</h2>
                  <p className="text-xs text-muted-foreground">قم بتحديد الفصل والمادة ثم اضغط على زر تدوير العجلة</p>
                </div>
              </div>

              <Button
                variant="ghost"
                size="sm"
                onClick={() => setActiveToolId(null)}
                className="gap-2 text-xs font-semibold text-muted-foreground hover:text-foreground"
              >
                طي الأداة ✖
              </Button>
            </div>

            <div className="grid gap-8 lg:grid-cols-12">
              {/* الجانب الأيمن: أدوات التصفية والتحكم */}
              <div className="space-y-6 lg:col-span-4">
                <Card className="border-border/60 shadow-sm">
                  <CardHeader className="pb-4">
                    <CardTitle className="flex items-center gap-2 text-lg font-bold">
                      <Filter className="h-5 w-5 text-primary" />
                      إعدادات الفصل والمادة
                    </CardTitle>
                    <CardDescription>حدد الصف والمادة لتجهيز العجلة الدوارة</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    {/* اختيار المادة */}
                    <div className="space-y-2">
                      <Label className="text-sm font-semibold">المادة الدراسية للتقييم</Label>
                      <Select value={selectedSubject} onValueChange={setSelectedSubject}>
                        <SelectTrigger className="w-full">
                          <SelectValue placeholder="اختر المادة" />
                        </SelectTrigger>
                        <SelectContent>
                          {availableSubjects.map(sub => (
                            <SelectItem key={sub} value={sub}>{sub}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    {/* اختيار الفصل */}
                    <div className="space-y-2">
                      <Label className="text-sm font-semibold">اختيار الفصل/الصف</Label>
                      <Select value={selectedClass} onValueChange={setSelectedClass}>
                        <SelectTrigger className="w-full font-medium">
                          <SelectValue placeholder="اختر الفصل" />
                        </SelectTrigger>
                        <SelectContent>
                          {classOptions.map(cls => (
                            <SelectItem key={cls} value={cls}>{cls}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    {/* إحصائيات سريعة */}
                    <div className="rounded-xl border border-border/50 bg-muted/30 p-3 text-xs space-y-1.5">
                      <div className="flex justify-between items-center text-muted-foreground">
                        <span>إجمالي الطلاب المتاحين:</span>
                        <strong className="text-foreground text-sm">{activeStudents.length} طالب</strong>
                      </div>
                      {excludedIds.length > 0 && (
                        <div className="flex justify-between items-center text-amber-600 dark:text-amber-400">
                          <span>الطلاب المستبعدون هذه الحصة:</span>
                          <strong className="text-sm">{excludedIds.length}</strong>
                        </div>
                      )}
                    </div>

                    {/* إعادة تعيين المستبعدين */}
                    {excludedIds.length > 0 && (
                      <Button 
                        variant="outline" 
                        size="sm" 
                        onClick={() => setExcludedIds([])}
                        className="w-full gap-2 text-xs"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        إعادة إدراج جميع الطلاب في العجلة
                      </Button>
                    )}
                  </CardContent>
                </Card>

                {/* بطاقة إرشادات استخدام الأداة */}
                <Card className="border-border/60 bg-primary/5 shadow-sm">
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm font-bold flex items-center gap-2 text-primary">
                      <BookOpen className="h-4 w-4" />
                      كيف تعمل الأداة؟
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="text-xs space-y-2 text-muted-foreground">
                    <p>1. اضغط على زر **تدوير العجلة** ليختار النظام طالباً عشوائياً بشفافية ومرح.</p>
                    <p>2. حدد **البند المراد زيادته** (المشاركة، الواجبات...) ومقدار الدرجات المراد إضافتها.</p>
                    <p>3. يُحفظ التقييم فوراً في **سجلات الدرجات** والمشاركة الخاصة بالمدير والمعلم.</p>
                  </CardContent>
                </Card>
              </div>

              {/* الجانب الأيسر: العجلة الدوارة وبطاقة النتيجة */}
              <div className="space-y-6 lg:col-span-8">
                <Card className="border-border/60 shadow-md overflow-hidden">
                  <CardHeader className="border-b bg-muted/20 pb-4 text-center">
                    <CardTitle className="text-xl font-bold flex items-center justify-center gap-2">
                      <Trophy className="h-5 w-5 text-amber-500" />
                      عجلة الاختيار العشوائي للمشاركة
                    </CardTitle>
                    <CardDescription>اضغط زر التدوير لاختيار طالب عشوائياً والسؤال التفاعلي</CardDescription>
                  </CardHeader>

                  <CardContent className="p-3.5 sm:p-6 flex flex-col items-center justify-center space-y-6">
                    {/* الـ Canvas الخاص بالعجلة */}
                    <div className="relative flex items-center justify-center p-1 sm:p-2 w-full max-w-[380px]">
                      <canvas 
                        ref={canvasRef} 
                        width={380} 
                        height={380} 
                        className="max-w-full h-auto drop-shadow-lg transition-transform duration-200"
                      />
                    </div>

                    {/* زر تدوير العجلة */}
                    <Button 
                      size="lg"
                      onClick={spinWheel}
                      disabled={isSpinning || activeStudents.length === 0}
                      className="w-full sm:w-auto gap-3 px-8 py-6 text-lg font-bold shadow-lg hover:scale-105 active:scale-95 transition-all duration-200 rounded-2xl"
                    >
                      {isSpinning ? (
                        <>
                          <RefreshCw className="h-6 w-6 animate-spin text-white" />
                          جاري تدوير العجلة...
                        </>
                      ) : (
                        <>
                          <Play className="h-6 w-6 fill-current text-white" />
                          تدوير العجلة 🎡
                        </>
                      )}
                    </Button>

                    {/* بطاقة نتيجة الفائز وإجراءات التقييم المباشر */}
                    {selectedStudent && (
                      <div className="w-full mt-6 rounded-2xl border-2 border-primary/40 bg-card p-4 sm:p-6 shadow-xl animate-fade-in text-right space-y-5">
                        <div className="text-center space-y-1 pb-2 border-b border-border/40">
                          <Badge variant="secondary" className="px-3 py-1 text-xs">
                            الطالب المختار
                          </Badge>
                          <h2 className="text-2xl sm:text-3xl font-extrabold text-primary">
                            {selectedStudent.full_name}
                          </h2>
                          <p className="text-xs text-muted-foreground">
                            {selectedStudent.grade} - فصل {selectedStudent.class} • المادة: <strong className="text-foreground">{selectedSubject}</strong>
                          </p>
                        </div>

                        {/* خيارات تحديد البند ومقدار الدرجات */}
                        <div className="space-y-4 pt-2">
                          <div className="grid gap-4 sm:grid-cols-2">
                            {/* اختيار البند من القائمة المنسدلة */}
                            <div className="space-y-2">
                              <Label className="text-xs font-bold text-foreground flex items-center justify-between">
                                <span>البند المستهدف لإضافة الدرجات:</span>
                                {componentsMaxMap[selectedComponent] && (
                                  <span className="text-primary font-semibold">النهاية العظمى: {componentsMaxMap[selectedComponent]} درجة</span>
                                )}
                              </Label>
                              <Select value={selectedComponent} onValueChange={setSelectedComponent}>
                                <SelectTrigger className="w-full text-sm font-medium">
                                  <SelectValue placeholder="اختر البند" />
                                </SelectTrigger>
                                <SelectContent>
                                  {gradeComponents.map(comp => {
                                    const maxG = componentsMaxMap[comp];
                                    return (
                                      <SelectItem key={comp} value={comp}>
                                        {comp} {maxG ? `(من ${maxG} درجة)` : ''}
                                      </SelectItem>
                                    );
                                  })}
                                </SelectContent>
                              </Select>
                            </div>

                            {/* تحديد مقدار الزيادة */}
                            <div className="space-y-2">
                              <Label className="text-xs font-bold text-foreground">
                                مقدار الدرجات المراد إضافتها:
                              </Label>
                              <div className="flex items-center gap-2">
                                <Input 
                                  type="number"
                                  min="0"
                                  max="100"
                                  value={pointsToAdd}
                                  onChange={(e) => setPointsToAdd(Math.max(0, Number(e.target.value)))}
                                  className="font-mono text-center font-bold text-base"
                                />
                                <span className="text-xs text-muted-foreground shrink-0">درجة</span>
                              </div>
                            </div>
                          </div>

                          {/* أزرار سريعة لمقدار الزيادة */}
                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            <span className="text-xs text-muted-foreground ml-2">اختيار سريع:</span>
                            {[1, 2, 5, 10].map((pts) => (
                              <Button
                                key={pts}
                                type="button"
                                variant={pointsToAdd === pts ? "default" : "outline"}
                                size="sm"
                                onClick={() => setPointsToAdd(pts)}
                                className="h-8 px-3 text-xs font-bold"
                              >
                                +{pts} {pts === 1 ? 'درجة' : 'درجات'}
                              </Button>
                            ))}
                          </div>

                          {/* حقل ملاحظة إضافية اختياري */}
                          <div className="space-y-1.5 pt-1">
                            <Label className="text-xs text-muted-foreground">سبب الزيادة / ملاحظات المعلم (اختياري):</Label>
                            <Input 
                              placeholder="مثال: إجابة ممتازة وسريعة على السؤال..."
                              value={customGradeNotes}
                              onChange={(e) => setCustomGradeNotes(e.target.value)}
                              className="text-xs"
                            />
                          </div>

                          {/* أزرار الحفظ الرئيسية */}
                          <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5 pt-3 border-t border-border/40">
                            <Button 
                              variant="outline" 
                              disabled={isSaving}
                              onClick={() => handleSaveGrade(0)}
                              className="gap-2 text-xs font-semibold text-destructive hover:bg-destructive/10 h-10 justify-center rounded-xl"
                            >
                              <XCircle className="h-4 w-4" />
                              لم يجب (0)
                            </Button>

                            <Button 
                              variant="hero" 
                              size="lg"
                              disabled={isSaving}
                              onClick={() => handleSaveGrade(pointsToAdd)}
                              className="gap-2 font-bold px-6 shadow-md h-12 justify-center rounded-xl text-sm"
                            >
                              <Save className="h-5 w-5" />
                              حفظ التقييم (+{pointsToAdd} درجة في {selectedComponent})
                            </Button>
                          </div>
                        </div>
                      </div>
                    )}
                  </CardContent>
                </Card>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
