import { getGradesByLevel, getSections } from '@/lib/schoolConfig';
import type { QadisiyahRosterRow, StaffCourse, StaffDirectoryItem } from './api';

const grades = getGradesByLevel('middle');
const sections = getSections();

export function readPack(text: string) {
  let pack;
  try {
    pack = JSON.parse(text.trim());
  } catch {
    throw new Error('تعذّر قراءة ملف JSON. اختر حزمة ترحيل القادسية لايف.');
  }
  const profiles = pack?.tables?.profiles;
  if (pack?.school !== 'متوسطة القادسية بالخبر' || pack.schemaVersion !== 'supabase_rls_v1'
    || !Array.isArray(profiles) || profiles.length !== pack.counts?.profiles) {
    throw new Error('تحقق من المدرسة ونسخة حزمة الترحيل واكتمال قائمة الحسابات.');
  }
  return pack;
}

export function parseClass(code: unknown) {
  const match = typeof code === 'string' && /^(\d+)-([123])$/.exec(code.trim());
  if (!match || !sections.includes(match[1])) return null;
  return { grade: grades[Number(match[2])-1], section: match[1] };
}

export function readQadisiyahStudents(text: string): QadisiyahRosterRow[] {
  return studentRows(readPack(text));
}

export function studentRows(pack: ReturnType<typeof readPack>): QadisiyahRosterRow[] {
  const profiles = pack.tables.profiles;
  const rows: QadisiyahRosterRow[] = [];
  const used = new Set<string>();
  for (const [index, profile] of profiles.entries()) {
    const row = (index + 1).toLocaleString('ar-SA');
    if (!['teacher', 'admin', 'principal', 'student'].includes(profile?.role)) {
      throw new Error('نوع الحساب غير معروف في السجل ' + row);
    }
    if (profile.role !== 'student') continue;
    const username = typeof profile.student_username === 'string' ? profile.student_username.trim().toLowerCase() : '';
    if (username === 'test1') continue;
    const name = typeof profile.full_name === 'string' ? profile.full_name.trim() : '';
    // Qadisiyah uses section-grade, e.g. 4-2 is grade two, section four.
    const code = parseClass(profile.class_code);
    if (!code || !/^[a-z0-9][a-z0-9._-]{2,39}$/.test(username)
      || name.length < 2 || name.length > 120 || /[\t\r\n]/.test(name)) {
      throw new Error('راجع اسم الطالب واسم المستخدم ورمز الفصل في السجل ' + row);
    }
    if (used.has(username)) throw new Error('اسم المستخدم مكرر في السجل ' + row);
    used.add(username);
    rows.push({ username, full_name: name, ...code, student_id: null });
  }
  if (!rows.length) throw new Error('الحزمة خالية من حسابات الطلاب الفعلية.');
  if (rows.length > 600) throw new Error('تجاوز عدد الطلاب الحد المسموح به وهو ٦٠٠ حساب في الدفعة الواحدة.');
  return rows;
}

export interface StaffSource {
  handle: string;
  name: string;
  role: 'teacher' | 'admin';
  subject: string;
  courses: StaffCourse[];
}

const clean = (s: unknown) => typeof s === 'string' ? s.trim() : '';
const demo = (id: string) => /^x[1-4]$/.test(id);
export const validHandle = (id: string) => /^[a-z0-9][a-z0-9._-]{1,39}$/.test(id) && !demo(id);

export function readQadisiyahStaff(text: string) {
  return staffRows(readPack(text));
}

export function staffRows({tables,counts}: ReturnType<typeof readPack>) {
  if (!Array.isArray(tables.teacher_classes) || counts.teacher_classes !== tables.teacher_classes.length) {
    throw new Error('قائمة إسناد الفصول غير مكتملة. اختر حزمة الترحيل الأصلية.');
  }
  const staff = new Map<string,StaffSource>();
  const ignored = new Set<string>();
  const assignments = new Set<string>();
  let demos = 0, directors = 0;
  for (const [i, row] of tables.profiles.entries()) {
    if (row?.role === 'student') continue;
    const handle = clean(row?.staff_code).toLowerCase();
    if (demo(handle)) { demos++; continue; }
    if (!validHandle(handle) || ignored.has(handle) || staff.has(handle)) {
      throw new Error('معرّف موظف غير صالح أو مكرر في السجل ' + (i+1).toLocaleString('ar-SA'));
    }
    if (row.role === 'principal') { directors++; ignored.add(handle); continue; }
    const name = clean(row.full_name);
    const subject = clean(row.subject);
    if (!['teacher','admin'].includes(row.role) || name.length < 2 || name.length > 120 || /[\r\n\t]/.test(name)) {
      throw new Error('راجع اسم الموظف ونوع الحساب في السجل ' + (i+1).toLocaleString('ar-SA'));
    }
    staff.set(handle,{ handle, name, role:row.role, subject, courses:[] });
  }
  for (const [i, row] of tables.teacher_classes.entries()) {
    const handle = clean(row?.teacher_staff_code).toLowerCase();
    if (demo(handle) || ignored.has(handle)) continue;
    const owner = staff.get(handle);
    const group = parseClass(row?.class_code);
    const subject = clean(row?.subject);
    if (!owner || !group || !subject || subject.length>120 || /[\r\n\t]/.test(subject)) {
      throw new Error('تعذّرت مطابقة المعلم أو المادة أو الفصل في الإسناد ' + (i+1).toLocaleString('ar-SA'));
    }
    const key = JSON.stringify([handle,group.grade,group.section,subject]);
    if (!assignments.has(key)) owner.courses.push({...group, subject});
    assignments.add(key);
  }
  if (staff.size > 200 || [...staff.values()].some(person=>person.courses.length > 200)) {
    throw new Error('تجاوزت الحزمة ٢٠٠ موظف أو ٢٠٠ إسناد للموظف الواحد.');
  }
  if (!staff.size) throw new Error('لا يوجد موظفون للمطابقة في هذه الحزمة.');
  return { staff:[...staff.values()], demos, directors, courses:assignments.size };
}

export function hasCourse(target: StaffDirectoryItem, item: StaffCourse) {
  const key = item.grade + '|' + item.section;
  return target.classes.includes(key) && target.subjects.includes(item.subject) &&
    (!target.pairs || Boolean(target.pairs[key]?.includes(item.subject)));
}

export function canGradeCourse(pairs: unknown, student: {grade:string; class:string}, subject: string) {
  // Null is the existing unrestricted subject-to-class model, still scoped by the teacher's arrays.
  if (pairs == null) return true;
  const map = pairs as Record<string,unknown>;
  return [map[student.grade+'|'+student.class], map[student.class]].some(row=>Array.isArray(row) && row.includes(subject));
}
