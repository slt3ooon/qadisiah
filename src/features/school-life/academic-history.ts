import { hasCourse, parseClass, readPack, staffRows, studentRows } from './qadisiyah-roster';
import type { HistoricalStatus, HistoryInput, HistoryValues, LinkedStudent, StaffCourse, StaffDirectoryItem } from './api';

export const statuses: Record<HistoricalStatus, string> = {
  present:'حاضر', absent:'غائب', late:'متأخر', masters:'مستأذن', absent_with_excuse:'غياب بعذر', escape:'هروب حصة',
};

const labels = new Map(Object.entries({
  correct:'صحيح', miss:'خطأ', kept_by_heart:'ممتاز', not_mastered:'لم يتقن', mastered:'حفظ أو إتقان',
  not_kept_by_heart:'لم يحفظ', special:'مميز', kindly:'مؤدب', homework_done:'حل الواجب', homework_fail:'لم يحل الواجب',
  working_class:'نشاط صفي', applied_research:'بحث وتطبيق', crown:'تاج التميز', document_check:'ملف مكتمل',
  user_add:'مبادرة إضافية', clipboard_check:'ملاحظة سلوكية', sleep:'نوم في الحصة', unreactive:'غير متفاعل',
  forget_book:'نسي الكتاب', side_chats:'أحاديث جانبية', seditious:'إثارة فوضى', mobile_use:'استخدام الجوال',
  star_of_the_week:'نجم الأسبوع', calligraphy:'جمال الخط', reading:'بطل القراءة', distinguished:'طالب متميز',
}));
export const historyLabel = (key:string) => labels.get(key) ?? key;

interface Group extends StaffCourse, HistoryValues {
  handle:string;
  reference:string;
  studentKey:string;
}

const tablesToRead = {
  kushoof_evaluations:'التقييمات',
  kushoof_year_works:'أعمال السنة',
  attendance_records:'حضور المواد',
};
type SourceTable = keyof typeof tablesToRead;
const field=(value:unknown)=>typeof value==='string' ? value.trim() : '';
const token=(value:unknown):value is string=>typeof value==='string' && /^[a-zA-Z0-9_-]{1,80}$/.test(value);
const dateValid=(day:string)=>/^20\d\d-\d\d-\d\d$/.test(day) && Number.isFinite(Date.parse(day)) &&
  new Date(day).toISOString().slice(0,10)===day;

function collect(group:Group, table:SourceTable, row:Record<string,unknown>) {
  if (table==='attendance_records') {
    const day=field(row.day);
    const status=field(row.status);
    if (!dateValid(day) || !Object.prototype.hasOwnProperty.call(statuses,status)) return false;
    if (group.attendance[day] && group.attendance[day]!==status) return false;
    group.attendance[day]=status as HistoricalStatus;
  } else if (table==='kushoof_evaluations') {
    const {eval_key:key,count,degree}=row;
    if (!token(key) || typeof count!=='number' || !Number.isInteger(count) || count<1 || count>999999 ||
      typeof degree!=='number' || !Number.isFinite(degree) || Math.abs(degree)>10000) return false;
    const old=group.evaluations[key];
    if (old && (old.count!==count || old.degree!==degree)) return false;
    group.evaluations[key]={count,degree};
  } else {
    const {exam_score:exam, medals}=row;
    if (typeof exam!=='number' || !Number.isFinite(exam) || exam<0 || exam>20 ||
      !Array.isArray(medals) || !medals.every(token) || new Set(medals).size!==medals.length) return false;
    const annual={exam,medals:[...medals].sort()};
    if (group.annual && JSON.stringify(group.annual)!==JSON.stringify(annual)) return false;
    group.annual=annual;
  }
  return true;
}

export function parseHistory(text:string) {
  const pack=readPack(text);
  const exportedAt=field(pack.exportedAt);
  if (!/^20\d\d-\d\d-\d\dT/.test(exportedAt) || !dateValid(exportedAt.slice(0,10)) || !Number.isFinite(Date.parse(exportedAt))) {
    throw new Error('تاريخ تصدير الحزمة غير صالح.');
  }
  const students=new Map(studentRows(pack).map(s=>[s.username,s]));
  const staff=new Map(staffRows(pack).staff.map(s=>[s.handle,s]));
  const groups=new Map<string,Group>();
  let skipped=0;
  for (const table of Object.keys(tablesToRead) as SourceTable[]) {
    const data=pack.tables[table];
    if (!Array.isArray(data) || pack.counts[table]!==data.length) throw new Error('قائمة '+tablesToRead[table]+' غير مكتملة.');
    for (const [i,row] of data.entries()) {
      const invalid=()=>new Error('قيمة غير صالحة أو متعارضة في '+tablesToRead[table]+'، السجل '+(i+1).toLocaleString('ar-SA'));
      const handle=field(table==='attendance_records' ? row?.recorded_by_staff_code : row?.teacher_staff_code).toLowerCase();
      const reference=field(row?.student_username).toLowerCase();
      if (reference==='test1' || /^x[1-4]$/.test(handle)) { skipped++; continue; }
      const cls=parseClass(row?.class_code);
      const subject=field(row?.subject);
      if (!reference || reference.length>120 || !cls || !staff.get(handle)?.courses.some(c=>
        c.grade===cls.grade && c.section===cls.section && c.subject===subject)) throw invalid();
      const student=students.get(reference);
      if (student && (student.grade!==cls.grade || student.section!==cls.section)) throw invalid();
      const studentKey=JSON.stringify([cls.grade,cls.section,reference]);
      const key=JSON.stringify([handle,studentKey,subject]);
      const group=groups.get(key) ?? {
        ...cls,reference,handle,subject,studentKey,evaluations:Object.create(null),attendance:{},annual:null,
      };
      if (!collect(group,table,row)) throw invalid();
      groups.set(key,group);
    }
  }
  if (!groups.size) throw new Error('لا توجد سجلات دراسية فعلية في الحزمة.');
  if (groups.size>10000) throw new Error('تجاوزت الحزمة عشرة آلاف سجل مادة. استخدم حزمة أصغر.');
  return { exportedAt, students, skipped, groups:[...groups.values()] };
}

export type HistoryPackage = ReturnType<typeof parseHistory>;

export function matchHistory(pack:HistoryPackage, accounts:LinkedStudent[], directory:StaffDirectoryItem[], choices:Map<string,string>) {
  const students=new Map(accounts.map(s=>[s.username,s]));
  const teachers=new Map(directory.map(t=>[t.handle,t]));
  const unmatched=new Map<string,Group>();
  const missing=new Set<string>();
  const dest=new Set<string>();
  const rows:HistoryInput[]=[];
  const summaries=new Map<string,{teacher:string;course:StaffCourse;students:LinkedStudent[]}>();
  let evaluations=0, annual=0, attendance=0;
  for (const g of pack.groups) {
    const teacher=teachers.get(g.handle);
    const course={grade:g.grade,section:g.section,subject:g.subject};
    if (!teacher || !hasCourse(teacher,course)) {
      missing.add('إسناد '+g.handle+' · '+g.grade+' / '+g.section+' · '+g.subject);
      continue;
    }
    // The source exporter sometimes emits a name when it cannot resolve a login.
    // Never guess an identity. The principal must choose an existing class member.
    const login=pack.students.has(g.reference);
    if (!login) unmatched.set(g.studentKey,g);
    const username=login ? g.reference : choices.get(g.studentKey);
    if (!username) continue;
    const student=students.get(username);
    const original=pack.students.get(username);
    if (!student || !original || student.name!==original.full_name || student.grade!==g.grade || student.section!==g.section ||
      original.grade!==g.grade || original.section!==g.section) {
      missing.add('حساب الطالب '+username+' · '+g.grade+' / '+g.section);
      continue;
    }
    const target=JSON.stringify([teacher.id,student.studentId,g.subject]);
    if (dest.has(target)) {
      missing.add('تكررت مطابقة الطالب '+username+' في مادة '+g.subject);
      continue;
    }
    dest.add(target);
    const key=JSON.stringify([teacher.id,course]);
    const summary=summaries.get(key) ?? {teacher:teacher.name,course,students:[]};
    summary.students.push(student);
    summaries.set(key,summary);
    evaluations+=Object.keys(g.evaluations).length;
    if (g.annual) annual++;
    attendance+=Object.keys(g.attendance).length;
    rows.push({...course,username,student_id:student.studentId,handle:g.handle,teacher_id:teacher.id,
      evaluations:g.evaluations,annual:g.annual,attendance:g.attendance});
  }
  return {rows,unmatched:[...unmatched.values()],missing:[...missing],summaries:[...summaries.values()],
    counts:{evaluations,annual,attendance},ready:rows.length===pack.groups.length};
}

export function historyPoints(row:HistoryValues) {
  const values=Object.values(row.evaluations);
  const points=values.reduce((sum,v)=>sum+v.count*v.degree,0)+(row.annual?.exam ?? 0)+(row.annual?.medals.length ?? 0)*3.5;
  return Math.round(points*10)/10;
}
