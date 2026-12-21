import { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import { AttendanceChoices, StudentAvatar } from '@/features/school-life/AttendanceChoices';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Search, Download, Check, X, Clock, ChevronLeft, ChevronRight, MessageCircle, Filter, Loader2, Calendar, AlertTriangle, LayoutGrid, Table } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { CustomDatePicker } from '@/components/CustomDatePicker';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { useNavigate } from 'react-router-dom';
import { enqueueOfflineAction } from '@/lib/offlineSync';
import { checkDateHoliday, fetchSchoolTermSettings, getSchoolTermSettings, fetchSystemHolidays, getActiveTermId, SchoolTermsConfig, HolidayInfo } from '@/lib/termConfig';
import { getLocalDateISO } from '@/lib/date';


interface StudentData {
  id: string;
  full_name: string;
  grade: string;
  class: string;
  user_id?: string | null;
}

interface AttendanceRecord {
  id: string;
  student_id: string;
  date: string;
  status: string;
  notes: string | null;
}

interface AttendanceSheetProps {
  students: StudentData[];
  teacherId: string;
  schoolId?: string;
  onSave?: () => void;
  readOnly?: boolean;
  showChatIcon?: boolean;
}

export function AttendanceSheet({ students, teacherId, schoolId, onSave, readOnly = false, showChatIcon = false }: AttendanceSheetProps) {
  const navigate = useNavigate();
  const [selectedMonth, setSelectedMonth] = useState(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  });

  const [searchQuery, setSearchQuery] = useState('');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [gradeFilter, setGradeFilter] = useState('all');
  const [classFilter, setClassFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'has_absent' | 'has_late' | 'full_present'>('all');
  const [viewMode, setViewMode] = useState<'cards' | 'table'>(() => typeof window !== 'undefined' && window.innerWidth < 768 ? 'cards' : 'table');

  // Export Modal state (For Date Range export)
  const [isExportDialogOpen, setIsExportDialogOpen] = useState(false);
  const [exportScope, setExportScope] = useState<'full_year' | 'current_term' | 'specific_term' | 'custom_range' | 'current_month'>('full_year');
  const [exportTermId, setExportTermId] = useState<string>('term_1');
  const [exportCustomStartDate, setExportCustomStartDate] = useState<string>('');
  const [exportCustomEndDate, setExportCustomEndDate] = useState<string>('');
  const [isExporting, setIsExporting] = useState(false);

  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [todayAbsent, setTodayAbsent] = useState<Set<string>>(new Set());
  const [todayLate, setTodayLate] = useState<Set<string>>(new Set());
  const [termsConfig, setTermsConfig] = useState<SchoolTermsConfig | null>(null);
  const [systemHolidays, setSystemHolidays] = useState<HolidayInfo[]>([]);
  const { toast } = useToast();
  const scrollRef = useRef<HTMLDivElement>(null);

  const today = getLocalDateISO();

  useEffect(() => {
    fetchSystemHolidays().then(setSystemHolidays);
    if (schoolId) {
      fetchSchoolTermSettings(schoolId).then(setTermsConfig);
    } else {
      setTermsConfig(getSchoolTermSettings('default'));
    }
  }, [schoolId]);

  const academicYearStart = termsConfig?.academicYearStart || termsConfig?.dates?.term_1?.startDate || '2026-08-23';
  const academicYearEnd = termsConfig?.academicYearEnd || termsConfig?.dates?.term_2?.endDate || '2027-06-30';

  const minMonth = useMemo(() => {
    if (academicYearStart && /^\d{4}-\d{2}/.test(academicYearStart)) {
      return academicYearStart.slice(0, 7);
    }
    return '';
  }, [academicYearStart]);

  const maxMonth = useMemo(() => {
    if (academicYearEnd && /^\d{4}-\d{2}/.test(academicYearEnd)) {
      return academicYearEnd.slice(0, 7);
    }
    return '';
  }, [academicYearEnd]);

  // Adjust default selected month to fall within academic year if necessary
  useEffect(() => {
    if (minMonth && selectedMonth < minMonth) {
      setSelectedMonth(minMonth);
    } else if (maxMonth && selectedMonth > maxMonth) {
      setSelectedMonth(maxMonth);
    }
  }, [minMonth, maxMonth, selectedMonth]);

  const todayHoliday = useMemo(() => {
    return checkDateHoliday(today, termsConfig || undefined, systemHolidays);
  }, [today, termsConfig, systemHolidays]);

  // Ensure scroll is ALWAYS pinned to Student Names (Right edge in RTL)
  useEffect(() => {
    const scrollToStart = () => {
      const el = scrollRef.current;
      if (!el) return;
      el.scrollLeft = 0;
    };
    scrollToStart();
    const timer = setTimeout(scrollToStart, 50);
    const animId = requestAnimationFrame(scrollToStart);
    return () => {
      clearTimeout(timer);
      cancelAnimationFrame(animId);
    };
  }, [selectedMonth, students.length]);

  // Parse month
  const [year, month] = selectedMonth.split('-').map(Number);
  const daysInMonth = new Date(year, month, 0).getDate();
  const days = Array.from({ length: daysInMonth }, (_, i) => i + 1);

  // Extract unique grades & classes for filter dropdowns
  const availableGrades = useMemo(() => {
    const list = students.map(s => s.grade).filter(Boolean);
    return Array.from(new Set(list)).sort();
  }, [students]);

  const availableClasses = useMemo(() => {
    const list = students.map(s => s.class).filter(Boolean);
    return Array.from(new Set(list)).sort();
  }, [students]);

  // Fetch records for this month
  const fetchRecords = useCallback(async () => {
    setIsLoading(true);
    const startDate = `${selectedMonth}-01`;
    const endDate = `${selectedMonth}-${String(daysInMonth).padStart(2, '0')}`;
    const studentIds = students.map(s => s.id);
    if (studentIds.length === 0) { setIsLoading(false); return; }

    const { data, error } = await supabase
      .from('attendance_records')
      .select('*')
      .in('student_id', studentIds)
      .gte('date', startDate)
      .lte('date', endDate);

    if (error) {
      toast({ title: 'تعذر تحميل الحضور', description: error.message, variant: 'destructive' });
      setIsLoading(false);
      return;
    }
    let mergedData = data || [];
    try {
      const localToday = localStorage.getItem(`attendance_local_records_${today}`);
      if (localToday && selectedMonth === today.slice(0, 7)) {
        const localList: any[] = JSON.parse(localToday);
        const remoteIds = new Set(mergedData.filter((r: any) => r.date === today).map((r: any) => r.student_id));
        const localAbsLate = localList
          .filter(l => l.status !== 'present' && !remoteIds.has(l.student_id))
          .map(l => ({
            id: `local-${l.student_id}-${today}`,
            student_id: l.student_id,
            date: today,
            status: l.status,
            notes: null,
            created_at: new Date().toISOString(),
            teacher_id: teacherId || null,
          }));
        mergedData = [...mergedData, ...(localAbsLate as any)];
      }
    } catch {}
    setRecords(mergedData);
    if (selectedMonth === today.slice(0, 7)) {
      const todayRows = mergedData.filter((record) => record.date === today);
      setTodayAbsent(new Set(todayRows.filter((record) => record.status === 'absent').map((record) => record.student_id)));
      setTodayLate(new Set(todayRows.filter((record) => record.status === 'late').map((record) => record.student_id)));
    }
    setIsLoading(false);
  }, [daysInMonth, selectedMonth, students, today, toast]);

  useEffect(() => {
    void fetchRecords();
  }, [fetchRecords]);

  const excusedToday = useMemo(() => new Set(records.filter(row => row.date === today && row.status === 'excused')
    .map(row => row.student_id)), [records, today]);

  // Get status for a student on a specific day
  const getStatus = useCallback((studentId: string, day: number): 'present' | 'absent' | 'late' | 'excused' | null => {
    const dateStr = `${selectedMonth}-${String(day).padStart(2, '0')}`;
    if (dateStr === today) {
      if (todayAbsent.has(studentId)) return 'absent';
      if (todayLate.has(studentId)) return 'late';
    }
    const record = records.find(r => r.student_id === studentId && r.date === dateStr);
    if (record) return record.status as 'absent' | 'late' | 'excused';
    return 'present';
  }, [selectedMonth, today, todayAbsent, todayLate, records]);

  // Count stats for a student (strictly within current academic year bounds)
  const getStudentStats = useCallback((studentId: string) => {
    let absent = 0, late = 0, present = 0;
    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = `${selectedMonth}-${String(d).padStart(2, '0')}`;
      if (dateStr > today) continue;
      if (academicYearStart && dateStr < academicYearStart) continue;
      if (academicYearEnd && dateStr > academicYearEnd) continue;

      const record = records.find(r => r.student_id === studentId && r.date === dateStr);
      if (record) {
        if (record.status === 'absent') absent++;
        else if (record.status === 'late') late++;
        else present++;
      } else {
        if (dateStr === today) {
          if (todayAbsent.has(studentId)) absent++;
          else if (todayLate.has(studentId)) late++;
          else {
            const h = checkDateHoliday(dateStr, termsConfig || undefined, systemHolidays);
            if (!h.isHoliday) present++;
          }
        } else {
          const h = checkDateHoliday(dateStr, termsConfig || undefined, systemHolidays);
          if (!h.isHoliday) present++;
        }
      }
    }
    const total = present + absent + late;
    const attendanceCount = present + late;
    const percentage = total > 0 ? Math.round((attendanceCount / total) * 100) : 0;
    return { absent, late, present, percentage, total };
  }, [daysInMonth, selectedMonth, today, records, todayAbsent, todayLate, termsConfig, systemHolidays, academicYearStart, academicYearEnd]);

  // Filtered students array
  const filteredStudents = useMemo(() => {
    let list = students;

    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      list = list.filter(s => s.full_name.toLowerCase().includes(q));
    }

    if (gradeFilter !== 'all') {
      list = list.filter(s => s.grade === gradeFilter);
    }

    if (classFilter !== 'all') {
      list = list.filter(s => s.class === classFilter);
    }

    if (statusFilter !== 'all') {
      list = list.filter(s => {
        const stats = getStudentStats(s.id);
        if (statusFilter === 'has_absent') return stats.absent > 0;
        if (statusFilter === 'has_late') return stats.late > 0;
        if (statusFilter === 'full_present') return stats.total > 0 && stats.absent === 0 && stats.late === 0;
        return true;
      });
    }

    return [...list].sort((a, b) => a.full_name.localeCompare(b.full_name, 'ar'));
  }, [students, searchQuery, gradeFilter, classFilter, statusFilter, getStudentStats]);

  // Toggle status for today
  const toggleStatus = (studentId: string, type: 'absent' | 'late') => {
    if (readOnly || todayHoliday.isHoliday) return;
    if (type === 'absent') {
      setTodayAbsent(prev => {
        const next = new Set(prev);
        if (next.has(studentId)) next.delete(studentId);
        else { next.add(studentId); setTodayLate(p => { const n = new Set(p); n.delete(studentId); return n; }); }
        return next;
      });
    } else {
      setTodayLate(prev => {
        const next = new Set(prev);
        if (next.has(studentId)) next.delete(studentId);
        else { next.add(studentId); setTodayAbsent(p => { const n = new Set(p); n.delete(studentId); return n; }); }
        return next;
      });
    }
  };

  // Set status directly for mobile card view
  const setStatusToday = (studentId: string, type: 'present' | 'absent' | 'late') => {
    if (readOnly || todayHoliday.isHoliday) return;
    if (type === 'present') {
      setTodayAbsent(prev => { const next = new Set(prev); next.delete(studentId); return next; });
      setTodayLate(prev => { const next = new Set(prev); next.delete(studentId); return next; });
    } else if (type === 'absent') {
      setTodayAbsent(prev => { const next = new Set(prev); next.add(studentId); return next; });
      setTodayLate(prev => { const next = new Set(prev); next.delete(studentId); return next; });
    } else if (type === 'late') {
      setTodayLate(prev => { const next = new Set(prev); next.add(studentId); return next; });
      setTodayAbsent(prev => { const next = new Set(prev); next.delete(studentId); return next; });
    }
  };

  // Quick mark all filtered students as present
  const markAllPresentToday = () => {
    if (readOnly || todayHoliday.isHoliday) return;
    const shown = new Set(filteredStudents.map(student => student.id));
    const keepHidden = (ids: Set<string>) => new Set([...ids].filter(id => !shown.has(id)));
    setTodayAbsent(keepHidden);
    setTodayLate(keepHidden);
    toast({
      title: 'تم تحضير جميع الطلاب كحاضرين 🟢',
      description: `تم رصد ${filteredStudents.length} طالب كحاضر لليوم. يمكنك تحديد الطلاب الغائبين فقط الآن.`,
    });
  };

  // Save attendance
  const saveAttendance = async () => {
    setIsSaving(true);
    try {
      const attendanceRecords = filteredStudents.filter(student => !excusedToday.has(student.id)).map((student) => ({
        student_id: student.id,
        status: todayAbsent.has(student.id) ? 'absent' : todayLate.has(student.id) ? 'late' : 'present',
      }));
      const exceptionsCount = attendanceRecords.filter(({ status }) => status !== 'present').length;

      if (!navigator.onLine) {
        await enqueueOfflineAction(
          'ATTENDANCE_UPSERT',
          { date: today, records: attendanceRecords },
          `رصد حضور ${attendanceRecords.length} طالب (${today})`
        );
        toast({
          title: 'تم الحفظ محلياً أوفلاين 📶',
          description: `سيتم مزامنة الحضور تلقائياً فور توفر شبكة الإنترنت.`,
        });
        setIsSaving(false);
        onSave?.();
        return;
      }

      // A rejected batch must not fall back to deleting and recreating absence rows.
      const { error } = await supabase.rpc('save_attendance_batch' as never, {
        p_date: today,
        p_records: attendanceRecords,
      } as never);
      if (error) {
        toast({ title: 'تعذّر حفظ الحضور. لم يُعتمد الكشف.', variant: 'destructive' });
        return;
      }

      // Always save to localStorage backup for immediate persistence
      try {
        localStorage.setItem(`attendance_local_records_${today}`, JSON.stringify(attendanceRecords));
      } catch {}

      // Update local state directly so UI displays changes immediately
      const studentIds = attendanceRecords.map(s => s.student_id);
      setRecords(prev => {
        const filtered = prev.filter(r => !(r.date === today && studentIds.includes(r.student_id)));
        const newRows = attendanceRecords
          .filter(r => r.status !== 'present')
          .map(r => ({
            id: `local-${r.student_id}-${today}`,
            student_id: r.student_id,
            date: today,
            status: r.status,
            notes: null,
          }));
        return [...filtered, ...newRows];
      });

      toast({ title: 'تم الحفظ بنجاح ✅', description: `تم حفظ الحضور (${exceptionsCount} غياب/تأخر)` });
      await fetchRecords();
      onSave?.();
    } catch (error: any) {
      console.error('Attendance save error:', error);
      // Even on unexpected exception, preserve locally
      const attendanceRecords = filteredStudents.filter(student => !excusedToday.has(student.id)).map((student) => ({
        student_id: student.id,
        status: todayAbsent.has(student.id) ? 'absent' : todayLate.has(student.id) ? 'late' : 'present',
      }));
      await enqueueOfflineAction('ATTENDANCE_UPSERT', { date: today, records: attendanceRecords }, `رصد حضور ${attendanceRecords.length} طالب (${today})`);
      try {
        localStorage.setItem(`attendance_local_records_${today}`, JSON.stringify(attendanceRecords));
      } catch {}
      toast({
        title: 'تم الحفظ محلياً بنجاح ✅',
        description: `تم حفظ كشف الحضور محلياً بنجاح وسيجري رفعه ومزامنته تلقائياً.`,
      });
      onSave?.();
    } finally {
      setIsSaving(false);
    }
  };

  // Button 1: Fast direct Excel export according to CURRENT ACTIVE FILTERS
  const exportFilteredCurrentMonthExcel = async () => {
    if (filteredStudents.length === 0) {
      toast({ title: 'تنبيه ⚠️', description: 'لا يوجد طلاب مطابقين للفلترة الحالية للتصدير', variant: 'destructive' });
      return;
    }

    const activeFiltersText: string[] = [];
    if (gradeFilter !== 'all') activeFiltersText.push(`الصف: ${gradeFilter}`);
    if (classFilter !== 'all') activeFiltersText.push(`الفصل: ${classFilter}`);
    if (statusFilter === 'has_absent') activeFiltersText.push('الحالة: يوجد غياب');
    if (statusFilter === 'has_late') activeFiltersText.push('الحالة: يوجد تأخر');
    if (statusFilter === 'full_present') activeFiltersText.push('الحالة: انضباط كامل');
    if (searchQuery.trim()) activeFiltersText.push(`البحث: ${searchQuery.trim()}`);

    const monthName = new Date(year, month - 1).toLocaleDateString('ar-SA', { month: 'long', year: 'numeric' });
    const filterSummary = activeFiltersText.length > 0
      ? `التصفية النشطة: ${activeFiltersText.join(' | ')}`
      : 'جميع الطلاب (بدون تصفية)';

    const validDays = days.filter(d => {
      const dateStr = `${selectedMonth}-${String(d).padStart(2, '0')}`;
      if (academicYearStart && dateStr < academicYearStart) return false;
      if (academicYearEnd && dateStr > academicYearEnd) return false;
      return true;
    });

    const legendRow = ['رمز الحالة في الكشف:', '✓ : يداوم (حاضر)', '✗ : غائب', '⏰ : متأخر', '🌴 : إجازة/عطلة'];
    const infoRow = [`كشف الحضور والغياب المفلتر - ${monthName}`, '', '', filterSummary];
    const headerRow = ['اسم الطالب', 'الصف', 'الفصل', ...validDays.map(d => String(d)), 'حاضر (✓)', 'غياب (✗)', 'تأخر (⏰)', 'نسبة الانضباط (%)'];

    const rows = filteredStudents.map((student) => {
      const stats = getStudentStats(student.id);
      return [
        student.full_name,
        student.grade || '-',
        student.class || '-',
        ...validDays.map(d => {
          const dateStr = `${selectedMonth}-${String(d).padStart(2, '0')}`;
          if (dateStr > today) return '';
          const status = getStatus(student.id, d);
          return status === 'absent' ? '✗' : status === 'late' ? '⏰' : status === 'excused' ? 'بعذر' : '✓';
        }),
        stats.present,
        stats.absent,
        stats.late,
        stats.total === 0 ? '-' : `${stats.percentage}%`,
      ];
    });

    try {
      const { default: writeXlsxFile } = await import('write-excel-file/browser');
      await writeXlsxFile([legendRow, infoRow, [], headerRow, ...rows], {
        sheet: 'كشف الحضور المفلتر',
      }).toFile(`كشف_الحضور_حسب_التصفية_${monthName}.xlsx`);
      toast({
        title: 'تم تصدير Excel حسب التصفية الحالية ✅',
        description: `تم تصدير كشف الحضور لـ ${filteredStudents.length} طالب.`,
      });
    } catch (error: any) {
      toast({ title: 'خطأ في التصدير', description: error?.message || 'تعذر تصدير الملف', variant: 'destructive' });
    }
  };

  // Button 2: Perform flexible Excel Export across selected DATE RANGE scope
  const executeRangeExport = async () => {
    if (filteredStudents.length === 0) {
      toast({ title: 'تنبيه ⚠️', description: 'لا يوجد طلاب مطابقين للفلترة الحالية للتصدير', variant: 'destructive' });
      return;
    }

    setIsExporting(true);
    try {
      let startDateStr = '';
      let endDateStr = '';
      let scopeLabel = '';

      const activeTermId = getActiveTermId(termsConfig || { termsCount: 2, terms: [], dates: {} });

      if (exportScope === 'current_month') {
        startDateStr = `${selectedMonth}-01`;
        const dInM = new Date(year, month, 0).getDate();
        endDateStr = `${selectedMonth}-${String(dInM).padStart(2, '0')}`;
        scopeLabel = `الشهر الحالي (${monthLabel})`;
      } else if (exportScope === 'full_year') {
        startDateStr = academicYearStart || `${new Date().getFullYear()}-08-24`;
        endDateStr = academicYearEnd || today;
        scopeLabel = `السنة الدراسية كاملة (${termsConfig?.academicYearName || 'السنة الحالية'})`;
      } else if (exportScope === 'current_term') {
        const termDates = termsConfig?.dates?.[activeTermId];
        startDateStr = termDates?.startDate || academicYearStart || `${new Date().getFullYear()}-08-24`;
        endDateStr = termDates?.endDate || today;
        const termName = termsConfig?.terms?.find(t => t.id === activeTermId)?.name || 'الترم الحالي';
        scopeLabel = `الترم الحالي (${termName})`;
      } else if (exportScope === 'specific_term') {
        const termDates = termsConfig?.dates?.[exportTermId];
        if (!termDates?.startDate || !termDates?.endDate) {
          toast({ title: 'تنبيه ⚠️', description: 'تواريخ هذا الترم غير محددة بعد في إعدادات المدرسة', variant: 'destructive' });
          setIsExporting(false);
          return;
        }
        startDateStr = termDates.startDate;
        endDateStr = termDates.endDate;
        const termName = termsConfig?.terms?.find(t => t.id === exportTermId)?.name || exportTermId;
        scopeLabel = `الترم المحدد (${termName})`;
      } else if (exportScope === 'custom_range') {
        if (!exportCustomStartDate || !exportCustomEndDate) {
          toast({ title: 'تنبيه ⚠️', description: 'يرجى اختيار تاريخ البداية والنهاية', variant: 'destructive' });
          setIsExporting(false);
          return;
        }
        if (exportCustomStartDate > exportCustomEndDate) {
          toast({ title: 'تنبيه ⚠️', description: 'تاريخ البداية لا يمكن أن يكون بعد تاريخ النهاية', variant: 'destructive' });
          setIsExporting(false);
          return;
        }
        startDateStr = exportCustomStartDate;
        endDateStr = exportCustomEndDate;
        scopeLabel = `نطاق تواريخ مخصص (${exportCustomStartDate} إلى ${exportCustomEndDate})`;
      }

      // Fetch records for all filtered students within date range
      const studentIds = filteredStudents.map(s => s.id);
      const { data: fetchedRecords, error: fetchErr } = await supabase
        .from('attendance_records')
        .select('*')
        .in('student_id', studentIds)
        .gte('date', startDateStr)
        .lte('date', endDateStr);

      if (fetchErr) throw fetchErr;

      const allRecordsMap = new Map<string, string>();
      (fetchedRecords || []).forEach((r: any) => {
        if (r.student_id && r.date) {
          const dISO = r.date.split('T')[0];
          allRecordsMap.set(`${r.student_id}_${dISO}`, r.status);
        }
      });

      // Generate array of date ISO strings between startDateStr and endDateStr
      const [sy, sm, sd] = startDateStr.split('-').map(Number);
      const [ey, em, ed] = endDateStr.split('-').map(Number);
      const curr = new Date(sy, sm - 1, sd);
      const end = new Date(ey, em - 1, ed);

      const exportDates: string[] = [];
      while (curr <= end) {
        const y = curr.getFullYear();
        const m = String(curr.getMonth() + 1).padStart(2, '0');
        const d = String(curr.getDate()).padStart(2, '0');
        const dISO = `${y}-${m}-${d}`;
        exportDates.push(dISO);
        curr.setDate(curr.getDate() + 1);
      }

      // Active filters summary
      const activeFiltersText: string[] = [];
      if (gradeFilter !== 'all') activeFiltersText.push(`الصف: ${gradeFilter}`);
      if (classFilter !== 'all') activeFiltersText.push(`الفصل: ${classFilter}`);
      if (statusFilter === 'has_absent') activeFiltersText.push('الحالة: يوجد غياب');
      if (statusFilter === 'has_late') activeFiltersText.push('الحالة: يوجد تأخر');
      if (statusFilter === 'full_present') activeFiltersText.push('الحالة: انضباط كامل');
      if (searchQuery.trim()) activeFiltersText.push(`البحث: ${searchQuery.trim()}`);

      const filterSummary = activeFiltersText.length > 0
        ? `التصفية المطبقة: ${activeFiltersText.join(' | ')}`
        : 'جميع الطلاب (بدون تصفية)';

      // Build Excel Rows
      const legendRow = ['رمز الحالة في الكشف:', '✓ : يداوم (حاضر)', '✗ : غائب', '⏰ : متأخر', '🌴 : إجازة/عطلة'];
      const infoRow = [`كشف الحضور والغياب - ${scopeLabel}`, '', '', filterSummary];

      const headerRow = [
        'اسم الطالب',
        'الصف',
        'الفصل',
        ...exportDates,
        'حاضر (✓)',
        'غياب (✗)',
        'تأخر (⏰)',
        'نسبة الانضباط (%)'
      ];

      const rows = filteredStudents.map((student) => {
        let presentCount = 0;
        let absentCount = 0;
        let lateCount = 0;

        const dateCells = exportDates.map((dISO) => {
          if (dISO > today) return '';
          if (academicYearStart && dISO < academicYearStart) return '-';
          if (academicYearEnd && dISO > academicYearEnd) return '-';

          const statusKey = `${student.id}_${dISO}`;
          const recordedStatus = allRecordsMap.get(statusKey);

          const h = checkDateHoliday(dISO, termsConfig || undefined, systemHolidays);

          if (recordedStatus === 'absent') {
            absentCount++;
            return '✗';
          } else if (recordedStatus === 'late') {
            lateCount++;
            return '⏰';
          } else if (recordedStatus === 'excused') {
            presentCount++;
            return 'بعذر';
          } else if (recordedStatus === 'present') {
            presentCount++;
            return '✓';
          } else {
            if (h.isHoliday) {
              return '🌴';
            } else {
              presentCount++;
              return '✓';
            }
          }
        });

        const totalSchoolDays = presentCount + absentCount + lateCount;
        const rate = totalSchoolDays > 0 ? Math.round(((presentCount + lateCount * 0.5) / totalSchoolDays) * 100) : 100;

        return [
          student.full_name,
          student.grade || '-',
          student.class || '-',
          ...dateCells,
          presentCount,
          absentCount,
          lateCount,
          `${rate}%`
        ];
      });

      const cleanScopeName = scopeLabel.replace(/[/\s\\:*?[\]]/g, '_');
      const { default: writeXlsxFile } = await import('write-excel-file/browser');
      await writeXlsxFile([legendRow, infoRow, [], headerRow, ...rows], {
        sheet: 'كشف الحضور والغياب',
      }).toFile(`كشف_الحضور_فترة_زمنية_${cleanScopeName}.xlsx`);

      setIsExportDialogOpen(false);
      toast({
        title: 'تم تصدير ملف Excel بنجاح 🎉',
        description: `تم تصدير كشف الحضور لـ ${filteredStudents.length} طالب حسب نطاق (${scopeLabel}).`,
      });
    } catch (err: any) {
      toast({ title: 'خطأ في التصدير', description: err?.message || 'تعذر تصدير الملف', variant: 'destructive' });
    } finally {
      setIsExporting(false);
    }
  };

  // Navigate months strictly within academic year boundaries
  const changeMonth = (delta: number) => {
    const d = new Date(year, month - 1 + delta, 1);
    const targetMonthStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    
    if (delta < 0 && minMonth && targetMonthStr < minMonth) {
      toast({
        title: 'حدود السنة الدراسية ⏳',
        description: `لا يمكن الرجوع لشهور قبل تاريخ بداية السنة الدراسية (${academicYearStart})`,
        variant: 'destructive',
      });
      return;
    }
    if (delta > 0 && maxMonth && targetMonthStr > maxMonth) {
      toast({
        title: 'حدود السنة الدراسية ⏳',
        description: `لا يمكن الانتقال لشهور بعد تاريخ نهاية السنة الدراسية (${academicYearEnd})`,
        variant: 'destructive',
      });
      return;
    }
    setSelectedMonth(targetMonthStr);
  };

  const monthLabel = new Date(year, month - 1).toLocaleDateString('ar-SA', { month: 'long', year: 'numeric' });

  // Overall stats
  const totalStudents = filteredStudents.length;
  const studentsWithHighAbsence = filteredStudents.filter(s => getStudentStats(s.id).absent >= 3).length;
  const overallPresent = filteredStudents.reduce((sum, s) => sum + getStudentStats(s.id).percentage, 0);
  const overallPercentage = totalStudents > 0 ? Math.round(overallPresent / totalStudents) : 100;

  return (
    <>
      <Card className="q-attendance">
        <CardHeader className="q-attendance-head">
          <div className="flex flex-col gap-4">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="hidden sm:block">
                <CardTitle className="flex items-center gap-2">
                  <Check className="h-5 w-5 text-primary" />
                  كشف الحضور والغياب
                </CardTitle>
                <p className="text-sm text-muted-foreground mt-1">تسجيل وإدارة حضور الطلاب يومياً بحسب الفلترة وسنة المنصة</p>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                {!readOnly && (
                  <>
                    <Button 
                      onClick={() => {
                        if (termsConfig?.isExpired) {
                          toast({
                            title: 'تنبيه ⚠️',
                            description: 'انتهت السنة الدراسية السابقة. يلزم قيام مدير المدرسة بإدخال واعتماد تواريخ السنة الدراسية الجديدة أولاً.',
                            variant: 'destructive',
                          });
                          return;
                        }
                        saveAttendance();
                      }} 
                      disabled={isSaving || todayHoliday.isHoliday || Boolean(termsConfig?.isExpired)} 
                      size="sm" 
                      className="hidden md:inline-flex gap-1 font-bold rounded-xl shadow-xs"
                    >
                      {isSaving ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin ml-1" />
                          <span>جاري الحفظ...</span>
                        </>
                      ) : termsConfig?.isExpired ? (
                        'انتهت السنة ⚠️'
                      ) : todayHoliday.isHoliday ? (
                        'إجازة رسمية 🌴'
                      ) : (
                        'حفظ الحضور'
                      )}
                    </Button>

                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={markAllPresentToday}
                      disabled={isSaving || todayHoliday.isHoliday || Boolean(termsConfig?.isExpired)}
                      className="gap-1 font-bold border-emerald-500/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/10 rounded-xl"
                      title="تحضير جميع الطلاب المفلترين كحاضرين لليوم بنقرة واحدة"
                    >
                      <Check className="h-4 w-4 text-emerald-600" />
                      <span>الكل حاضر</span>
                    </Button>
                  </>
                )}

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setViewMode(v => v === 'cards' ? 'table' : 'cards')}
                  className="gap-1.5 font-semibold rounded-xl border-border/60 hover:bg-muted/60"
                  title="التبديل بين نمط البطاقات المريحة للجوال ونمط الجدول الشهري"
                >
                  {viewMode === 'cards' ? <Table className="h-4 w-4 text-primary" /> : <LayoutGrid className="h-4 w-4 text-primary" />}
                  <span>{viewMode === 'cards' ? 'عرض كجدول' : 'عرض كبطاقات'}</span>
                </Button>

                <Button 
                  variant="outline" 
                  size="sm" 
                  onClick={exportFilteredCurrentMonthExcel} 
                  className="gap-1 font-semibold border-emerald-500/30 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/10 rounded-xl hidden sm:inline-flex"
                >
                  <Download className="h-4 w-4" />
                  تصدير التصفية
                </Button>
                <Button 
                  variant="outline" 
                  size="sm" 
                  onClick={() => setIsExportDialogOpen(true)} 
                  className="gap-1 font-semibold border-primary/30 text-primary hover:bg-primary/5 rounded-xl hidden sm:inline-flex"
                >
                  <Calendar className="h-4 w-4" />
                  فترة زمنية
                </Button>
              </div>
            </div>

            {termsConfig?.isExpired && (
              <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-destructive flex items-center gap-3 text-xs sm:text-sm">
                <AlertTriangle className="h-5 w-5 shrink-0 animate-pulse text-destructive" />
                <div className="flex-1">
                  <p className="font-bold">🚨 انتهت السنة الدراسية الأخيرة ({termsConfig.academicYearName || ''})!</p>
                  <p className="text-xs opacity-90 mt-0.5">تجاوز تاريخ اليوم نهاية العام الدراسي السابق ({termsConfig.academicYearEnd}). ينبغي على قائد المدرسة تحديث واعتماد تواريخ السنة الدراسية الجديدة لتشغيل وإعادة رصد الحضور.</p>
                </div>
              </div>
            )}

            {todayHoliday.isHoliday && !termsConfig?.isExpired && (
              <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-amber-900 dark:text-amber-200 flex items-center gap-3 text-xs sm:text-sm">
                <span className="text-xl">🌴</span>
                <div className="flex-1">
                  <p className="font-bold">{todayHoliday.name}</p>
                  <p className="text-xs opacity-90 mt-0.5">اليوم يوم إجازة معتمد، تم إيقاف رصد الحضور تلقائياً ولن يتم خصم أي نسبة غياب من الطلاب.</p>
                </div>
              </div>
            )}

            {/* Controls & Filtering Row */}
            <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5">
              <div className="flex items-center gap-2 sm:flex-1">
              <div className="relative w-full sm:flex-1 sm:min-w-[180px]">
                <Search className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input 
                  placeholder="بحث باسم الطالب" aria-label="بحث باسم الطالب"
                  value={searchQuery} 
                  onChange={e => setSearchQuery(e.target.value)} 
                  className="pr-10 text-sm h-10 rounded-xl" 
                />
              </div>

              <button type="button" className="flex h-11 shrink-0 items-center gap-1 rounded-xl bg-muted px-3 text-xs font-semibold sm:hidden"
                aria-expanded={filtersOpen} onClick={() => setFiltersOpen(open => !open)}>
                <Filter className="size-4" aria-hidden="true"/>
                {gradeFilter !== 'all' || classFilter !== 'all' || statusFilter !== 'all' ? 'تصفية مفعّلة' : 'تصفية'}
              </button>
              </div>
              <div className={`${filtersOpen ? 'grid q-arrive' : 'hidden'} grid-cols-2 sm:flex sm:flex-wrap items-center gap-2`}>
                {availableGrades.length > 0 && (
                  <Select value={gradeFilter} onValueChange={setGradeFilter}>
                    <SelectTrigger className="w-full sm:w-[130px] text-xs sm:text-sm h-10 rounded-xl">
                      <SelectValue placeholder="الصف" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">جميع الصفوف</SelectItem>
                      {availableGrades.map(g => (
                        <SelectItem key={g} value={g}>{g}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}

                {availableClasses.length > 0 && (
                  <Select value={classFilter} onValueChange={setClassFilter}>
                    <SelectTrigger className="w-full sm:w-[120px] text-xs sm:text-sm h-10 rounded-xl">
                      <SelectValue placeholder="الفصل" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">جميع الفصول</SelectItem>
                      {availableClasses.map(c => (
                        <SelectItem key={c} value={c}>فصل {c}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}

                <Select value={statusFilter} onValueChange={(v: any) => setStatusFilter(v)}>
                  <SelectTrigger className="w-full sm:w-[135px] text-xs sm:text-sm h-10 rounded-xl col-span-2 sm:col-span-1">
                    <SelectValue placeholder="حالة الانضباط" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">جميع الحالات</SelectItem>
                    <SelectItem value="has_absent">🔴 يوجد غياب</SelectItem>
                    <SelectItem value="has_late">⏰ يوجد تأخر</SelectItem>
                    <SelectItem value="full_present">🟢 انضباط كامل</SelectItem>
                  </SelectContent>
                </Select>

                <div className="flex items-center justify-between sm:justify-center gap-1 border rounded-xl p-1 bg-muted/20 col-span-2 sm:col-span-1 h-10">
                  <Button 
                    variant="ghost" 
                    size="icon" 
                    className="h-8 w-8 shrink-0" 
                    disabled={Boolean(minMonth && selectedMonth <= minMonth)}
                    onClick={() => changeMonth(-1)}
                    title={minMonth && selectedMonth <= minMonth ? 'بداية السنة الدراسية' : 'الشهر السابق'}
                  >
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                  <span className="text-xs sm:text-sm font-bold flex-1 sm:min-w-[110px] text-center">{monthLabel}</span>
                  <Button 
                    variant="ghost" 
                    size="icon" 
                    className="h-8 w-8 shrink-0" 
                    disabled={Boolean(maxMonth && selectedMonth >= maxMonth)}
                    onClick={() => changeMonth(1)}
                    title={maxMonth && selectedMonth >= maxMonth ? 'نهاية السنة الدراسية' : 'الشهر التالي'}
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </div>

            {/* Summary stats */}
            <div className={`${filtersOpen ? 'flex' : 'hidden'} sm:flex flex-wrap gap-4 text-xs sm:text-sm font-medium`}>
              <span>إجمالي الطلاب المفلترين: <strong className="text-foreground">{totalStudents}</strong></span>
              <span>نسبة الحضور المفلترة: <strong className="text-success">{overallPercentage}%</strong></span>
              <span>طلاب بأكثر من 3 غيابات: <strong className="text-destructive">{studentsWithHighAbsence}</strong></span>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {viewMode === 'cards' ? (
            /* Cards View for Mobile & Touch Screens */
            <div className="daily-students p-3 pb-24 md:pb-6">
              {filteredStudents.length === 0 ? (
                <div className="py-12 text-center text-muted-foreground">
                  <p className="font-medium text-base">لا يوجد طلاب يطابقون خيارات الفلترة الحالية</p>
                  <p className="text-xs opacity-75 mt-1">جرب تغيير الصف أو الفصل أو مصطلح البحث</p>
                </div>
              ) : (
                filteredStudents.map((student) => {
                  const stats = getStudentStats(student.id);
                  const isAbsentToday = todayAbsent.has(student.id);
                  const isLateToday = todayLate.has(student.id);


                  return (
                    <div
                      key={student.id}
                      className="daily-student"
                    >
                      <div className="flex items-center justify-between gap-2 mb-3">
                        <StudentAvatar name={student.full_name} />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-bold text-base text-foreground break-words">{student.full_name}</span>
                            {showChatIcon && student.user_id && (
                              <button
                                type="button"
                                onClick={() => navigate(`/chat?with=${student.user_id}&name=${encodeURIComponent(student.full_name)}&type=student`)}
                                className="rounded-lg p-1 text-muted-foreground hover:text-primary hover:bg-primary/10 transition-colors"
                                title="محادثة"
                              >
                                <MessageCircle className="h-4 w-4" />
                              </button>
                            )}
                          </div>
                          <p className="text-xs text-muted-foreground mt-0.5 font-medium">
                            {student.grade} - فصل {student.class}
                          </p>
                        </div>

                        {/* Stats summary badge */}
                        <div className="flex items-center gap-1.5 shrink-0">
                          <Badge
                            variant={stats.percentage >= 90 ? 'default' : stats.percentage >= 75 ? 'secondary' : 'destructive'}
                            className="text-xs font-mono font-bold"
                          >
                            {stats.percentage}%
                          </Badge>
                          {stats.absent > 0 && (
                            <Badge variant="destructive" className="text-[10px] px-1.5 py-0 font-bold">
                              {stats.absent} غ
                            </Badge>
                          )}
                          {stats.late > 0 && (
                            <Badge variant="outline" className="text-[10px] px-1.5 py-0 font-bold text-amber-600 border-amber-500/40">
                              {stats.late} ت
                            </Badge>
                          )}
                        </div>
                      </div>

                      {excusedToday.has(student.id) ? <Badge variant="secondary">بعذر معتمد</Badge> : !readOnly && (
                        <AttendanceChoices name={student.full_name} disabled={todayHoliday.isHoliday || isSaving || Boolean(termsConfig?.isExpired)}
                          value={isAbsentToday ? 'absent' : isLateToday ? 'late' : 'present'}
                          onChange={status => setStatusToday(student.id, status)} />
                      )}
                    </div>
                  );
                })
              )}
            </div>
          ) : (
            <div className="overflow-x-auto" ref={scrollRef}>
              <table className="w-full text-sm" dir="rtl">
                <thead>
                  <tr className="border-b bg-muted/30">
                    <th className="sticky right-0 bg-card z-20 border-l px-3 py-2 text-right font-bold min-w-[200px] shadow-[-4px_0_6px_-4px_rgba(0,0,0,0.15)]">
                      اسم الطالب
                    </th>

                    {!readOnly && (
                      <th className="px-2 py-2 text-center font-bold min-w-[88px] border-l bg-muted/20">
                        اليوم ⚡
                      </th>
                    )}

                    {days.map(d => {
                      const dateStr = `${selectedMonth}-${String(d).padStart(2, '0')}`;
                      const isOutOfYear = (academicYearStart && dateStr < academicYearStart) || (academicYearEnd && dateStr > academicYearEnd);
                      const dayHoliday = checkDateHoliday(dateStr, termsConfig || undefined, systemHolidays);
                      return (
                        <th 
                          key={d} 
                          title={isOutOfYear ? 'خارج السنة الدراسية' : (dayHoliday.name || '')} 
                          className={`px-1 py-2 text-center font-semibold min-w-[32px] ${
                            isOutOfYear ? 'opacity-30 bg-muted/40' : dateStr === today ? 'bg-primary/10 font-black text-primary' : ''
                          } ${!isOutOfYear && dayHoliday.isHoliday ? 'bg-amber-500/20 text-amber-900 dark:text-amber-200' : ''}`}
                        >
                          {d}
                        </th>
                      );
                    })}

                    <th className="px-2 py-2 text-center font-bold min-w-[48px] border-r">حاضر</th>
                    <th className="px-2 py-2 text-center font-bold min-w-[48px]">غياب</th>
                    <th className="px-2 py-2 text-center font-bold min-w-[48px]">تأخر</th>
                    <th className="px-2 py-2 text-center font-bold min-w-[56px]">النسبة</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredStudents.map((student) => {
                    const stats = getStudentStats(student.id);
                    const isAbsentToday = todayAbsent.has(student.id);
                    const isLateToday = todayLate.has(student.id);
                    return (
                      <tr key={student.id} className="border-b hover:bg-muted/20 transition-colors">
                        <td className="sticky right-0 bg-card z-20 border-l px-3 py-2 font-medium min-w-[200px] max-w-[200px] shadow-[-4px_0_6px_-4px_rgba(0,0,0,0.15)]">
                          <div className="flex items-center gap-1">
                            <span className="truncate">{student.full_name}</span>
                            {showChatIcon && student.user_id && (
                              <button
                                onClick={() => navigate(`/chat?with=${student.user_id}&name=${encodeURIComponent(student.full_name)}&type=student`)}
                                className="shrink-0 rounded p-0.5 hover:bg-primary/10 text-muted-foreground hover:text-primary transition-colors"
                                title="محادثة"
                              >
                                <MessageCircle className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </td>

                        {!readOnly && (
                          <td className="px-2 py-2 border-l bg-muted/10">
                            {excusedToday.has(student.id) ? <span>بعذر</span> : <div className="flex items-center gap-1 justify-center">
                              <button
                                disabled={todayHoliday.isHoliday}
                                onClick={() => toggleStatus(student.id, 'absent')}
                                className={`rounded p-1 transition-colors ${todayHoliday.isHoliday ? 'opacity-40 cursor-not-allowed' : isAbsentToday ? 'bg-destructive text-destructive-foreground font-bold shadow-xs' : 'hover:bg-destructive/10 text-muted-foreground'}`}
                                title={todayHoliday.isHoliday ? 'اليوم إجازة رسمية' : 'غائب اليوم (علامة X)'}
                              >
                                <X className="h-4 w-4" />
                              </button>
                              <button
                                disabled={todayHoliday.isHoliday}
                                onClick={() => toggleStatus(student.id, 'late')}
                                className={`rounded p-1 transition-colors ${todayHoliday.isHoliday ? 'opacity-40 cursor-not-allowed' : isLateToday ? 'bg-amber-500 text-white font-bold shadow-xs' : 'hover:bg-amber-500/10 text-muted-foreground'}`}
                                title={todayHoliday.isHoliday ? 'اليوم إجازة رسمية' : 'متأخر اليوم (علامة الساعة)'}
                              >
                                <Clock className="h-4 w-4" />
                              </button>
                            </div>}
                          </td>
                        )}

                        {days.map(d => {
                          const dateStr = `${selectedMonth}-${String(d).padStart(2, '0')}`;
                          const isOutOfYear = (academicYearStart && dateStr < academicYearStart) || (academicYearEnd && dateStr > academicYearEnd);
                          const dayHoliday = checkDateHoliday(dateStr, termsConfig || undefined, systemHolidays);

                          if (isOutOfYear) {
                            return (
                              <td key={d} className="px-1 py-2 text-center bg-muted/20">
                                <span className="text-muted-foreground/30 text-[10px]" title="خارج السنة الدراسية">-</span>
                              </td>
                            );
                          }

                          if (dateStr > today) {
                            return (
                              <td key={d} className={`px-1 py-2 text-center ${dayHoliday.isHoliday ? 'bg-amber-500/10' : ''}`}>
                                <span className="text-muted-foreground/30">{dayHoliday.isHoliday ? '🌴' : '-'}</span>
                              </td>
                            );
                          }
                          const status = getStatus(student.id, d);
                          const hasExplicitRecord = records.some(r => r.student_id === student.id && r.date === dateStr);
                          return (
                            <td key={d} className={`px-1 py-2 text-center ${dateStr === today ? 'bg-primary/5 font-bold' : ''} ${dayHoliday.isHoliday ? 'bg-amber-500/10' : ''}`}>
                              {status === 'absent' ? (
                                <X className="h-4 w-4 text-destructive mx-auto" />
                              ) : status === 'late' ? (
                                <Clock className="h-4 w-4 text-amber-600 dark:text-amber-400 mx-auto" />
                              ) : status === 'excused' ? <span className="text-xs">بعذر</span> : dayHoliday.isHoliday && !hasExplicitRecord ? (
                                <span className="text-xs" title={dayHoliday.name}>🌴</span>
                              ) : (
                                <span className="inline-block h-2.5 w-2.5 rounded-full bg-success mx-auto" />
                              )}
                            </td>
                          );
                        })}

                        <td className="px-2 py-2 text-center font-bold text-success border-r">{stats.present}</td>
                        <td className="px-2 py-2 text-center font-bold text-destructive">{stats.absent}</td>
                        <td className="px-2 py-2 text-center font-bold text-amber-600 dark:text-amber-400">{stats.late}</td>
                        <td className="px-2 py-2 text-center">
                          {stats.total === 0 ? (
                            <span className="text-muted-foreground/50 text-xs font-medium">-</span>
                          ) : (
                            <span className={`font-black ${stats.percentage >= 90 ? 'text-success' : stats.percentage >= 75 ? 'text-amber-600 dark:text-amber-400' : 'text-destructive'}`}>
                              {stats.percentage}%
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {filteredStudents.length === 0 && (
                <div className="py-12 text-center text-muted-foreground">
                  <p className="font-medium text-base">لا يوجد طلاب يطابقون خيارات الفلترة الحالية</p>
                  <p className="text-xs opacity-75 mt-1">جرب تغيير الصف أو الفصل أو مصطلح البحث</p>
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Floating Save Button on Mobile */}
      {!readOnly && (
        <div className="md:hidden fixed bottom-[calc(5.75rem+env(safe-area-inset-bottom))] sm:bottom-4 inset-x-4 z-40">
          <Button 
            type="button"
            onClick={() => {
              if (termsConfig?.isExpired) {
                toast({
                  title: 'تنبيه ⚠️',
                  description: 'انتهت السنة الدراسية السابقة. يلزم قيام مدير المدرسة بإدخال واعتماد تواريخ السنة الدراسية الجديدة أولاً.',
                  variant: 'destructive',
                });
                return;
              }
              saveAttendance();
            }} 
            disabled={isSaving || todayHoliday.isHoliday || Boolean(termsConfig?.isExpired)} 
            className="w-full h-12 rounded-2xl shadow-2xl font-black text-sm gap-2 bg-primary hover:bg-primary/95 text-primary-foreground border border-primary-foreground/20"
          >
            {isSaving ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin ml-1" />
                <span>جاري حفظ الحضور...</span>
              </>
            ) : (
              <>
                <Check className="h-4 w-4" />
                <span>حفظ الحضور ({filteredStudents.length})</span>
              </>
            )}
          </Button>
        </div>
      )}

      {/* نافذة خيارات تصدير إكسل المتقدمة (تصدير فترة زمنية) */}
      <Dialog open={isExportDialogOpen} onOpenChange={setIsExportDialogOpen}>
        <DialogContent className="max-w-lg p-6 rounded-2xl">
          <DialogHeader className="space-y-2 text-right">
            <DialogTitle className="text-xl font-bold flex items-center gap-2 text-primary">
              <Calendar className="h-5 w-5" />
              تصدير حسب فترة زمنية (Excel)
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              اختر نطاق التصدير الزمني المطلوب وسيجري تصدير ملف إكسل مخصص حسب الفلترة الحالية ({filteredStudents.length} طالب).
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-3 text-right">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-foreground">نطاق التصدير الزمني:</label>
              <Select value={exportScope} onValueChange={(v: any) => setExportScope(v)}>
                <SelectTrigger className="w-full text-sm">
                  <SelectValue placeholder="اختر نطاق التصدير" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="full_year">🏫 السنة الدراسية كاملة (~180 يوم دراسي)</SelectItem>
                  <SelectItem value="current_term">🎓 الترم الدراسي الحالي</SelectItem>
                  <SelectItem value="specific_term">📚 ترم دراسي محدد (الفصل 1 / الفصل 2)</SelectItem>
                  <SelectItem value="custom_range">📆 نطاق تواريخ مخصص (من تاريخ - إلى تاريخ)</SelectItem>
                  <SelectItem value="current_month">📅 الشهر الحالي في الكشف ({monthLabel})</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {exportScope === 'specific_term' && (
              <div className="space-y-1.5 animate-fade-in">
                <label className="text-xs font-bold text-foreground">اختر الترم الدراسي:</label>
                <Select value={exportTermId} onValueChange={setExportTermId}>
                  <SelectTrigger className="w-full text-sm">
                    <SelectValue placeholder="اختر الترم" />
                  </SelectTrigger>
                  <SelectContent>
                    {(termsConfig?.terms || []).map(t => (
                      <SelectItem key={t.id} value={t.id}>
                        {t.name} ({termsConfig?.dates?.[t.id]?.startDate || 'غير محدد'} إلى {termsConfig?.dates?.[t.id]?.endDate || 'غير محدد'})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            {exportScope === 'custom_range' && (
              <div className="grid grid-cols-2 gap-3 animate-fade-in">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-foreground">من تاريخ:</label>
                  <CustomDatePicker
                    value={exportCustomStartDate}
                    onChange={setExportCustomStartDate}
                    placeholder="تاريخ البداية..."
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-foreground">إلى تاريخ:</label>
                  <CustomDatePicker
                    value={exportCustomEndDate}
                    onChange={setExportCustomEndDate}
                    placeholder="تاريخ النهاية..."
                  />
                </div>
              </div>
            )}

            <div className="p-3 rounded-xl border border-primary/20 bg-primary/5 text-xs space-y-1">
              <p className="font-bold text-primary flex items-center gap-1">
                <Filter className="h-3.5 w-3.5" />
                ملخص التصفية المطبقة على التصدير:
              </p>
              <p className="text-muted-foreground">
                • عدد الطلاب: <strong className="text-foreground">{filteredStudents.length} طالب</strong>
              </p>
              {gradeFilter !== 'all' && <p className="text-muted-foreground">• الصف: <strong className="text-foreground">{gradeFilter}</strong></p>}
              {classFilter !== 'all' && <p className="text-muted-foreground">• الفصل: <strong className="text-foreground">فصل {classFilter}</strong></p>}
              {statusFilter !== 'all' && <p className="text-muted-foreground">• الانضباط: <strong className="text-foreground">{statusFilter === 'has_absent' ? 'يوجد غياب' : statusFilter === 'has_late' ? 'يوجد تأخر' : 'انضباط كامل'}</strong></p>}
              {searchQuery.trim() && <p className="text-muted-foreground">• نص البحث: <strong className="text-foreground">{searchQuery.trim()}</strong></p>}
            </div>

            <div className="flex items-center gap-4 text-xs font-bold border-t pt-2 justify-around">
              <span className="text-emerald-600 font-mono">✓ : يداوم / حاضر</span>
              <span className="text-destructive font-mono">✗ : غائب</span>
              <span className="text-amber-600 font-mono">⏰ : متأخر</span>
            </div>
          </div>

          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              onClick={executeRangeExport}
              disabled={isExporting}
              className="w-full sm:w-auto font-bold gap-2"
            >
              {isExporting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
              تصدير الملف لـ للفترة الزمنية 📥
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
