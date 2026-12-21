import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Users, CalendarDays, FileText, X, Clock, Save, Loader2, Bell, Sparkles, Search, Plus, Minus, MessageCircle, ListChecks, UserPlus, KeyRound, Eye, BookOpen, ShieldAlert, Brain } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Header } from '@/components/Header';
import { Tabs, TabsContent } from '@/components/ui/tabs';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { SCHOOL_STUDENT_TABLE, supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { getPositionLabel, matchesTeacherClass, getTeacherClassGroups, formatTeacherClass, subjectsByLevel } from '@/lib/schoolConfig';
import { fetchSchoolTermSettings, getSchoolTermSettings, getActiveTermId, getAvailableConfiguredTerms, filterByTermDates, type SchoolTermsConfig } from '@/lib/termConfig';
import { AttendanceSheet } from '@/components/AttendanceSheet';
import { StudentProfile } from '@/components/StudentProfile';
import { ResetPasswordModal } from '@/components/ResetPasswordModal';
import type { Session, User } from '@supabase/supabase-js';
import { enqueueOfflineAction } from '@/lib/offlineSync';
import { getLocalDateISO } from '@/lib/date';
import { hydrateAnnouncementRows, validateUploadFile } from '@/lib/storage';
import RubberSegment from '@/components/ui/RubberSegment';
import { MobileTabNav } from '@/components/MobileTabNav';
import { canGradeCourse } from '@/features/school-life/qadisiyah-roster';
import { ClassWorkspace } from '@/features/school-life/ClassWorkspace';
import { ClassDirectory } from '@/features/school-life/ClassDirectory';
import { cn } from '@/lib/utils';
import { AbsenceExcusesManager } from '@/components/AbsenceExcusesManager';
import { fetchSchoolAbsenceExcuses } from '@/lib/absenceExcuses';
import {
  fetchSchoolStaffPermissions,
  resolveTeacherPermissions,
  type StaffPermissions,
  type StaffPermissionsMap,
} from '@/lib/staffPermissions';
import { FileCheck } from 'lucide-react';


interface TeacherData {
  id: string;
  national_id: string;
  full_name: string;
  school_id: string;
  subjects: string[];
  teaching_pairs?: unknown;
  classes: string[];
  position: string | null;
}

interface StudentData {
  id: string;
  national_id: string;
  full_name: string;
  grade: string;
  class: string;
  user_id?: string | null;
}

interface AnnouncementData {
  id: string;
  title: string;
  content: string;
  author_name: string;
  author_position: string | null;
  target_audience: string;
  attachments: any[];
  created_at: string;
}

const formatDateSafe = (d: any): string => {
  if (!d) return '';
  const dt = new Date(d);
  return isNaN(dt.getTime()) ? '' : dt.toLocaleDateString('ar-SA');
};

export default function TeacherDashboardNew() {

  const [searchParams, setSearchParams] = useSearchParams();
  const [toolsOpen, setToolsOpen] = useState(false);
  const tabFromUrl = searchParams.get('tab');
  const [activeTab, setActiveTabState] = useState(tabFromUrl || 'attendance');

  useEffect(() => {
    if (tabFromUrl && tabFromUrl !== activeTab) {
      setActiveTabState(tabFromUrl);
    }
  }, [tabFromUrl]);

  useEffect(() => {
    const handleCustomTab = (e: any) => {
      if (e.detail && typeof e.detail === 'string') {
        setActiveTabState(e.detail);
      }
    };
    window.addEventListener('khofi:set-tab', handleCustomTab);
    return () => window.removeEventListener('khofi:set-tab', handleCustomTab);
  }, []);

  const setActiveTab = (newTab: string) => {
    setToolsOpen(false);
    setActiveTabState(newTab);
    setSearchParams(prev => {
      const next = new URLSearchParams(prev);
      next.set('tab', newTab);
      return next;
    }, { replace: true });
  };
  const [user, setUser] = useState<User | null>(null);
  const [teacher, setTeacher] = useState<TeacherData | null>(null);
  const [allStudents, setAllStudents] = useState<StudentData[]>([]);
  const [announcements, setAnnouncements] = useState<AnnouncementData[]>([]);
  const [selectedClassKey, setSelectedClassKey] = useState<string | null>(null);
  
  // Grading & Smart Ticket state
  const [actionType, setActionType] = useState<'grade_and_note' | 'ticket_only'>('grade_and_note');
  const [ticketPreset, setTicketPreset] = useState<string>('guardian_call');
  const [tickets, setTickets] = useState<any[]>([]);
  const [gradeSearch, setGradeSearch] = useState('');
  const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>([]);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerClassKey, setPickerClassKey] = useState<string>('all');
  const [pickerSearch, setPickerSearch] = useState('');
  const [pickerDraft, setPickerDraft] = useState<string[]>([]);
  const [selectedSubject, setSelectedSubject] = useState<string>('');
  const [components, setComponents] = useState<any[]>([]);
  const [selectedComponentId, setSelectedComponentId] = useState<string>('');
  const [gradeInput, setGradeInput] = useState<string>('');
  const [maxGrade, setMaxGrade] = useState<number>(100);

  const [gradeNotes, setGradeNotes] = useState('');
  const [recentGrades, setRecentGrades] = useState<any[]>([]);


  // Students Tab state
  const [studentsSearchQuery, setStudentsSearchQuery] = useState('');
  const [studentsGradeFilter, setStudentsGradeFilter] = useState('all');
  const [studentsClassFilter, setStudentsClassFilter] = useState('all');

  // Terms state
  const [termsConfig, setTermsConfig] = useState<SchoolTermsConfig>({ termsCount: 3, terms: [], dates: {} });
  const [selectedTermId, setSelectedTermId] = useState<string>('all');

  // Profile state
  const [profileStudentId, setProfileStudentId] = useState<string | null>(null);
  const [profileInitialTab, setProfileInitialTab] = useState<'overview' | 'ai-advisor'>('overview');
  const [resetPasswordTarget, setResetPasswordTarget] = useState<{ type: 'teacher' | 'student'; id: string; name: string } | null>(null);
  const [schoolLevel, setSchoolLevel] = useState<string>('middle');

  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const navigate = useNavigate();
  const { toast } = useToast();

  useEffect(() => {
    if ('Notification' in window && Notification.permission === 'default') {
      Notification.requestPermission();
    }
  }, []);

  const [staffPermsMap, setStaffPermsMap] = useState<StaffPermissionsMap>({});
  const [pendingExcusesCount, setPendingExcusesCount] = useState<number>(0);

  const effectivePermissions = useMemo(() => {
    return resolveTeacherPermissions(teacher?.id, teacher?.position, staffPermsMap);
  }, [teacher?.id, teacher?.position, staffPermsMap]);

  const canPostStudentAnnouncements = effectivePermissions.can_post_student_announcements;
  const canPostTeacherAnnouncements = effectivePermissions.can_post_teacher_announcements;
  const canPostAnnouncement = canPostStudentAnnouncements || canPostTeacherAnnouncements;
  const canApproveExcuses = effectivePermissions.can_approve_excuses;
  const canViewAllStudents = effectivePermissions.can_view_all_students;

  const isSupervisor = useMemo(() => {
    if (!teacher?.position) return false;
    return teacher.position !== 'teacher' || canViewAllStudents || canApproveExcuses;
  }, [teacher?.position, canViewAllStudents, canApproveExcuses]);

  const vpDefaultTarget = canPostStudentAnnouncements ? 'students' : 'teachers';

  // Announcement State
  const [isAddAnnouncementOpen, setIsAddAnnouncementOpen] = useState(false);
  const [newAnnouncement, setNewAnnouncement] = useState<{ title: string; content: string; target: string }>({ 
    title: '', 
    content: '', 
    target: canPostStudentAnnouncements ? 'students' : 'teachers' 
  });
  const [announcementFiles, setAnnouncementFiles] = useState<File[]>([]);
  const [isPostingAnnouncement, setIsPostingAnnouncement] = useState(false);

  useEffect(() => {
    if (isAddAnnouncementOpen) {
      setNewAnnouncement(prev => ({ 
        ...prev, 
        target: canPostStudentAnnouncements ? 'students' : 'teachers' 
      }));
    }
  }, [isAddAnnouncementOpen, canPostStudentAnnouncements]);

  const handlePostAnnouncement = async () => {
    if (!teacher || !newAnnouncement.title.trim() || !newAnnouncement.content.trim()) {
      toast({ title: 'خطأ', description: 'يرجى إدخال العنوان والمحتوى كاملين', variant: 'destructive' });
      return;
    }
    if (!canPostAnnouncement) {
      toast({ title: 'غير مصرح', description: 'ليس لديك صلاحية نشر التنبيهات. تواصل مع إدارة المدرسة لتفعيل الصلاحية.', variant: 'destructive' });
      return;
    }
    const targetAudience = newAnnouncement.target || (canPostStudentAnnouncements ? 'students' : 'teachers');
    if (targetAudience === 'students' && !canPostStudentAnnouncements) {
      toast({ title: 'غير مصرح', description: 'ليس لديك صلاحية نشر تنبيهات للطلاب.', variant: 'destructive' });
      return;
    }
    if (targetAudience === 'teachers' && !canPostTeacherAnnouncements) {
      toast({ title: 'غير مصرح', description: 'ليس لديك صلاحية نشر تنبيهات للمعلمين.', variant: 'destructive' });
      return;
    }
    setIsPostingAnnouncement(true);
    try {
      const attachmentUrls: any[] = [];

      for (const file of announcementFiles) {
        validateUploadFile(file, 'announcement');
        const filePath = `${teacher.school_id}/${Date.now()}_${file.name}`;
        const { error: uploadError } = await supabase.storage.from('announcements').upload(filePath, file);
        if (uploadError) throw uploadError;
        attachmentUrls.push({ name: file.name, path: filePath, type: file.type });
      }

      const { error } = await supabase.from('announcements').insert({
        school_id: teacher.school_id,
        author_id: user?.id,
        author_name: teacher.full_name,
        author_position: getPositionLabel(teacher.position),
        title: newAnnouncement.title.trim(),
        content: newAnnouncement.content.trim(),
        target_audience: targetAudience,
        attachments: attachmentUrls,
      } as any);

      if (error) throw error;

      // Broadcast notifications to students
      if (targetAudience === 'students' || targetAudience === 'all') {
        const { data: stList } = await supabase.from(SCHOOL_STUDENT_TABLE).select('id').eq('school_id', teacher.school_id);
        if (stList?.length) {
          const notifs = stList.map(s => ({
            school_id: teacher.school_id,
            student_id: s.id,
            title: `تنبيه جديد: ${newAnnouncement.title}`,
            message: newAnnouncement.content,
            content: newAnnouncement.content,
            type: 'announcement',
            is_read: false,
          }));
          await Promise.resolve(supabase.from('notifications' as any).insert(notifs)).catch(() => {});
        }
      }

      toast({ title: 'تم نشر التنبيه بنجاح 🎉', description: 'تم إرسال التنبيه وتوجيهه للفئة المستهدفة بنجاح.' });
      setNewAnnouncement({ title: '', content: '', target: vpDefaultTarget });
      setAnnouncementFiles([]);
      setIsAddAnnouncementOpen(false);
      fetchData(teacher);
    } catch (err: any) {
      toast({ title: 'خطأ في نشر التنبيه', description: err?.message || 'تعذر حفظ التنبيه', variant: 'destructive' });
    } finally {
      setIsPostingAnnouncement(false);
    }
  };

  const availableSubjects = useMemo(() => {
    // If the teacher has assigned subjects, strictly return only those subjects
    if (teacher?.subjects && Array.isArray(teacher.subjects) && teacher.subjects.length > 0) {
      return [...teacher.subjects];
    }
    // If and only if the teacher has NO subjects assigned:
    if (isSupervisor) {
      return ['السلوك والمواظبة', 'المشاركة والتفاعل', 'النشاط المدرسي'];
    }
    const levelSubs = (schoolLevel && subjectsByLevel[schoolLevel as keyof typeof subjectsByLevel]) || [];
    return levelSubs.length > 0 ? levelSubs : ['عام'];
  }, [teacher?.subjects, isSupervisor, schoolLevel]);

  useEffect(() => {
    if (!selectedSubject && availableSubjects.length > 0) {
      setSelectedSubject(availableSubjects[0]);
    }
  }, [selectedSubject, availableSubjects]);

  const overdueTickets = useMemo(() => {
    const now = new Date().getTime();
    const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
    return tickets.filter((t: any) => {
      if (t.status !== 'open') return false;
      const createdTime = new Date(t.created_at).getTime();
      if (isNaN(createdTime)) return false;
      return (now - createdTime) >= SEVEN_DAYS_MS;
    });
  }, [tickets]);

  const hasNotifiedOverdueRef = useRef(false);

  // Notify student affairs deputy / supervisor on overdue tickets
  useEffect(() => {
    if (isSupervisor && overdueTickets.length > 0 && !isLoading && !hasNotifiedOverdueRef.current) {
      hasNotifiedOverdueRef.current = true;
      toast({
        title: `⚠️ تنبيه لوكيل شؤون الطلاب: ${overdueTickets.length} ملاحظة متأخرة (+7 أيام)`,
        description: 'توجد ملاحظات طلابية معلقة تجاوزت 7 أيام دون معالجة، يرجى مراجعتها من قسم التنبيهات.',
        variant: 'destructive',
        duration: 9000,
      });

      if ('Notification' in window && Notification.permission === 'granted') {
        try {
          new Notification('⚠️ تنبيه الملاحظات الطلابية المتأخرة (+7 أيام)', {
            body: `لديك ${overdueTickets.length} ملاحظة وتذكرة معلقة تجاوزت 7 أيام دون إغلاق.`,
          });
        } catch {}
      }
    }
  }, [isSupervisor, overdueTickets.length, isLoading, toast]);

  const classGroups = useMemo(() => {
    if (!teacher?.classes) return [];
    return getTeacherClassGroups(teacher.classes);
  }, [teacher?.classes]);

  // Filter students by selected class
  const filteredStudents = useMemo(() => {
    let filtered = allStudents;
    if (selectedClassKey && selectedClassKey !== 'all' && teacher?.classes) {
      filtered = filtered.filter(s => matchesTeacherClass(s.grade, s.class, selectedClassKey));
    }
    return filtered;
  }, [allStudents, selectedClassKey, teacher?.classes]);

  const eligibleStudents = useMemo(() => {
    if (actionType === 'ticket_only' || !teacher?.teaching_pairs) return allStudents;
    return allStudents.filter(s => canGradeCourse(teacher.teaching_pairs, s, selectedSubject));
  }, [actionType, teacher?.teaching_pairs, allStudents, selectedSubject]);

  const gradeFilteredStudents = useMemo(() => {
    if (!gradeSearch.trim()) return [...eligibleStudents].sort((a, b) => a.full_name.localeCompare(b.full_name, 'ar'));
    const q = gradeSearch.trim().toLowerCase();
    return eligibleStudents.filter(s => s.full_name.toLowerCase().includes(q))
      .sort((a, b) => a.full_name.localeCompare(b.full_name, 'ar'));
  }, [eligibleStudents, gradeSearch]);

  const selectedStudents = useMemo(
    () => selectedStudentIds.map(id => allStudents.find(s => s.id === id)).filter(Boolean) as StudentData[],
    [selectedStudentIds, allStudents]
  );

  const activeComponents = useMemo(() => {
    const filtered = components.filter((c: any) => !c.subjects || c.subjects.length === 0 || c.subjects.includes(selectedSubject));
    return filtered.length > 0 ? filtered : components;
  }, [components, selectedSubject]);

  const selectedComponent = useMemo(
    () => activeComponents.find((c: any) => c.id === selectedComponentId) || null,
    [activeComponents, selectedComponentId]
  );

  useEffect(() => {
    if (selectedComponent) setMaxGrade(Number(selectedComponent.max_grade));
  }, [selectedComponent]);

  // Prefill with the student's existing score for this component (single selection)
  useEffect(() => {
    let active = true;
    const load = async () => {
      if (selectedStudentIds.length !== 1 || !selectedComponent || !selectedSubject) {
        setGradeInput('');
        return;
      }
      try {
        let gradeQuery = supabase
          .from('grade_records')
          .select('current_grade, created_at, reason, date')
          .eq('student_id', selectedStudentIds[0])
          .eq('subject', selectedSubject);

        if (selectedComponent.name) {
          gradeQuery = gradeQuery.eq('reason', selectedComponent.name);
        }
        const { data, error } = await gradeQuery.order('created_at', { ascending: false }).limit(20);
        if (!active) return;
        if (data && data.length > 0) {
          let matched = data[0];
          if (selectedTermId !== 'all' && termsConfig?.dates?.[selectedTermId]) {
            const { startDate, endDate } = termsConfig.dates[selectedTermId];
            const inTerm = data.find((r: any) => {
              const d = r.date ? r.date.split('T')[0] : '';
              if (startDate && d < startDate) return false;
              if (endDate && d > endDate) return false;
              return true;
            });
            if (inTerm) matched = inTerm;
          }
          setGradeInput(String(Number(matched.current_grade)));
        } else {
          setGradeInput('0');
        }
      } catch {
        if (active) setGradeInput('0');
      }
    };
    load();
    return () => { active = false; };
  }, [selectedStudentIds, selectedComponent, selectedSubject, selectedTermId, termsConfig]);

  useEffect(() => {
    if ((!selectedComponentId || !activeComponents.some((c: any) => c.id === selectedComponentId)) && activeComponents.length > 0) {
      setSelectedComponentId(activeComponents[0].id);
    }
  }, [activeComponents, selectedComponentId]);

  const pickerStudents = useMemo(() => {
    let list = eligibleStudents;
    if (pickerClassKey !== 'all') list = list.filter(s => matchesTeacherClass(s.grade, s.class, pickerClassKey));
    if (pickerSearch.trim()) {
      const q = pickerSearch.trim().toLowerCase();
      list = list.filter(s => s.full_name.toLowerCase().includes(q));
    }
    return [...list].sort((a, b) => a.full_name.localeCompare(b.full_name, 'ar'));
  }, [eligibleStudents, pickerClassKey, pickerSearch]);


  const fetchData = useCallback(async (teacherData: TeacherData) => {
    try {
      const { data: studentsData } = await supabase
        .from(SCHOOL_STUDENT_TABLE)
        .select('*')
        .eq('school_id', teacherData.school_id)
        .order('full_name');
      
      fetchSchoolStaffPermissions(teacherData.school_id).then(perms => setStaffPermsMap(perms)).catch(() => {});
      fetchSchoolAbsenceExcuses(teacherData.school_id).then(all => {
        setPendingExcusesCount(all.filter(e => e.status === 'pending').length);
      }).catch(() => {});

      const teacherClasses = teacherData.classes || [];
      const sanitizedStudents = (studentsData || []).map((s: any) => ({
        ...s,
        national_id: s.national_id || '',
      }));
      const resolvedPerms = resolveTeacherPermissions(teacherData.id, teacherData.position, staffPermsMap);
      const isAllStudentsAccess = resolvedPerms.can_view_all_students ||
                                  teacherData.position === 'counselor' ||
                                  teacherData.position === 'student_counselor' ||
                                  teacherData.position === 'student_affairs_deputy' ||
                                  teacherData.position === 'educational_deputy' ||
                                  teacherData.position === 'activity_leader' ||
                                  (Boolean(teacherData.position) && teacherData.position !== 'teacher') ||
                                  !teacherClasses.length;

      const filtered = (!isAllStudentsAccess && teacherClasses.length > 0)
        ? sanitizedStudents.filter(s => teacherClasses.some(tc => matchesTeacherClass(s.grade, s.class, tc)))
        : sanitizedStudents;
      
      setAllStudents(filtered);

      const termCfg = await fetchSchoolTermSettings(teacherData.school_id);
      setTermsConfig(termCfg);
      const activeId = getActiveTermId(termCfg);
      setSelectedTermId(activeId);

      const { data: schoolData } = await supabase
        .from('schools').select('school_level').eq('id', teacherData.school_id).maybeSingle();
      if (schoolData?.school_level) {
        setSchoolLevel(schoolData.school_level);
      }
      const lvl = (schoolData?.school_level as string) || 'middle';
      let loadedComps: any[] = [];
      const { data: compsData } = await (supabase
        .from('grade_components' as any)
        .select('*')
        .eq('school_level', lvl)
        .order('sort_order', { ascending: true }) as any);
      loadedComps = (compsData as any[]) || [];
      if (loadedComps.length === 0) {
        const { data: allComps } = await (supabase
          .from('grade_components' as any)
          .select('*')
          .order('sort_order', { ascending: true }) as any);
        loadedComps = (allComps as any[]) || [];
      }
      setComponents(loadedComps);


      try {
        const { data: gradesData } = await supabase
          .from('grade_records')
          .select('*')
          .eq('teacher_id', teacherData.id)
          .order('created_at', { ascending: false })
          .limit(20);
        setRecentGrades(gradesData || []);
      } catch (gErr) {
        console.warn('Could not fetch grade_records:', gErr);
      }

      // Safe tickets fetch with fallback to notifications and localStorage cache
      try {
        const isSup = Boolean(teacherData.position && teacherData.position !== 'teacher');
        let ticketsQuery = supabase.from('student_tickets' as any).select('*');
        ticketsQuery = isSup
          ? ticketsQuery.eq('school_id', teacherData.school_id)
          : ticketsQuery.eq('teacher_id', teacherData.id);
        const { data: ticketsData, error: ticketsError } = await ticketsQuery
          .order('created_at', { ascending: false })
          .limit(100);

        const studentMap = new Map((sanitizedStudents || []).map((s: any) => [s.id, s]));

        if (!ticketsError && ticketsData && ticketsData.length > 0) {
          const mapped = ticketsData.map((ticket: any) => {
            const student = studentMap.get(ticket.student_id);
            return {
              ...ticket,
              student_name: student?.full_name || ticket.student_name || 'طالب مجهول',
              student_grade: student?.grade || ticket.student_grade || '',
              student_class: student?.class || ticket.student_class || '',
              teacher_name: ticket.teacher_name || teacherData.full_name || 'المعلم',
            };
          });
          setTickets(mapped);
          try {
            localStorage.setItem(`tickets_cache_${teacherData.school_id}`, JSON.stringify(mapped));
          } catch {}
        } else {
          // Fallback: load from notifications table where type = 'ticket'
          const { data: notifTickets } = await (supabase
            .from('notifications')
            .select('*')
            .eq('school_id', teacherData.school_id)
            .in('type', ['ticket', 'behavior_pledge', 'note', 'smart_note'])
            .order('created_at', { ascending: false })
            .limit(100) as any);

          let fallbackTickets: any[] = [];
          if (notifTickets && notifTickets.length > 0) {
            fallbackTickets = notifTickets.map((nt: any) => {
              const student = studentMap.get(nt.student_id);
              return {
                id: nt.id,
                school_id: nt.school_id,
                student_id: nt.student_id,
                title: nt.title,
                content: nt.message,
                status: nt.metadata?.status || (nt.is_read ? 'resolved' : 'open'),
                ticket_type: nt.metadata?.ticket_type || nt.type || 'behavior_pledge',
                subject: nt.metadata?.subject || 'عام',
                teacher_name: nt.metadata?.teacher_name || teacherData.full_name,
                teacher_id: nt.metadata?.teacher_id || teacherData.id,
                student_name: student?.full_name || 'طالب مجهول',
                student_grade: student?.grade || '',
                student_class: student?.class || '',
                created_at: nt.created_at,
              };
            });
          }

          // Merge with local cache
          let cachedTickets: any[] = [];
          try {
            const cached = localStorage.getItem(`tickets_cache_${teacherData.school_id}`);
            if (cached) cachedTickets = JSON.parse(cached);
          } catch {}

          const mergedMap = new Map<string, any>();
          [...cachedTickets, ...fallbackTickets].forEach((item) => {
            if (!mergedMap.has(item.id)) mergedMap.set(item.id, item);
          });
          setTickets(Array.from(mergedMap.values()));
        }
      } catch (ticketsErr) {
        console.warn('Could not fetch student_tickets:', ticketsErr);
      }

      // Safe announcements fetch in an independent try/catch
      try {
        const { data: announcementsData, error: annError } = await supabase
          .from('announcements')
          .select('*')
          .eq('school_id', teacherData.school_id)
          .order('created_at', { ascending: false })
          .limit(50);
        
        if (!annError && announcementsData) {
          const filtered = (announcementsData as any[]).filter(
            (a: any) => !a.target_audience || a.target_audience === 'all' || a.target_audience === 'teachers'
          );
          setAnnouncements(await hydrateAnnouncementRows(filtered));
        }
      } catch (announcementsErr) {
        console.warn('Could not fetch announcements:', announcementsErr);
      }
    } catch (error) {
      console.error('Error fetching data:', error);
    }
  }, []);

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      setUser(session?.user ?? null);
      if (!session) navigate('/auth?type=teacher');
    });

    supabase.auth.getSession().then(({ data: { session } }) => {
      setUser(session?.user ?? null);
      if (!session) { navigate('/auth?type=teacher'); return; }

      setTimeout(async () => {
        try {
          const { data: profileData, error: profErr } = await supabase
            .from('profiles').select('national_id').eq('user_id', session.user.id).maybeSingle();
          if (profErr || !profileData) {
            await supabase.auth.signOut();
            toast({ title: 'الحساب غير مكتمل', description: 'تعذر العثور على ملف المعلم. أعد التسجيل أو تواصل مع مدير المدرسة.', variant: 'destructive' });
            navigate('/auth?type=teacher', { replace: true });
            return;
          }

          const { data: teacherData, error: tErr } = await supabase
            .from('teachers').select('*').eq('national_id', profileData.national_id).maybeSingle();
          if (tErr || !teacherData || !teacherData.is_approved) {
            toast({ title: 'غير مصرح', description: 'حسابك غير معتمد بعد', variant: 'destructive' });
            await supabase.auth.signOut();
            navigate('/auth?type=teacher', { replace: true });
            return;
          }

          setTeacher(teacherData);
          fetchData(teacherData);
        } catch (initErr) {
          console.error('Teacher init error:', initErr);
        } finally {
          setIsLoading(false);
        }
      }, 0);
    });

    return () => subscription.unsubscribe();
  }, [navigate, toast, fetchData]);

  const handleLogout = async () => {
    await supabase.auth.signOut();
    navigate('/');
  };

  const saveGradeAdjustment = async () => {
    if (actionType === 'ticket_only') {
      await handleSaveTicket();
      return;
    }

    if (selectedStudentIds.length === 0 || !selectedSubject || !teacher) {
      toast({ title: 'خطأ', description: 'يرجى اختيار الطلاب والمادة', variant: 'destructive' });
      return;
    }
    if (teacher.teaching_pairs && selectedStudentIds.some(id => !eligibleStudents.some(s => s.id === id))) {
      toast({ title: 'راجع الطلاب المحددين', description: 'المادة المختارة غير مسندة لك في فصل أحد الطلاب.', variant: 'destructive' });
      return;
    }
    if (!selectedComponent) {
      toast({ title: 'خطأ', description: 'يرجى اختيار البند (مثال: المشاركة)', variant: 'destructive' });
      return;
    }
    const score = gradeInput.trim() === '' ? 0 : Number(gradeInput);
    if (!Number.isFinite(score) || !Number.isFinite(maxGrade) || maxGrade <= 0 || score < 0 || score > maxGrade) {
      toast({ title: 'درجة غير صالحة', description: `يجب أن تكون الدرجة بين 0 و${maxGrade}`, variant: 'destructive' });
      return;
    }

    const today = getLocalDateISO();
    const rows = selectedStudentIds.map((id) => ({
      student_id: id,
      teacher_id: teacher.id,
      subject: selectedSubject,
      date: today,
      original_grade: score,
      current_grade: score,
      max_grade: maxGrade,
      adjustment: 0,
      reason: selectedComponent.name,
      notes: gradeNotes || null,
    }));
    setIsSaving(true);
    try {
      if (!navigator.onLine) {
        await enqueueOfflineAction('GRADE_INSERT', rows, `تقييم ${rows.length} طالب (${selectedComponent.name})`);
        toast({
          title: 'تم التقييم أوفلاين 📶',
          description: `حُفظ التقييم محلياً لـ ${rows.length} طالب وسيجري رفعه عند عودة الإنترنت.`,
        });
        setSelectedStudentIds([]); setGradeSearch(''); setGradeInput(''); setGradeNotes('');
        setIsSaving(false);
        return;
      }

      const { error } = await supabase.from('grade_records').insert(rows);
      if (error) throw error;

      toast({
        title: 'تم الحفظ ✅',
        description: `${selectedStudentIds.length} طالب • ${selectedComponent.name}${gradeInput.trim() !== '' ? ` (${Number(gradeInput)}/${maxGrade})` : ' (ملاحظة فقط)'}`,
      });
      setSelectedStudentIds([]); setGradeSearch(''); setGradeInput(''); setGradeNotes('');
      fetchData(teacher);
    } catch (error: any) {
      const isNetError = !navigator.onLine || String(error?.message || '').toLowerCase().includes('failed to fetch');
      if (isNetError) {
        await enqueueOfflineAction('GRADE_INSERT', rows, `تقييم ${rows.length} طالب (${selectedComponent.name})`);
        toast({
          title: 'تم التقييم أوفلاين 📶',
          description: `تعثر الاتصال بالشبكة. تم حفظ رصد الدرجات محلياً وسيجري رفعه تلقائياً.`,
        });
        setSelectedStudentIds([]); setGradeSearch(''); setGradeInput(''); setGradeNotes('');
      } else {
        toast({ title: 'خطأ', description: error.message, variant: 'destructive' });
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveTicket = async () => {
    if (selectedStudentIds.length === 0 || !teacher) {
      toast({ title: 'خطأ', description: 'يرجى اختيار طالب واحد على الأقل', variant: 'destructive' });
      return;
    }
    setIsSaving(true);
    try {
      let presetTitle = 'ملاحظة ذكية';
      if (ticketPreset === 'guardian_call') presetTitle = 'مطلوب من الطالب أن يأتي بولي أمره';
      else if (ticketPreset === 'behavior_pledge') presetTitle = 'تعهد خطي بعدم التكرار';
      else if (ticketPreset === 'counselor_review') presetTitle = 'مراجعة المرشد الطلابي / المشرف';
      else presetTitle = 'ملاحظة سلوكية خاصة';

      const ticketRows = selectedStudentIds.map((id) => ({
          school_id: teacher.school_id,
          student_id: id,
          teacher_id: teacher.id,
          subject: selectedSubject || null,
          ticket_type: ticketPreset,
          title: presetTitle,
          content: gradeNotes.trim() || presetTitle,
          status: 'open',
      }));

      // Optimistically update local tickets state and localStorage cache
      const optimisticTickets = ticketRows.map((tr, idx) => {
        const student = allStudents.find(s => s.id === tr.student_id);
        return {
          id: `opt-${Date.now()}-${idx}`,
          ...tr,
          student_name: student?.full_name || 'طالب مجهول',
          student_grade: student?.grade || '',
          student_class: student?.class || '',
          teacher_name: teacher.full_name,
          created_at: new Date().toISOString(),
        };
      });
      setTickets(prev => [...optimisticTickets, ...prev]);
      try {
        const cached = localStorage.getItem(`tickets_cache_${teacher.school_id}`);
        const parsed = cached ? JSON.parse(cached) : [];
        localStorage.setItem(`tickets_cache_${teacher.school_id}`, JSON.stringify([...optimisticTickets, ...parsed]));
      } catch {}

      if (!navigator.onLine) {
        await enqueueOfflineAction('TICKET_UPSERT', ticketRows, `ملاحظات سلوكية لـ ${ticketRows.length} طالب`);
      } else {
        const { error } = await supabase.from('student_tickets' as any).insert(ticketRows);
        if (error) throw error;
      }

      toast({
        title: 'تم تسجيل الملاحظة الذكية بنجاح 🚨',
        description: `تم تسجيل الملاحظة لـ ${selectedStudentIds.length} طالب بنجاح.`,
      });

      setSelectedStudentIds([]);
      setGradeSearch('');
      setGradeNotes('');
      fetchData(teacher);
    } catch (error: any) {
      toast({ title: 'خطأ في حفظ الملاحظة', description: error.message, variant: 'destructive' });
    } finally {
      setIsSaving(false);
    }
  };

  const handleResolveTicket = async (ticketId: string) => {
    // 1. Optimistically update local state and cache immediately
    setTickets(prev => prev.map(t => t.id === ticketId ? { ...t, status: 'resolved', resolved_at: new Date().toISOString() } : t));
    try {
      if (teacher?.school_id) {
        const cached = localStorage.getItem(`tickets_cache_${teacher.school_id}`);
        if (cached) {
          const parsed = JSON.parse(cached);
          const updated = parsed.map((t: any) => t.id === ticketId ? { ...t, status: 'resolved' } : t);
          localStorage.setItem(`tickets_cache_${teacher.school_id}`, JSON.stringify(updated));
        }
      }
    } catch {}

    try {
      // 2. Try updating student_tickets table
      const { error: tErr } = await supabase
        .from('student_tickets' as any)
        .update({
          status: 'resolved',
          resolved_at: new Date().toISOString(),
          resolved_by: user?.id || null,
        })
        .eq('id', ticketId);

      if (tErr) {
        // Fallback: update notifications table
        console.warn('student_tickets update warning, attempting notifications update:', tErr);
        await Promise.resolve(
          supabase
            .from('notifications' as any)
            .update({
              metadata: { status: 'resolved', resolved_at: new Date().toISOString(), resolved_by: user?.id },
              is_read: true,
            })
            .eq('id', ticketId)
        ).catch(() => {});
      }

      toast({
        title: 'تم إغلاق الملاحظة بنجاح ✅',
        description: 'تم تسجيل استجابة الطالب وتحديث حالة الملاحظة.',
      });

      if (teacher) fetchData(teacher);
    } catch (err: any) {
      console.warn('Ticket resolve exception:', err);
      toast({
        title: 'تم إغلاق الملاحظة ✅',
        description: 'تم تحديث الملاحظة محلياً.',
      });
    }
  };

  const toggleStudent = (id: string) =>
    setSelectedStudentIds(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);


  const profileStudent = profileStudentId ? allStudents.find(s => s.id === profileStudentId) : null;

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <div className="relative">
            <div className="animate-spin h-10 w-10 border-4 border-primary border-t-transparent rounded-full" />
            <div className="absolute inset-0 animate-ping h-10 w-10 border-2 border-primary/20 rounded-full" />
          </div>
          <p className="text-sm text-muted-foreground animate-pulse">جاري التحميل...</p>
        </div>
      </div>
    );
  }

  if (!teacher) return null;

  return (
    <div className="min-h-screen bg-background">
      <Header user={{ name: teacher.full_name, role: 'teacher' }} onLogout={handleLogout} />
      
      <div className="container px-3 sm:px-6 py-4 sm:py-8 pb-28 sm:pb-12" dir="rtl">
        <div className="mb-4 flex items-center justify-between gap-2 sm:hidden">
          <button type="button" aria-expanded={toolsOpen} aria-controls="teacher-info teacher-actions"
            onClick={() => setToolsOpen(open => !open)}
            className="flex min-h-11 items-center gap-2 rounded-full bg-card px-4 text-sm font-semibold text-primary shadow-sm">
            <Users className="size-4" aria-hidden="true" />
            {toolsOpen ? 'إخفاء الأدوات' : 'مساحة المعلم'}
          </button>
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => setActiveTab('announcements')} aria-label="التنبيهات"
              className="relative grid size-11 place-items-center rounded-full bg-card shadow-sm">
              <Bell className="size-5" aria-hidden="true"/>
              {announcements.length > 0 && <span className="absolute end-0 top-0 size-2.5 rounded-full bg-destructive" />}
            </button>
            <button type="button" onClick={() => navigate('/chat?broadcast=true')} aria-label="مراسلة جماعية"
              className="grid size-11 place-items-center rounded-full bg-card shadow-sm">
              <MessageCircle className="size-5" aria-hidden="true"/>
            </button>
          </div>
        </div>
        <div id="teacher-info" className={toolsOpen ? 'q-arrive' : 'hidden sm:block'}>
        {/* Teacher info - Premium Hero Banner */}
        <div className="q-teacher-banner mb-4 animate-fade-in overflow-hidden rounded-2xl shadow-lg">
          <div className="relative gradient-hero p-6 pt-8">
            <div className="absolute inset-0 dot-pattern opacity-20 pointer-events-none" />
            <div className="pointer-events-none absolute -top-10 right-10 h-40 w-40 rounded-full bg-primary/30 blur-[60px]" />
            <div className="pointer-events-none absolute bottom-0 left-10 h-32 w-32 rounded-full bg-amber-500/20 blur-[50px]" />

            <div className="relative flex flex-col md:flex-row md:items-center justify-between gap-6">
              <div className="flex items-center gap-5">
                <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-white/10 border border-white/20 backdrop-blur-sm shrink-0 shadow-md">
                  <Users className="h-8 w-8 text-amber-300" />
                </div>
                <div>
                  <div className="flex items-center gap-3 flex-wrap">
                    <h1 className="text-2xl sm:text-3xl font-extrabold text-white">{teacher.full_name}</h1>
                    {teacher.position ? (
                      <span className="inline-flex items-center rounded-full border border-amber-400/40 bg-amber-400/20 px-3 py-0.5 text-xs font-semibold text-amber-300">
                        {getPositionLabel(teacher.position)}
                      </span>
                    ) : (
                      <span className="inline-flex items-center rounded-full border border-white/30 bg-white/15 px-3 py-0.5 text-xs font-semibold text-white/90">
                        معلم
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    {teacher.subjects?.map(s => (
                      <span key={s} className="inline-flex items-center rounded-md bg-white/10 border border-white/20 px-2.5 py-0.5 text-xs font-medium text-white/90">
                        {s}
                      </span>
                    ))}
                    {teacher.classes?.map(cls => (
                      <span key={cls} className="inline-flex items-center rounded-md bg-white/5 border border-white/15 px-2 py-0.5 text-xs text-white/70">
                        {formatTeacherClass(cls)}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              {/* Stats Chips */}
              <div className="flex flex-wrap gap-3 self-start md:self-auto">
                <div className="flex flex-col items-center rounded-xl bg-white/10 border border-white/15 px-5 py-3 text-center backdrop-blur-sm">
                  <p className="text-2xl font-extrabold text-white font-mono-numbers">{allStudents.length}</p>
                  <p className="text-xs text-white/60 mt-0.5">طالب</p>
                </div>
                <div className="flex flex-col items-center rounded-xl bg-white/10 border border-white/15 px-5 py-3 text-center backdrop-blur-sm">
                  <p className="text-2xl font-extrabold text-cyan-300 font-mono-numbers">{recentGrades.length}</p>
                  <p className="text-xs text-white/60 mt-0.5">تعديل حديث</p>
                </div>
                <div className="flex flex-col items-center rounded-xl bg-white/10 border border-white/15 px-5 py-3 text-center backdrop-blur-sm">
                  <p className="text-2xl font-extrabold text-amber-300 font-mono-numbers">{teacher.subjects?.length || 0}</p>
                  <p className="text-xs text-white/60 mt-0.5">مادة</p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Active Term Selector in Header */}
        <div className="flex items-center gap-2 mb-4 bg-card border border-border/60 p-3 rounded-2xl shadow-xs">
          <CalendarDays className="h-5 w-5 text-amber-500 shrink-0" />
          <span className="text-xs font-bold text-foreground">الترم الدراسي:</span>
          <Select value={selectedTermId} onValueChange={setSelectedTermId}>
            <SelectTrigger className="min-w-0 flex-1 sm:max-w-[200px] h-9 text-xs bg-background">
              <SelectValue placeholder="اختر الترم" />
            </SelectTrigger>
            <SelectContent>
              {getAvailableConfiguredTerms(termsConfig).length === 0 ? (
                <SelectItem value="all">لم تحدد إدارة المدرسة تواريخ الأترام بعد</SelectItem>
              ) : (
                <>
                  <SelectItem value="all">جميع الأترام المتاحة</SelectItem>
                  {getAvailableConfiguredTerms(termsConfig).map(t => (
                    <SelectItem key={t.id} value={t.id}>
                      {t.name} {getActiveTermId(termsConfig) === t.id ? '🟢 (الحالي)' : ''}
                    </SelectItem>
                  ))}
                </>
              )}
            </SelectContent>
          </Select>
          {selectedTermId !== 'all' && termsConfig.dates[selectedTermId] && (
            <span className="text-[11px] text-muted-foreground mr-auto hidden sm:inline font-mono">
              ({termsConfig.dates[selectedTermId]?.startDate} إلى {termsConfig.dates[selectedTermId]?.endDate})
            </span>
          )}
        </div>

        </div>

        {/* Overdue Tickets Alert Banner for Student Affairs Deputy / Supervisor */}
        {isSupervisor && overdueTickets.length > 0 && (
          <div className="mb-6 p-4 rounded-2xl border-2 border-destructive/40 bg-destructive/10 flex items-center justify-between flex-wrap gap-4 shadow-sm animate-fade-in">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-destructive/20 text-destructive flex items-center justify-center shrink-0">
                <Bell className="h-5 w-5 animate-pulse" />
              </div>
              <div>
                <h4 className="font-extrabold text-sm text-foreground flex items-center gap-2">
                  <span>⚠️ تنبيه معلق لوكيل شؤون الطلاب: يوجد {overdueTickets.length} ملاحظة طلابية تجاوزت 7 أيام!</span>
                  <Badge variant="destructive" className="text-[10px] font-bold">تتطلب المتابعة</Badge>
                </h4>
                <p className="text-xs text-muted-foreground mt-0.5">
                  مر على هذه الملاحظات أكثر من 7 أيام دون إغلاق. يمكنك مراجعتها واتخاذ الإجراء اللازم من تبويب التنبيهات.
                </p>
              </div>
            </div>
            <Button
              size="sm"
              variant="destructive"
              className="font-bold text-xs rounded-xl gap-2 mr-auto sm:mr-0"
              onClick={() => {
                const trigger = document.querySelector('[value="announcements"]') as HTMLElement;
                trigger?.click();
              }}
            >
              <Bell className="h-3.5 w-3.5" />
              <span>مراجعة الملاحظات المتأخرة ({overdueTickets.length}) ⬅️</span>
            </Button>
          </div>
        )}

        <Tabs dir="rtl" value={activeTab} onValueChange={setActiveTab}>
          <div id="teacher-actions" className={`flex-col gap-3 mb-5 ${toolsOpen || activeTab !== 'attendance' ? 'flex' : 'hidden sm:flex'}`}>
            {/* Mobile Tab Nav */}
            <div className="sm:hidden flex items-center justify-between gap-2 bg-card p-2 rounded-2xl border border-border/60 shadow-xs">
              <MobileTabNav
                items={[
                  { value: 'attendance', label: 'الفصول والحضور', icon: <CalendarDays className="h-3.5 w-3.5" /> },
                  { value: 'students', label: 'الطلاب', icon: <Users className="h-3.5 w-3.5" /> },
                  { value: 'grades', label: 'تعديل الدرجات', icon: <FileText className="h-3.5 w-3.5" /> },
                  {
                    value: 'announcements',
                    label: 'التنبيهات',
                    icon: <Bell className="h-3.5 w-3.5" />,
                    badge: (announcements.length > 0 || (isSupervisor && overdueTickets.length > 0)) ? (announcements.length + (isSupervisor ? overdueTickets.length : 0)) : undefined,
                  },
                  ...(canApproveExcuses ? [{
                    value: 'excuses',
                    label: 'أعذار الغياب',
                    icon: <FileCheck className="h-3.5 w-3.5 text-emerald-500" />,
                    badge: pendingExcusesCount > 0 ? pendingExcusesCount : undefined,
                  }] : []),
                ]}
                value={activeTab}
                onChange={setActiveTab}
                activeColorClass="bg-primary text-primary-foreground shadow-xs"
              />
            </div>

            {/* Desktop Tab Nav */}
            <div className="hidden sm:flex sm:items-center sm:justify-between gap-3">
              <div className="w-full sm:w-auto overflow-x-auto pb-1 no-scrollbar">
                <RubberSegment
                  className="border border-border/50 shadow-sm"
                  items={[
                    { value: 'attendance', label: 'الفصول والحضور', icon: <CalendarDays className="h-4 w-4" /> },
                    { value: 'students', label: 'الطلاب', icon: <Users className="h-4 w-4" /> },
                    { value: 'grades', label: 'تعديل الدرجات', icon: <FileText className="h-4 w-4" /> },
                    {
                      value: 'announcements',
                      label: (
                        <span className="flex items-center gap-1.5">
                          <span>التنبيهات</span>
                          {(announcements.length > 0 || (isSupervisor && overdueTickets.length > 0)) && (
                            <Badge 
                              variant={isSupervisor && overdueTickets.length > 0 ? "destructive" : "secondary"} 
                              className="h-4 px-1 text-[10px] font-bold"
                            >
                              {announcements.length + (isSupervisor ? overdueTickets.length : 0)}
                            </Badge>
                          )}
                        </span>
                      ),
                      icon: <Bell className="h-4 w-4" />
                    },
                    ...(canApproveExcuses ? [{
                      value: 'excuses',
                      label: (
                        <span className="flex items-center gap-1.5">
                          <span>أعذار الغياب</span>
                          {pendingExcusesCount > 0 && (
                            <Badge variant="destructive" className="h-4 px-1 text-[10px] font-bold animate-pulse">
                              {pendingExcusesCount}
                            </Badge>
                          )}
                        </span>
                      ),
                      icon: <FileCheck className="h-4 w-4 text-emerald-500" />
                    }] : []),
                  ]}
                  value={activeTab}
                  onChange={(val) => setActiveTab(val)}
                  size="md"
                  radius={12}
                  inset={3}
                  equalSlots={false}
                  stretch={100}
                  squash={3}
                  speed={1}
                  glide={75}
                  trackColor="hsl(var(--muted))"
                  thumbColor="hsl(var(--primary))"
                  textColor="hsl(var(--muted-foreground))"
                  activeTextColor="hsl(var(--primary-foreground))"
                  draggable
                />
              </div>

              <div className="flex items-center gap-2 self-end sm:self-auto shrink-0 flex-wrap">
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
              <Button
                variant="outline"
                size="sm"
                onClick={() => navigate('/chat?broadcast=true')}
                className="gap-1.5 rounded-xl text-xs font-bold text-primary border-primary/30 hover:bg-primary/10 h-9"
              >
                📢 مراسلة جماعية للطلاب
              </Button>
            </div>
          </div>
        </div>

          {/* ATTENDANCE TAB */}
          <TabsContent value="attendance">
            {classGroups.length > 0 && (
              <ClassDirectory groups={classGroups} students={allStudents} selected={selectedClassKey} onSelect={setSelectedClassKey} />
            )}
            {(!classGroups.length || selectedClassKey !== null) && <ClassWorkspace
              key={selectedClassKey ?? 'all'} group={classGroups.find(g=>g.key===selectedClassKey)} teacher={teacher}>
              <AttendanceSheet students={filteredStudents}
                teacherId={teacher.id}
                schoolId={teacher.school_id}
                showChatIcon
              />
            </ClassWorkspace>}
          </TabsContent>

          {/* GRADES TAB */}
          <TabsContent value="grades" className="space-y-6">
            <div className="grid gap-6 lg:grid-cols-12">
              {/* Left Column: Grade & Ticket Editing Form (7 cols on lg) */}
              <div className="lg:col-span-7">
                <Card className="overflow-hidden rounded-3xl border border-border/70 shadow-lg bg-card">
                  <div className="h-1.5 gradient-primary w-full" />
                  <CardHeader className="p-5 sm:p-6 pb-4">
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <div className="flex items-center gap-2.5">
                        <div className="h-9 w-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center font-bold">
                          <FileText className="h-5 w-5" />
                        </div>
                        <div>
                          <CardTitle className="text-base sm:text-lg font-bold">
                            إدخال التقييم والتذاكر الذكية
                          </CardTitle>
                          <CardDescription className="text-xs">
                            رصد درجات بنود التقييم أو إصدار ملاحظات وتذاكر سلوكية للطلاب
                          </CardDescription>
                        </div>
                      </div>
                      <Badge
                        variant={actionType === 'grade_and_note' ? 'default' : 'warning'}
                        className="text-xs font-bold px-3 py-1 rounded-full shadow-xs"
                      >
                        {actionType === 'grade_and_note' ? '⭐ رصد درجات' : '🚨 تذكرة ذكية'}
                      </Badge>
                    </div>
                  </CardHeader>

                  <CardContent className="p-5 sm:p-6 pt-0 space-y-5">
                    {/* Action type switcher - iOS segmented style */}
                    <div className="grid grid-cols-2 rounded-2xl bg-muted/70 p-1.5 gap-1.5 border border-border/50">
                      <Button
                        type="button"
                        variant={actionType === 'grade_and_note' ? 'default' : 'ghost'}
                        size="sm"
                        onClick={() => setActionType('grade_and_note')}
                        className={cn(
                          "rounded-xl text-xs sm:text-sm font-bold gap-2 py-2.5 transition-all touch-manipulation",
                          actionType === 'grade_and_note'
                            ? "bg-primary text-primary-foreground shadow-sm"
                            : "text-muted-foreground hover:text-foreground"
                        )}
                      >
                        <FileText className="h-4 w-4" />
                        <span>رصد درجة + ملاحظة</span>
                      </Button>
                      <Button
                        type="button"
                        variant={actionType === 'ticket_only' ? 'default' : 'ghost'}
                        size="sm"
                        onClick={() => setActionType('ticket_only')}
                        className={cn(
                          "rounded-xl text-xs sm:text-sm font-bold gap-2 py-2.5 transition-all touch-manipulation",
                          actionType === 'ticket_only'
                            ? "bg-amber-600 dark:bg-amber-500 text-white shadow-sm"
                            : "text-muted-foreground hover:text-foreground"
                        )}
                      >
                        <ShieldAlert className="h-4 w-4" />
                        <span>تذكرة ذكية / ملاحظة</span>
                      </Button>
                    </div>

                    {actionType !== 'ticket_only' && teacher?.teaching_pairs != null && (
                      <p className="text-sm text-muted-foreground">تظهر فصول مادة {selectedSubject} فقط. يمكنك تغيير المادة من خيارات التقييم.</p>
                    )}
                    {/* Students Selection Section */}
                    <div className="space-y-2.5 rounded-2xl border border-border/60 bg-muted/20 p-3.5">
                      <div className="flex items-center justify-between">
                        <Label className="font-bold text-xs sm:text-sm flex items-center gap-1.5 text-foreground">
                          <Users className="h-4 w-4 text-primary" />
                          <span>الطلاب المستهدفون</span>
                        </Label>
                        {selectedStudents.length > 0 && (
                          <span className="text-xs font-bold text-primary bg-primary/10 px-2 py-0.5 rounded-md">
                            تم تحديد {selectedStudents.length} طالب
                          </span>
                        )}
                      </div>

                      <div className="flex flex-col sm:flex-row gap-2">
                        <div className="relative flex-1">
                          <Search className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                          <Input
                            placeholder="ابحث بالاسم لتحديد الطالب..."
                            value={gradeSearch}
                            onChange={(e) => setGradeSearch(e.target.value)}
                            className="pr-9 h-10 rounded-xl bg-card border-border/60 text-xs sm:text-sm"
                          />
                          {gradeSearch && (
                            <button
                              type="button"
                              onClick={() => setGradeSearch('')}
                              className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>

                        <Button
                          variant="outline"
                          className="gap-2 shrink-0 h-10 rounded-xl font-bold text-xs sm:text-sm border-border/60 hover:bg-card"
                          onClick={() => { setPickerDraft(selectedStudentIds); setPickerOpen(true); }}
                        >
                          <UserPlus className="h-4 w-4 text-primary" />
                          <span>تحديد من القائمة</span>
                        </Button>
                      </div>

                      {/* Filtered suggestions list */}
                      {gradeSearch.trim() && gradeFilteredStudents.length > 0 && (
                        <div className="max-h-48 overflow-y-auto rounded-xl border border-border/70 bg-card divide-y shadow-md">
                          {gradeFilteredStudents.slice(0, 10).map(s => {
                            const isSelected = selectedStudentIds.includes(s.id);
                            return (
                              <button
                                key={s.id}
                                type="button"
                                className="w-full text-right px-3.5 py-2.5 hover:bg-muted/50 text-xs sm:text-sm transition-colors flex items-center justify-between"
                                onClick={() => { toggleStudent(s.id); setGradeSearch(''); }}
                              >
                                <span className="flex items-center gap-2">
                                  <span className="font-bold text-foreground">{s.full_name}</span>
                                  <span className="text-muted-foreground text-xs">{s.grade} - فصل {s.class}</span>
                                </span>
                                {isSelected ? (
                                  <Badge variant="secondary" className="text-xs bg-primary/10 text-primary font-bold">
                                    محدد ✓
                                  </Badge>
                                ) : (
                                  <span className="text-xs text-muted-foreground">+ إضافة</span>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      )}

                      {/* Selected students chip list */}
                      {selectedStudents.length > 0 ? (
                        <div className="rounded-xl border border-primary/20 bg-card/60 p-2.5 space-y-2">
                          <div className="flex items-center justify-between text-xs">
                            <span className="text-muted-foreground font-medium">الطلاب المختارون للرصد:</span>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-6 text-xs text-destructive hover:bg-destructive/10 px-2 rounded-lg font-bold"
                              onClick={() => setSelectedStudentIds([])}
                            >
                              مسح التحديد
                            </Button>
                          </div>

                          <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto pr-1">
                            {selectedStudents.map(s => (
                              <div
                                key={s.id}
                                className="inline-flex items-center gap-1.5 rounded-xl border border-border/70 bg-background px-2.5 py-1 text-xs shadow-xs"
                              >
                                <button
                                  type="button"
                                  onClick={() => setProfileStudentId(s.id)}
                                  className="font-bold text-foreground hover:text-primary transition-colors text-right"
                                  title="انقر لفتح الملف الشامل للطالب"
                                >
                                  {s.full_name}
                                </button>
                                <span className="text-[10px] text-muted-foreground font-mono">
                                  ({s.grade}-{s.class})
                                </span>
                                <button
                                  type="button"
                                  onClick={() => toggleStudent(s.id)}
                                  aria-label="إزالة"
                                  className="text-muted-foreground hover:text-destructive p-0.5 rounded-full hover:bg-muted transition-colors"
                                >
                                  <X className="h-3 w-3" />
                                </button>
                              </div>
                            ))}
                          </div>
                        </div>
                      ) : (
                        <p className="text-[11px] text-muted-foreground text-center py-1">
                          * اختر طالباً واحداً أو أكثر لرصد الدرجة أو إصدار التذكرة دفعة واحدة
                        </p>
                      )}
                    </div>

                    {/* Subject Selector */}
                    <div className="space-y-1.5">
                      <Label className="text-xs sm:text-sm font-bold flex items-center gap-1.5 text-foreground">
                        <BookOpen className="h-4 w-4 text-primary" />
                        <span>المادة الدراسية</span>
                      </Label>
                      <Select value={selectedSubject} onValueChange={setSelectedSubject}>
                        <SelectTrigger className="h-10 rounded-xl bg-card border-border/60">
                          <SelectValue placeholder="اختر المادة" />
                        </SelectTrigger>
                        <SelectContent className="rounded-xl">
                          {availableSubjects.map(s => (
                            <SelectItem key={s} value={s} className="font-semibold text-xs sm:text-sm">
                              {s}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    {/* Grade and Component Inputs */}
                    {actionType === 'grade_and_note' ? (
                      <>
                        <div className="space-y-1.5">
                          <Label className="text-xs sm:text-sm font-bold flex items-center gap-1.5 text-foreground">
                            <ListChecks className="h-4 w-4 text-primary" />
                            <span>بند التقييم</span>
                          </Label>
                          <Select
                            value={selectedComponentId}
                            onValueChange={setSelectedComponentId}
                            disabled={!selectedSubject}
                          >
                            <SelectTrigger className="h-10 rounded-xl bg-card border-border/60 font-medium">
                              <SelectValue placeholder={selectedSubject ? 'اختر البند (المشاركة، الواجبات، الاختبار...)' : 'اختر المادة أولاً'} />
                            </SelectTrigger>
                            <SelectContent className="max-h-72 rounded-xl">
                              {activeComponents.map((c: any) => (
                                <SelectItem key={c.id} value={c.id} className="text-xs sm:text-sm">
                                  <span className="font-bold">{c.name}</span>
                                  <span className="text-muted-foreground mr-1.5 text-xs font-mono">(الدرجة العظمى: {c.max_grade})</span>
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>

                        {/* Grade Stepper & Quick Presets */}
                        <div className="space-y-2 rounded-2xl border border-primary/25 bg-primary/5 p-4">
                          <div className="flex items-center justify-between">
                            <Label className="font-black text-sm text-foreground">الدرجة الممنوحة</Label>
                            <Badge variant="outline" className="font-mono text-xs font-bold border-primary/30 text-primary">
                              الحد الأقصى: {maxGrade} درجة
                            </Badge>
                          </div>

                          <div className="flex items-center gap-2.5">
                            <Button
                              type="button"
                              variant="outline"
                              size="icon"
                              className="h-12 w-12 shrink-0 text-2xl font-black rounded-2xl bg-card border-border/70 hover:bg-muted touch-manipulation active:scale-90 transition-transform shadow-xs"
                              disabled={!selectedComponent || Number(gradeInput || 0) <= 0}
                              onClick={() => {
                                const next = Math.max(0, Math.round((Number(gradeInput || 0) - 0.5) * 10) / 10);
                                setGradeInput(String(next));
                              }}
                              title="إنقاص نصف درجة (-0.5)"
                            >
                              −
                            </Button>

                            <div className="flex-1 relative flex items-center justify-center rounded-2xl border-2 border-primary/40 bg-card py-1.5 px-3 shadow-inner">
                              <Input
                                type="number"
                                inputMode="decimal"
                                step="0.5"
                                min="0"
                                max={maxGrade}
                                placeholder="0"
                                value={gradeInput}
                                disabled={!selectedComponent}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  if (val === '') {
                                    setGradeInput('');
                                    return;
                                  }
                                  const num = Number(val);
                                  if (!isNaN(num)) {
                                    setGradeInput(String(Math.min(maxGrade, Math.max(0, num))));
                                  }
                                }}
                                className="text-center font-black text-2xl h-10 border-0 bg-transparent shadow-none focus-visible:ring-0 p-0 text-foreground"
                              />
                              <span className="text-muted-foreground text-xs sm:text-sm font-bold absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none font-mono">
                                / {maxGrade}
                              </span>
                            </div>

                            <Button
                              type="button"
                              variant="outline"
                              size="icon"
                              className="h-12 w-12 shrink-0 text-2xl font-black rounded-2xl bg-card border-border/70 hover:bg-muted touch-manipulation active:scale-90 transition-transform shadow-xs"
                              disabled={!selectedComponent || Number(gradeInput || 0) >= maxGrade}
                              onClick={() => {
                                const next = Math.min(maxGrade, Math.round((Number(gradeInput || 0) + 0.5) * 10) / 10);
                                setGradeInput(String(next));
                              }}
                              title="زيادة نصف درجة (+0.5)"
                            >
                              +
                            </Button>
                          </div>

                          {/* Quick preset chips */}
                          {selectedComponent && (
                            <div className="flex items-center gap-1.5 flex-wrap pt-1">
                              <Button
                                type="button"
                                variant="secondary"
                                size="sm"
                                className="h-7 text-xs font-bold gap-1 rounded-xl bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/25 active:scale-95 transition-transform"
                                onClick={() => setGradeInput(String(maxGrade))}
                              >
                                ⭐ الكاملة ({maxGrade})
                              </Button>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                className="h-7 text-xs font-bold rounded-xl bg-card hover:bg-muted active:scale-95 transition-transform"
                                onClick={() => {
                                  const cur = Number(gradeInput || 0);
                                  setGradeInput(String(Math.min(maxGrade, cur + 1)));
                                }}
                              >
                                +1 درجة
                              </Button>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                className="h-7 text-xs font-medium rounded-xl bg-card hover:bg-muted active:scale-95 transition-transform"
                                onClick={() => setGradeInput(String(Math.max(0, maxGrade - 1)))}
                              >
                                -1 ({Math.max(0, maxGrade - 1)})
                              </Button>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                className="h-7 text-xs font-medium rounded-xl bg-card hover:bg-muted active:scale-95 transition-transform"
                                onClick={() => setGradeInput(String(Math.max(0, maxGrade - 2)))}
                              >
                                -2 ({Math.max(0, maxGrade - 2)})
                              </Button>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                className="h-7 text-xs font-medium rounded-xl bg-card hover:bg-muted active:scale-95 transition-transform text-muted-foreground"
                                onClick={() => setGradeInput('0')}
                              >
                                صفر (0)
                              </Button>
                            </div>
                          )}
                        </div>
                      </>
                    ) : (
                      /* Ticket presets options */
                      <div className="space-y-3 rounded-2xl border border-amber-500/30 bg-amber-500/5 p-4">
                        <Label className="text-xs sm:text-sm font-bold text-foreground flex items-center gap-1.5">
                          <ShieldAlert className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                          <span>نوع الملاحظة / التذكرة الذكية</span>
                        </Label>
                        <Select value={ticketPreset} onValueChange={setTicketPreset}>
                          <SelectTrigger className="w-full font-medium h-10 rounded-xl bg-card border-border/60">
                            <SelectValue placeholder="اختر نوع الملاحظة" />
                          </SelectTrigger>
                          <SelectContent className="rounded-xl">
                            <SelectItem value="guardian_call">🚨 مطلوب من الطالب أن يأتي بولي أمره</SelectItem>
                            <SelectItem value="behavior_pledge">📋 تعهد خطي بعدم التكرار</SelectItem>
                            <SelectItem value="counselor_review">👨‍🏫 مراجعة المرشد الطلابي / المشرف</SelectItem>
                            <SelectItem value="custom">✍️ ملاحظة سلوكية خاصة</SelectItem>
                          </SelectContent>
                        </Select>
                        <div className="rounded-xl bg-amber-500/10 border border-amber-500/20 p-2.5 text-xs text-amber-800 dark:text-amber-300 flex items-start gap-2">
                          <span className="text-base leading-none">⚡</span>
                          <p className="leading-relaxed">
                            التذاكر الذكية التي لا يتم إغلاقها ومتابعتها خلال 7 أيام ستُرسل تنبيهاً أوتوماتيكياً للمشرف والمدير للتدخل.
                          </p>
                        </div>
                      </div>
                    )}

                    {/* Teacher Notes & Quick Suggestion Chips */}
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <Label className="text-xs sm:text-sm font-bold text-foreground">
                          {actionType === 'ticket_only' ? 'تفاصيل الملاحظة (اختياري)' : 'ملاحظات المعلم'}
                        </Label>
                        <span className="text-[11px] text-muted-foreground">اختياري</span>
                      </div>

                      {/* Quick 1-tap note presets */}
                      {actionType === 'grade_and_note' && (
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {[
                            '👏 مشاركة ممتازة',
                            '✍️ تسليم الواجب كاملاً',
                            '⭐ إتقان النشاط الصفي',
                            '⏳ تأخر في التسليم',
                            '⚠️ يحتاج تركيز ومتابعة',
                          ].map((chip) => (
                            <button
                              key={chip}
                              type="button"
                              onClick={() => {
                                setGradeNotes(prev => prev ? `${prev} - ${chip}` : chip);
                              }}
                              className="rounded-lg border border-border/60 bg-muted/30 px-2 py-0.5 text-[11px] font-medium text-muted-foreground hover:bg-muted hover:text-foreground transition-colors touch-manipulation active:scale-95"
                            >
                              + {chip}
                            </button>
                          ))}
                        </div>
                      )}

                      <Textarea
                        placeholder={actionType === 'ticket_only' ? 'اكتب أي تفاصيل إضافية للملاحظة...' : 'اكتب ملاحظاتك على تقييم الطالب...'}
                        value={gradeNotes}
                        onChange={(e) => setGradeNotes(e.target.value)}
                        rows={2}
                        className="rounded-xl bg-card border-border/60 resize-none text-xs sm:text-sm"
                      />
                    </div>

                    {/* Submit Button */}
                    <Button
                      variant="hero"
                      onClick={saveGradeAdjustment}
                      className="w-full gap-2 font-bold h-12 rounded-2xl shadow-md touch-manipulation active:scale-[0.98] transition-transform text-sm sm:text-base"
                      disabled={isSaving || selectedStudentIds.length === 0 || (actionType === 'grade_and_note' && (!selectedSubject || !selectedComponent))}
                    >
                      {isSaving ? <Loader2 className="h-5 w-5 animate-spin" /> : <Save className="h-5 w-5" />}
                      {actionType === 'ticket_only'
                        ? `إصدار التذكرة الذكية لـ (${selectedStudentIds.length}) طالب`
                        : `حفظ رصد الدرجة لـ (${selectedStudentIds.length}) طالب`}
                    </Button>
                  </CardContent>
                </Card>
              </div>

              {/* Right Column: Active Tickets & Recent Grade Adjustments (5 cols on lg) */}
              <div className="lg:col-span-5 space-y-6">
                {/* Active Smart Tickets Card */}
                <Card className="rounded-3xl border border-border/70 shadow-lg overflow-hidden bg-card">
                  <CardHeader className="p-4 sm:p-5 pb-3">
                    <div className="flex items-center justify-between">
                      <CardTitle className="text-sm sm:text-base font-bold flex items-center gap-2">
                        <ShieldAlert className="h-4 w-4 text-amber-500" />
                        <span>التذاكر والملاحظات الذكية</span>
                      </CardTitle>
                      <Badge variant="secondary" className="font-bold text-xs">
                        {tickets.filter((t: any) => t.status === 'open').length} مفتوحة
                      </Badge>
                    </div>
                    <CardDescription className="text-xs">
                      الملاحظات وتذاكر استدعاء ولي الأمر المعلقة والمكتملة
                    </CardDescription>
                  </CardHeader>

                  <CardContent className="p-4 sm:p-5 pt-0">
                    {tickets.length === 0 ? (
                      <div className="text-center text-muted-foreground py-8 text-xs">
                        <ShieldAlert className="h-8 w-8 mx-auto text-muted-foreground/40 mb-2" />
                        <p className="font-semibold text-sm">لا توجد ملاحظات ذكية مسجلة</p>
                        <p className="text-muted-foreground/70 mt-0.5">يمكنك إنشاء ملاحظة جديدة من العمود الأيمن.</p>
                      </div>
                    ) : (
                      <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
                        {tickets.map((t: any) => {
                          const student = allStudents.find(s => s.id === t.student_id);
                          const isOverdue = t.status === 'open' && (new Date().getTime() - new Date(t.created_at).getTime() >= 7 * 24 * 60 * 60 * 1000);
                          return (
                            <div
                              key={t.id}
                              className={cn(
                                "rounded-2xl border p-3 text-xs space-y-2 transition-all",
                                isOverdue
                                  ? 'border-destructive/50 bg-destructive/5 dark:bg-destructive/10'
                                  : t.status === 'open'
                                  ? 'border-amber-500/40 bg-amber-500/5 dark:bg-amber-500/10'
                                  : 'border-border/60 bg-muted/20'
                              )}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div>
                                  <button
                                    type="button"
                                    onClick={() => student && setProfileStudentId(student.id)}
                                    className="font-bold text-foreground text-sm hover:text-primary transition-colors text-right"
                                    title="فتح ملف الطالب"
                                  >
                                    {student?.full_name || 'طالب'}
                                  </button>
                                  <p className="text-[11px] text-muted-foreground font-mono">
                                    {student?.grade} - فصل {student?.class}
                                  </p>
                                </div>

                                <div className="flex items-center gap-1.5 shrink-0">
                                  {isOverdue && (
                                    <Badge variant="destructive" className="text-[10px] font-bold animate-pulse">
                                      ⚠️ متأخرة (+7 أيام)
                                    </Badge>
                                  )}
                                  <Badge
                                    variant={t.status === 'open' ? 'warning' : 'success'}
                                    className="text-[10px] font-bold"
                                  >
                                    {t.status === 'open' ? 'معلقة ⏳' : 'تم الاستجابة ✅'}
                                  </Badge>
                                </div>
                              </div>

                              <p className="font-bold text-xs text-primary">{t.title}</p>
                              {t.content && t.content !== t.title && (
                                <p className="text-xs text-muted-foreground leading-relaxed">{t.content}</p>
                              )}

                              <div className="flex items-center justify-between pt-1.5 border-t border-border/30 text-xs">
                                <span className="text-muted-foreground font-mono text-[10px]">
                                  {new Date(t.created_at).toLocaleDateString('ar-SA')}
                                </span>
                                {t.status === 'open' && (
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => handleResolveTicket(t.id)}
                                    className="h-7 text-xs border-success/40 text-success hover:bg-success/10 font-bold rounded-xl"
                                  >
                                    تمت الاستجابة (إغلاق)
                                  </Button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </CardContent>
                </Card>

                {/* Recent Grade Adjustments Card */}
                <Card className="rounded-3xl border border-border/70 shadow-lg overflow-hidden bg-card">
                  <CardHeader className="p-4 sm:p-5 pb-3">
                    <CardTitle className="text-sm sm:text-base font-bold flex items-center gap-2">
                      <Clock className="h-4 w-4 text-primary" />
                      <span>آخر التعديلات والتقييمات</span>
                    </CardTitle>
                    <CardDescription className="text-xs">
                      سجل التقييمات الحديثة المنجزة بواسطة المعلم
                    </CardDescription>
                  </CardHeader>

                  <CardContent className="p-4 sm:p-5 pt-0">
                    {recentGrades.length === 0 ? (
                      <div className="text-center text-muted-foreground py-8 text-xs">
                        <FileText className="h-8 w-8 mx-auto text-muted-foreground/40 mb-2" />
                        <p className="font-semibold text-sm">لا توجد تعديلات درجات حديثة</p>
                        <p className="text-muted-foreground/70 mt-0.5">ستظهر هنا التقييمات التي ترصدها للطلاب فور حفظها.</p>
                      </div>
                    ) : (
                      <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
                        {recentGrades.map((record: any) => {
                          const student = allStudents.find(s => s.id === record.student_id);
                          return (
                            <div
                              key={record.id}
                              className="flex items-center justify-between rounded-2xl border border-border/60 p-3 bg-muted/20 hover:border-primary/30 transition-all duration-200"
                            >
                              <div className="space-y-0.5 min-w-0 pr-1">
                                <button
                                  type="button"
                                  onClick={() => student && setProfileStudentId(student.id)}
                                  className="font-bold text-sm text-foreground hover:text-primary transition-colors text-right"
                                  title="فتح ملف الطالب"
                                >
                                  {student?.full_name || 'طالب'}
                                </button>
                                <p className="text-xs text-muted-foreground">
                                  {record.subject} • <span className="font-mono">{record.date}</span>
                                </p>
                                {record.reason && (
                                  <p className="text-[11px] text-muted-foreground italic truncate">
                                    {record.reason}
                                  </p>
                                )}
                              </div>
                              <div className="text-left shrink-0 pl-1">
                                <span className="text-base font-black text-primary font-mono">
                                  {Number(record.current_grade)}
                                </span>
                                <span className="text-muted-foreground text-xs font-mono"> / {Number(record.max_grade)}</span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </CardContent>
                </Card>
              </div>
            </div>
          </TabsContent>

          {/* ANNOUNCEMENTS & TICKETS TAB */}
          <TabsContent value="announcements">
            <Card>
              <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                  <CardTitle className="flex items-center gap-2">
                    <Bell className="h-5 w-5 text-primary" />
                    <span>التنبيهات والإشعارات والتذاكر الذكية</span>
                  </CardTitle>
                  <CardDescription>عرض الإعلانات العامة وإدارة الملاحظات والتذاكر المدرسية</CardDescription>
                </div>

                {canPostAnnouncement && (
                  <Dialog open={isAddAnnouncementOpen} onOpenChange={setIsAddAnnouncementOpen}>
                    <DialogTrigger asChild>
                      <Button className="gap-2 font-bold rounded-xl shrink-0"><Plus className="h-4 w-4" />نشر تنبيه جديد</Button>
                    </DialogTrigger>
                    <DialogContent className="max-w-lg rounded-2xl">
                      <DialogHeader>
                        <DialogTitle>نشر تنبيه مدرسي جديد</DialogTitle>
                        <DialogDescription>أنشئ تنبيهاً أو تعميماً مدرسياً موجهاً للفئة المصرح لك بها</DialogDescription>
                      </DialogHeader>
                      <div className="space-y-4 py-4">
                        <div className="space-y-2">
                          <Label>العنوان</Label>
                          <Input placeholder="عنوان التنبيه..." value={newAnnouncement.title}
                            onChange={(e) => setNewAnnouncement({ ...newAnnouncement, title: e.target.value })} />
                        </div>
                        <div className="space-y-2">
                          <Label>المحتوى</Label>
                          <Textarea placeholder="اكتب نص التنبيه التفصيلي..." rows={4}
                            value={newAnnouncement.content}
                            onChange={(e) => setNewAnnouncement({ ...newAnnouncement, content: e.target.value })} />
                        </div>
                        <div className="space-y-2">
                          <Label>الفئة المستهدفة</Label>
                          {canPostStudentAnnouncements && canPostTeacherAnnouncements ? (
                            <Select 
                              value={newAnnouncement.target} 
                              onValueChange={(val) => setNewAnnouncement({ ...newAnnouncement, target: val })}
                            >
                              <SelectTrigger className="rounded-xl">
                                <SelectValue placeholder="اختر الفئة المستهدفة" />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="students">الطلاب فقط</SelectItem>
                                <SelectItem value="teachers">المعلمين فقط</SelectItem>
                                <SelectItem value="all">الطلاب والمعلمين معاً</SelectItem>
                              </SelectContent>
                            </Select>
                          ) : canPostStudentAnnouncements ? (
                            <div className="p-3 bg-muted/50 rounded-xl text-xs font-semibold text-primary border border-primary/20">
                              🔒 محدد تلقائياً: الطلاب فقط (وفق صلاحياتك المعتمدة)
                            </div>
                          ) : (
                            <div className="p-3 bg-muted/50 rounded-xl text-xs font-semibold text-amber-600 border border-amber-500/20">
                              🔒 محدد تلقائياً: المعلمين فقط (وفق صلاحياتك المعتمدة)
                            </div>
                          )}
                        </div>
                        <div className="space-y-2">
                          <Label>مرفقات (صور / ملفات PDF)</Label>
                          <Input type="file" accept="image/*,.pdf" multiple
                            onChange={(e) => setAnnouncementFiles(Array.from(e.target.files || []))} />
                        </div>
                        <Button onClick={handlePostAnnouncement} className="w-full font-bold rounded-xl" disabled={isPostingAnnouncement}>
                          {isPostingAnnouncement ? <Loader2 className="h-4 w-4 animate-spin ml-2" /> : null}
                          نشر التنبيه وإرساله 🚀
                        </Button>
                      </div>
                    </DialogContent>
                  </Dialog>
                )}
              </CardHeader>
              <CardContent className="space-y-6">
                {/* Overdue Tickets Alert Section for Counselor/Supervisor */}
                {isSupervisor && overdueTickets.length > 0 && (
                  <div className="rounded-2xl border-2 border-destructive/40 bg-destructive/10 p-5 space-y-4 shadow-sm animate-pulse">
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <div className="flex items-center gap-2 text-destructive">
                        <Bell className="h-5 w-5 text-destructive animate-pulse" />
                        <h3 className="font-extrabold text-base">
                          ⚠️ تنبيهات الملاحظات والتذاكر المتأخرة (+7 أيام بدون استجابة)
                        </h3>
                      </div>
                      <Badge variant="destructive" className="font-bold">
                        {overdueTickets.length} ملاحظة متأخرة
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      تنبيه موجه لوكيل شؤون الطلاب والمرشد الطلابي: الملاحظات التالية مر عليها 7 أيام أو أكثر دون إغلاق أو استجابة.
                    </p>

                    <div className="space-y-3">
                      {overdueTickets.map((t: any) => (
                        <div key={t.id} className="rounded-xl border border-destructive/40 bg-card p-4 space-y-2 text-sm shadow-sm">
                          <div className="flex items-center justify-between flex-wrap gap-2">
                            <div>
                              <span className="font-bold text-foreground text-base">{t.student_name}</span>
                              <span className="text-xs text-muted-foreground mr-2">({t.student_grade} - فصل {t.student_class})</span>
                            </div>
                            <div className="flex items-center gap-2">
                              <Badge variant="outline" className="text-xs">المعلم: {t.teacher_name}</Badge>
                              <Badge variant="destructive" className="text-xs font-bold">⚠️ متأخرة (+7 أيام)</Badge>
                            </div>
                          </div>
                          <p className="font-bold text-primary text-sm">{t.title}</p>
                          {t.content && t.content !== t.title && (
                            <p className="text-xs text-muted-foreground bg-muted/40 p-2 rounded-lg">{t.content}</p>
                          )}
                          <div className="flex items-center justify-between pt-2 border-t border-border/30 text-xs">
                            <span className="text-muted-foreground">تاريخ الصدور: {formatDateSafe(t?.created_at)}</span>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleResolveTicket(t.id)}
                              className="h-8 text-xs font-bold border-success/40 text-success hover:bg-success/10"
                            >
                              إغلاق وتوثيق المتابعة ✍️
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Smart Tickets Section for Teachers & Staff */}
                <div className="space-y-4">
                  <h4 className="font-bold text-sm text-foreground flex items-center justify-between border-b border-border/40 pb-2">
                    <span>📋 الملاحظات والتذاكر الذكية المسجلة ({tickets.length})</span>
                    <Badge variant="secondary" className="text-xs font-mono">{tickets.filter((t: any) => t.status === 'open').length} مفتوحة</Badge>
                  </h4>
                  {tickets.length === 0 ? (
                    <p className="text-center text-muted-foreground py-4 text-xs">لا توجد ملاحظات أو تذاكر ذكية مسجلة حالياً</p>
                  ) : (
                    <div className="space-y-3">
                      {tickets.map((t: any) => (
                        <div key={t.id} className="rounded-xl border border-border/60 bg-card p-4 space-y-2 text-sm shadow-xs">
                          <div className="flex items-center justify-between flex-wrap gap-2">
                            <div>
                              <span className="font-bold text-foreground">{t.student_name}</span>
                              <span className="text-xs text-muted-foreground mr-2">({t.student_grade} - فصل {t.student_class})</span>
                            </div>
                            <div className="flex items-center gap-2">
                              {t.teacher_name && <Badge variant="outline" className="text-xs">المعلم: {t.teacher_name}</Badge>}
                              <Badge variant={t.status === 'open' ? 'warning' : 'success'} className="text-xs font-bold">
                                {t.status === 'open' ? 'مفتوحة / بانتظار المتابعة 🚨' : 'تمت المعالجة والإغلاق ✅'}
                              </Badge>
                            </div>
                          </div>
                          <p className="font-bold text-primary text-sm">{t.title}</p>
                          {t.content && t.content !== t.title && (
                            <p className="text-xs text-muted-foreground bg-muted/40 p-2 rounded-lg">{t.content}</p>
                          )}
                          <div className="flex items-center justify-between pt-2 border-t border-border/30 text-xs">
                            <span className="text-muted-foreground">التاريخ: {formatDateSafe(t?.created_at)}</span>
                            {t.status === 'open' && (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => handleResolveTicket(t.id)}
                                className="h-8 text-xs font-bold border-success/40 text-success hover:bg-success/10"
                              >
                                إغلاق وتوثيق المتابعة ✍️
                              </Button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* School Announcements Section */}
                <div className="space-y-4 pt-4 border-t border-border/40">
                  <h4 className="font-bold text-sm text-foreground">الإعلانات والتنبيهات المدرسية العامة ({announcements.length})</h4>
                  {announcements.length === 0 ? (
                    <p className="text-center text-muted-foreground py-6 text-xs">لا توجد تنبيهات مدرسية عامة حالياً</p>
                  ) : (
                    <div className="space-y-4">
                      {announcements.map((ann) => (
                        <div key={ann.id} className="rounded-xl border border-border/60 p-5 hover:border-primary/20 transition-all duration-200">
                          <div className="flex items-center justify-between gap-2 mb-2">
                            <h4 className="font-bold text-foreground text-base">{ann.title}</h4>
                            <Badge variant="outline" className="text-xs">{ann.author_name || 'إدارة المدرسة'}</Badge>
                          </div>
                          <span className="inline-flex items-center rounded-full bg-muted px-2.5 py-0.5 text-xs text-muted-foreground mb-3">{formatDateSafe(ann?.created_at)}</span>
                          <p className="text-sm text-foreground whitespace-pre-wrap">{ann.content}</p>
                          {ann.attachments?.length > 0 && (
                            <div className="flex flex-wrap gap-2 mt-3">
                              {ann.attachments.map((att: any, i: number) => (
                                <a key={i} href={att.url} target="_blank" rel="noopener noreferrer" className="text-xs text-primary underline">📎 {att.name}</a>
                              ))}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* STUDENTS TAB */}
          <TabsContent value="students">
            <Card variant="elevated" className="overflow-hidden">
              <div className="h-1 gradient-primary w-full" />
              <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                  <CardTitle className="text-xl flex items-center gap-2">
                    <Users className="h-5 w-5 text-primary" />
                    <span>قائمة الطلاب ({allStudents.length})</span>
                  </CardTitle>
                  <CardDescription>عرض بيانات الطلاب وإمكانية تغيير كلمات المرور واستعراض الملف الشخصي</CardDescription>
                </div>

                {/* Search & Filter Bar */}
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full sm:w-auto">
                  <div className="relative flex-1 sm:w-60">
                    <Search className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input
                      placeholder="بحث باسم الطالب..."
                      value={studentsSearchQuery}
                      onChange={(e) => setStudentsSearchQuery(e.target.value)}
                      className="pr-10 rounded-xl border-border/60 h-10"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2 w-full sm:w-auto">
                    <div className="w-full sm:w-36">
                      <Select value={studentsGradeFilter} onValueChange={setStudentsGradeFilter}>
                        <SelectTrigger className="rounded-xl border-border/60 bg-background text-xs h-10">
                          <SelectValue placeholder="جميع الصفوف" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="all">جميع الصفوف</SelectItem>
                          {Array.from(new Set(allStudents.map(s => s.grade).filter(Boolean))).sort().map(g => (
                            <SelectItem key={g} value={g}>{g}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="w-full sm:w-28">
                      <Select value={studentsClassFilter} onValueChange={setStudentsClassFilter}>
                        <SelectTrigger className="rounded-xl border-border/60 bg-background text-xs h-10">
                          <SelectValue placeholder="جميع الفصول" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="all">جميع الفصول</SelectItem>
                          {Array.from(new Set(allStudents.map(s => String(s.class)).filter(Boolean))).sort().map(c => (
                            <SelectItem key={c} value={c}>فصل {c}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                {(() => {
                  const query = studentsSearchQuery.trim().toLowerCase();
                  const list = allStudents.filter(s => {
                    const matchesSearch = !query || s.full_name.toLowerCase().includes(query) || s.national_id.includes(query);
                    const matchesGrade = studentsGradeFilter === 'all' || s.grade === studentsGradeFilter;
                    const matchesClass = studentsClassFilter === 'all' || String(s.class) === String(studentsClassFilter);
                    return matchesSearch && matchesGrade && matchesClass;
                  });

                  if (list.length === 0) {
                    return (
                      <div className="text-center py-12">
                        <Users className="h-12 w-12 text-muted-foreground/40 mx-auto mb-3" />
                        <p className="text-muted-foreground text-sm font-medium">لا يوجد طلاب مطابقون للبحث</p>
                      </div>
                    );
                  }

                  return (
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                      {list.map((student) => (
                        <div
                          key={student.id}
                          className="flex items-center justify-between rounded-xl border border-border/60 p-4 hover:border-primary/30 hover:bg-muted/30 transition-all duration-200 shadow-sm"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary border border-primary/20 shrink-0 font-bold text-sm">
                              {student.full_name.slice(0, 1)}
                            </div>
                            <div className="min-w-0">
                              <p className="font-bold text-sm text-foreground truncate">{student.full_name}</p>
                              <p className="text-xs text-muted-foreground mt-0.5">
                                {student.grade} - فصل {student.class}
                              </p>
                              <p className="text-[11px] text-muted-foreground/80 font-mono-numbers">
                                الهوية: {student.national_id ? (student.national_id.startsWith('****') ? student.national_id : `****${student.national_id.slice(-4)}`) : 'غير متوفر'}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-1 shrink-0 mr-2">
                            <Button
                              variant="outline"
                              size="sm"
                              className="h-8 px-2 gap-1 text-xs text-primary border-primary/30 hover:bg-primary/10 rounded-lg font-bold bg-primary/5"
                              onClick={() => {
                                setProfileInitialTab('ai-advisor');
                                setProfileStudentId(student.id);
                              }}
                              title="مرآة ولي الأمر والمستشار الذكي (AI) 🧠"
                            >
                              <Brain className="h-3.5 w-3.5 text-primary animate-pulse" />
                              <span className="hidden sm:inline">المستشار الذكي</span>
                            </Button>

                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 text-muted-foreground hover:text-foreground hover:bg-muted rounded-lg"
                              onClick={() => {
                                setProfileInitialTab('overview');
                                setProfileStudentId(student.id);
                              }}
                              title="عرض ملف الطالب 👁️"
                            >
                              <Eye className="h-4 w-4" />
                            </Button>
                            {isSupervisor && (
                              <Button
                                variant="outline"
                                size="sm"
                                className="h-8 gap-1 text-xs text-amber-600 border-amber-500/30 hover:bg-amber-500/10 rounded-lg font-semibold"
                                onClick={() => setResetPasswordTarget({ type: 'student', id: student.id, name: student.full_name })}
                                title="تغيير كلمة المرور 🔑"
                              >
                                <KeyRound className="h-3.5 w-3.5" />
                                <span>تغيير</span>
                              </Button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  );
                })()}
              </CardContent>
            </Card>
          </TabsContent>

          {/* أعذار الغياب المرفوعة */}
          {canApproveExcuses && teacher && (
            <TabsContent value="excuses" className="mt-0">
              <AbsenceExcusesManager
                schoolId={teacher.school_id}
                reviewerId={teacher.id}
                reviewerName={teacher.full_name}
                onExcuseProcessed={() => {
                  fetchData(teacher);
                }}
              />
            </TabsContent>
          )}
        </Tabs>
      </div>

      {/* Students picker */}
      <Dialog open={pickerOpen} onOpenChange={setPickerOpen}>
        <DialogContent className="max-w-lg max-h-[90vh] flex flex-col p-4 sm:p-6 rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold">تحديد الطلاب</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant={pickerClassKey === 'all' ? 'default' : 'outline'} onClick={() => setPickerClassKey('all')}>
                الكل ({allStudents.length})
              </Button>
              {classGroups.map(cg => (
                <Button key={cg.key} size="sm" variant={pickerClassKey === cg.key ? 'default' : 'outline'} onClick={() => setPickerClassKey(cg.key)}>
                  {cg.grade} - {cg.section}
                </Button>
              ))}
            </div>
            <div className="relative">
              <Search className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input placeholder="بحث..." value={pickerSearch} onChange={(e) => setPickerSearch(e.target.value)} className="pr-10" />
            </div>
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>المحددون: {pickerDraft.length}</span>
              <div className="flex gap-1">
                <Button size="sm" variant="ghost" className="h-7 text-xs"
                  onClick={() => setPickerDraft(prev => [...new Set([...prev, ...pickerStudents.map(s => s.id)])])}>
                  تحديد الظاهر
                </Button>
                <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => setPickerDraft([])}>مسح</Button>
              </div>
            </div>
            <div className="max-h-72 overflow-y-auto rounded-lg border divide-y">
              {pickerStudents.map(s => (
                <div key={s.id} className="flex items-center justify-between px-4 py-2.5 hover:bg-muted/50 transition-colors rounded-lg">
                  <label className="flex items-center gap-3 cursor-pointer flex-1 min-w-0">
                    <Checkbox
                      checked={pickerDraft.includes(s.id)}
                      onCheckedChange={() => setPickerDraft(prev => prev.includes(s.id) ? prev.filter(x => x !== s.id) : [...prev, s.id])}
                    />
                    <span className="text-sm font-medium truncate">{s.full_name}</span>
                    <span className="text-xs text-muted-foreground shrink-0">{s.grade} - فصل {s.class}</span>
                  </label>
                  {isSupervisor && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 text-amber-600 hover:bg-amber-500/10 shrink-0 mr-2"
                      onClick={(e) => {
                        e.stopPropagation();
                        e.preventDefault();
                        setResetPasswordTarget({ type: 'student', id: s.id, name: s.full_name });
                      }}
                      title="تغيير كلمة المرور 🔑"
                    >
                      <KeyRound className="h-4 w-4" />
                    </Button>
                  )}
                </div>
              ))}
              {pickerStudents.length === 0 && <p className="text-center text-sm text-muted-foreground py-6">لا يوجد طلاب</p>}
            </div>
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setPickerOpen(false)}>إلغاء</Button>
            <Button onClick={() => { setSelectedStudentIds(pickerDraft); setPickerOpen(false); }}>انتهاء ({pickerDraft.length})</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>


      {/* Student Profile Dialog */}
      {profileStudent && (
        <StudentProfile
          studentId={profileStudent.id}
          studentName={profileStudent.full_name}
          studentGrade={profileStudent.grade}
          studentClass={profileStudent.class}
          nationalId={profileStudent.national_id}
          nationalIdLast4={profileStudent.national_id ? profileStudent.national_id.slice(-4) : undefined}
          open={!!profileStudentId}
          onClose={() => setProfileStudentId(null)}
          canChangePassword={true}
          initialTab={profileInitialTab}
        />
      )}

      <ResetPasswordModal
        open={!!resetPasswordTarget}
        onClose={() => setResetPasswordTarget(null)}
        target={resetPasswordTarget}
        onSuccess={() => teacher && fetchData(teacher)}
      />
    </div>
  );
}
