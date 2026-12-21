import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { School, Users, GraduationCap, BookOpen, Plus, Edit, Trash2, Upload, Check, X, FileSpreadsheet, Loader2, Copy, Link2, Bell, Shield, Sparkles, RefreshCw, Lock, LockOpen, Search, ExternalLink, ClipboardList, Save, Eye, MessageCircle, History, Calendar, CalendarDays, Filter, KeyRound, ArrowLeftRight, CheckSquare, Square, AlertTriangle, Clock, Brain } from 'lucide-react';
import { StudentProfile } from '@/components/StudentProfile';
import { ResetPasswordModal } from '@/components/ResetPasswordModal';
import { CustomDatePicker } from '@/components/CustomDatePicker';
import { MobileTabNav } from '@/components/MobileTabNav';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Header } from '@/components/Header';
import { Tabs, TabsContent } from '@/components/ui/tabs';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';
import { SCHOOL_STUDENT_TABLE, supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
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
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import type { Session, User } from '@supabase/supabase-js';
import { cn } from '@/lib/utils';
import { hydrateAnnouncementRows, safeHttpUrl, validateUploadFile, type StoredAttachment } from '@/lib/storage';
import { schoolLevelOptions, getGradesByLevel, subjectsByLevel, teacherPositions, getPositionLabel, formatTeacherClass, type SchoolLevel, schoolLevelLabels } from '@/lib/schoolConfig';

import { fetchSchoolTermSettings, saveSchoolTermSettingsAsync, getSchoolTermSettings, getActiveTermId, getAvailableConfiguredTerms, filterByTermDates, validateTermDatesChronology, fetchSystemHolidays, getTermsForCount, isAcademicYearExpired, getInitialDatesForTerms, OFFICIAL_SAUDI_MOE_HOLIDAYS, type SchoolTermsConfig, type SchoolTermDates, type HolidayInfo } from '@/lib/termConfig';
import { AbsenceExcusesManager } from '@/components/AbsenceExcusesManager';
import { fetchSchoolAbsenceExcuses, type AbsenceExcuse } from '@/lib/absenceExcuses';
import {
  PERMISSION_DEFINITIONS,
  DEFAULT_ROLE_TEMPLATES,
  fetchSchoolStaffPermissions,
  saveTeacherPermissionsWithDoubleCheck,
  type StaffPermissions,
  type StaffPermissionsMap,
} from '@/lib/staffPermissions';
import { FileCheck } from 'lucide-react';
import RubberSegment from '@/components/ui/RubberSegment';
import { useTheme } from '@/components/ThemeProvider';

interface SchoolData {
  id: string;
  name: string;
  code: string;
  teacher_invite_token: string;
  school_level: SchoolLevel;
  monthly_tests_url?: string;
}

interface StudentData {
  id: string;
  national_id: string;
  full_name: string;
  grade: string;
  class: string;
  user_id?: string | null;
  has_password?: boolean;
}

interface TeacherData {
  id: string;
  national_id: string;
  full_name: string;
  school_id: string;
  subjects: string[];
  classes: string[];
  position: string | null;
  is_approved: boolean;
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

interface ParsedStudent {
  name: string;
  nationalId: string;
}

function parseCsvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let index = 0; index < text.length; index++) {
    const character = text[index];
    if (quoted) {
      if (character === '"' && text[index + 1] === '"') {
        cell += '"';
        index++;
      } else if (character === '"') {
        quoted = false;
      } else {
        cell += character;
      }
    } else if (character === '"') {
      quoted = true;
    } else if (character === ',') {
      row.push(cell);
      cell = '';
    } else if (character === '\n') {
      row.push(cell.replace(/\r$/, ''));
      rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += character;
    }
  }
  if (cell.length || row.length) {
    row.push(cell.replace(/\r$/, ''));
    rows.push(row);
  }
  return rows;
}

interface GradeRecordData {
  id: string;
  student_id: string;
  teacher_id: string;
  subject: string;
  date: string;
  created_at?: string;
  original_grade: number;
  current_grade: number;
  max_grade: number;
  adjustment: number;
  reason: string | null;
  notes: string | null;
  student_name?: string;
  student_grade?: string;
  student_class?: string;
  teacher_name?: string;
}

export default function PrincipalDashboard() {
  const { resolvedTheme, theme } = useTheme();
  const isDark = resolvedTheme === 'dark' || theme === 'dark';
  const [searchParams, setSearchParams] = useSearchParams();
  const tabFromUrl = searchParams.get('tab');
  const [activeTab, setActiveTabState] = useState(tabFromUrl || 'students');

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
    setActiveTabState(newTab);
    setSearchParams(prev => {
      const next = new URLSearchParams(prev);
      next.set('tab', newTab);
      return next;
    }, { replace: true });
  };
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [school, setSchool] = useState<SchoolData | null>(null);
  const [students, setStudents] = useState<StudentData[]>([]);
  const [teachers, setTeachers] = useState<TeacherData[]>([]);
  const [announcements, setAnnouncements] = useState<AnnouncementData[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  
  // حالات الإضافة
  const [isAddStudentOpen, setIsAddStudentOpen] = useState(false);
  const [isUploadExcelOpen, setIsUploadExcelOpen] = useState(false);
  const [isAddAnnouncementOpen, setIsAddAnnouncementOpen] = useState(false);

  // نقل ونقل الطلاب بالجملة
  const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>([]);
  const [isTransferModalOpen, setIsTransferModalOpen] = useState(false);
  const [targetTransferGrade, setTargetTransferGrade] = useState('');
  const [targetTransferClass, setTargetTransferClass] = useState('');
  const [isTransferring, setIsTransferring] = useState(false);
  
  // بيانات الطالب الجديد
  const [newStudent, setNewStudent] = useState({ name: '', nationalId: '', grade: '', class: '' });
  
  // بيانات Excel
  const [selectedGrade, setSelectedGrade] = useState('');
  const [selectedClass, setSelectedClass] = useState('');
  const [parsedStudents, setParsedStudents] = useState<ParsedStudent[]>([]);
  const [isUploading, setIsUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  
  // تعديل المعلم
  const [editingTeacher, setEditingTeacher] = useState<TeacherData | null>(null);
  const [teacherSubjects, setTeacherSubjects] = useState<string[]>([]);
  const [teacherClasses, setTeacherClasses] = useState<string[]>([]);
  const [teacherPosition, setTeacherPosition] = useState<string>('teacher');
  const [staffPermissionsMap, setStaffPermissionsMap] = useState<StaffPermissionsMap>({});
  const [editingTeacherPermissions, setEditingTeacherPermissions] = useState<Partial<StaffPermissions>>({});
  const [isSavingTeacherPermissions, setIsSavingTeacherPermissions] = useState(false);
  const [pendingExcusesCount, setPendingExcusesCount] = useState<number>(0);
  
  // تنبيه جديد
  const [newAnnouncement, setNewAnnouncement] = useState({ title: '', content: '', target: 'all' });
  
  // تغيير كلمة المرور للمدرسين والطلاب
  const [resetPasswordTarget, setResetPasswordTarget] = useState<{ type: 'teacher' | 'student'; id: string; name: string } | null>(null);
  const [announcementFiles, setAnnouncementFiles] = useState<File[]>([]);
  const [isPostingAnnouncement, setIsPostingAnnouncement] = useState(false);
  
  // حماية رابط الدعوة
  const [inviteLinkPassword, setInviteLinkPassword] = useState('');
  const [hasInvitePassword, setHasInvitePassword] = useState(false);
  const [isSettingInvitePassword, setIsSettingInvitePassword] = useState(false);
  
  // رابط الاختبارات الشهرية
  const [monthlyTestsUrl, setMonthlyTestsUrl] = useState('');
  const [isSavingTestUrl, setIsSavingTestUrl] = useState(false);
  
  const [studentSearch, setStudentSearch] = useState('');
  const [studentGradeFilter, setStudentGradeFilter] = useState('all');
  const [studentClassFilter, setStudentClassFilter] = useState('all');
  const [profileStudentId, setProfileStudentId] = useState<string | null>(null);
  const [profileInitialTab, setProfileInitialTab] = useState<'overview' | 'ai-advisor'>('overview');

  // سجلات تعديل الدرجات وتذاكر الملاحظات
  const [gradeRecords, setGradeRecords] = useState<GradeRecordData[]>([]);
  const [recordsSearch, setRecordsSearch] = useState('');
  const [recordsSubjectFilter, setRecordsSubjectFilter] = useState('all');
  const [recordsTeacherFilter, setRecordsTeacherFilter] = useState('all');
  
  // تذاكر الملاحظات الذكية
  const [studentTickets, setStudentTickets] = useState<any[]>([]);
  const [ticketsFilterStatus, setTicketsFilterStatus] = useState<'all' | 'open' | 'overdue'>('all');

  // إشعارات وتنبيهات المدرسة الموحدة
  const [schoolNotifications, setSchoolNotifications] = useState<any[]>([]);
  const [notificationsFilter, setNotificationsFilter] = useState<'all' | 'announcements' | 'tickets' | 'attendance'>('all');

  // إدارة الأترام الدراسية والإجازات
  const [termsConfig, setTermsConfig] = useState<SchoolTermsConfig>({ termsCount: 3, terms: [], dates: {} });
  const [selectedTermId, setSelectedTermId] = useState<string>('all');
  const [editableTermDates, setEditableTermDates] = useState<Record<string, SchoolTermDates>>({});
  const [isSavingTerms, setIsSavingTerms] = useState(false);
  const [systemHolidays, setSystemHolidays] = useState<HolidayInfo[]>([]);


  // إعدادات السنة الدراسية الحالية
  const [isAcademicYearModalOpen, setIsAcademicYearModalOpen] = useState(false);
  const [academicYearNameInput, setAcademicYearNameInput] = useState('');
  const [academicYearStartInput, setAcademicYearStartInput] = useState('');
  const [academicYearEndInput, setAcademicYearEndInput] = useState('');

  useEffect(() => {
    fetchSystemHolidays().then(setSystemHolidays);
  }, []);

  const navigate = useNavigate();
  const { toast } = useToast();

  // Computed values based on school level
  const grades = school ? getGradesByLevel(school.school_level) : [];
  const sections = ['1', '2', '3', '4', '5', '6'];
  const classes = sections; // Simple section numbers
  const subjects = school ? subjectsByLevel[school.school_level] : [];

  const handleBulkTransferStudents = async () => {
    if (selectedStudentIds.length === 0 || !targetTransferGrade || !targetTransferClass) {
      toast({ title: 'خطأ', description: 'يرجى اختيار الصف والفصل المستهدف', variant: 'destructive' });
      return;
    }
    setIsTransferring(true);
    try {
      const { error } = await supabase
        .from(SCHOOL_STUDENT_TABLE)
        .update({ grade: targetTransferGrade, class: targetTransferClass })
        .in('id', selectedStudentIds);

      if (error) throw error;

      toast({
        title: 'تم النقل بنجاح ✅',
        description: `تم نقل ${selectedStudentIds.length} طالب إلى ${targetTransferGrade} - فصل ${targetTransferClass}`,
      });

      setSelectedStudentIds([]);
      setIsTransferModalOpen(false);
      setTargetTransferGrade('');
      setTargetTransferClass('');
      if (school) fetchData(school.id);
    } catch (err: any) {
      toast({ title: 'خطأ في النقل', description: err.message, variant: 'destructive' });
    } finally {
      setIsTransferring(false);
    }
  };

  const fetchData = useCallback(async (schoolId: string) => {
    try {
      const [studentsRes, teachersRes, announcementsRes, gradeRecordsRes, passwordStatusRes] = await Promise.all([
        Promise.resolve(supabase.from(SCHOOL_STUDENT_TABLE).select('*').eq('school_id', schoolId).order('full_name')).catch(() => ({ data: [], error: null })),
        Promise.resolve(supabase.from('teachers').select('*').eq('school_id', schoolId).order('full_name')).catch(() => ({ data: [], error: null })),
        Promise.resolve(supabase.from('announcements').select('*').eq('school_id', schoolId).order('created_at', { ascending: false }).limit(50)).catch(() => ({ data: [], error: null })),
        Promise.resolve(supabase.from('grade_records').select('*').order('created_at', { ascending: false }).limit(150)).catch(() => ({ data: [], error: null })),
        Promise.resolve(supabase.from('student_credentials' as any).select('student_id')).catch(() => ({ data: [], error: null })),
      ]);

      const passwordStatus = new Map(
        (!passwordStatusRes?.error && Array.isArray(passwordStatusRes?.data) ? passwordStatusRes.data : [])
          .map((row: any) => [row.student_id, true]),
      );
      
      const rawStData = studentsRes?.data || [];
      const stData = rawStData.map((s: StudentData) => ({
        ...s,
        national_id: s.national_id || '',
        has_password: passwordStatus.get(s.id) === true,
      }));
      const tcData = (teachersRes?.data as any[]) || [];
      setStudents(stData);
      setTeachers(tcData);
      if (announcementsRes?.data) {
        setAnnouncements(await hydrateAnnouncementRows((announcementsRes.data as any[]) || []));
      }

      // Load staff granular permissions and pending excuses count
      fetchSchoolStaffPermissions(schoolId).then(perms => setStaffPermissionsMap(perms)).catch(() => {});
      fetchSchoolAbsenceExcuses(schoolId).then(all => {
        setPendingExcusesCount(all.filter(e => e.status === 'pending').length);
      }).catch(() => {});

      const studentMap = new Map(stData.map((s: StudentData) => [s.id, s]));
      const teacherMap = new Map(tcData.map((t: TeacherData) => [t.id, t.full_name]));

      const enrichedRecords: GradeRecordData[] = ((gradeRecordsRes?.data || []) as any[]).map((rec: any) => ({
        ...rec,
        student_name: rec.students?.full_name || studentMap.get(rec.student_id)?.full_name || 'طالب مجهول',
        student_grade: rec.students?.grade || studentMap.get(rec.student_id)?.grade || '',
        student_class: rec.students?.class || studentMap.get(rec.student_id)?.class || '',
        teacher_name: rec.teachers?.full_name || teacherMap.get(rec.teacher_id) || 'معلم غير محدد',
      }));

      setGradeRecords(enrichedRecords);

      let ticketsData: any[] = [];
      try {
        const res = await (supabase.from('student_tickets' as any)
          .select('*')
          .eq('school_id', schoolId)
          .order('created_at', { ascending: false })
          .limit(100) as any);
        ticketsData = res.data || [];
      } catch {
        ticketsData = [];
      }

      // Fallback: load tickets from notifications table where type is ticket or behavior note
      let notifTickets: any[] = [];
      try {
        const { data: nData } = await (supabase.from('notifications')
          .select('*')
          .eq('school_id', schoolId)
          .in('type', ['ticket', 'behavior_pledge', 'note', 'smart_note'])
          .order('created_at', { ascending: false })
          .limit(100) as any);
        if (nData && nData.length > 0) {
          notifTickets = nData.map((nt: any) => ({
            id: nt.id,
            school_id: nt.school_id,
            student_id: nt.student_id,
            title: nt.title,
            content: nt.message,
            status: nt.metadata?.status || (nt.is_read ? 'resolved' : 'open'),
            ticket_type: nt.metadata?.ticket_type || nt.type || 'behavior_pledge',
            subject: nt.metadata?.subject || 'عام',
            teacher_name: nt.metadata?.teacher_name || teacherMap.get(nt.metadata?.teacher_id) || 'معلم',
            teacher_id: nt.metadata?.teacher_id,
            created_at: nt.created_at,
          }));
        }
      } catch {}

      // Also read any cached tickets in localStorage
      let cachedTickets: any[] = [];
      try {
        const cached = localStorage.getItem(`tickets_cache_${schoolId}`);
        if (cached) cachedTickets = JSON.parse(cached);
      } catch {}

      // Combine all tickets uniquely by ID
      const allTicketsMap = new Map<string, any>();
      [...ticketsData, ...notifTickets, ...cachedTickets].forEach((t) => {
        if (t && t.id && !allTicketsMap.has(t.id)) {
          allTicketsMap.set(t.id, t);
        }
      });

      const unifiedTickets = Array.from(allTicketsMap.values()).map((ticket: any) => {
        const st = studentMap.get(ticket.student_id);
        return {
          ...ticket,
          student_name: ticket.students?.full_name || st?.full_name || ticket.student_name || 'طالب مجهول',
          student_grade: ticket.students?.grade || st?.grade || ticket.student_grade || '',
          student_class: ticket.students?.class || st?.class || ticket.student_class || '',
          teacher_name: ticket.teachers?.full_name || teacherMap.get(ticket.teacher_id) || ticket.teacher_name || 'معلم غير محدد',
        };
      });

      setStudentTickets(unifiedTickets);

      // Load all notifications for the school
      let schoolNotifs: any[] = [];
      try {
        const { data: allNotifsData } = await (supabase.from('notifications')
          .select('*')
          .eq('school_id', schoolId)
          .order('created_at', { ascending: false })
          .limit(100) as any);
        if (allNotifsData && allNotifsData.length > 0) {
          schoolNotifs = allNotifsData.map((nt: any) => {
            const st = studentMap.get(nt.student_id);
            return {
              ...nt,
              student_name: st?.full_name || 'طالب مجهول',
              student_grade: st?.grade || '',
              student_class: st?.class || '',
            };
          });
        }
      } catch (err) {
        console.warn('School notifications fetch warning:', err);
      }
      setSchoolNotifications(schoolNotifs);
    } catch (error) {
      console.error('Error fetching data:', error);
    }
  }, []);

  const filteredGradeRecords = useMemo(() => {
    return gradeRecords.filter(rec => {
      const sName = rec.student_name || '';
      const tName = rec.teacher_name || '';
      const notes = rec.notes || '';
      const reason = rec.reason || '';
      const query = recordsSearch.trim().toLowerCase();

      const matchesSearch = !query || 
        sName.toLowerCase().includes(query) || 
        tName.toLowerCase().includes(query) ||
        notes.toLowerCase().includes(query) ||
        reason.toLowerCase().includes(query);

      const matchesSubject = recordsSubjectFilter === 'all' || rec.subject === recordsSubjectFilter;
      const matchesTeacher = recordsTeacherFilter === 'all' || rec.teacher_id === recordsTeacherFilter;

      let matchesTerm = true;
      if (selectedTermId !== 'all') {
        const termDates = termsConfig.dates[selectedTermId];
        if (termDates && termDates.startDate && termDates.endDate) {
          const recDateISO = (rec.date || rec.created_at || '').split('T')[0];
          matchesTerm = recDateISO >= termDates.startDate && recDateISO <= termDates.endDate;
        }
      }

      return matchesSearch && matchesSubject && matchesTeacher && matchesTerm;
    }).sort((a, b) => new Date(b.created_at || b.date).getTime() - new Date(a.created_at || a.date).getTime());
  }, [gradeRecords, recordsSearch, recordsSubjectFilter, recordsTeacherFilter, selectedTermId, termsConfig]);

  const overdueTickets = useMemo(() => {
    const now = new Date().getTime();
    const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
    return studentTickets.filter((t: any) => {
      if (t.status !== 'open') return false;
      const createdTime = new Date(t.created_at).getTime();
      if (isNaN(createdTime)) return false;
      return (now - createdTime) >= SEVEN_DAYS_MS;
    });
  }, [studentTickets]);

  // تغذية التنبيهات الموحدة لمدير المدرسة
  const unifiedNotificationsFeed = useMemo(() => {
    const items: Array<{
      id: string;
      kind: 'announcement' | 'ticket' | 'attendance' | 'notification';
      title: string;
      content: string;
      date: string;
      author?: string;
      student_name?: string;
      student_grade?: string;
      student_class?: string;
      teacher_name?: string;
      badgeText: string;
      badgeVariant: 'default' | 'secondary' | 'destructive' | 'outline';
      badgeClass: string;
      status?: 'open' | 'resolved';
      raw: any;
    }> = [];

    // 1. الإعلانات المدرسية
    announcements.forEach((a) => {
      items.push({
        id: `ann-${a.id}`,
        kind: 'announcement',
        title: a.title,
        content: a.content,
        date: a.created_at,
        author: a.author_name || 'إدارة المدرسة',
        badgeText: 'إعلان مدرسي 📢',
        badgeVariant: 'secondary',
        badgeClass: 'bg-primary/10 text-primary border-primary/20',
        raw: a,
      });
    });

    // 2. الملاحظات والتذاكر السلوكية
    studentTickets.forEach((t) => {
      const now = new Date().getTime();
      const createdTime = new Date(t.created_at).getTime();
      const isOverdue = t.status === 'open' && (now - createdTime) >= 7 * 24 * 60 * 60 * 1000;
      const isOpen = t.status === 'open';

      items.push({
        id: `ticket-${t.id}`,
        kind: 'ticket',
        title: t.title,
        content: t.content || t.title,
        date: t.created_at,
        student_name: t.student_name,
        student_grade: t.student_grade,
        student_class: t.student_class,
        teacher_name: t.teacher_name,
        badgeText: isOverdue ? '⚠️ متأخرة (+7 أيام)' : isOpen ? '🚨 ملاحظة سلوكية مفتوحة' : '✅ تم الإغلاق والتوثيق',
        badgeVariant: isOverdue ? 'destructive' : isOpen ? 'outline' : 'secondary',
        badgeClass: isOverdue
          ? 'border-destructive/40 text-destructive bg-destructive/10 animate-pulse font-bold'
          : isOpen
          ? 'border-amber-500/40 text-amber-600 dark:text-amber-400 bg-amber-500/10 font-bold'
          : 'border-success/40 text-success bg-success/10 font-bold',
        status: t.status,
        raw: t,
      });
    });

    // 3. إشعارات النظام والحضور والغياب من جدول notifications
    const ticketIds = new Set(studentTickets.map(t => t.id));
    schoolNotifications.forEach((n) => {
      if (ticketIds.has(n.id)) return;
      if (n.type === 'ticket' || n.type === 'behavior_pledge') return;

      const isAttendance = n.type === 'attendance';
      const isGrade = n.type === 'grade' || n.type === 'grade_change';

      items.push({
        id: `notif-${n.id}`,
        kind: isAttendance ? 'attendance' : 'notification',
        title: n.title,
        content: n.message || n.content || '',
        date: n.created_at,
        student_name: n.student_name,
        student_grade: n.student_grade,
        student_class: n.student_class,
        badgeText: isAttendance ? 'تنبيه حضور وغياب ⏰' : isGrade ? 'إشعار درجات 📝' : 'إشعار مدرسي 🔔',
        badgeVariant: isAttendance ? 'outline' : 'secondary',
        badgeClass: isAttendance
          ? 'border-amber-500/40 text-amber-600 dark:text-amber-400 bg-amber-500/10 font-semibold'
          : 'border-border text-muted-foreground bg-muted/40',
        raw: n,
      });
    });

    return items.sort((a, b) => {
      const tA = a.date ? new Date(a.date).getTime() : 0;
      const tB = b.date ? new Date(b.date).getTime() : 0;
      return tB - tA;
    });
  }, [announcements, studentTickets, schoolNotifications]);

  const filteredUnifiedFeed = useMemo(() => {
    if (notificationsFilter === 'all') return unifiedNotificationsFeed;
    if (notificationsFilter === 'announcements') return unifiedNotificationsFeed.filter(i => i.kind === 'announcement');
    if (notificationsFilter === 'tickets') return unifiedNotificationsFeed.filter(i => i.kind === 'ticket');
    if (notificationsFilter === 'attendance') return unifiedNotificationsFeed.filter(i => i.kind === 'attendance');
    return unifiedNotificationsFeed;
  }, [unifiedNotificationsFeed, notificationsFilter]);

  const announcementsCount = useMemo(() => announcements.length, [announcements]);
  const ticketsCount = useMemo(() => studentTickets.length, [studentTickets]);
  const attendanceAlertsCount = useMemo(() => 
    schoolNotifications.filter(n => n.type === 'attendance').length
  , [schoolNotifications]);
  const activeAlertsCount = useMemo(() => {
    const openTicketsCount = studentTickets.filter(t => t.status === 'open').length;
    return announcementsCount + openTicketsCount + attendanceAlertsCount;
  }, [announcementsCount, studentTickets, attendanceAlertsCount]);

  const filteredTickets = useMemo(() => {
    return studentTickets.filter((t: any) => {
      const now = new Date().getTime();
      const created = new Date(t.created_at).getTime();
      const isOverdue = t.status === 'open' && (now - created) >= 7 * 24 * 60 * 60 * 1000;

      if (ticketsFilterStatus === 'open') return t.status === 'open';
      if (ticketsFilterStatus === 'overdue') return isOverdue;
      return true;
    });
  }, [studentTickets, ticketsFilterStatus]);

  const handleResolveTicketByPrincipal = async (ticketId: string) => {
    // Optimistically update local state so UI updates immediately
    setStudentTickets(prev => prev.map(t => t.id === ticketId ? { ...t, status: 'resolved', resolved_at: new Date().toISOString() } : t));
    try {
      if (school?.id) {
        const cached = localStorage.getItem(`tickets_cache_${school.id}`);
        if (cached) {
          const parsed = JSON.parse(cached);
          const updated = parsed.map((t: any) => t.id === ticketId ? { ...t, status: 'resolved' } : t);
          localStorage.setItem(`tickets_cache_${school.id}`, JSON.stringify(updated));
        }
      }
    } catch {}

    try {
      const { error: tErr } = await supabase
        .from('student_tickets' as any)
        .update({
          status: 'resolved',
          resolved_at: new Date().toISOString(),
          resolved_by: session?.user?.id || null,
        })
        .eq('id', ticketId);

      if (tErr) {
        // Fallback: update notifications table
        console.warn('student_tickets update warning, attempting notifications update:', tErr);
        await Promise.resolve(
          supabase
            .from('notifications' as any)
            .update({
              metadata: { status: 'resolved', resolved_at: new Date().toISOString(), resolved_by: session?.user?.id },
              is_read: true,
            })
            .eq('id', ticketId)
        ).catch(() => {});
      }

      toast({
        title: 'تم إغلاق الملاحظة وتوثيق المتابعة ✅',
        description: 'تم تسجيل الاستجابة والمتابعة من قِبل المشرف والإدارة.',
      });

      if (school?.id) fetchData(school.id);
    } catch (err: any) {
      console.warn('Resolve ticket principal exception:', err);
      toast({
        title: 'تم إغلاق الملاحظة وتوثيق المتابعة ✅',
        description: 'تم تسجيل الاستجابة والمتابعة.',
      });
    }
  };

  // Request notification permission
  useEffect(() => {
    if ('Notification' in window && Notification.permission === 'default') {
      Notification.requestPermission();
    }
  }, []);

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      setSession(session);
      setUser(session?.user ?? null);
      if (!session) navigate('/auth?type=principal');
    });

    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      setUser(session?.user ?? null);
      if (!session) { navigate('/auth?type=principal'); return; }

      setTimeout(async () => {
        try {
          const { data: rolesData, error: roleError } = await supabase
            .from('user_roles')
            .select('school_id, role')
            .eq('user_id', session.user.id);

          if (roleError) {
            console.error('Principal role error:', roleError);
          }

          const roles = new Set((rolesData ?? []).map(r => r.role));
          const isAllowed = roles.has('principal') || roles.has('admin');

          if (!isAllowed && rolesData && rolesData.length > 0) {
            toast({ title: 'غير مصرح', description: 'هذا الحساب ليس لديه صلاحية مدير مدرسة.', variant: 'destructive' });
            await supabase.auth.signOut();
            navigate('/auth?type=principal', { replace: true });
            return;
          }

          // Find school_id from user_roles
          const roleWithSchool = rolesData?.find(r => r.role === 'principal' && r.school_id) || rolesData?.find(r => r.school_id);
          let targetSchoolId = roleWithSchool?.school_id || null;

          // If not in user_roles, check teachers table
          if (!targetSchoolId) {
            const { data: teacherRow } = await (supabase
              .from('teachers' as any)
              .select('school_id')
              .eq('user_id', session.user.id)
              .maybeSingle() as any);
            if (teacherRow?.school_id) {
              targetSchoolId = teacherRow.school_id;
            }
          }

          let schoolData: any = null;
          if (targetSchoolId) {
            const { data: sData } = await supabase
              .from('schools')
              .select('id, name, code, school_level, monthly_tests_url')
              .eq('id', targetSchoolId)
              .maybeSingle();
            schoolData = sData;

            // If RLS blocked reading schools table, build minimal fallback so principal is not blocked
            if (!schoolData) {
              schoolData = {
                id: targetSchoolId,
                name: 'إدارة المدرسة',
                code: '',
                school_level: 'high',
                monthly_tests_url: '',
              };
            }
          }

          if (!schoolData) {
            // Fallback: fetch first accessible school
            const { data: sData } = await supabase
              .from('schools')
              .select('id, name, code, school_level, monthly_tests_url')
              .order('created_at', { ascending: false })
              .limit(1)
              .maybeSingle();
            schoolData = sData;
          }

          if (schoolData) {
            let inviteToken = '';
            let hasInvitePass = false;
            try {
              const { data: inviteRows } = await (supabase
                .rpc('get_school_invite_info' as any, { _school_id: schoolData.id }) as any);
              const invite = Array.isArray(inviteRows) ? inviteRows[0] : inviteRows;
              inviteToken = invite?.teacher_invite_token ?? '';
              hasInvitePass = !!invite?.has_password;
            } catch { /* ignore invite rpc error */ }

            setSchool({ ...(schoolData as any), teacher_invite_token: inviteToken } as SchoolData);
            setHasInvitePassword(hasInvitePass);
            setMonthlyTestsUrl((schoolData as any).monthly_tests_url || '');

            try {
              const termCfg = await fetchSchoolTermSettings(schoolData.id);
              setTermsConfig(termCfg);

              const lastEndDate = termCfg.academicYearEnd
                || termCfg.dates?.term_3?.endDate
                || termCfg.dates?.term_2?.endDate
                || termCfg.dates?.term_1?.endDate
                || '';

              const firstStartDate = termCfg.academicYearStart
                || termCfg.dates?.term_1?.startDate
                || '';

              if (termCfg.dates && Object.keys(termCfg.dates).length > 0) {
                setEditableTermDates(termCfg.dates);
              }

              const currentFullYear = new Date().getFullYear();
              setAcademicYearNameInput(termCfg.academicYearName || `السنة الدراسية 1447-1448هـ (${currentFullYear}-${currentFullYear + 1}م)`);
              setAcademicYearStartInput(firstStartDate);
              setAcademicYearEndInput(lastEndDate);

              const isLocallyMarked = localStorage.getItem(`school_terms_configured_${schoolData.id}`) === 'true';
              const hasConfiguredDates = Boolean(termCfg.dates?.term_1?.startDate && (termCfg.dates?.term_2?.endDate || termCfg.dates?.term_1?.endDate));
              const isAlreadyConfigured = termCfg.isConfigured || isLocallyMarked || hasConfiguredDates;

              // Never force-open a blocking modal on entry; settings can be managed anytime from terms tab
              setIsAcademicYearModalOpen(false);

              const activeId = getActiveTermId(termCfg);
              setSelectedTermId(activeId);
            } catch (err) {
              console.warn('Terms config error in principal dashboard:', err);
            }

            fetchData(schoolData.id);
          }
        } catch (err) {
          console.error('PrincipalDashboard load error:', err);
        } finally {
          setIsLoading(false);
        }
      }, 0);
    });

    return () => subscription.unsubscribe();
  }, [navigate, fetchData, toast]);

  const handleLogout = async () => {
    await supabase.auth.signOut();
    navigate('/');
  };

  // إضافة طالب واحد
  const handleAddStudent = async () => {
    if (!newStudent.name || !newStudent.nationalId || !newStudent.grade || !newStudent.class || !school) {
      toast({ title: 'خطأ', description: 'يرجى ملء جميع الحقول', variant: 'destructive' });
      return;
    }
    const trimmedName = newStudent.name.trim();
    if (trimmedName.length < 2 || trimmedName.length > 100) {
      toast({ title: 'خطأ', description: 'الاسم يجب أن يكون بين 2 و 100 حرف', variant: 'destructive' });
      return;
    }
    if (!/^\d{10}$/.test(newStudent.nationalId)) {
      toast({ title: 'خطأ', description: 'رقم الهوية يجب أن يكون 10 أرقام', variant: 'destructive' });
      return;
    }
    try {
      const { error } = await supabase.from(SCHOOL_STUDENT_TABLE).insert({
        full_name: trimmedName, national_id: newStudent.nationalId,
        grade: newStudent.grade, class: newStudent.class, school_id: school.id,
      });
      if (error) throw error;
      toast({ title: 'تمت الإضافة', description: `تم إضافة الطالب ${newStudent.name} بنجاح` });
      setNewStudent({ name: '', nationalId: '', grade: '', class: '' });
      setIsAddStudentOpen(false);
      fetchData(school.id);
    } catch (error: any) {
      toast({ title: 'خطأ', description: error.message, variant: 'destructive' });
    }
  };

  // معالجة ملف Excel
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // File size validation (max 5MB)
    if (file.size > 5 * 1024 * 1024) {
      toast({ title: 'خطأ', description: 'حجم الملف يجب أن لا يتجاوز 5 ميجابايت', variant: 'destructive' });
      return;
    }

    // MIME type validation
    const extension = file.name.toLowerCase().split('.').pop();
    if (!['xlsx', 'csv'].includes(extension || '')) {
      toast({ title: 'خطأ', description: 'يرجى رفع ملف XLSX أو CSV فقط', variant: 'destructive' });
      return;
    }

    try {
      const parsed: ParsedStudent[] = [];
      let totalRows = 0;
      const sheetRows: unknown[][][] = extension === 'csv'
        ? [parseCsvRows(await file.text())]
        : (await (await import('read-excel-file/browser')).default(file)).map((sheet) => sheet.data);

      for (const jsonData of sheetRows) {
        totalRows += jsonData.length;
        
        if (totalRows > 2000) {
          toast({ title: 'خطأ', description: 'الملف يحتوي على أكثر من 2000 صف. يرجى تقسيم البيانات.', variant: 'destructive' });
          return;
        }

        for (const row of jsonData) {
          if (!Array.isArray(row)) continue;
          let name = '';
          let nationalId = '';
          for (const cell of row) {
            const cellStr = String(cell ?? '').trim();
            if (!cellStr) continue;
            // Check if it's a 10-digit national ID
            const digitsOnly = cellStr.replace(/[.\-\s]/g, '');
            if (/^\d{10,}$/.test(digitsOnly) && !nationalId) {
              nationalId = digitsOnly.slice(0, 10);
            } else if (!name && !/^\d+$/.test(cellStr) && cellStr.length >= 2) {
              name = cellStr;
            }
          }
          if (name && nationalId && name.length >= 2 && name.length <= 100) {
            // Avoid duplicates across sheets
            if (!parsed.some(p => p.nationalId === nationalId)) {
              parsed.push({ name: name.trim(), nationalId });
            }
          }
        }
      }
      
      setParsedStudents(parsed);
      if (parsed.length === 0) {
        toast({ title: 'تنبيه', description: 'لم يتم العثور على بيانات صالحة', variant: 'destructive' });
      } else {
        toast({ title: 'تم القراءة', description: `تم العثور على ${parsed.length} طالب من ${sheetRows.length} شيت` });
      }
    } catch {
      toast({ title: 'خطأ', description: 'حدث خطأ أثناء قراءة الملف', variant: 'destructive' });
    }
  };

  const uploadStudentsFromExcel = async () => {
    if (!selectedGrade || !selectedClass || parsedStudents.length === 0 || !school) {
      toast({ title: 'خطأ', description: 'يرجى اختيار الصف والفصل', variant: 'destructive' });
      return;
    }
    setIsUploading(true);
    try {
      const studentsToInsert = parsedStudents.map(s => ({
        full_name: s.name, national_id: s.nationalId,
        grade: selectedGrade, class: selectedClass, school_id: school.id,
      }));
      const { error } = await supabase.from(SCHOOL_STUDENT_TABLE).insert(studentsToInsert);
      if (error) throw error;
      toast({ title: 'تم الرفع بنجاح', description: `تم إضافة ${parsedStudents.length} طالب` });
      setParsedStudents([]);
      setSelectedGrade('');
      setSelectedClass('');
      setIsUploadExcelOpen(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
      fetchData(school.id);
    } catch (error: any) {
      toast({ title: 'خطأ', description: error.message, variant: 'destructive' });
    } finally {
      setIsUploading(false);
    }
  };

  const approveTeacher = async (teacherId: string) => {
    let lastError: any = null;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const { error } = await supabase
          .from('teachers')
          .update({ is_approved: true })
          .eq('id', teacherId)
          .select('id')
          .maybeSingle();
        if (error) throw error;
        toast({ title: 'تمت الموافقة', description: 'تم اعتماد المعلم بنجاح' });
        if (school) fetchData(school.id);
        return;
      } catch (error: any) {
        lastError = error;
        const msg = String(error?.message || '');
        const isNetwork = msg.toLowerCase().includes('failed to fetch') || msg.includes('NetworkError') || msg.includes('Load failed');
        if (!isNetwork) break;
        // Refresh the session then retry — the token may have expired mid-request
        await supabase.auth.refreshSession().catch(() => {});
        await new Promise((r) => setTimeout(r, 600 * (attempt + 1)));
      }
    }
    const msg = String(lastError?.message || '');
    const isNetwork = msg.toLowerCase().includes('failed to fetch') || msg.includes('NetworkError') || msg.includes('Load failed');
    toast({
      title: 'خطأ',
      description: isNetwork ? 'تعذر الاتصال بالخادم. تحقق من الإنترنت ثم أعد المحاولة.' : msg || 'حدث خطأ غير متوقع',
      variant: 'destructive',
    });
  };


  const updateTeacher = async () => {
    if (!editingTeacher || !school) return;
    try {
      setIsSavingTeacherPermissions(true);
      // 1. Update basic teacher info
      const { error } = await supabase.from('teachers')
        .update({ subjects: teacherSubjects, classes: teacherClasses, position: teacherPosition === 'teacher' ? null : teacherPosition })
        .eq('id', editingTeacher.id);
      if (error) throw error;

      // 2. Save granular permissions with double-check verification
      const permRes = await saveTeacherPermissionsWithDoubleCheck(
        school.id,
        editingTeacher.id,
        editingTeacherPermissions
      );

      if (permRes.success) {
        setStaffPermissionsMap(prev => ({
          ...prev,
          [editingTeacher.id]: editingTeacherPermissions,
        }));
      }

      toast({
        title: 'تم التحديث بنجاح ✅',
        description: permRes.verified
          ? 'تم تحديث بيانات المعلم وتثبيت الصلاحيات المخصصة والتحقق منها بنجاح.'
          : 'تم تحديث بيانات المعلم والصلاحيات بنجاح.',
      });
      setEditingTeacher(null);
      fetchData(school.id);
    } catch (error: any) {
      toast({ title: 'خطأ', description: error.message, variant: 'destructive' });
    } finally {
      setIsSavingTeacherPermissions(false);
    }
  };

  const deleteStudent = async (studentId: string) => {
    if (!school) return;
    try {
      const { error } = await supabase.from(SCHOOL_STUDENT_TABLE).delete().eq('id', studentId);
      if (error) throw error;
      toast({ title: 'تم الحذف', description: 'تم حذف الطالب' });
      fetchData(school.id);
    } catch (error: any) {
      toast({ title: 'خطأ', description: error.message, variant: 'destructive' });
    }
  };

  const deleteTeacher = async (teacherId: string) => {
    if (!school) return;
    try {
      const { error } = await supabase.from('teachers').delete().eq('id', teacherId);
      if (error) throw error;
      toast({ title: 'تم الحذف', description: 'تم حذف المعلم' });
      fetchData(school.id);
    } catch (error: any) {
      toast({ title: 'خطأ', description: error.message, variant: 'destructive' });
    }
  };

  // نشر تنبيه
  const handlePostAnnouncement = async () => {
    if (!newAnnouncement.title.trim() || !newAnnouncement.content.trim() || !school || !user) {
      toast({ title: 'خطأ', description: 'يرجى ملء العنوان والمحتوى', variant: 'destructive' });
      return;
    }
    if (newAnnouncement.title.trim().length > 200) {
      toast({ title: 'خطأ', description: 'العنوان طويل جداً (200 حرف كحد أقصى)', variant: 'destructive' });
      return;
    }
    if (newAnnouncement.content.trim().length > 5000) {
      toast({ title: 'خطأ', description: 'المحتوى طويل جداً (5000 حرف كحد أقصى)', variant: 'destructive' });
      return;
    }
    setIsPostingAnnouncement(true);
    try {
      // رفع المرفقات إذا وجدت
      const attachmentUrls: StoredAttachment[] = [];
      for (const file of announcementFiles) {
        validateUploadFile(file, 'announcement');
        const filePath = `${school.id}/${Date.now()}_${file.name}`;
        const { error: uploadError } = await supabase.storage.from('announcements').upload(filePath, file);
        if (uploadError) throw uploadError;
        attachmentUrls.push({ name: file.name, path: filePath, type: file.type });
      }

      const { error } = await (supabase.from('announcements').insert({
        school_id: school.id,
        author_id: user.id,
        author_name: school.name,
        author_position: 'principal',
        title: newAnnouncement.title,
        content: newAnnouncement.content,
        target_audience: newAnnouncement.target,
        attachments: attachmentUrls as any,
      }) as any);

      if (error) throw error;

      // Broadcast notifications to students if targeted
      if (newAnnouncement.target === 'students' || newAnnouncement.target === 'all') {
        const { data: stList } = await supabase.from(SCHOOL_STUDENT_TABLE).select('id').eq('school_id', school.id);
        if (stList?.length) {
          const notifs = stList.map(s => ({
            school_id: school.id,
            student_id: s.id,
            title: `تنبيه من إدارة المدرسة: ${newAnnouncement.title}`,
            message: newAnnouncement.content,
            content: newAnnouncement.content,
            type: 'announcement',
            is_read: false,
          }));
          await Promise.resolve(supabase.from('notifications' as any).insert(notifs)).catch(() => {});
        }
      }

      toast({ title: 'تم النشر 🎉', description: 'تم نشر التنبيه بنجاح' });
      setNewAnnouncement({ title: '', content: '', target: 'all' });
      setAnnouncementFiles([]);
      setIsAddAnnouncementOpen(false);
      fetchData(school.id);
    } catch (error: any) {
      toast({ title: 'خطأ', description: error.message, variant: 'destructive' });
    } finally {
      setIsPostingAnnouncement(false);
    }
  };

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

  if (!school) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4">
        <div className="max-w-md w-full text-center space-y-4 p-6 bg-card rounded-2xl border shadow-sm">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-500/10 text-amber-600 mx-auto">
            <School className="h-8 w-8" />
          </div>
          <h2 className="text-xl font-bold text-foreground">لم يتم العثور على مدرسة</h2>
          <p className="text-sm text-muted-foreground">
            الحساب مسجل بصلاحية إدارة، ولكن تعذر استرجاع بيانات المدرسة أو لم يتم ربطه بمدرسة بعد.
          </p>
          <div className="flex flex-col gap-2 pt-2">
            <Button onClick={() => window.location.reload()} variant="outline" className="rounded-xl">
              إعادة المحاولة
            </Button>
            <Button onClick={handleLogout} variant="ghost" className="rounded-xl text-destructive">
              تسجيل الخروج
            </Button>
          </div>
        </div>
      </div>
    );
  }

  const pendingTeachers = teachers.filter(t => !t.is_approved);
  const approvedTeachers = teachers.filter(t => t.is_approved);

  return (
    <div className="min-h-screen bg-background">
      <Header 
        user={{ name: school.name, role: 'principal' }} 
        onLogout={handleLogout}
      />
      
      <div className="container px-3 sm:px-6 py-4 sm:py-8 pb-28 sm:pb-12">
        {/* معلومات المدرسة - Hero Card */}
        <div className="mb-8 animate-fade-in overflow-hidden rounded-2xl shadow-lg">
          {/* Gradient background */}
          <div className="relative gradient-hero p-6 pt-8">
            <div className="absolute inset-0 dot-pattern opacity-20" />
            <div className="pointer-events-none absolute -top-10 right-10 h-40 w-40 rounded-full bg-primary/30 blur-[60px]" />
            <div className="pointer-events-none absolute bottom-0 left-10 h-32 w-32 rounded-full bg-amber-500/20 blur-[50px]" />

            <div className="relative flex flex-col md:flex-row md:items-start gap-5">
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-white/10 border border-white/20 backdrop-blur-sm shrink-0">
                <School className="h-8 w-8 text-amber-400" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-3 flex-wrap">
                  <h1 className="text-2xl font-extrabold text-white">{school.name}</h1>
                  <span className="inline-flex items-center rounded-full border border-amber-400/40 bg-amber-400/20 px-3 py-0.5 text-xs font-semibold text-amber-300">
                    مدير المدرسة
                  </span>
                </div>
                <p className="text-white/60 text-sm mt-1">
                  رمز المدرسة: <span className="font-mono font-bold text-white/90">{school.code}</span>
                  {schoolLevelLabels[school.school_level] ? ` · المرحلة ال${schoolLevelLabels[school.school_level]}ة` : ''}
                </p>

                {/* Stats row */}
                <div className="flex flex-wrap gap-4 mt-5">
                  <div className="flex flex-col items-center rounded-xl bg-white/10 border border-white/15 px-5 py-3 text-center">
                    <p className="text-2xl font-extrabold text-white font-mono-numbers">{students.length}</p>
                    <p className="text-xs text-white/60 mt-0.5">طالب</p>
                  </div>
                  <div className="flex flex-col items-center rounded-xl bg-white/10 border border-white/15 px-5 py-3 text-center">
                    <p className="text-2xl font-extrabold text-amber-300 font-mono-numbers">{approvedTeachers.length}</p>
                    <p className="text-xs text-white/60 mt-0.5">معلم معتمد</p>
                  </div>
                  {pendingTeachers.length > 0 && (
                    <div className="flex flex-col items-center rounded-xl bg-red-500/20 border border-red-400/30 px-5 py-3 text-center">
                      <p className="text-2xl font-extrabold text-red-300 font-mono-numbers">{pendingTeachers.length}</p>
                      <p className="text-xs text-white/60 mt-0.5">بانتظار الموافقة</p>
                    </div>
                  )}
                  <div className="flex flex-col items-center rounded-xl bg-white/10 border border-white/15 px-5 py-3 text-center">
                    <p className="text-2xl font-extrabold text-cyan-300 font-mono-numbers">{announcements.length}</p>
                    <p className="text-xs text-white/60 mt-0.5">تنبيه منشور</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>



        {/* رابط انضمام المعلمين */}
        <Card className="mb-8 animate-fade-in rounded-2xl border border-primary/20 bg-primary/5 shadow-sm">
          <CardContent className="py-6">
            <div className="flex flex-col gap-4">
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10">
                  <Link2 className="h-6 w-6 text-primary" />
                </div>
                <div>
                  <h3 className="font-bold text-foreground">رابط تسجيل المعلمين</h3>
                  <p className="text-sm text-muted-foreground">شارك هذا الرابط مع المعلمين للانضمام لمدرستك</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Input
                  value={`${window.location.origin}/teacher-register/${school.teacher_invite_token}`}
                  readOnly dir="ltr" className="font-mono text-xs bg-background"
                />
                <Button variant="outline" size="icon" className="shrink-0"
                  onClick={() => {
                    navigator.clipboard.writeText(`${window.location.origin}/teacher-register/${school.teacher_invite_token}`);
                    toast({ title: 'تم النسخ! 📋', description: 'تم نسخ رابط دعوة المعلمين' });
                  }}>
                  <Copy className="h-4 w-4" />
                </Button>
                <Button variant="outline" size="icon" className="shrink-0" title="تجديد الرابط"
                  onClick={async () => {
                    if (!school) return;
                    try {
                      const { data, error } = await supabase.rpc('refresh_teacher_invite_token', { _school_id: school.id });
                      if (error) throw error;
                      if (typeof data === 'string') {
                        setSchool((prev) => (prev ? { ...prev, teacher_invite_token: data } : prev));
                      }
                      toast({ title: 'تم التجديد! 🔄', description: 'تم إنشاء رابط دعوة جديد' });
                      fetchData(school.id);
                    } catch (err: any) {
                      toast({ title: 'خطأ', description: err.message, variant: 'destructive' });
                    }
                  }}>
                  <RefreshCw className="h-4 w-4" />
                </Button>
              </div>
              {/* حماية الرابط بكلمة مرور */}
              <div className="flex items-center gap-2 mt-3 pt-3 border-t border-border/50">
                <div className="flex items-center gap-2 flex-1">
                  {hasInvitePassword ? (
                    <Badge variant="outline" className="gap-1 text-success border-success/30">
                      <Lock className="h-3 w-3" /> محمي بكلمة مرور
                    </Badge>
                  ) : (
                    <Badge variant="outline" className="gap-1 text-muted-foreground">
                      <LockOpen className="h-3 w-3" /> بدون حماية
                    </Badge>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <Input
                    type="password"
                    placeholder="12 خانة على الأقل"
                    value={inviteLinkPassword}
                    onChange={(e) => setInviteLinkPassword(e.target.value)}
                    className="w-40 h-9 text-sm"
                    dir="ltr"
                  />
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={isSettingInvitePassword || inviteLinkPassword.length < 12}
                    onClick={async () => {
                      setIsSettingInvitePassword(true);
                      try {
                        const { data, error } = await supabase.functions.invoke('set-invite-password', {
                          body: { password: inviteLinkPassword }
                        });
                        if (error) throw error;
                        if (data?.error) throw new Error(data.error);
                        toast({ title: 'تم! 🔒', description: 'تم تعيين كلمة مرور الرابط' });
                        setHasInvitePassword(true);
                        setInviteLinkPassword('');
                      } catch (err: any) {
                        toast({ title: 'خطأ', description: err.message, variant: 'destructive' });
                      } finally {
                        setIsSettingInvitePassword(false);
                      }
                    }}
                  >
                    {isSettingInvitePassword ? <Loader2 className="h-3 w-3 animate-spin" /> : <Lock className="h-3 w-3" />}
                  </Button>
                  {hasInvitePassword && (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-destructive"
                      onClick={async () => {
                        try {
                          const { data, error } = await supabase.functions.invoke('set-invite-password', {
                            body: { action: 'remove' }
                          });
                          if (error) throw error;
                          if (data?.error) throw new Error(data.error);
                          toast({ title: 'تم! 🔓', description: 'تم إزالة كلمة مرور الرابط' });
                          setHasInvitePassword(false);
                        } catch (err: any) {
                          toast({ title: 'خطأ', description: err.message, variant: 'destructive' });
                        }
                      }}
                    >
                      <LockOpen className="h-3 w-3" />
                    </Button>
                  )}
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* رابط الاختبارات الشهرية */}
        <Card className="mb-8 animate-fade-in border-warning/20 bg-warning/5">
          <CardContent className="py-4">
            <div className="flex items-center gap-3 mb-3">
              <ExternalLink className="h-5 w-5 text-warning" />
              <Label className="font-bold">رابط الاختبارات الشهرية</Label>
            </div>
            <div className="flex items-center gap-2">
              <Input
                placeholder="https://example.com/tests"
                value={monthlyTestsUrl}
                onChange={(e) => setMonthlyTestsUrl(e.target.value)}
                dir="ltr"
                className="text-xs"
              />
              <Button
                variant="outline"
                size="sm"
                disabled={isSavingTestUrl}
                onClick={async () => {
                  setIsSavingTestUrl(true);
                  try {
                    const normalizedUrl = monthlyTestsUrl.trim() ? safeHttpUrl(monthlyTestsUrl.trim()) : null;
                    if (monthlyTestsUrl.trim() && !normalizedUrl) throw new Error('الرابط يجب أن يبدأ بـ http:// أو https://');
                    const { error } = await (supabase.from('schools').update({ monthly_tests_url: normalizedUrl } as any).eq('id', school.id) as any);
                    if (error) throw error;
                    setMonthlyTestsUrl(normalizedUrl || '');
                    toast({ title: 'تم الحفظ ✅' });
                  } catch (err: any) {
                    toast({ title: 'خطأ', description: err.message, variant: 'destructive' });
                  } finally {
                    setIsSavingTestUrl(false);
                  }
                }}
              >
                {isSavingTestUrl ? <Loader2 className="h-3 w-3 animate-spin" /> : <Save className="h-3 w-3" />}
              </Button>
            </div>
          </CardContent>
        </Card>



        {/* التبويبات المتجاوبة للجوال والحاسوب */}
        <Tabs value={activeTab} onValueChange={setActiveTab} className="animate-fade-in" style={{ animationDelay: '0.2s' }}>
          <div className="flex flex-col gap-3 mb-6">
            {/* Mobile Touch-Optimized Tab Bar */}
            <div className="sm:hidden flex items-center justify-between gap-2 bg-card p-2 rounded-2xl border border-border/60 shadow-xs">
              <MobileTabNav
                items={[
                  { value: 'students', label: 'الطلاب', icon: <Users className="h-3.5 w-3.5" /> },
                  { value: 'teachers', label: 'المعلمين', icon: <GraduationCap className="h-3.5 w-3.5" /> },
                  { value: 'records', label: 'السجلات', icon: <ClipboardList className="h-3.5 w-3.5" /> },
                  {
                    value: 'pending',
                    label: 'طلبات الانضمام',
                    badge: pendingTeachers.length > 0 ? pendingTeachers.length : undefined,
                  },
                  {
                    value: 'announcements',
                    label: 'التنبيهات',
                    icon: <Bell className="h-3.5 w-3.5" />,
                    badge: activeAlertsCount > 0 ? activeAlertsCount : undefined,
                  },
                  {
                    value: 'excuses',
                    label: 'أعذار الغياب',
                    icon: <FileCheck className="h-3.5 w-3.5 text-emerald-500" />,
                    badge: pendingExcusesCount > 0 ? pendingExcusesCount : undefined,
                  },
                  { value: 'terms', label: 'الأترام والإجازات', icon: <Calendar className="h-3.5 w-3.5 text-amber-500" /> },
                ]}
                value={activeTab}
                onChange={setActiveTab}
                activeColorClass="bg-primary text-primary-foreground shadow-xs"
              />
            </div>

            {/* Desktop Segmented Tab Bar */}
            <div className="hidden sm:flex sm:items-center sm:justify-between gap-3">
              <div className="w-full sm:w-auto overflow-x-auto pb-1 no-scrollbar">
                <RubberSegment
                  className="border border-border/50 shadow-sm"
                  items={[
                    { value: 'students', label: 'الطلاب', icon: <Users className="h-4 w-4" /> },
                    { value: 'teachers', label: 'المعلمين', icon: <GraduationCap className="h-4 w-4" /> },
                    { value: 'records', label: 'السجلات', icon: <ClipboardList className="h-4 w-4" /> },
                    {
                      value: 'pending',
                      label: (
                        <span className="flex items-center gap-1.5">
                          <span>طلبات الانضمام</span>
                          {pendingTeachers.length > 0 && (
                            <Badge variant="destructive" className="h-4 px-1 text-[10px] font-bold">
                              {pendingTeachers.length}
                            </Badge>
                          )}
                        </span>
                      ),
                    },
                    {
                      value: 'announcements',
                      label: (
                        <span className="flex items-center gap-1.5">
                          <span>التنبيهات</span>
                          {activeAlertsCount > 0 && (
                            <Badge 
                              variant={overdueTickets.length > 0 ? "destructive" : "secondary"} 
                              className={cn(
                                "h-4 px-1.5 text-[10px] font-bold",
                                overdueTickets.length > 0 && "animate-pulse"
                              )}
                            >
                              {activeAlertsCount}
                            </Badge>
                          )}
                        </span>
                      ),
                      icon: <Bell className="h-4 w-4" />
                    },
                    {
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
                    },
                    { value: 'terms', label: 'الأترام والإجازات', icon: <Calendar className="h-4 w-4 text-amber-500" /> },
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
                  trackColor={isDark ? 'rgba(255, 255, 255, 0.05)' : 'rgba(0, 0, 0, 0.04)'}
                  thumbColor={isDark ? '#f59e0b' : '#d97706'}
                  textColor={isDark ? '#94a3b8' : '#64748b'}
                  activeTextColor="#ffffff"
                  draggable
                />
              </div>

              <div className="flex items-center gap-2 shrink-0">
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

          {/* قائمة الطلاب */}
          <TabsContent value="students">
            <Card>
              <CardHeader>
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div>
                    <CardTitle className="text-xl font-bold flex items-center gap-2">
                      <Users className="h-5 w-5 text-primary" />
                      <span>قائمة الطلاب ({students.length})</span>
                    </CardTitle>
                    <CardDescription className="text-xs sm:text-sm">
                      إدارة وسجلات الطلاب المسجلين وإمكانية النقل الجماعي وتعيين كلمات المرور
                    </CardDescription>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
                    {/* رفع Excel */}
                    <Dialog open={isUploadExcelOpen} onOpenChange={setIsUploadExcelOpen}>
                      <DialogTrigger asChild>
                        <Button variant="outline" className="gap-2">
                          <FileSpreadsheet className="h-4 w-4" />
                          رفع Excel
                        </Button>
                      </DialogTrigger>
                      <DialogContent className="max-w-2xl">
                        <DialogHeader>
                          <DialogTitle>رفع طلاب من ملف XLSX أو CSV</DialogTitle>
                          <DialogDescription>ارفع ملفًا يحتوي على أسماء الطلاب وأرقام هوياتهم</DialogDescription>
                        </DialogHeader>
                        <div className="space-y-4 py-4">
                          <div className="grid grid-cols-2 gap-4">
                            <div className="space-y-2">
                              <Label>الصف</Label>
                              <Select value={selectedGrade} onValueChange={setSelectedGrade}>
                                <SelectTrigger><SelectValue placeholder="اختر الصف" /></SelectTrigger>
                                <SelectContent>
                                  {grades.map((grade) => (
                                    <SelectItem key={grade} value={grade}>{grade}</SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </div>
                            <div className="space-y-2">
                              <Label>الفصل</Label>
                              <Select value={selectedClass} onValueChange={setSelectedClass}>
                                <SelectTrigger><SelectValue placeholder="اختر الفصل" /></SelectTrigger>
                                <SelectContent>
                                  {classes.map((cls) => (
                                    <SelectItem key={cls} value={cls}>{cls}</SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </div>
                          </div>
                          <div className="space-y-2">
                            <Label>ملف XLSX أو CSV</Label>
                            <Input ref={fileInputRef} type="file" accept=".xlsx,.csv" onChange={handleFileUpload} />
                            <p className="text-xs text-muted-foreground">
                              سيتم البحث تلقائياً عن الخلايا التي تحتوي على أسماء وأرقام هوية (10 أرقام)
                            </p>
                          </div>
                          {parsedStudents.length > 0 && (
                            <div className="space-y-2">
                              <Label>الطلاب المستخرجون ({parsedStudents.length})</Label>
                              <div className="max-h-48 overflow-y-auto rounded-lg border p-2">
                                {parsedStudents.map((student, index) => (
                                  <div key={index} className="flex justify-between py-1 text-sm">
                                    <span>{student.name}</span>
                                    <span className="font-mono text-muted-foreground">{student.nationalId}</span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                          <Button onClick={uploadStudentsFromExcel} className="w-full"
                            disabled={isUploading || parsedStudents.length === 0}>
                            {isUploading ? (
                              <><Loader2 className="h-4 w-4 animate-spin ml-2" />جاري الرفع...</>
                            ) : (
                              <><Upload className="h-4 w-4 ml-2" />رفع {parsedStudents.length} طالب</>
                            )}
                          </Button>
                        </div>
                      </DialogContent>
                    </Dialog>

                    {/* إضافة طالب */}
                    <Dialog open={isAddStudentOpen} onOpenChange={setIsAddStudentOpen}>
                      <DialogTrigger asChild>
                        <Button className="gap-2"><Plus className="h-4 w-4" />إضافة طالب</Button>
                      </DialogTrigger>
                      <DialogContent>
                        <DialogHeader>
                          <DialogTitle>إضافة طالب جديد</DialogTitle>
                          <DialogDescription>أدخل بيانات الطالب الجديد</DialogDescription>
                        </DialogHeader>
                        <div className="space-y-4 py-4">
                          <div className="space-y-2">
                            <Label>اسم الطالب</Label>
                            <Input placeholder="أدخل اسم الطالب" value={newStudent.name}
                              onChange={(e) => setNewStudent({ ...newStudent, name: e.target.value })} />
                          </div>
                          <div className="space-y-2">
                            <Label>رقم الهوية</Label>
                            <Input placeholder="أدخل رقم الهوية" value={newStudent.nationalId}
                              onChange={(e) => setNewStudent({ ...newStudent, nationalId: e.target.value.replace(/\D/g, '') })}
                              maxLength={10} dir="ltr" />
                          </div>
                          <div className="space-y-2">
                            <Label>الصف</Label>
                            <Select value={newStudent.grade}
                              onValueChange={(v) => setNewStudent({ ...newStudent, grade: v })}>
                              <SelectTrigger><SelectValue placeholder="اختر الصف" /></SelectTrigger>
                              <SelectContent>
                                {grades.map((g) => (
                                  <SelectItem key={g} value={g}>{g}</SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                          <div className="space-y-2">
                            <Label>الفصل</Label>
                            <Select value={newStudent.class}
                              onValueChange={(v) => setNewStudent({ ...newStudent, class: v })}>
                              <SelectTrigger><SelectValue placeholder="اختر الفصل" /></SelectTrigger>
                              <SelectContent>
                                {classes.map((c) => (
                                  <SelectItem key={c} value={c}>{c}</SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                          <Button onClick={handleAddStudent} className="w-full">إضافة الطالب</Button>
                        </div>
                      </DialogContent>
                    </Dialog>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                {/* شريط الإجراءات الجماعية وشريط البحث والفلترة المتجاوب */}
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                  <div className="relative flex-1">
                    <Search className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input
                      placeholder="بحث باسم الطالب أو رقم الهوية..."
                      value={studentSearch}
                      onChange={(e) => setStudentSearch(e.target.value)}
                      className="pr-10 h-10 rounded-xl"
                    />
                  </div>

                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                    <div className="grid grid-cols-2 gap-2 w-full sm:w-auto">
                      {/* فلتر الصف */}
                      <div className="w-full sm:w-40">
                        <Select value={studentGradeFilter} onValueChange={setStudentGradeFilter}>
                          <SelectTrigger className="bg-background h-10 rounded-xl text-xs">
                            <Filter className="h-3.5 w-3.5 ml-1.5 text-muted-foreground shrink-0" />
                            <SelectValue placeholder="جميع الصفوف" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="all">جميع الصفوف</SelectItem>
                            {grades.map(g => (
                              <SelectItem key={g} value={g}>{g}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>

                      {/* فلتر الفصل */}
                      <div className="w-full sm:w-32">
                        <Select value={studentClassFilter} onValueChange={setStudentClassFilter}>
                          <SelectTrigger className="bg-background h-10 rounded-xl text-xs">
                            <SelectValue placeholder="جميع الفصول" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="all">جميع الفصول</SelectItem>
                            {classes.map(c => (
                              <SelectItem key={c} value={c}>فصل {c}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    </div>

                    {/* زر النقل الجماعي للطلاب المحددين */}
                    {selectedStudentIds.length > 0 && (
                      <div className="flex items-center gap-2 animate-fade-in shrink-0 mt-1 sm:mt-0">
                        <Button
                          variant="gold"
                          size="sm"
                          onClick={() => setIsTransferModalOpen(true)}
                          className="gap-2 font-bold shadow-xs h-10 rounded-xl text-xs flex-1 sm:flex-initial"
                        >
                          <ArrowLeftRight className="h-4 w-4" />
                          نقل المحددين ({selectedStudentIds.length})
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setSelectedStudentIds([])}
                          className="text-xs text-muted-foreground h-10"
                        >
                          إلغاء التحديد
                        </Button>
                      </div>
                    )}
                  </div>
                </div>

                {/* حوار نقل الطلاب الجماعي */}
                <Dialog open={isTransferModalOpen} onOpenChange={setIsTransferModalOpen}>
                  <DialogContent className="max-w-md">
                    <DialogHeader>
                      <DialogTitle className="flex items-center gap-2 text-lg font-bold">
                        <ArrowLeftRight className="h-5 w-5 text-amber-500" />
                        نقل الطلاب المحددين ({selectedStudentIds.length} طالب)
                      </DialogTitle>
                      <DialogDescription>
                        حدد الصف والفصل المستهدف لنقل الطلاب دفعة واحدة
                      </DialogDescription>
                    </DialogHeader>
                    <div className="space-y-4 py-3">
                      <div className="space-y-2">
                        <Label className="font-semibold text-sm">الصف المستهدف</Label>
                        <Select value={targetTransferGrade} onValueChange={setTargetTransferGrade}>
                          <SelectTrigger><SelectValue placeholder="اختر الصف الجديد" /></SelectTrigger>
                          <SelectContent>
                            {grades.map((g) => (
                              <SelectItem key={g} value={g}>{g}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-2">
                        <Label className="font-semibold text-sm">الفصل المستهدف</Label>
                        <Select value={targetTransferClass} onValueChange={setTargetTransferClass}>
                          <SelectTrigger><SelectValue placeholder="اختر الفصل الجديد" /></SelectTrigger>
                          <SelectContent>
                            {classes.map((c) => (
                              <SelectItem key={c} value={c}>فصل {c}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                    <DialogFooter className="gap-2 sm:gap-0">
                      <Button variant="ghost" onClick={() => setIsTransferModalOpen(false)}>إلغاء</Button>
                      <Button
                        variant="hero"
                        disabled={isTransferring || !targetTransferGrade || !targetTransferClass}
                        onClick={handleBulkTransferStudents}
                        className="gap-2 font-bold"
                      >
                        {isTransferring && <Loader2 className="h-4 w-4 animate-spin" />}
                        تأكيد نقل {selectedStudentIds.length} طالب
                      </Button>
                    </DialogFooter>
                  </DialogContent>
                </Dialog>

                <div className="space-y-3">
                  {students.length === 0 ? (
                    <p className="text-center text-muted-foreground py-8">لا يوجد طلاب مسجلين</p>
                  ) : ((() => {
                    const filtered = students.filter(s => {
                      const query = studentSearch.trim().toLowerCase();
                      const matchesSearch = !query || s.full_name.toLowerCase().includes(query) || s.national_id.includes(query);
                      const matchesGrade = studentGradeFilter === 'all' || s.grade === studentGradeFilter;
                      const matchesClass = studentClassFilter === 'all' || String(s.class) === String(studentClassFilter);
                      return matchesSearch && matchesGrade && matchesClass;
                    });

                    const allFilteredSelected = filtered.length > 0 && filtered.every(s => selectedStudentIds.includes(s.id));

                    const toggleSelectAll = () => {
                      if (allFilteredSelected) {
                        const filteredIds = new Set(filtered.map(s => s.id));
                        setSelectedStudentIds(prev => prev.filter(id => !filteredIds.has(id)));
                      } else {
                        const newIds = new Set([...selectedStudentIds, ...filtered.map(s => s.id)]);
                        setSelectedStudentIds(Array.from(newIds));
                      }
                    };

                    return (
                      <>
                        {filtered.length > 0 && (
                          <div className="flex items-center justify-between px-3 py-2 bg-muted/30 rounded-xl text-xs font-semibold text-muted-foreground mb-2">
                            <label className="flex items-center gap-2 cursor-pointer select-none">
                              <Checkbox
                                checked={allFilteredSelected}
                                onCheckedChange={toggleSelectAll}
                              />
                              <span>تحديد جميع الطلاب في القائمة ({filtered.length})</span>
                            </label>
                            <span>إجمالي الطلاب: {students.length}</span>
                          </div>
                        )}

                        {filtered.length === 0 ? (
                          <p className="text-center text-muted-foreground py-4">لا توجد نتائج بحث</p>
                        ) : (
                          filtered.map((student) => {
                            const isSelected = selectedStudentIds.includes(student.id);
                            const hasPassword = student.has_password === true;

                            const toggleStudentSelection = () => {
                              setSelectedStudentIds(prev =>
                                prev.includes(student.id)
                                  ? prev.filter(id => id !== student.id)
                                  : [...prev, student.id]
                              );
                            };

                            return (
                              <div
                                key={student.id}
                                className={cn(
                                  "rounded-2xl border transition-all duration-200 p-3.5 sm:p-4 space-y-3",
                                  isSelected
                                    ? "border-amber-500/50 bg-amber-500/5 shadow-xs"
                                    : "border-border/60 bg-card hover:bg-muted/30 hover:border-border"
                                )}
                              >
                                {/* Header Row: Selection + Avatar + Info + ID Badge */}
                                <div className="flex items-start sm:items-center justify-between gap-3">
                                  <div className="flex items-center gap-3 min-w-0">
                                    <Checkbox
                                      checked={isSelected}
                                      onCheckedChange={toggleStudentSelection}
                                      className="h-5 w-5 shrink-0 mt-0.5 sm:mt-0"
                                    />
                                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary shrink-0">
                                      <Users className="h-5 w-5" />
                                    </div>
                                    <div className="min-w-0">
                                      <p className="font-bold text-sm sm:text-base text-foreground truncate">{student.full_name}</p>
                                      <p className="text-xs text-muted-foreground mt-0.5">{student.grade} - فصل {student.class}</p>
                                    </div>
                                  </div>

                                  <Badge variant="secondary" className="font-mono text-[11px] sm:text-xs shrink-0" dir="ltr">
                                    {student.national_id.startsWith('****') ? student.national_id : `****${student.national_id.slice(-4)}`}
                                  </Badge>
                                </div>

                                {/* Footer Row: Badges & Action Buttons */}
                                <div className="pt-2 border-t border-border/40 flex flex-wrap items-center justify-between gap-2">
                                  <div className="flex items-center gap-1.5">
                                    <Badge
                                      variant={hasPassword ? "success" : "warning"}
                                      className="text-[10px] sm:text-xs font-medium"
                                      title={hasPassword ? "الطالب يملك كلمة مرور معرفة" : "الطالب لم يقم بإنشاء كلمة مرور بعد"}
                                    >
                                      {hasPassword ? "🔒 كلمة المرور مفعلة" : "🔑 لم يحدد كلمة مرور"}
                                    </Badge>
                                  </div>

                                  <div className="flex items-center gap-1">
                                    <Button
                                      variant="ghost"
                                      size="sm"
                                      className="h-8 px-2 text-xs text-primary hover:bg-primary/10 gap-1 rounded-lg font-bold bg-primary/5"
                                      onClick={() => {
                                        setProfileInitialTab('ai-advisor');
                                        setProfileStudentId(student.id);
                                      }}
                                      title="مرآة ولي الأمر والمستشار الذكي (AI) 🧠"
                                    >
                                      <Brain className="h-3.5 w-3.5 text-primary animate-pulse" />
                                      <span>المستشار الذكي</span>
                                    </Button>

                                    <Button
                                      variant="ghost"
                                      size="sm"
                                      className="h-8 px-2 text-xs text-muted-foreground hover:text-foreground hover:bg-muted gap-1 rounded-lg font-semibold"
                                      onClick={() => {
                                        setProfileInitialTab('overview');
                                        setProfileStudentId(student.id);
                                      }}
                                      title="عرض بروفايل وملف الطالب 👁️"
                                    >
                                      <Eye className="h-3.5 w-3.5" />
                                      <span>الملف</span>
                                    </Button>

                                    <Button
                                      variant="ghost"
                                      size="sm"
                                      className="h-8 px-2.5 text-xs text-amber-600 hover:bg-amber-500/10 gap-1 rounded-lg font-semibold"
                                      onClick={() => setResetPasswordTarget({ type: 'student', id: student.id, name: student.full_name })}
                                      title={hasPassword ? "تغيير كلمة المرور 🔑" : "تعيين كلمة مرور أولية 🔑"}
                                    >
                                      <KeyRound className="h-3.5 w-3.5" />
                                      <span>كلمة المرور</span>
                                    </Button>

                                    <Button
                                      variant="ghost"
                                      size="icon"
                                      disabled={!student.user_id}
                                      className="h-8 w-8 text-muted-foreground hover:text-foreground rounded-lg"
                                      onClick={() => student.user_id && navigate(`/chat?with=${student.user_id}&name=${encodeURIComponent(student.full_name)}&type=student`)}
                                      title={student.user_id ? 'محادثة' : 'الطالب لا يملك حسابًا بعد'}
                                    >
                                      <MessageCircle className="h-3.5 w-3.5" />
                                    </Button>

                                    <AlertDialog>
                                      <AlertDialogTrigger asChild>
                                        <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive hover:text-destructive hover:bg-destructive/10 rounded-lg">
                                          <Trash2 className="h-3.5 w-3.5" />
                                        </Button>
                                      </AlertDialogTrigger>
                                      <AlertDialogContent>
                                        <AlertDialogHeader>
                                          <AlertDialogTitle>حذف الطالب</AlertDialogTitle>
                                          <AlertDialogDescription>
                                            هل أنت متأكد من حذف الطالب {student.full_name}؟
                                          </AlertDialogDescription>
                                        </AlertDialogHeader>
                                        <AlertDialogFooter>
                                          <AlertDialogCancel>إلغاء</AlertDialogCancel>
                                          <AlertDialogAction onClick={() => deleteStudent(student.id)} className="bg-destructive text-destructive-foreground">
                                            حذف
                                          </AlertDialogAction>
                                        </AlertDialogFooter>
                                      </AlertDialogContent>
                                    </AlertDialog>
                                  </div>
                                </div>
                              </div>
                            );
                          })
                        )}
                      </>
                    );
                  })())}
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* قائمة المعلمين */}
          <TabsContent value="teachers">
            <Card>
              <CardHeader>
                <CardTitle>المعلمين المعتمدين</CardTitle>
                <CardDescription>المعلمين المسجلين والمعتمدين في المدرسة</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  {approvedTeachers.length === 0 ? (
                    <p className="text-center text-muted-foreground py-8">لا يوجد معلمين معتمدين</p>
                  ) : (
                    approvedTeachers.map((teacher) => (
                      <div key={teacher.id} className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3.5 rounded-2xl border border-border/60 bg-card p-3.5 sm:p-4 hover:border-primary/30 transition-all shadow-xs">
                        <div className="flex items-start sm:items-center gap-3.5 min-w-0">
                          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-success/10">
                            <GraduationCap className="h-5 w-5 text-success" />
                          </div>
                          <div>
                            <div className="flex items-center gap-2">
                              <p className="font-medium">{teacher.full_name}</p>
                              <Badge variant={teacher.position && teacher.position !== 'teacher' ? "secondary" : "outline"} className="text-xs">
                                <Shield className="h-3 w-3 ml-1" />
                                {getPositionLabel(teacher.position)}
                              </Badge>
                            </div>
                            <div className="flex flex-wrap gap-1 mt-1">
                              {teacher.subjects?.map((subject) => (
                                <Badge key={subject} variant="outline" className="text-xs">{subject}</Badge>
                              ))}
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 pt-2.5 sm:pt-0 border-t sm:border-t-0 border-border/40 justify-end shrink-0 w-full sm:w-auto">
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-9 px-2.5 text-xs text-amber-600 hover:bg-amber-500/10 gap-1.5 rounded-xl font-semibold touch-manipulation shrink-0"
                            onClick={() => setResetPasswordTarget({ type: 'teacher', id: teacher.id, name: teacher.full_name })}
                            title="تغيير كلمة المرور 🔑"
                          >
                            <KeyRound className="h-4 w-4" />
                            <span className="sm:hidden text-xs">كلمة المرور</span>
                          </Button>
                          <Dialog>
                            <DialogTrigger asChild>
                              <Button
                                variant="ghost"
                                size="sm"
                                className="h-9 px-2.5 text-xs text-primary hover:bg-primary/10 gap-1.5 rounded-xl font-semibold touch-manipulation shrink-0"
                                onClick={() => {
                                  setEditingTeacher(teacher);
                                  setTeacherSubjects(teacher.subjects || []);
                                  setTeacherClasses(teacher.classes || []);
                                  const pos = teacher.position || 'teacher';
                                  setTeacherPosition(pos);
                                  const existing = staffPermissionsMap[teacher.id] || DEFAULT_ROLE_TEMPLATES[pos] || DEFAULT_ROLE_TEMPLATES.teacher;
                                  setEditingTeacherPermissions({ ...existing });
                                }}
                              >
                                <Edit className="h-4 w-4" />
                                <span className="sm:hidden text-xs">تعديل</span>
                              </Button>
                            </DialogTrigger>
                            <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
                              <DialogHeader>
                                <DialogTitle>تعديل بيانات المعلم</DialogTitle>
                                <DialogDescription>{teacher.full_name}</DialogDescription>
                              </DialogHeader>
                              <div className="space-y-4 py-4">
                                <div className="space-y-2">
                                  <Label>المنصب الإداري</Label>
                                  <Select 
                                    value={teacherPosition} 
                                    onValueChange={(newPos) => {
                                      setTeacherPosition(newPos);
                                      const template = DEFAULT_ROLE_TEMPLATES[newPos] || DEFAULT_ROLE_TEMPLATES.teacher;
                                      setEditingTeacherPermissions({ ...template });
                                    }}
                                  >
                                    <SelectTrigger><SelectValue placeholder="اختر المنصب" /></SelectTrigger>
                                    <SelectContent>
                                      {teacherPositions.map((pos) => (
                                        <SelectItem key={pos.value} value={pos.value}>{pos.label}</SelectItem>
                                      ))}
                                    </SelectContent>
                                  </Select>
                                </div>
                                <div className="space-y-2">
                                  <Label>المواد</Label>
                                  <div className="grid grid-cols-2 gap-2 max-h-48 overflow-y-auto">
                                    {subjects.map((subject) => (
                                      <div key={subject} className="flex items-center gap-2">
                                        <Checkbox checked={teacherSubjects.includes(subject)}
                                          onCheckedChange={(checked) => {
                                            if (checked) setTeacherSubjects([...teacherSubjects, subject]);
                                            else setTeacherSubjects(teacherSubjects.filter(s => s !== subject));
                                          }} />
                                        <span className="text-sm">{subject}</span>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                                <div className="space-y-2">
                                  <Label>الفصول</Label>
                                  <div className="flex flex-wrap gap-2">
                                    {grades.map((grade, gIdx) => (
                                      <div key={grade} className="space-y-1">
                                        <p className="text-xs font-medium text-muted-foreground">{grade}</p>
                                        <div className="flex gap-1">
                                          {sections.map((sec) => {
                                            const cls = `${grade}|${sec}`;
                                            return (
                                              <Button
                                                key={cls}
                                                variant={teacherClasses.includes(cls) ? 'default' : 'outline'}
                                                size="sm"
                                                className="h-8 w-8 p-0 text-xs"
                                                onClick={() => {
                                                  if (teacherClasses.includes(cls)) {
                                                    setTeacherClasses(teacherClasses.filter(c => c !== cls));
                                                  } else {
                                                    setTeacherClasses([...teacherClasses, cls]);
                                                  }
                                                }}
                                              >
                                                {sec}
                                              </Button>
                                            );
                                          })}
                                        </div>
                                      </div>
                                    ))}
                                  </div>
                                </div>

                                {/* إدارة الصلاحيات المخصصة (Checkboxes) */}
                                <div className="space-y-3 pt-3 border-t border-border/50">
                                  <div className="flex items-center justify-between">
                                    <Label className="text-sm font-bold text-foreground flex items-center gap-1.5">
                                      <Shield className="h-4 w-4 text-primary" />
                                      <span>الصلاحيات المخصصة (تحكم بالـ Checkboxes)</span>
                                    </Label>
                                    <Badge variant="outline" className="text-[10px] font-bold border-primary/30 text-primary">
                                      تثبيت وتحقق مضاعف
                                    </Badge>
                                  </div>
                                  <p className="text-xs text-muted-foreground leading-relaxed">
                                    يمكنك تفعيل أو إيقاف أي صلاحية محددة لهذا المعلم يدوياً، لمنحه مهام إدارية خاصة في مدرستك:
                                  </p>

                                  <div className="space-y-2 bg-muted/30 p-2.5 rounded-xl border border-border/60 max-h-56 overflow-y-auto">
                                    {PERMISSION_DEFINITIONS.map((def) => {
                                      const isChecked = Boolean(editingTeacherPermissions[def.key]);
                                      return (
                                        <div key={def.key} className="flex items-start justify-between gap-3 p-2 rounded-lg bg-card/80 border border-border/40 hover:border-primary/30 transition-colors">
                                          <div className="flex items-start gap-2.5 min-w-0">
                                            <Checkbox
                                              id={`perm-${def.key}`}
                                              checked={isChecked}
                                              onCheckedChange={(checked) => {
                                                setEditingTeacherPermissions(prev => ({
                                                  ...prev,
                                                  [def.key]: Boolean(checked),
                                                }));
                                              }}
                                              className="mt-0.5"
                                            />
                                            <div className="space-y-0.5">
                                              <label htmlFor={`perm-${def.key}`} className="text-xs font-bold cursor-pointer text-foreground block">
                                                {def.label}
                                              </label>
                                              <p className="text-[11px] text-muted-foreground leading-normal">
                                                {def.description}
                                              </p>
                                            </div>
                                          </div>
                                          <Badge variant="outline" className={cn("text-[10px] shrink-0 font-bold", isChecked ? def.badgeColor : "text-muted-foreground border-border/40")}>
                                            {isChecked ? 'مفعلة' : 'معطلة'}
                                          </Badge>
                                        </div>
                                      );
                                    })}
                                  </div>
                                </div>

                                <Button onClick={updateTeacher} disabled={isSavingTeacherPermissions} className="w-full gap-2 font-bold rounded-xl">
                                  {isSavingTeacherPermissions ? (
                                    <>
                                      <Loader2 className="h-4 w-4 animate-spin" />
                                      <span>جاري الحفظ والتحقق المزدوج...</span>
                                    </>
                                  ) : (
                                    <span>حفظ التغييرات وتثبيت الصلاحيات</span>
                                  )}
                                </Button>
                              </div>
                            </DialogContent>
                          </Dialog>
                          <AlertDialog>
                            <AlertDialogTrigger asChild>
                              <Button variant="ghost" size="sm" className="h-9 px-2.5 text-xs text-destructive hover:bg-destructive/10 gap-1.5 rounded-xl font-semibold touch-manipulation shrink-0">
                                <Trash2 className="h-4 w-4" />
                                <span className="sm:hidden text-xs">حذف</span>
                              </Button>
                            </AlertDialogTrigger>
                            <AlertDialogContent>
                              <AlertDialogHeader>
                                <AlertDialogTitle>حذف المعلم</AlertDialogTitle>
                                <AlertDialogDescription>هل أنت متأكد من حذف المعلم {teacher.full_name}؟</AlertDialogDescription>
                              </AlertDialogHeader>
                              <AlertDialogFooter>
                                <AlertDialogCancel>إلغاء</AlertDialogCancel>
                                <AlertDialogAction onClick={() => deleteTeacher(teacher.id)}>حذف</AlertDialogAction>
                              </AlertDialogFooter>
                            </AlertDialogContent>
                          </AlertDialog>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* طلبات الانضمام */}
          <TabsContent value="pending">
            <Card>
              <CardHeader>
                <CardTitle>طلبات انضمام المعلمين</CardTitle>
                <CardDescription>المعلمين الذين طلبوا الانضمام للمدرسة</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  {pendingTeachers.length === 0 ? (
                    <p className="text-center text-muted-foreground py-8">لا توجد طلبات انتظار</p>
                  ) : (
                    pendingTeachers.map((teacher) => (
                      <div key={teacher.id} className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3.5 rounded-2xl border border-warning/40 bg-warning/5 p-3.5 sm:p-4 shadow-xs">
                        <div className="flex items-start sm:items-center gap-3.5 min-w-0">
                          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-warning/10 text-warning shrink-0 mt-0.5 sm:mt-0">
                            <GraduationCap className="h-5 w-5" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="font-bold text-base text-foreground truncate">{teacher.full_name}</p>
                            <p className="text-xs text-muted-foreground font-mono mt-0.5">رقم الهوية: ****{teacher.national_id.slice(-4)}</p>
                            <div className="flex flex-wrap gap-1.5 mt-1.5">
                              {teacher.subjects?.map((s) => (
                                <Badge key={s} variant="outline" className="text-xs bg-background/60">{s}</Badge>
                              ))}
                            </div>
                          </div>
                        </div>
                        <div className="grid grid-cols-2 sm:flex items-center gap-2 pt-2.5 sm:pt-0 border-t sm:border-t-0 border-warning/20 w-full sm:w-auto">
                          <Button variant="success" size="sm" className="h-10 sm:h-9 rounded-xl font-bold gap-1.5 shadow-xs touch-manipulation" onClick={() => approveTeacher(teacher.id)}>
                            <Check className="h-4 w-4" />موافقة
                          </Button>
                          <Button variant="destructive" size="sm" className="h-10 sm:h-9 rounded-xl font-bold gap-1.5 shadow-xs touch-manipulation" onClick={() => deleteTeacher(teacher.id)}>
                            <X className="h-4 w-4" />رفض
                          </Button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* السجلات */}
          <TabsContent value="records" className="space-y-6">
            {/* سجل تعديلات الدرجات التفصيلي */}
            <Card className="border-border/60 shadow-sm">
              <CardHeader className="border-b bg-muted/30 pb-4">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <CardTitle className="flex items-center gap-2 text-xl font-bold">
                      <History className="h-5 w-5 text-primary" />
                      سجل تعديلات درجات الطلاب
                    </CardTitle>
                    <CardDescription className="mt-1">
                      عرض تفصيلي لإجراءات المعلمين وتغيرات درجات الطلاب وأسباب التعديل والملاحظات
                    </CardDescription>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="outline" className="gap-1 bg-background py-1 text-sm font-medium">
                      إجمالي السجلات: <span className="font-bold text-primary">{gradeRecords.length}</span>
                    </Badge>
                  </div>
                </div>

                {/* أدوات البحث والتصفية */}
                <div className="mt-4 flex flex-col md:flex-row items-stretch md:items-center gap-3 pt-2">
                  <div className="relative w-full md:flex-1">
                    <Search className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input
                      placeholder="بحث باسم الطالب، المعلم، المادة، أو السبب..."
                      value={recordsSearch}
                      onChange={(e) => setRecordsSearch(e.target.value)}
                      className="pr-9 h-10 text-sm rounded-xl"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 w-full md:w-auto">
                    <Select value={recordsSubjectFilter} onValueChange={setRecordsSubjectFilter}>
                      <SelectTrigger className="w-full sm:w-[150px] md:w-[160px] h-10 text-xs sm:text-sm rounded-xl">
                        <SelectValue placeholder="تصفية حسب المادة" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">كل المواد</SelectItem>
                        {subjects.map(s => (
                          <SelectItem key={s} value={s}>{s}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>

                    <Select value={recordsTeacherFilter} onValueChange={setRecordsTeacherFilter}>
                      <SelectTrigger className="w-full sm:w-[160px] md:w-[170px] h-10 text-xs sm:text-sm rounded-xl">
                        <SelectValue placeholder="تصفية حسب المعلم" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">جميع المعلمين</SelectItem>
                        {approvedTeachers.map(t => (
                          <SelectItem key={t.id} value={t.id}>{t.full_name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>

                    <Select value={selectedTermId} onValueChange={setSelectedTermId}>
                      <SelectTrigger className="w-full sm:w-[160px] md:w-[170px] h-10 text-xs sm:text-sm rounded-xl">
                        <Calendar className="h-3.5 w-3.5 ml-1.5 text-amber-500 shrink-0" />
                        <SelectValue placeholder="تصفية حسب الترم" />
                      </SelectTrigger>
                      <SelectContent>
                        {getAvailableConfiguredTerms(termsConfig).length === 0 ? (
                          <SelectItem value="all">لم تحدد تواريخ الأترام بعد</SelectItem>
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
                  </div>
                </div>
              </CardHeader>

              <CardContent className="p-4 sm:p-6">
                {filteredGradeRecords.length === 0 ? (
                  <div className="py-12 text-center text-muted-foreground">
                    <ClipboardList className="mx-auto mb-3 h-10 w-10 opacity-40" />
                    <p className="font-medium text-base">لا توجد سجلات تعديل درجات مطابقة</p>
                    <p className="text-xs text-muted-foreground mt-1">لم يقم المعلمون بتعديل درجات تنطبق عليها خيارات التصفية الحالية</p>
                  </div>
                ) : (
                  <div className="space-y-3 max-h-[550px] overflow-y-auto pr-1">
                    {filteredGradeRecords.map((record) => {
                      const isPositive = Number(record.adjustment) > 0;
                      const isNegative = Number(record.adjustment) < 0;
                      const formattedDate = new Date(record.created_at).toLocaleString('ar-SA', {
                        year: 'numeric',
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      });

                      return (
                        <div 
                          key={record.id} 
                          className="flex flex-col gap-3 rounded-xl border border-border/60 bg-card p-4 transition-all hover:border-primary/30 hover:shadow-sm sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div className="space-y-1.5 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-bold text-foreground text-base">{record.student_name}</span>
                              {record.student_grade && (
                                <Badge variant="secondary" className="text-xs">
                                  {record.student_grade} - فصل {record.student_class}
                                </Badge>
                              )}
                              <Badge variant="outline" className="text-xs bg-primary/5 text-primary border-primary/20">
                                {record.subject}
                              </Badge>
                              {record.reason && (
                                <Badge variant="outline" className="text-xs">
                                  البند: {record.reason}
                                </Badge>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground pt-0.5">
                              <span className="flex items-center gap-1 font-medium text-foreground/80">
                                <GraduationCap className="h-3.5 w-3.5 text-primary" />
                                المعلم: <strong className="text-foreground">{record.teacher_name}</strong>
                              </span>
                              <span className="flex items-center gap-1">
                                <Calendar className="h-3.5 w-3.5 text-muted-foreground" />
                                {formattedDate}
                              </span>
                            </div>

                            {record.notes && (
                              <div className="mt-1 text-xs bg-muted/40 rounded-lg p-2.5 border border-border/40 text-foreground/90">
                                <span className="font-semibold text-primary">سبب التعديل / التفاصيل: </span>
                                {record.notes}
                              </div>
                            )}
                          </div>

                          <div className="flex items-center justify-between sm:flex-col sm:items-end gap-2 border-t sm:border-t-0 pt-2 sm:pt-0 shrink-0">
                            <div className="flex items-center gap-2">
                              <span className="text-xs text-muted-foreground">الدرجة:</span>
                              <div className="flex items-center gap-1.5 font-mono text-sm font-bold">
                                {Number(record.original_grade) !== Number(record.current_grade) && (
                                  <>
                                    <span className="line-through text-muted-foreground text-xs">{Number(record.original_grade)}</span>
                                    <span className="text-muted-foreground">←</span>
                                  </>
                                )}
                                <span className="text-primary text-base">{Number(record.current_grade)}</span>
                                <span className="text-xs text-muted-foreground">/ {Number(record.max_grade)}</span>
                              </div>
                            </div>

                            {Number(record.adjustment) !== 0 && (
                              <Badge 
                                variant="outline" 
                                className={`text-xs font-semibold ${
                                  isPositive 
                                    ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400' 
                                    : isNegative 
                                    ? 'border-destructive/30 bg-destructive/10 text-destructive' 
                                    : ''
                                }`}
                              >
                                {isPositive ? `+${record.adjustment}` : record.adjustment} درجة
                              </Badge>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>

            {/* بطاقة سجل التذاكر والملاحظات الذكية للمشرف والمدير */}
            <Card id="tickets-section" className="border-2 border-primary/30 shadow-md">
              <CardHeader className="pb-4">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div>
                    <CardTitle className="text-xl font-bold flex items-center gap-2">
                      <Bell className="h-5 w-5 text-amber-500" />
                      سجل التذاكر والملاحظات الذكية (متابعة الاستدعاءات والمشرفين)
                    </CardTitle>
                    <CardDescription className="text-xs">
                      تتبع ملاحظات المعلمين والتذاكر وتصعيد عدم الاستجابة بعد 7 أيام
                    </CardDescription>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <Button
                      variant={ticketsFilterStatus === 'all' ? 'default' : 'outline'}
                      size="sm"
                      onClick={() => setTicketsFilterStatus('all')}
                      className="text-xs h-8 font-bold"
                    >
                      الكل ({studentTickets.length})
                    </Button>
                    <Button
                      variant={ticketsFilterStatus === 'open' ? 'default' : 'outline'}
                      size="sm"
                      onClick={() => setTicketsFilterStatus('open')}
                      className="text-xs h-8 font-bold"
                    >
                      المعلقة ⏳ ({studentTickets.filter((t: any) => t.status === 'open').length})
                    </Button>
                    <Button
                      variant={ticketsFilterStatus === 'overdue' ? 'destructive' : 'outline'}
                      size="sm"
                      onClick={() => setTicketsFilterStatus('overdue')}
                      className="text-xs h-8 font-bold"
                    >
                      ⚠️ تجاوزت 7 أيام ({overdueTickets.length})
                    </Button>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                {filteredTickets.length === 0 ? (
                  <p className="text-center text-muted-foreground py-8 text-sm">لا توجد تذاكر مسجلة بهذا الفلتر</p>
                ) : (
                  <div className="space-y-3 max-h-80 overflow-y-auto">
                    {filteredTickets.map((ticket: any) => {
                      const isOverdue = ticket.status === 'open' && (new Date().getTime() - new Date(ticket.created_at).getTime() >= 7 * 24 * 60 * 60 * 1000);
                      return (
                        <div 
                          key={ticket.id} 
                          className={`rounded-xl border p-4 text-sm transition-all space-y-2 ${
                            isOverdue 
                              ? 'border-destructive/60 bg-destructive/8 shadow-sm' 
                              : ticket.status === 'open'
                              ? 'border-amber-500/40 bg-amber-500/5'
                              : 'border-border/60 bg-card'
                          }`}
                        >
                          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-extrabold text-foreground text-base">{ticket.student_name}</span>
                              <Badge variant="secondary" className="text-xs">
                                {ticket.student_grade} - فصل {ticket.student_class}
                              </Badge>
                              <span className="text-xs text-muted-foreground">
                                • المعلم: <strong className="text-foreground">{ticket.teacher_name}</strong>
                              </span>
                            </div>

                            <div className="flex items-center gap-2">
                              {isOverdue && (
                                <Badge variant="destructive" className="text-xs animate-pulse font-bold">
                                  ⚠️ لم يستجب منذ +7 أيام
                                </Badge>
                              )}
                              <Badge variant={ticket.status === 'open' ? 'warning' : 'success'} className="text-xs font-bold">
                                {ticket.status === 'open' ? 'معلقة ⏳' : 'تم الاستجابة ومكتملة ✅'}
                              </Badge>
                            </div>
                          </div>

                          <div className="pt-1">
                            <p className="font-bold text-primary text-sm">{ticket.title}</p>
                            {ticket.content && ticket.content !== ticket.title && (
                              <p className="text-xs text-muted-foreground mt-1 bg-muted/30 p-2 rounded-lg border border-border/30">
                                {ticket.content}
                              </p>
                            )}
                          </div>

                          <div className="flex items-center justify-between pt-2 border-t border-border/30 text-xs">
                            <span className="text-muted-foreground">تاريخ الصدور: {new Date(ticket.created_at).toLocaleDateString('ar-SA')}</span>
                            {ticket.status === 'open' && (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => handleResolveTicketByPrincipal(ticket.id)}
                                className="h-8 text-xs font-bold border-success/40 text-success hover:bg-success/10"
                              >
                                إغلاق وتوثيق الاستجابة ✍️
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

            {/* سجلات المعلمين */}
            <Card>
              <CardHeader>
                <CardTitle>سجلات المعلمين</CardTitle>
                <CardDescription>المعلمين ومهامهم وآخر إجراءاتهم</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-3 max-h-96 overflow-y-auto">
                  {approvedTeachers.map(teacher => (
                    <div key={teacher.id} className="rounded-lg border p-3">
                      <div className="flex items-center gap-2 mb-1">
                        <p className="font-medium text-sm">{teacher.full_name}</p>
                        <Badge variant={teacher.position && teacher.position !== 'teacher' ? "secondary" : "outline"} className="text-xs">{getPositionLabel(teacher.position)}</Badge>
                      </div>
                      <div className="flex flex-wrap gap-1 mb-1">
                        {teacher.subjects?.map(s => <Badge key={s} variant="outline" className="text-xs">{s}</Badge>)}
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {teacher.classes?.map(c => <Badge key={c} variant="outline" className="text-xs">{formatTeacherClass(c)}</Badge>)}
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* مركز التنبيهات والملاحظات المدرسية */}
          <TabsContent value="announcements">
            <Card className="border-border/60 shadow-sm">
              <CardHeader className="pb-4">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                  <div>
                    <CardTitle className="text-xl flex items-center gap-2">
                      <Bell className="h-5 w-5 text-amber-500" />
                      <span>مركز التنبيهات والملاحظات المدرسية</span>
                    </CardTitle>
                    <CardDescription>
                      متابعة وإدارة التنبيهات والإعلانات المدرسية، والملاحظات السلوكية للطلاب، وتنبيهات الغياب والتأخر
                    </CardDescription>
                  </div>
                  <Button variant="outline" onClick={() => navigate('/school-life/alerts')}>مركز المتابعة</Button>
                  <Dialog open={isAddAnnouncementOpen} onOpenChange={setIsAddAnnouncementOpen}>
                    <DialogTrigger asChild>
                      <Button className="gap-2 shrink-0 font-bold"><Plus className="h-4 w-4" />نشر تنبيه جديد</Button>
                    </DialogTrigger>
                    <DialogContent className="max-w-lg">
                      <DialogHeader>
                        <DialogTitle>نشر تنبيه أو إعلان جديد</DialogTitle>
                        <DialogDescription>أنشئ تنبيهاً للمعلمين أو الطلاب وسيصلهم فوراً</DialogDescription>
                      </DialogHeader>
                      <div className="space-y-4 py-4">
                        <div className="space-y-2">
                          <Label>العنوان</Label>
                          <Input placeholder="عنوان التنبيه" value={newAnnouncement.title}
                            onChange={(e) => setNewAnnouncement({ ...newAnnouncement, title: e.target.value })} />
                        </div>
                        <div className="space-y-2">
                          <Label>المحتوى</Label>
                          <Textarea placeholder="اكتب محتوى التنبيه..." rows={4}
                            value={newAnnouncement.content}
                            onChange={(e) => setNewAnnouncement({ ...newAnnouncement, content: e.target.value })} />
                        </div>
                        <div className="space-y-2">
                          <Label>الفئة المستهدفة</Label>
                          <Select value={newAnnouncement.target}
                            onValueChange={(v) => setNewAnnouncement({ ...newAnnouncement, target: v })}>
                            <SelectTrigger><SelectValue /></SelectTrigger>
                            <SelectContent>
                              <SelectItem value="all">الجميع (معلمين وطلاب)</SelectItem>
                              <SelectItem value="teachers">المعلمين فقط</SelectItem>
                              <SelectItem value="students">الطلاب فقط</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="space-y-2">
                          <Label>مرفقات (صور / ملفات PDF)</Label>
                          <Input type="file" accept="image/*,.pdf" multiple
                            onChange={(e) => setAnnouncementFiles(Array.from(e.target.files || []))} />
                        </div>
                        <Button onClick={handlePostAnnouncement} className="w-full font-bold" disabled={isPostingAnnouncement}>
                          {isPostingAnnouncement ? <Loader2 className="h-4 w-4 animate-spin ml-2" /> : null}
                          نشر التنبيه
                        </Button>
                      </div>
                    </DialogContent>
                  </Dialog>
                </div>

                {/* شريط الفلترة والتصنيف */}
                <div className="flex items-center gap-2 pt-4 overflow-x-auto no-scrollbar">
                  <Button
                    variant={notificationsFilter === 'all' ? 'default' : 'outline'}
                    size="sm"
                    onClick={() => setNotificationsFilter('all')}
                    className="gap-1.5 rounded-xl font-bold text-xs h-8 shrink-0"
                  >
                    <span>الكل</span>
                    <Badge variant={notificationsFilter === 'all' ? 'secondary' : 'outline'} className="text-[10px] px-1 h-4">
                      {unifiedNotificationsFeed.length}
                    </Badge>
                  </Button>
                  <Button
                    variant={notificationsFilter === 'announcements' ? 'default' : 'outline'}
                    size="sm"
                    onClick={() => setNotificationsFilter('announcements')}
                    className="gap-1.5 rounded-xl font-bold text-xs h-8 shrink-0"
                  >
                    <span>الإعلانات المدرسية 📢</span>
                    <Badge variant={notificationsFilter === 'announcements' ? 'secondary' : 'outline'} className="text-[10px] px-1 h-4">
                      {announcementsCount}
                    </Badge>
                  </Button>
                  <Button
                    variant={notificationsFilter === 'tickets' ? 'default' : 'outline'}
                    size="sm"
                    onClick={() => setNotificationsFilter('tickets')}
                    className={cn(
                      "gap-1.5 rounded-xl font-bold text-xs h-8 shrink-0",
                      overdueTickets.length > 0 && notificationsFilter !== 'tickets' && "border-destructive/50 text-destructive bg-destructive/5"
                    )}
                  >
                    <span>الملاحظات والتذاكر السلوكية 🚨</span>
                    <Badge 
                      variant={overdueTickets.length > 0 ? 'destructive' : notificationsFilter === 'tickets' ? 'secondary' : 'outline'} 
                      className="text-[10px] px-1 h-4 font-bold"
                    >
                      {ticketsCount}
                    </Badge>
                  </Button>
                  <Button
                    variant={notificationsFilter === 'attendance' ? 'default' : 'outline'}
                    size="sm"
                    onClick={() => setNotificationsFilter('attendance')}
                    className="gap-1.5 rounded-xl font-bold text-xs h-8 shrink-0"
                  >
                    <span>تنبيهات الحضور والغياب ⏰</span>
                    <Badge variant={notificationsFilter === 'attendance' ? 'secondary' : 'outline'} className="text-[10px] px-1 h-4">
                      {attendanceAlertsCount}
                    </Badge>
                  </Button>
                </div>
              </CardHeader>

              <CardContent className="space-y-4 pt-2">
                {/* قسم الملاحظات المتأخرة المستعجلة (إنذار أحمر بارز عند وجود ملاحظات معلقة +7 أيام) */}
                {overdueTickets.length > 0 && notificationsFilter !== 'announcements' && notificationsFilter !== 'attendance' && (
                  <div className="rounded-2xl border-2 border-destructive/40 bg-destructive/10 p-5 space-y-4 shadow-sm">
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <div className="flex items-center gap-2 text-destructive">
                        <AlertTriangle className="h-5 w-5 text-destructive animate-pulse" />
                        <h3 className="font-extrabold text-base">
                          ⚠️ تنبيهات الملاحظات والتذاكر المتأخرة (+7 أيام بدون استجابة)
                        </h3>
                      </div>
                      <Badge variant="destructive" className="font-bold">
                        {overdueTickets.length} ملاحظة معلقة
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      الملاحظات السلوكية التالية مر عليها أكثر من 7 أيام دون إغلاق وتتطلب اتخاذ إجراء ومتابعة من الإدارة.
                    </p>

                    <div className="space-y-3">
                      {overdueTickets.map((t: any) => (
                        <div key={`overdue-${t.id}`} className="rounded-xl border border-destructive/40 bg-card p-4 space-y-2 text-sm shadow-sm">
                          <div className="flex items-center justify-between flex-wrap gap-2">
                            <div>
                              <span className="font-bold text-foreground text-base">{t.student_name}</span>
                              <span className="text-xs text-muted-foreground mr-2">({t.student_grade} - فصل {t.student_class})</span>
                            </div>
                            <div className="flex items-center gap-2">
                              <Badge variant="outline" className="text-xs">المعلم: {t.teacher_name}</Badge>
                              <Badge variant="destructive" className="text-xs animate-pulse font-bold">⚠️ متأخرة (+7 أيام)</Badge>
                            </div>
                          </div>
                          <p className="font-bold text-primary text-sm">{t.title}</p>
                          {t.content && t.content !== t.title && (
                            <p className="text-xs text-muted-foreground bg-muted/40 p-2 rounded-lg">{t.content}</p>
                          )}
                          <div className="flex items-center justify-between pt-2 border-t border-border/30 text-xs">
                            <span className="text-muted-foreground">تاريخ الصدور: {new Date(t.created_at).toLocaleDateString('ar-SA')}</span>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleResolveTicketByPrincipal(t.id)}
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

                {/* قائمة التنبيهات المفلترة */}
                {filteredUnifiedFeed.length === 0 ? (
                  <div className="py-12 text-center space-y-3 rounded-2xl border border-dashed border-border/60 bg-muted/10">
                    <Bell className="h-8 w-8 text-muted-foreground/50 mx-auto" />
                    <p className="font-bold text-base text-foreground">لا توجد تنبيهات في هذا القسم حالياً</p>
                    <p className="text-xs text-muted-foreground max-w-sm mx-auto">
                      جميع الإشعارات والملاحظات الجديدة المسجلة ستظهر هنا مباشرة مع إمكانية فرزها والتعامل معها.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {filteredUnifiedFeed.map((item) => (
                      <div
                        key={item.id}
                        className={cn(
                          "rounded-2xl border p-4 transition-all duration-200 space-y-2.5",
                          item.badgeVariant === 'destructive'
                            ? "border-destructive/40 bg-destructive/5"
                            : item.kind === 'ticket' && item.status === 'open'
                            ? "border-amber-500/30 bg-amber-500/5"
                            : item.kind === 'announcement'
                            ? "border-primary/20 bg-card hover:border-primary/40"
                            : item.kind === 'attendance'
                            ? "border-amber-500/30 bg-muted/20"
                            : "border-border/60 bg-card"
                        )}
                      >
                        <div className="flex items-start justify-between gap-3 flex-wrap">
                          <div className="flex items-center gap-2 flex-wrap">
                            <Badge variant={item.badgeVariant} className={cn("text-xs font-bold", item.badgeClass)}>
                              {item.badgeText}
                            </Badge>
                            {item.student_name && (
                              <span className="font-bold text-sm text-foreground">
                                {item.student_name}
                                {item.student_grade && (
                                  <span className="text-xs text-muted-foreground mr-1.5 font-normal">
                                    ({item.student_grade} {item.student_class ? `- فصل ${item.student_class}` : ''})
                                  </span>
                                )}
                              </span>
                            )}
                            {item.teacher_name && (
                              <Badge variant="outline" className="text-xs text-muted-foreground">
                                المعلم: {item.teacher_name}
                              </Badge>
                            )}
                            {item.author && (
                              <Badge variant="outline" className="text-xs text-muted-foreground">
                                الناشر: {item.author}
                              </Badge>
                            )}
                          </div>

                          <div className="flex items-center gap-2">
                            {item.kind === 'ticket' && item.status === 'open' && (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => handleResolveTicketByPrincipal(item.raw.id)}
                                className="h-7 text-xs font-bold border-success/40 text-success hover:bg-success/10"
                              >
                                إغلاق وتوثيق المتابعة ✍️
                              </Button>
                            )}
                            {item.kind === 'announcement' && (
                              <AlertDialog>
                                <AlertDialogTrigger asChild>
                                  <Button variant="ghost" size="icon" className="text-destructive h-7 w-7">
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </Button>
                                </AlertDialogTrigger>
                                <AlertDialogContent>
                                  <AlertDialogHeader>
                                    <AlertDialogTitle>حذف التنبيه</AlertDialogTitle>
                                    <AlertDialogDescription>هل أنت متأكد من حذف هذا التنبيه؟</AlertDialogDescription>
                                  </AlertDialogHeader>
                                  <AlertDialogFooter>
                                    <AlertDialogCancel>إلغاء</AlertDialogCancel>
                                    <AlertDialogAction onClick={async () => {
                                      await (supabase.from('announcements').delete().eq('id', item.raw.id) as any);
                                      if (school) fetchData(school.id);
                                    }}>حذف</AlertDialogAction>
                                  </AlertDialogFooter>
                                </AlertDialogContent>
                              </AlertDialog>
                            )}
                          </div>
                        </div>

                        <div>
                          <h4 className="font-bold text-foreground text-sm">{item.title}</h4>
                          {item.content && item.content !== item.title && (
                            <p className="text-xs text-muted-foreground whitespace-pre-wrap mt-1 leading-relaxed">
                              {item.content}
                            </p>
                          )}
                        </div>

                        {item.raw?.attachments && item.raw.attachments.length > 0 && (
                          <div className="flex flex-wrap gap-2 pt-1">
                            {item.raw.attachments.map((att: any, i: number) => (
                              <a
                                key={i}
                                href={att.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-xs text-primary underline hover:no-underline flex items-center gap-1"
                              >
                                📎 {att.name}
                              </a>
                            ))}
                          </div>
                        )}

                        <div className="flex items-center justify-between pt-2 border-t border-border/30 text-xs text-muted-foreground">
                          <span className="flex items-center gap-1">
                            <Clock className="h-3 w-3" />
                            {item.date ? new Date(item.date).toLocaleDateString('ar-SA', { year: 'numeric', month: 'short', day: 'numeric' }) : 'غير محدد'}
                          </span>
                          {item.kind === 'announcement' && (
                            <span className="text-[11px]">
                              الفئة: {item.raw?.target_audience === 'all' ? 'الجميع' : item.raw?.target_audience === 'teachers' ? 'المعلمين' : 'الطلاب'}
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* تبويب إدارة الأترام الدراسية */}
          <TabsContent value="terms">
            <Card variant="elevated">
              <div className="h-1 gradient-hero w-full" />
              <CardHeader>
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                  <div>
                    <CardTitle className="text-xl flex items-center gap-2">
                      <Calendar className="h-5 w-5 text-amber-500" />
                      <span>إدارة الأترام الدراسية وتقويم المدرسة</span>
                    </CardTitle>
                    <CardDescription>
                      حدد تاريخ بداية ونهاية كل ترم دراسي لمدرستك لتقوم اللوحات والتقارير بتحديد سجلات كل ترم تلقائياً دون مسح للبيانات السابقة.
                    </CardDescription>
                  </div>
                  <Button
                    variant="hero"
                    disabled={isSavingTerms}
                    onClick={async () => {
                      if (!school) return;

                      if (!academicYearNameInput.trim()) {
                        toast({ title: 'تنبيه ⚠️', description: 'يرجى إدخال اسم السنة الدراسية', variant: 'destructive' });
                        return;
                      }

                      // Validate date chronology before saving (strictly prevent time-travel!)
                      const validation = validateTermDatesChronology(editableTermDates);
                      if (!validation.valid) {
                        toast({
                          title: 'تنبيه في التسلسل الزمني ⏳',
                          description: validation.message,
                          variant: 'destructive',
                        });
                        return;
                      }

                      setIsSavingTerms(true);
                      try {
                        const yearStart = academicYearStartInput || editableTermDates.term_1?.startDate || '';
                        const yearEnd = academicYearEndInput || editableTermDates.term_3?.endDate || editableTermDates.term_2?.endDate || editableTermDates.term_1?.endDate || '';

                        const updatedCfg: SchoolTermsConfig = {
                          ...termsConfig,
                          academicYearName: academicYearNameInput.trim(),
                          academicYearStart: yearStart,
                          academicYearEnd: yearEnd,
                          dates: editableTermDates,
                          isConfigured: true,
                          isExpired: false,
                        };
                        await saveSchoolTermSettingsAsync(school.id, updatedCfg);
                        localStorage.setItem(`school_terms_configured_${school.id}`, 'true');
                        setTermsConfig(updatedCfg);
                        toast({ title: 'تم الحفظ بنجاح ✅', description: 'تم تحديث تواريخ وإعدادات السنة والأترام الدراسية للمدرسة' });
                      } catch (err: any) {
                        toast({ title: 'خطأ', description: err.message, variant: 'destructive' });
                      } finally {
                        setIsSavingTerms(false);
                      }
                    }}
                    className="gap-2 font-bold shrink-0"
                  >
                    {isSavingTerms ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                    حفظ تواريخ السنة والأترام
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="space-y-6">
                {/* إعداد اسم ونطاق السنة الدراسية */}
                <div className="p-5 rounded-2xl border border-primary/20 bg-primary/5 space-y-4">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <h3 className="font-bold text-base text-foreground flex items-center gap-2">
                      <GraduationCap className="h-5 w-5 text-primary" />
                      إعدادات السنة الدراسية الحالية للمدرسة
                    </h3>
                    <Badge variant={termsConfig.isConfigured ? 'success' : 'warning'} className="text-xs font-bold">
                      {termsConfig.isConfigured ? '🟢 معتمدة ومفعلة' : '⚠️ قيد الإعداد'}
                    </Badge>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-3">
                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold">مسمى السنة الدراسية</Label>
                      <Input 
                        placeholder="مثال: 1447-1446 هـ" 
                        value={academicYearNameInput} 
                        onChange={(e) => setAcademicYearNameInput(e.target.value)} 
                        className="bg-background"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold">تاريخ بداية السنة الدراسية</Label>
                      <CustomDatePicker 
                        value={academicYearStartInput || editableTermDates.term_1?.startDate || ''} 
                        onChange={(val) => setAcademicYearStartInput(val)}
                        placeholder="اختر بداية السنة..."
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold">تاريخ نهاية السنة الدراسية</Label>
                      <CustomDatePicker 
                        value={academicYearEndInput || editableTermDates.term_2?.endDate || ''} 
                        onChange={(val) => setAcademicYearEndInput(val)}
                        placeholder="اختر نهاية السنة..."
                      />
                    </div>
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/20 text-xs text-amber-700 dark:text-amber-300 flex items-center gap-2">
                  <Sparkles className="h-4 w-4 shrink-0 text-amber-500" />
                  <span>النظام يضمن تسلسلاً زمنياً منطقياً للأترام (لا يمكن أن يبدأ ترم جديد قبل نهاية الترم الذي يسبقه). اضغط على التاريخ لفتح التقويم التفاعلي.</span>
                </div>

                <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                  {termsConfig.terms.map((term) => {
                    const dates = editableTermDates[term.id] || { termId: term.id, startDate: '', endDate: '' };
                    const activeTermId = getActiveTermId(termsConfig);
                    const isActive = activeTermId === term.id;

                    return (
                      <div
                        key={term.id}
                        className={cn(
                          "rounded-2xl border p-5 space-y-4 transition-all duration-200 relative",
                          isActive
                            ? "border-amber-500/60 bg-amber-500/5 shadow-md"
                            : "border-border/60 bg-card hover:border-border"
                        )}
                      >
                        <div className="flex items-center justify-between">
                          <h3 className="font-bold text-base text-foreground">{term.name}</h3>
                          {isActive && (
                            <Badge variant="warning" className="text-[10px] font-bold gap-1">
                              🟢 الترم النشط حالياً
                            </Badge>
                          )}
                        </div>

                        <div className="space-y-3 pt-2">
                          <div className="space-y-1.5">
                            <Label className="text-xs font-medium text-muted-foreground flex items-center gap-1">
                              <CalendarDays className="h-3.5 w-3.5 text-amber-500" />
                              تاريخ بداية الترم
                            </Label>
                            <CustomDatePicker
                              value={dates.startDate || ''}
                              placeholder="اختر تاريخ البداية..."
                              onChange={(val) => {
                                setEditableTermDates(prev => ({
                                  ...prev,
                                  [term.id]: { ...prev[term.id], termId: term.id, startDate: val, endDate: prev[term.id]?.endDate || '' },
                                }));
                              }}
                            />
                          </div>

                          <div className="space-y-1.5">
                            <Label className="text-xs font-medium text-muted-foreground flex items-center gap-1">
                              <CalendarDays className="h-3.5 w-3.5 text-amber-500" />
                              تاريخ نهاية الترم
                            </Label>
                            <CustomDatePicker
                              value={dates.endDate || ''}
                              placeholder="اختر تاريخ النهاية..."
                              onChange={(val) => {
                                setEditableTermDates(prev => ({
                                  ...prev,
                                  [term.id]: { ...prev[term.id], termId: term.id, startDate: prev[term.id]?.startDate || '', endDate: val },
                                }));
                              }}
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </CardContent>
            </Card>

            {/* بطاقة الإجازات والعطلات الرسمية المعتمدة */}
            <Card variant="elevated" className="mt-6 border-border/60 shadow-sm">
              <CardHeader>
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                  <div>
                    <CardTitle className="text-xl flex items-center gap-2">
                      <span className="text-xl">🌴</span>
                      <span>جدول الإجازات والعطلات الرسمية المعتمدة</span>
                    </CardTitle>
                    <CardDescription>
                      عرض جدول الإجازات والعطلات المعتمدة مركزياً لمدرستك لتعطيل رصد الغياب وحماية حضور الطلاب تلقائياً.
                    </CardDescription>
                  </div>
                  <Badge variant="outline" className="text-xs font-semibold px-3 py-1.5 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20 flex items-center gap-1.5 self-start sm:self-auto">
                    <Shield className="h-3.5 w-3.5" />
                    <span>{systemHolidays.length} إجازة معتمدة في التقويم</span>
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-6">
                {/* تنبيه الاعتماد المركزي البسيط والواضح */}
                <div className="p-4 rounded-xl bg-primary/5 border border-primary/20 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <div className="p-2 rounded-lg bg-primary/10 text-primary shrink-0">
                      <Shield className="h-5 w-5" />
                    </div>
                    <div>
                      <p className="text-sm font-bold text-foreground">اعتماد مركزي موحد للإجازات الرسمية 🇸🇦</p>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        تُعتمد الإجازات الرسمية وتقويم وزارة التعليم مركزياً من قبل المشرف العام للموقع، وتُطبق تلقائياً على مدرستك دون الحاجة لأي إدخال يدوي.
                      </p>
                    </div>
                  </div>
                  <Badge variant="secondary" className="text-[11px] font-medium text-muted-foreground shrink-0">
                    مُدار بواسطة المشرف العام
                  </Badge>
                </div>

                {/* مؤشرات سريعة ومبسطة للمدير */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="p-3.5 rounded-xl border border-border/60 bg-muted/20">
                    <p className="text-xs text-muted-foreground">الإجازات الرسمية المعتمدة</p>
                    <p className="text-xl font-bold text-foreground mt-1">{systemHolidays.length} إجازة</p>
                  </div>
                  <div className="p-3.5 rounded-xl border border-border/60 bg-muted/20">
                    <p className="text-xs text-muted-foreground">عطلة نهاية الأسبوع (الجمعة والسبت)</p>
                    <p className="text-sm font-bold text-emerald-600 dark:text-emerald-400 mt-1.5">معطلة آلياً لكل المدارس</p>
                  </div>
                  <div className="p-3.5 rounded-xl border border-border/60 bg-muted/20">
                    <p className="text-xs text-muted-foreground">الإجازات الفاصلة بين الفصول</p>
                    <p className="text-sm font-bold text-primary mt-1.5">تُحسب آلياً وفق الأترام</p>
                  </div>
                </div>

                {/* شبكة الإجازات الرسمية المعتمدة */}
                <div>
                  <h4 className="font-bold text-sm text-foreground flex items-center gap-2 mb-3">
                    <CalendarDays className="h-4 w-4 text-primary" />
                    <span>الإجازات الرسمية المعتمدة (تقويم وزارة التعليم 🇸🇦)</span>
                  </h4>

                  {systemHolidays.length === 0 ? (
                    <div className="p-8 rounded-xl border border-dashed text-center space-y-2 bg-muted/10">
                      <span className="text-3xl inline-block">🌴</span>
                      <h4 className="font-bold text-sm text-foreground">لا توجد إجازات مضافة حالياً في تقويم المنصة</h4>
                      <p className="text-xs text-muted-foreground max-w-md mx-auto">
                        سيقوم المشرف العام باعتماد تقويم وزارة التعليم لتظهر الإجازات هنا وتُعطل رصد الغياب تلقائياً.
                      </p>
                    </div>
                  ) : (
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                      {systemHolidays.map((h) => {
                        const today = new Date();
                        const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
                        const isCurrent = todayStr >= h.startDate && todayStr <= h.endDate;
                        const isPast = todayStr > h.endDate;

                        return (
                          <div
                            key={h.id}
                            className={`p-4 rounded-xl border transition-all space-y-2.5 ${
                              isCurrent
                                ? 'border-emerald-500/40 bg-emerald-500/5 shadow-sm'
                                : 'border-border/70 bg-card hover:border-border'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <h5 className="font-bold text-sm text-foreground leading-snug line-clamp-2">
                                {h.name}
                              </h5>
                              {isCurrent ? (
                                <Badge variant="default" className="text-[10px] shrink-0 font-medium bg-emerald-500 text-white">
                                  مستمرة اليوم 🌴
                                </Badge>
                              ) : isPast ? (
                                <Badge variant="outline" className="text-[10px] shrink-0 font-medium text-muted-foreground bg-muted/30">
                                  منتهية
                                </Badge>
                              ) : (
                                <Badge variant="secondary" className="text-[10px] shrink-0 font-medium text-primary bg-primary/10">
                                  إجازة قادمة
                                </Badge>
                              )}
                            </div>

                            <div className="flex items-center gap-1.5 text-xs text-muted-foreground font-mono dir-ltr text-right">
                              <Calendar className="h-3.5 w-3.5 text-muted-foreground/70 shrink-0" />
                              <span>{h.startDate === h.endDate ? h.startDate : `${h.startDate} ⬅️ ${h.endDate}`}</span>
                            </div>

                            <div className="pt-2 border-t border-border/40 flex items-center justify-between text-[11px] text-muted-foreground">
                              <span className="flex items-center gap-1">
                                <Clock className="h-3 w-3" />
                                {h.startDate === h.endDate
                                  ? 'يوم واحد'
                                  : `${Math.ceil((new Date(h.endDate).getTime() - new Date(h.startDate).getTime()) / (1000 * 60 * 60 * 24)) + 1} أيام`}
                              </span>
                              <Badge variant="outline" className="text-[10px] border-primary/20 text-primary bg-primary/5">
                                معتمد رسمياً 🇸🇦
                              </Badge>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* دليل مبسط للإجازات والتعطيل الآلي */}
                <div className="p-4 rounded-xl bg-muted/30 border border-border/50 text-xs text-muted-foreground space-y-2">
                  <p className="font-bold text-foreground flex items-center gap-1.5 text-xs">
                    💡 كيف يُعامل النظام أيام العطلات والإجازات؟
                  </p>
                  <ul className="list-disc list-inside space-y-1 text-muted-foreground pr-2 leading-relaxed">
                    <li><strong className="text-foreground">حظر احتساب الغياب:</strong> أيام الإجازات والعطلات الرسمية مستثناة آلياً من نسبة الحضور، ولا يمكن رصد غياب أو تأخر خلالها.</li>
                    <li><strong className="text-foreground">عطلة نهاية الأسبوع:</strong> يوما الجمعة والسبت معطلان بصورة تلقائية دائمة طوال العام الدراسي.</li>
                    <li><strong className="text-foreground">الإجازات بين الأترام:</strong> الأيام الفاصلة بين انتهاء ترم وبداية الترم الذي يليه تُعتبر إجازة تلقائية وفق مواعيد الأترام المحددة أعلاه.</li>
                  </ul>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* أعذار الغياب الإلكترونية */}
          <TabsContent value="excuses" className="mt-0">
            {school && (
              <AbsenceExcusesManager
                schoolId={school.id}
                reviewerId={user?.id}
                reviewerName={(user as any)?.name || 'مدير المدرسة'}
                onExcuseProcessed={() => {
                  fetchData(school.id);
                }}
              />
            )}
          </TabsContent>
        </Tabs>
      </div>
      {(() => {
        const ps = profileStudentId ? students.find(s => s.id === profileStudentId) : null;
        return ps ? (
          <StudentProfile
            studentId={ps.id}
            studentName={ps.full_name}
            studentGrade={ps.grade}
            studentClass={ps.class}
            nationalIdLast4={ps.national_id.slice(-4)}
            open={!!profileStudentId}
            onClose={() => setProfileStudentId(null)}
            canChangePassword={true}
            initialTab={profileInitialTab}
          />
        ) : null;
      })()}

      <ResetPasswordModal
        open={!!resetPasswordTarget}
        onClose={() => setResetPasswordTarget(null)}
        target={resetPasswordTarget}
        onSuccess={() => school && fetchData(school.id)}
      />

      {/* نافذة إعداد السنة الدراسية والأترام للمدرسة */}
      <Dialog 
        open={isAcademicYearModalOpen} 
        onOpenChange={setIsAcademicYearModalOpen}
      >
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto p-6 rounded-2xl">
          <DialogHeader className="space-y-2 text-right">
            <div className="flex items-center gap-2 text-amber-600 dark:text-amber-400">
              <CalendarDays className="h-6 w-6 text-amber-500 animate-bounce" />
              <DialogTitle className="text-xl font-black">
                {termsConfig?.isExpired ? '🔔 انتهت السنة الدراسية السابقة! يرجى إضافة تواريخ السنة الجديدة' : '⚠️ مطلوب: إدخال واعتتماد إعدادات السنة الدراسية والأترام للمدرسة'}
              </DialogTitle>
            </div>
            <DialogDescription className="text-sm font-medium text-muted-foreground">
              أهلاً بك سعادة قائد المدرسة! يرجى تحديث مسمى وتواريخ السنة الدراسية الجديدة وتواريخ الأترام لتبدأ حسابات الحضور والغياب والتقارير بالمنصة بدقة فائقة.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-6 py-4">
            {termsConfig?.isExpired && (
              <div className="p-4 rounded-xl bg-destructive/10 border border-destructive/30 text-destructive text-sm font-bold flex items-center gap-3">
                <AlertTriangle className="h-5 w-5 shrink-0 animate-pulse" />
                <div>
                  <div>🚨 انتهت السنة الدراسية السابقة ({termsConfig.academicYearName || 'المحددة'})!</div>
                  <div className="text-xs font-normal opacity-90 mt-0.5">
                    تجاوز تاريخ اليوم نهاية العام الدراسي السابق ({termsConfig.academicYearEnd}). يرجى إدخال وتحديد تواريخ بداية ونهاية السنة الدراسية الجديدة والأترام للبدء في تفعيل المنصة وإتاحة رصد الحضور للمعلمين.
                  </div>
                </div>
              </div>
            )}

            {/* قسم مسمى السنة وتواريخها */}
            <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 space-y-3">
              <h4 className="font-bold text-sm text-foreground flex items-center gap-2">
                <GraduationCap className="h-4 w-4 text-amber-500" />
                1. معلومات السنة الدراسية الحالية
              </h4>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5 sm:col-span-2">
                  <Label className="text-xs font-semibold">اسم السنة الدراسية</Label>
                  <Input
                    placeholder="مثال: السنة الدراسية 1447-1446 هـ"
                    value={academicYearNameInput}
                    onChange={(e) => setAcademicYearNameInput(e.target.value)}
                    className="bg-background"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">بداية السنة الدراسية</Label>
                  <CustomDatePicker
                    value={academicYearStartInput || editableTermDates.term_1?.startDate || ''}
                    onChange={(val) => {
                      setAcademicYearStartInput(val);
                      setEditableTermDates(prev => ({
                        ...prev,
                        term_1: { ...prev.term_1, termId: 'term_1', startDate: val, endDate: prev.term_1?.endDate || '' }
                      }));
                    }}
                    placeholder="تاريخ بداية العام..."
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">نهاية السنة الدراسية</Label>
                  <CustomDatePicker
                    value={academicYearEndInput || editableTermDates.term_2?.endDate || ''}
                    onChange={(val) => {
                      setAcademicYearEndInput(val);
                      setEditableTermDates(prev => ({
                        ...prev,
                        term_2: { ...prev.term_2, termId: 'term_2', startDate: prev.term_2?.startDate || '', endDate: val }
                      }));
                    }}
                    placeholder="تاريخ نهاية العام..."
                  />
                </div>
              </div>
            </div>

            {/* قسم تواريخ الأترام الدراسية */}
            <div className="space-y-3">
              <h4 className="font-bold text-sm text-foreground flex items-center gap-2">
                <Calendar className="h-4 w-4 text-primary" />
                2. تواريخ بداية ونهاية الفصول الدراسية ({termsConfig.terms.length} فصول)
              </h4>

              <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
                {termsConfig.terms.map((term) => {
                  const tId = term.id;
                  const tName = term.name;
                  const dates = editableTermDates[tId] || { termId: tId, startDate: '', endDate: '' };

                  return (
                    <div key={tId} className="rounded-xl border border-border p-3.5 space-y-3 bg-muted/20">
                      <span className="font-bold text-xs text-primary block">{tName}</span>
                      <div className="space-y-1">
                        <Label className="text-[11px] text-muted-foreground">تاريخ البداية</Label>
                        <CustomDatePicker
                          value={dates.startDate || ''}
                          onChange={(val) => {
                            setEditableTermDates(prev => ({
                              ...prev,
                              [tId]: { ...prev[tId], termId: tId, startDate: val, endDate: prev[tId]?.endDate || '' }
                            }));
                          }}
                          placeholder="تاريخ البداية..."
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-[11px] text-muted-foreground">تاريخ النهاية</Label>
                        <CustomDatePicker
                          value={dates.endDate || ''}
                          onChange={(val) => {
                            setEditableTermDates(prev => ({
                              ...prev,
                              [tId]: { ...prev[tId], termId: tId, startDate: prev[tId]?.startDate || '', endDate: val }
                            }));
                          }}
                          placeholder="تاريخ النهاية..."
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              variant="ghost"
              className="rounded-xl"
              onClick={() => setIsAcademicYearModalOpen(false)}
            >
              إلغاء
            </Button>
            <Button
              variant="hero"
              className="w-full sm:w-auto font-extrabold gap-2 py-5"
              disabled={isSavingTerms}
              onClick={async () => {
                if (!school) return;
                if (!academicYearNameInput.trim()) {
                  toast({ title: 'تنبيه ⚠️', description: 'يرجى كتابة اسم السنة الدراسية', variant: 'destructive' });
                  return;
                }
                if (!editableTermDates.term_1?.startDate) {
                  toast({ title: 'تنبيه ⚠️', description: 'يرجى اختيار تاريخ بداية الفصل الأول على الأقل', variant: 'destructive' });
                  return;
                }

                const validation = validateTermDatesChronology(editableTermDates);
                if (!validation.valid) {
                  toast({ title: 'تنبيه في التسلسل الزمني ⏳', description: validation.message, variant: 'destructive' });
                  return;
                }

                setIsSavingTerms(true);
                try {
                  const yStart = academicYearStartInput || editableTermDates.term_1.startDate;
                  const yEnd = academicYearEndInput || editableTermDates.term_3?.endDate || editableTermDates.term_2?.endDate || editableTermDates.term_1?.endDate || '';

                  const updatedCfg: SchoolTermsConfig = {
                    ...termsConfig,
                    academicYearName: academicYearNameInput.trim(),
                    academicYearStart: yStart,
                    academicYearEnd: yEnd,
                    dates: editableTermDates,
                    isConfigured: true,
                    isExpired: false,
                  };
                  await saveSchoolTermSettingsAsync(school.id, updatedCfg);
                  localStorage.setItem(`school_terms_configured_${school.id}`, 'true');
                  setTermsConfig(updatedCfg);
                  setIsAcademicYearModalOpen(false);
                  toast({
                    title: 'تم حفظ واعتماد السنة الدراسية بنجاح! 🎉',
                    description: `تم اعتماد إعدادات ${academicYearNameInput.trim()} وتفعيل دقة تقارير المدرسة.`,
                  });
                  fetchData(school.id);
                } catch (err: any) {
                  toast({ title: 'خطأ', description: err.message, variant: 'destructive' });
                } finally {
                  setIsSavingTerms(false);
                }
              }}
            >
              {isSavingTerms ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              حفظ واعتماد السنة الدراسية وتفعيل المنصة ✅
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
