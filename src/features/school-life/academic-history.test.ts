import { describe, expect, it } from 'vitest';
import { historyPoints, matchHistory, parseHistory } from './academic-history';

const base={teacher_staff_code:'t1',subject:'العلوم',class_code:'4-2',student_username:'student1'};
const evaluation={...base,eval_key:'correct',count:4,degree:1.5};
const annual={...base,exam_score:15,medals:['reading','distinguished']};
const attendance={...base,recorded_by_staff_code:'t1',day:'2026-09-09',status:'absent_with_excuse'};
const student={studentId:'id1',name:'طالب المدرسة',username:'student1',grade:'الثاني متوسط',section:'4',active:false};
const teacher={id:'t-id',name:'معلم',handle:'t1',classes:['الثاني متوسط|4'],subjects:['العلوم'],pairs:null,revision:'v1',position:'teacher'};
function file(extra:Record<string,unknown[]>={}) {
  const tables={
    profiles:[
      {role:'teacher',staff_code:'t1',full_name:'المعلم'},
      {role:'student',student_username:'student1',full_name:student.name,class_code:'4-2'},
    ],
    teacher_classes:[base],
    kushoof_evaluations:[evaluation,{...evaluation,eval_key:'sleep',degree:-0.5,count:3}],
    kushoof_year_works:[annual],
    attendance_records:[attendance],
    ...extra,
  };
  return JSON.stringify({tables,exportedAt:'2026-10-01T10:11:12Z',schemaVersion:'supabase_rls_v1',school:'متوسطة القادسية بالخبر',
    counts:Object.fromEntries(Object.entries(tables).map(([key,rows])=>[key,rows.length]))});
}

describe('Qadisiyah historical records',()=>{
  it('keeps the exported evaluation weights, exam, medals and attendance separate',()=>{
    const parsed=parseHistory(file());
    const preview=matchHistory(parsed,[student],[teacher],new Map());
    expect(preview.ready).toBe(true);
    expect(preview.rows).toHaveLength(1);
    expect(preview.counts).toEqual({evaluations:2,annual:1,attendance:1});
    expect(preview.rows[0].attendance).toEqual({'2026-09-09':'absent_with_excuse'});
    expect(historyPoints(preview.rows[0])).toBe(26.5);
    expect(JSON.stringify(preview.rows)).not.toContain(student.name);
  });
  it('requires a deliberate choice when the exporter substituted a name',()=>{
    const parsed=parseHistory(file({kushoof_evaluations:[{...evaluation,student_username:student.name}],kushoof_year_works:[],attendance_records:[]}));
    const pending=matchHistory(parsed,[student],[teacher],new Map());
    expect(pending.ready).toBe(false);
    expect(pending.unmatched).toHaveLength(1);
    const choices=new Map([[pending.unmatched[0].studentKey,student.username]]);
    expect(matchHistory(parsed,[student],[teacher],choices).ready).toBe(true);
    expect(matchHistory(parsed,[{...student,section:'1'}],[teacher],choices).ready).toBe(false);
  });
  it('rejects a changed name, missing teacher, unassigned course or duplicate destination',()=>{
    const parsed=parseHistory(file());
    expect(matchHistory(parsed,[{...student,name:'طالب آخر'}],[teacher],new Map()).ready).toBe(false);
    expect(matchHistory(parsed,[student],[],new Map()).ready).toBe(false);
    expect(matchHistory(parsed,[student],[{...teacher,pairs:{}}],new Map()).ready).toBe(false);
    const overlap=parseHistory(file({attendance_records:[{...attendance,student_username:student.name}]}));
    const pending=matchHistory(overlap,[student],[teacher],new Map());
    const choices=new Map([[pending.unmatched[0].studentKey,student.username]]);
    expect(matchHistory(overlap,[student],[teacher],choices).ready).toBe(false);
  });
  it('ignores demo data and merges identical attendance without double counting',()=>{
    const parsed=parseHistory(file({attendance_records:[attendance,attendance,{...attendance,recorded_by_staff_code:'x2'},
      {...attendance,student_username:'test1'}]}));
    expect(parsed.skipped).toBe(2);
    expect(Object.keys(parsed.groups[0].attendance)).toHaveLength(1);
  });
  it('rejects bad values, orphan courses, conflicting snapshots and date rollovers',()=>{
    for (const extra of [
      {kushoof_evaluations:[{...evaluation,count:0}]},
      {kushoof_evaluations:[evaluation,{...evaluation,degree:3}]},
      {kushoof_year_works:[{...annual,exam_score:21}]},
      {kushoof_year_works:[{...annual,medals:['reading','reading']}]},
      {attendance_records:[{...attendance,day:'2026-02-30'}]},
      {attendance_records:[{...attendance,subject:'العربية'}]},
      {attendance_records:[attendance,{...attendance,status:'late'}]},
      {attendance_records:[{...attendance,status:'unknown'}]},
    ]) expect(()=>parseHistory(file(extra))).toThrow(/قيمة غير صالحة/);
  });
});
