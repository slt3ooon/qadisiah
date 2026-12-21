import { loadKashoufiSchema } from './kashoufi-schema.mjs';
import { createCoexistingMigrationTransform, useSeparateStudentTable } from '../prepare-qadisiyah-migrations.mjs';
import { PGlite } from '@electric-sql/pglite';

export async function createSchoolLiveFixture({coexist = false} = {}) {
  const db = new PGlite();
  const ids = {
    school: '00000000-0000-0000-0000-000000000001', otherSchool: '00000000-0000-0000-0000-000000000002',
    principal: '00000000-0000-0000-0000-000000000003', teacherUser: '00000000-0000-0000-0000-000000000004',
    teacher: '00000000-0000-0000-0000-000000000005', substitute: '00000000-0000-0000-0000-000000000006',
    substituteUser: '00000000-0000-0000-0000-000000000007', student: '00000000-0000-0000-0000-000000000008',
    studentUser: '00000000-0000-0000-0000-000000000009', otherStudent: '00000000-0000-0000-0000-000000000010',
  };
  if (coexist) {
    await db.exec(`
      create table public.students(username text primary key, cls text not null, name text not null);
      insert into public.students values ('legacy-fixture','G-1-1','طالب من القادسية');
    `);
  }
  const transform = coexist ? useSeparateStudentTable : source => source;
  await loadKashoufiSchema(db, {transform: coexist ? createCoexistingMigrationTransform() : transform,
    studentTable: coexist ? 'khofi_students' : 'students'});
  const sql = async (q, values = []) => (await db.query(transform(q), values)).rows;
  const scalar = async (q, values = []) => (await sql(q, values))[0]?.result;
  const user = async (id, role = 'authenticated') => {
    await db.exec('reset role; set role ' + role);
    await sql("select set_config('test.uid',$1,false)", [id ?? '']);
  };
  const {school, otherSchool, principal, teacherUser, teacher, substitute, substituteUser, student, studentUser, otherStudent} = ids;
  for (const id of [principal, teacherUser, substituteUser, studentUser]) await sql('insert into auth.users values($1)', [id]);
  await sql("insert into public.schools(id,name,code) values($1,'متوسطة القادسية','school1'),($2,'مدرسة أخرى','school2')", [school,otherSchool]);
  await sql("insert into public.user_roles(user_id,school_id,role) values($1,$5,'principal'),($2,$5,'teacher'),($3,$5,'teacher'),($4,$5,'student')", [principal,teacherUser,substituteUser,studentUser,school]);
  await sql("insert into public.students(id,school_id,user_id,full_name,grade,class,national_id) values($1,$2,$3,'طالب تجريبي','متوسط','1','student-one'),($4,$5,null,'طالب آخر','متوسط','1','student-two')", [student,school,studentUser,otherStudent,otherSchool]);
  await sql("insert into public.teachers(id,school_id,full_name,position,is_approved,classes,subjects,national_id) values($1,$3,'معلم تجريبي','teacher',true,array['متوسط|1'],array['الرياضيات'],'teacher-test'),($2,$3,'معلم بديل','teacher',true,array['متوسط|1'],array['الرياضيات'],'cover-test')", [teacher,substitute,school]);
  await sql("insert into public.profiles(user_id,full_name,national_id) values($1,'معلم تجريبي','teacher-test'),($2,'معلم بديل','cover-test')", [teacherUser,substituteUser]);
  await sql("select set_config('test.uid',$1,false)", [teacherUser]);
  await sql("insert into public.grade_records(student_id,subject,original_grade,current_grade,max_grade) values($1,'الرياضيات',8,8,10)", [student]);
  await sql("insert into public.attendance_records(student_id,date,status) values($1,current_date,'present')", [student]);
  await sql("select set_config('test.uid','',false)");
  return { db, ids, sql, scalar, user };
}
