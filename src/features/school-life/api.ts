import { supabase } from '@/integrations/supabase/client';

export type SchoolRole = 'student' | 'teacher' | 'principal';
export type PeriodStatus = 'present' | 'absent' | 'late' | 'excused';

export interface SchoolLiveProfile {
  schoolId: string;
  schoolName: string;
  brand: 'qadisiyah' | null;
  role: SchoolRole;
  name: string;
  teacherId: string | null;
  studentId: string | null;
  grade: string | null;
  section: string | null;
  canManage: boolean;
}

export type DutyStatus = 'todo' | 'in_progress' | 'done';

export interface DutyTemplate {
  id: string;
  title: string;
  groups: Array<{ title: string; items: string[] }>;
  records: string[];
}

export interface DutyProgress {
  role: string;
  task: string;
  status: DutyStatus;
  note: string;
}

export interface StaffDuties {
  roles: DutyTemplate[];
  progress: DutyProgress[];
}

export interface DutyAssignments {
  roles: Array<Pick<DutyTemplate, 'id' | 'title'>>;
  staff: Array<TeacherOption & { baseRoles: string[]; extraRoles: string[] }>;
}

export interface DigitalTrainingRecord {
  teacherId: string;
  name: string;
  attendance: boolean[];
  evidence: number[];
  preScore: number | null;
  postScore: number | null;
  gain: number | null;
  accelerator: string;
  documented: boolean;
  note: string;
  revision: number;
}

export interface DigitalTraining {
  canTrack: boolean;
  staff: TeacherOption[];
  entries: DigitalTrainingRecord[];
}

export type ClassroomCheckKind = 'exit' | 'vote';
export type ClassroomVote = 'a' | 'b' | 'c' | 'd';
export type ClassroomResponse = ClassroomVote | 'full' | 'partial' | 'help';

export interface ClassroomCheck {
  id: string;
  kind: ClassroomCheckKind;
  grade: string;
  section: string;
  subject: string;
  prompt: string;
  correctChoice: ClassroomVote | null;
  createdAt: string;
  closedAt: string | null;
}

export interface ClassroomCheckView {
  check: ClassroomCheck;
  students: Array<{ studentId: string; name: string; cardNumber: number; response: ClassroomResponse | null }>;
}

export interface Period {
  id: string;
  weekday: number;
  period: number;
  startsAt: string;
  endsAt: string;
  grade: string;
  section: string;
  subject: string;
  teacherId: string;
  teacherName: string;
  coverId: string | null;
  coverName: string | null;
  markedCount?: number | null;
  needsCover?: boolean;
}

export interface ScheduleDay {
  day: string;
  periods: Period[];
}

export interface AttendanceEntry {
  subject: string;
  period: number;
  day: string;
  status: PeriodStatus;
}

export interface ClassOption {
  grade: string;
  section: string;
}

export interface TeacherOption {
  id: string;
  name: string;
}

export interface TeacherAvailability extends TeacherOption {
  status: 'available' | 'teaching' | 'covering' | 'absent';
  teachingCount: number;
  coverCount: number;
}

export interface Schedule {
  periods: Period[];
  classes: ClassOption[];
  teachers: TeacherOption[];
  staffAbsences?: string[];
  myAttendance: AttendanceEntry[];
}

export interface CoverPlan {
  assignments: Array<Pick<Period, 'period' | 'subject' | 'grade' | 'section' | 'teacherId' | 'teacherName'> & { periodId: string }>;
  uncovered: string[];
}

export interface RollStudent {
  id: string;
  name: string;
  status: PeriodStatus | null;
}

export interface ParentStudent {
  id: string;
  name: string;
  expiresAt: string | null;
}

export type ClassworkKind = 'assignment' | 'quiz' | 'lesson' | 'plan';

export type QuestionKind = 'choice' | 'fill' | 'order' | 'match';
export type LearningAnswer = number | string | number[];

export interface LearningQuestion {
  kind?: QuestionKind;
  prompt: string;
  options: string[];
  prompts?: string[];
  answer?: LearningAnswer;
}

export interface LearningTarget extends ClassOption {
  subject: string;
}

export interface ClassworkItem extends LearningTarget {
  id: string;
  kind: ClassworkKind;
  title: string;
  instructions: string;
  publishedAt: string | null;
  dueAt: string | null;
  prerequisiteId: string | null;
  submissionCount: number | null;
  ungradedCount?: number | null;
  submittedAt: string | null;
  score: number | null;
  response: string | null;
  locked: boolean;
  questions: LearningQuestion[];
}

export type WeeklyClasswork = Pick<ClassworkItem, 'id' | 'kind' | 'grade' | 'section' | 'subject' | 'title' | 'publishedAt'>
  & { dueAt: string };

interface LearningPageData {
  items: ClassworkItem[];
  targets: LearningTarget[];
  points: number;
  leaders: Array<{ name: string; points: number }>;
}

export interface LearningResult {
  studentId: string;
  name: string;
  submittedAt: string | null;
  response: string | null;
  score: number | null;
}

interface ParentHomework {
  title: string;
  subject: string;
  dueAt: string | null;
  submittedAt: string | null;
}

interface ParentSummary {
  name: string;
  schoolName: string;
  grade: string;
  section: string;
  periodAttendance: AttendanceEntry[];
  dailyAttendance: Array<{ day: string; status: PeriodStatus }>;
  grades: Array<{ subject: string; day: string; score: number; maxScore: number }>;
}

interface PeriodInput {
  p_weekday: number;
  p_period: number;
  p_start: string;
  p_end: string;
  p_grade: string;
  p_section: string;
  p_subject: string;
  p_teacher: string;
}

interface PeriodDate {
  p_period_id: string;
  p_day: string;
}

export type PortfolioMarks = Record<number, { level?: number; note?: string }>;
export interface PortfolioReview {
  teacherId: string;
  cycle: number;
  revision: number;
  marks: PortfolioMarks;
}
export interface PortfolioData {
  cycle: number | null;
  entries: PortfolioEntry[];
  ratings: StaffRating[];
  archives: { teacherId: string; cycle: number; label: string; at: string }[];
  reviews: PortfolioReview[];
}

export interface PortfolioEntry {
  teacherId: string;
  cycle: number;
  criteria: number[];
  revision: number;
  id: string;
  criterion: number;
  title: string;
  summary: string;
  shared: boolean;
  attachment: string | null;
  teacherName: string;
  createdAt: string;
}

export interface StaffRating extends TeacherOption {
  cycle: number;
  rating: number | null;
}

export type CareCategory = 'guidance' | 'health' | 'permission' | 'visit';
export type CareStatus = 'open' | 'in_progress' | 'resolved';

export interface CareCase {
  id: string;
  studentName: string;
  category: CareCategory;
  createdAt: string;
  status: CareStatus;
  canManage: boolean;
  details: string;
}

interface CareWorkspace {
  categories: CareCategory[];
  canManage: boolean;
  cases: CareCase[];
  classes: ClassOption[];
  students: Array<{ id: string; name: string }>;
}

export interface ObservationScope {
  p_grade:string; p_section:string; p_subject:string; p_day:string;
}
export interface ObservationAction {
  p_action:'evaluate'|'award'|'withdraw'|'exam'|'undo';
  p_code:string | null;
  p_exam:number | null;
}
export interface ObservationSummary {
  marks:Record<string,{count:number;daily:number;points:number;label?:string}>;
  medals:string[];
  exam:number | null;
}
export interface ObservationRecord extends ObservationSummary {
  revision:number;
  last:{action:Exclude<ObservationAction['p_action'],'undo'>;code:string|null;amount:number} | null;
}
export type BatchObservation = {p_members:Record<string,number>;p_code:string;p_undo:null}
  | {p_members:null;p_code:null;p_undo:string};
export interface WeightPreview {
  version:number;code:string|null;label:string|null;before:number|null;after:number;
  students:number;events:number;last:number|null;
}
export interface ClassObservations {
  version:number;
  defaults:Record<string,number>;
  labels:Record<string,string>;
  lastBatch:{id:string;code:string;members:Record<string,number>} | null;
  start:string|null;
  weights:Record<string,number>;
  students:Array<{id:string;name:string;attendance:PeriodStatus|null;absences:number;record:ObservationRecord}>;
}
export interface StaffCourse {
  grade: string;
  section: string;
  subject: string;
}

export interface StaffDirectoryItem {
  id: string;
  name: string;
  position: string | null;
  handle: string | null;
  revision: string;
  classes: string[];
  subjects: string[];
  pairs: Record<string,string[]> | null;
}

export interface StaffMapping {
  teacher_id: string;
  handle: string;
  revision: string;
  courses: StaffCourse[];
}

export type HistoricalStatus = 'present' | 'absent' | 'late' | 'masters' | 'absent_with_excuse' | 'escape';
export interface HistoryValues {
  evaluations: Record<string,{count:number;degree:number}>;
  annual: {exam:number;medals:string[]} | null;
  attendance: Record<string,HistoricalStatus>;
}
export interface HistoryInput extends StaffCourse, HistoryValues {
  username: string;
  handle: string;
  student_id: string;
  teacher_id: string;
}
export interface HistoryPeriod { year: number; term: number }
export interface HistoryRecord extends HistoryPeriod, StaffCourse, HistoryValues {
  id: string;
  student: string;
  teacher: string;
  exportedAt: string;
}
export interface LinkedStudent {
  username: string; name: string; grade: string; section: string; studentId: string; active: boolean;
}
export interface QadisiyahRosterRow {
  username: string;
  full_name: string;
  grade: string;
  section: string;
  student_id: string | null;
}

export type CircularAudience = 'staff' | 'students' | 'all';
export type CircularAcknowledgment = 'audience' | 'staff' | 'none';

export interface Circular {
  id: string;
  audience: CircularAudience;
  title: string;
  body: string;
  createdAt: string;
  grade: string | null;
  section: string | null;
  expiresOn: string | null;
  state: 'active' | 'expired' | 'withdrawn';
  acknowledgment: CircularAcknowledgment;
  revision: number;
  needsAck: boolean;
  canEdit: boolean;
  readAt: string | null;
  readCount: number | null;
}

export type FollowStep = 'parent' | 'counselor' | 'principal';

export interface AbsenceRun extends ClassOption {
  first: string;
  last: string;
  name: string;
  since: string;
  latest: string;
  days: number;
  excused: number;
  done: Partial<Record<FollowStep, { name: string; at: string }>>;
}

export interface AttentionSummary {
  today: string;
  allowed: FollowStep[];
  runs: AbsenceRun[];
  pendingExcuses: number | null;
  care: number | null;
  parentMail: number | null;
  chats: number;
  circulars: number;
}

export interface ParentMessage {
  id: string;
  direction: 'parent' | 'school';
  body: string;
  createdAt: string;
}

interface ParentThread {
  studentId: string;
  studentName: string;
  grade: string;
  section: string;
  updatedAt: string;
  unread: number;
}

interface Procedures {
  school_classroom_checks_list: { args: Record<string, never>; result: ClassroomCheck[] };
  school_classroom_check_start: { args: {
    p_kind: ClassroomCheckKind; p_grade: string; p_section: string; p_subject: string;
    p_prompt: string; p_correct: ClassroomVote | null;
  }; result: string };
  school_classroom_check_view: { args: { p_check_id: string }; result: ClassroomCheckView };
  school_classroom_check_save: { args: { p_check_id: string; p_marks: Array<{ student_id: string; value: ClassroomResponse | null }> }; result: null };
  school_classroom_check_close: { args: { p_check_id: string }; result: null };
  school_staff_digital_training: { args: Record<string, never>; result: DigitalTraining };
  school_staff_digital_enroll: { args: { p_teachers: string[]; p_enabled: boolean }; result: null };
  school_staff_digital_save: { args: {
    p_teacher: string; p_revision: number; p_attendance: boolean[]; p_evidence: number[];
    p_pre: number | null; p_post: number | null; p_accelerator: string; p_documented: boolean; p_note: string;
  }; result: null };
  school_staff_duties: { args: Record<string, never>; result: StaffDuties };
  school_staff_save_duty: { args: { p_role: string; p_task: string; p_status: DutyStatus; p_note: string }; result: null };
  school_staff_duty_assignments: { args: Record<string, never>; result: DutyAssignments };
  school_staff_set_duty_assignment: { args: { p_teacher_id: string; p_role: string; p_enabled: boolean }; result: null };
  school_circulars_list: { args: Record<string, never>; result: { canPublish: boolean; items: Circular[]; classes: ClassOption[] } };
  school_circular_save: { args: {
    p_id: string | null; p_revision: number | null; p_audience: CircularAudience; p_title: string; p_body: string;
    p_grade: string | null; p_section: string | null; p_expires_on: string | null; p_acknowledgment: CircularAcknowledgment;
  }; result: string };
  school_circular_ack: { args: { p_id: string; p_revision: number }; result: null };
  school_circular_withdraw: { args: { p_id: string; p_revision: number }; result: null };
  school_circular_staff_status: { args: { p_id: string }; result: Array<{ id: string; name: string; readAt: string | null }> };
  school_parent_mail: { args: { p_code: string; p_body?: string }; result: ParentMessage[] | null };
  school_attention_center: { args: { p_first?: string; p_last?: string; p_step?: FollowStep }; result: AttentionSummary };
  school_inbox_threads: { args: Record<string, never>; result: { enabled: boolean; threads: ParentThread[] } };
  school_inbox_thread: { args: { p_student: string; p_body?: string }; result: ParentMessage[] };

  school_set_followup_weight: {
    args:ObservationScope & {p_version:number;p_code:string|null;p_label:string|null;p_weight:number;p_confirm:WeightPreview|null};
    result:WeightPreview | ClassObservations;
  };
  school_batch_followup: {args:ObservationScope & BatchObservation & {p_version:number}; result:ClassObservations};
  school_class_followup: {args:ObservationScope; result:ClassObservations};
  school_record_followup: {
    args:ObservationScope & ObservationAction & {p_student:string;p_revision:number;p_version:number};
    result:ObservationRecord;
  };
  school_student_followup: {args:Record<string,never>; result:{
    start:string|null;subjects:Array<{teacher:string;subject:string;record:ObservationSummary}>;
  }};
  school_qadisiyah_history: {
    args: { p_year: number | null; p_term: number | null; p_search: string; p_offset: number };
    result: { periods: HistoryPeriod[]; total: number; rows: HistoryRecord[] };
  };
  school_qadisiyah_import_history: {
    args: { p_year: number; p_term: number; p_exported: string; p_rows: HistoryInput[] };
    result: number;
  };
  school_qadisiyah_staff_directory: { args: Record<string,never>; result: StaffDirectoryItem[] };
  school_qadisiyah_import_staff: { args: { p_rows: StaffMapping[] }; result: number };
  school_qadisiyah_import_students: { args: { p_rows: QadisiyahRosterRow[] }; result: number };
  school_qadisiyah_accounts: {
    args: Record<string, never>;
    result: { schoolCode: string; accounts: LinkedStudent[] };
  };
  school_staff_portfolio: { args: Record<string, never>; result: PortfolioData };
  school_portfolio_save: { args: {
    p_id: string | null; p_cycle: number; p_revision: number; p_criteria: number[];
    p_title: string; p_summary: string; p_shared: boolean;
  }; result: string };
  school_portfolio_archive: { args: { p_cycle: number; p_label: string; p_expected: Record<string, number> }; result: number };
  school_portfolio_review: { args: { p_teacher: string; p_cycle: number; p_revision: number; p_marks: PortfolioMarks }; result: number };
  school_staff_save_evidence: { args: {
    p_id: string | null; p_criterion: number; p_title: string; p_summary: string; p_shared: boolean;
  }; result: string };
  school_staff_attach_evidence: { args: { p_id: string; p_attachment: string }; result: null };
  school_staff_rate: { args: { p_teacher: string; p_rating: number }; result: null };
  school_care_list: { args: { p_grade: string | null; p_section: string | null }; result: CareWorkspace };
  school_care_create: { args: { p_student: string | null; p_category: CareCategory; p_details: string }; result: string };
  school_care_update: { args: { p_case: string; p_status: CareStatus }; result: null };

  school_learning_list: { args: Record<string, never>; result: LearningPageData };
  school_learning_week: { args: { p_day: string }; result: WeeklyClasswork[] };
  school_learning_create: {
    args: {
      p_kind: ClassworkKind; p_grade: string; p_section: string; p_subject: string; p_title: string;
      p_instructions: string; p_due: string | null; p_prerequisite: string | null; p_questions: LearningQuestion[]; p_draft?: string;
    };
    result: string;
  };
  school_learning_publish: { args: { p_work_id: string }; result: null };
  school_learning_submit: { args: { p_work_id: string; p_response: string | null; p_answers: LearningAnswer[] | null }; result: number | null };
  school_learning_results: { args: { p_work_id: string }; result: LearningResult[] };
  school_learning_mark: { args: { p_work_id: string; p_student_id: string; p_score: number }; result: null };
  school_learning_award: { args: { p_work_id: string; p_student_id: string; p_reason: string }; result: null };
  school_parent_classwork: { args: { p_code: string }; result: ParentHomework[] | null };

  school_parent_students: { args: { p_grade: string; p_section: string }; result: ParentStudent[] };
  school_parent_issue: { args: { p_student_id: string }; result: string };
  school_parent_revoke: { args: { p_student_id: string }; result: null };
  school_parent_summary: { args: { p_code: string }; result: ParentSummary | null };
  school_live_profile: { args: Record<string, never>; result: SchoolLiveProfile | null };
  school_live_enable_brand: { args: Record<string, never>; result: null };
  school_live_week: { args: { p_day: string }; result: ScheduleDay[] };
  school_live_timings: { args: { p_day: string }; result: Schedule };
  school_live_add_period: { args: PeriodInput; result: string };
  school_live_staff_absence: { args: { p_teacher: string; p_day: string; p_absent: boolean }; result: null };
  school_live_cover: { args: PeriodDate & { p_teacher: string | null }; result: null };
  school_live_availability: { args: PeriodDate; result: TeacherAvailability[] };
  school_live_cover_plan: { args: { p_day: string; p_expected?: CoverPlan }; result: CoverPlan };
  school_live_remove_period: { args: { p_period_id: string }; result: null };
  school_live_roll: { args: PeriodDate; result: RollStudent[] };
  school_live_save_roll: { args: PeriodDate & { p_records: Array<{ student_id: string; status: PeriodStatus }> }; result: number };
}

type SchoolRpc = <Name extends keyof Procedures>(
  name: Name,
  args: Procedures[Name]['args'],
) => PromiseLike<{ data: Procedures[Name]['result']; error: { code: string } | null }>;

export async function schoolRpc<Name extends keyof Procedures>(
  name: Name,
  args: Procedures[Name]['args'],
): Promise<Procedures[Name]['result']> {
  const rpc = supabase.rpc.bind(supabase) as unknown as SchoolRpc;
  const { data, error } = await rpc(name, args);
  if (!error) return data;

  const errorLabels: Record<string, string> = {
    '23505': 'يتعارض الموعد مع حصة أخرى لهذا الفصل أو المعلّم.',
    '23503': 'هذه الحصة مرتبطة بسجلات تحضير. راجع السجل قبل حذفها.',
    '22023': 'تأكد من التاريخ والفصل والمعلم وحاول مرة أخرى.',
    '42501': 'هذا الإجراء غير متاح لصلاحيات حسابك.',
    PGRST202: 'خدمات اليوم الدراسي غير مفعّلة في هذه البيئة.',
  };
  if (name === 'school_set_followup_weight') {
    if (error.code === '23505') throw new Error('اسم التقييم مستخدم. اختر اسمًا آخر.');
    if (error.code === '22023') throw new Error('تأكد من اسم التقييم والوزن، ثم أعد المحاولة.');
    if (error.code === '40001') throw new Error('تغيّرت الأوزان أو الأرصدة منذ المراجعة. حدّث الفصل وراجع الأثر مجددًا.');
  }
  if (name === 'school_batch_followup' && error.code === '40001') {
    throw new Error('تغيّر الرصد أو أوزان التقييم. لم تتغير أي درجة في هذه المحاولة. حدّث القائمة وراجع الأسماء.');
  }
  if (name === 'school_record_followup' || name === 'school_class_followup' || name === 'school_batch_followup') {
    if (error.code === '40001') throw new Error('تغيّر سجل الطالب أو أوزان التقييم. حدّث القائمة وراجع آخر إجراء قبل إعادة الرصد.');
    if (error.code === '22023') throw new Error('راجع تاريخ المتابعة والقيمة المختارة.');
    if (error.code === '42501') throw new Error('تأكد من إسناد المادة والفصل وعضوية الطالب.');
  }
  if (name === 'school_qadisiyah_import_history') {
    if (error.code === '40001') throw new Error('تغيّر ربط الحسابات أو إسناد المواد. أعد فتح المعاينة.');
    if (error.code === '23505') throw new Error('يوجد سجل مختلف للفترة نفسها أو حُفظ هذا التصدير في فترة أخرى. لم تتغير البيانات.');
    if (error.code === '22023') throw new Error('راجع الفترة والقيم الواردة في ملف القادسية.');
  }
  if (name === 'school_qadisiyah_import_staff') {
    if (error.code === '23505') throw new Error('يوجد معرّف أو موظف مكرر أو مرتبط بحساب آخر. راجع المطابقة.');
    if (error.code === '40001') throw new Error('تغيّرت بيانات موظف. أعد تحميل القائمة وراجع المطابقة.');
    if (error.code === '22023') throw new Error('راجع معرّفات الموظفين والفصول والمواد في الحزمة.');
  }
  if (name === 'school_qadisiyah_import_students' && error.code === '23505') {
    throw new Error('يوجد اسم مستخدم مكرر أو طالب يحتاج مطابقة مع سجله في كشوفي.');
  }
  if (name === 'school_live_staff_absence' && error.code === '23505') {
    throw new Error('للمعلّم حصص تغطية في هذا اليوم. غيّر تغطيتها أولًا.');
  }
  if (name === 'school_live_cover_plan' && error.code === '40001') {
    throw new Error('تغيّر الجدول منذ إعداد التوزيع. اعرض اقتراحًا جديدًا قبل الاعتماد.');
  }
  if (name.startsWith('school_portfolio_') && error.code === '22023') {
    throw new Error('تحقق من الحقول المطلوبة والمعايير المختارة قبل الحفظ.');
  }
  if (name === 'school_portfolio_archive' && error.code === '23505') {
    throw new Error('اسم العام موجود في الأرشيف. اختر اسمًا مختلفًا.');
  }
  if (name.startsWith('school_portfolio_') && error.code === '40001') {
    throw new Error('تغيّر الملف منذ فتحه. حدّث الصفحة وراجع التغييرات قبل الحفظ.');
  }
  if (name === 'school_staff_digital_save' && error.code === '40001') {
    throw new Error('تغيّر سجل المتابعة. حمّل آخر نسخة قبل الحفظ.');
  }
  if (name === 'school_classroom_check_save' && error.code === '40001') {
    throw new Error('أُغلقت هذه الجلسة. حدّث العرض للاطلاع على آخر النتائج.');
  }
  if (name === 'school_attention_center' && error.code === '40001') {
    throw new Error('تغيّر سجل الحضور أو سُجّلت الخطوة مسبقًا. راجع آخر تحديث.');
  }
  if (name === 'school_parent_mail' && error.code === '22023') {
    throw new Error('تعذّر إرسال الرسالة. راجع طولها وحاول لاحقًا.');
  }
  throw new Error(errorLabels[error.code] ?? 'تعذّر الاتصال بخدمات المدرسة. حاول مرة أخرى.');
}

const schoolDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Riyadh' });
export const schoolToday = (date = new Date()) => schoolDate.format(date);

const schoolDayLabel = new Intl.DateTimeFormat('ar-SA-u-ca-gregory', {
  weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Riyadh',
});

export function formatSchoolDay(day: string) {
  return schoolDayLabel.format(new Date(day + 'T12:00:00Z'));
}

export function changeSchoolDay(day: string, offset: number) {
  const next = new Date(day + 'T12:00:00Z');
  next.setUTCDate(next.getUTCDate() + offset);
  return next.toISOString().slice(0, 10);
}

export function schoolWeekday(day: string) {
  return new Date(day + 'T12:00:00Z').getUTCDay();
}

export const attendanceLabels: Record<PeriodStatus, string> = {
  present: 'حاضر',
  absent: 'غائب',
  late: 'متأخر',
  excused: 'بعذر',
};
