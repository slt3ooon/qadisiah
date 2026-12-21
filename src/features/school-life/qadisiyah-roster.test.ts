import { describe, expect, it } from 'vitest';
import { canGradeCourse, hasCourse, readQadisiyahStaff, readQadisiyahStudents, validHandle } from './qadisiyah-roster';

const source = {role:'teacher',staff_code:'T1',full_name:'موظف المدرسة',subject:'العلوم'};
const course = {teacher_staff_code:'t1',class_code:'4-2',subject:'العلوم'};
function pack(profiles: unknown[], assignments: unknown[] = []) {
  return JSON.stringify({
    schemaVersion:'supabase_rls_v1', school:'متوسطة القادسية بالخبر',
    counts:{profiles:profiles.length,teacher_classes:assignments.length},
    tables:{profiles,teacher_classes:assignments},
  });
}

describe('Qadisiyah staff and student export',()=>{
  it('keeps the real two-character handle but skips all four staff demos, test1 and the director',()=>{
    const data=pack([
      source, ...['x1','x2','x3','X4'].map(staff_code=>({...source,staff_code})),
      {...source,staff_code:'a1',role:'principal'},
      {role:'student',student_username:'Test1'},
      {role:'student',student_username:'s100',full_name:'طالب المدرسة',class_code:'4-2'},
    ],[course,course,{...course,teacher_staff_code:'x2'}]);
    const result=readQadisiyahStaff(data);
    expect(result).toMatchObject({demos:4,directors:1,courses:1});
    expect(result.staff).toHaveLength(1);
    expect(result.staff[0].handle).toBe('t1');
    expect(result.staff[0].courses).toEqual([{grade:'الثاني متوسط',section:'4',subject:'العلوم'}]);
    expect(readQadisiyahStudents(data)).toEqual([{username:'s100',full_name:'طالب المدرسة',grade:'الثاني متوسط',section:'4',student_id:null}]);
    expect(validHandle('t1')).toBe(true);
    for (const value of ['x2','a','t 2','@t','t1\n']) expect(validHandle(value)).toBe(false);
  });
  it('fails on duplicate handles, orphan assignments, bad grades or missing rows',()=>{
    expect(()=>readQadisiyahStaff(pack([source,{...source,staff_code:'t1'}]))).toThrow(/مكرر/);
    expect(()=>readQadisiyahStaff(pack([source],[{...course,teacher_staff_code:'t9'}]))).toThrow(/مطابقة/);
    expect(()=>readQadisiyahStaff(pack([source],[{...course,class_code:'2-4'}]))).toThrow(/مطابقة/);
    expect(()=>readQadisiyahStaff(pack([source]).replace('"teacher_classes":0','"teacher_classes":1'))).toThrow(/مكتملة/);
    expect(()=>readQadisiyahStaff(pack([source]).replace('بالخبر','بالرياض'))).toThrow(/المدرسة/);
  });
  it('requires the exact subject in the class, keeping earlier unpaired assignments usable',()=>{
    const pairs={'الثاني متوسط|4':['العلوم'],'الثالث متوسط|3':['الرياضيات']};
    const target={id:'teacher',name:'المعلم',handle:'t1',revision:'test',position:'teacher',
      classes:Object.keys(pairs),subjects:['الرياضيات','العلوم'],pairs};
    const student={grade:'الثاني متوسط',class:'4'};
    const item={grade:student.grade,section:student.class,subject:'العلوم'};
    expect(hasCourse(target,item)).toBe(true);
    expect(hasCourse(target,{...item,subject:'الرياضيات'})).toBe(false);
    expect(canGradeCourse(pairs,student,'العلوم')).toBe(true);
    expect(canGradeCourse(pairs,student,'الرياضيات')).toBe(false);
    expect(canGradeCourse(null,student,'الرياضيات')).toBe(true);
  });
});
