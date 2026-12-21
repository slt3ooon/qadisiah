import assert from 'node:assert/strict';
import { createSchoolLiveFixture } from './fixtures/school-live-db.mjs';

const coexist = process.argv.includes('--qadisiyah-original');
const { db, ids, sql, scalar, user } = await createSchoolLiveFixture({coexist});
const { school, otherSchool, principal, teacherUser, teacher, substitute, substituteUser, student, studentUser, otherStudent } = ids;
const base = (await sql("select ((now() at time zone 'Asia/Riyadh')::date - greatest(0,extract(dow from now() at time zone 'Asia/Riyadh')::int-4))::text today"))[0].today;
const dow = new Date(base + 'T12:00:00Z').getUTCDay();
const problem = /permission|not assigned|school schedule|school membership|not match/i;
await user(principal);
assert.equal((await scalar('select public.school_live_profile() result')).brand, null);
await scalar('select public.school_live_enable_brand() result');
assert.equal((await scalar('select public.school_live_profile() result')).brand, 'qadisiyah');
const slot = await scalar("select public.school_live_add_period($1::smallint,1::smallint,'07:00','07:45','متوسط','1','الرياضيات',$2) result", [dow,teacher]);
await assert.rejects(() => scalar("select public.school_live_add_period($1::smallint,2::smallint,'07:30','08:00','متوسط','1','العلوم',$2) result", [dow,substitute]), /overlap/i);
const schedule = await scalar('select public.school_live_timings($1) result', [base]);
assert.equal(schedule.periods[0].startsAt, '07:00');
assert.equal(schedule.classes.length, 1);
const week = await scalar('select public.school_live_week($1) result', [base]);
assert.equal(week.length, 5);
assert.equal(week.find((day) => day.day === base).periods[0].subject, 'الرياضيات');
const parentCode = await scalar('select public.school_parent_issue($1) result', [student]);
await assert.rejects(() => scalar('select public.school_parent_issue($1) result', [otherStudent]), /principal/i);
await user(teacherUser);
assert.equal((await scalar('select public.school_live_roll($1,$2) result', [slot,base])).length, 1);
await assert.rejects(() => scalar('select public.school_live_save_roll($1,$2,$3) result', [slot,base,JSON.stringify([{student_id:otherStudent,status:'present'}])]), problem);
const rows = JSON.stringify([{ student_id: student, status: 'late' }]);
assert.equal(await scalar('select public.school_live_save_roll($1,$2,$3) result', [slot,base,rows]), 1);
assert.equal(await scalar('select public.school_live_save_roll($1,$2,$3) result', [slot,base,rows]), 0);
await assert.rejects(() => scalar('select public.school_parent_issue($1) result', [student]), /principal/i);
await user(studentUser);
assert.equal((await scalar('select public.school_live_timings($1) result', [base])).myAttendance[0].status, 'late');
await assert.rejects(() => scalar('select public.school_live_roll($1,$2) result', [slot,base]), problem);
await assert.rejects(() => sql('select * from public.school_period_attendance'), /permission denied/i);
await user(null,'anon');
const parent = await scalar('select public.school_parent_summary($1) result', [parentCode]);
assert.equal(parent.grades[0].score, 8);
assert.equal(parent.periodAttendance[0].status, 'late');
assert.equal(parent.dailyAttendance[0].status, 'present');
assert.equal(await scalar('select public.school_parent_summary($1) result', ['invalid']), null);
await assert.rejects(() => sql('select * from public.school_parent_access'), /permission denied/i);
await user(principal);
const coverDate = (await sql("select (((now() at time zone 'Asia/Riyadh')::date + ((7 + $1::int - extract(dow from now() at time zone 'Asia/Riyadh')::int) % 7)))::text cover", [dow]))[0].cover;
await scalar('select public.school_live_staff_absence($1,$2,true) result', [teacher,coverDate]);
assert.equal((await scalar('select public.school_live_timings($1) result',[coverDate])).periods[0].needsCover,true);
await scalar('select public.school_live_staff_absence($1,$2,true) result', [substitute,coverDate]);
await assert.rejects(()=>scalar('select public.school_live_cover($1,$2,$3) result',[slot,coverDate,substitute]),/substitute is absent/i);
await scalar('select public.school_live_staff_absence($1,$2,false) result', [substitute,coverDate]);
await scalar('select public.school_live_cover($1,$2,$3) result', [slot,coverDate,substitute]);
assert.equal((await scalar('select public.school_live_timings($1) result',[coverDate])).periods[0].needsCover,false);
assert.equal((await scalar('select public.school_live_timings($1) result', [coverDate])).periods[0].coverName, 'معلم بديل');

const planDay = await scalar('select ($1::date + 7)::text result', [coverDate]);
await db.exec('reset role');
const secondAbsent = await scalar("insert into public.teachers(school_id,national_id,full_name,is_approved) values($1,gen_random_uuid()::text,'غائب آخر',true) returning id result", [school]);
const alternate = await scalar("insert into public.teachers(school_id,national_id,full_name,is_approved) values($1,gen_random_uuid()::text,'بديل آخر',true) returning id result", [school]);
const outsider = await scalar("insert into public.teachers(school_id,national_id,full_name,is_approved) values($1,gen_random_uuid()::text,'من مدرسة أخرى',true) returning id result", [otherSchool]);
const addFixturePeriod = (schoolId, teacherId, number, section, startAt, endAt) => scalar(
  "insert into public.school_periods(school_id,weekday,period,grade,section,subject,starts_at,ends_at,teacher_id) values($1,$2,$3,'متوسط',$4,'الرياضيات',$5,$6,$7) returning id result",
  [schoolId, dow, number, section, startAt, endAt, teacherId],
);
const overlap = await addFixturePeriod(school, secondAbsent, 2, '2', '07:30', '08:00');
const later = await addFixturePeriod(school, teacher, 3, '1', '08:00', '08:45');
const manual = await addFixturePeriod(school, secondAbsent, 4, '2', '09:00', '09:45');
await addFixturePeriod(school, alternate, 1, '3', '07:00', '08:00');
await addFixturePeriod(school, alternate, 5, '3', '10:00', '10:45');
await addFixturePeriod(school, substitute, 6, '2', '11:00', '11:45');
const outsidePeriod = await addFixturePeriod(otherSchool, outsider, 5, '1', '10:00', '10:45');
await user(teacherUser);
await assert.rejects(() => scalar('select public.school_live_cover_plan($1) result', [planDay]), problem);
await assert.rejects(() => scalar('select public.school_live_availability($1,$2) result', [slot, planDay]), problem);
await user(principal);
await scalar('select public.school_live_staff_absence($1,$2,true) result', [teacher, planDay]);
await scalar('select public.school_live_staff_absence($1,$2,true) result', [secondAbsent, planDay]);
await scalar('select public.school_live_cover($1,$2,$3) result', [manual, planDay, substitute]);
const beforeCover = await scalar('select public.school_live_availability($1,$2) result', [overlap, planDay]);
assert.deepEqual(beforeCover.map(({ id, status }) => [id, status]).sort(), [
  [teacher, 'absent'], [secondAbsent, 'absent'], [substitute, 'available'], [alternate, 'teaching'],
].sort());
assert.equal(beforeCover.find(({ id }) => id === substitute).coverCount, 1);
const proposal = await scalar('select public.school_live_cover_plan($1) result', [planDay]);
assert.deepEqual(proposal.assignments.map(({ periodId, teacherId }) => [periodId, teacherId]), [[slot, substitute], [later, alternate]]);
assert.deepEqual(proposal.uncovered, [overlap]);
assert.deepEqual((await scalar('select public.school_live_timings($1) result', [planDay])).periods
  .filter((period) => period.coverId).map((period) => period.id), [manual]);

await scalar('select public.school_live_cover($1,$2,$3) result', [later, planDay, alternate]);
await assert.rejects(
  () => scalar('select public.school_live_cover_plan($1,$2) result', [planDay, JSON.stringify(proposal)]),
  (error) => error.code === '40001',
);
assert.equal((await scalar('select public.school_live_timings($1) result', [planDay])).periods.find((period) => period.id === slot).coverId, null);
await scalar('select public.school_live_cover($1,$2,null) result', [later, planDay]);
assert.deepEqual(await scalar('select public.school_live_cover_plan($1,$2) result', [planDay, JSON.stringify(proposal)]), proposal);
assert.deepEqual(await scalar('select public.school_live_cover_plan($1) result', [planDay]), { assignments: [], uncovered: [overlap] });
assert.equal((await scalar('select public.school_live_timings($1) result', [planDay])).periods.find((period) => period.id === manual).coverId, substitute);
const afterCover = await scalar('select public.school_live_availability($1,$2) result', [overlap, planDay]);
assert.equal(afterCover.find(({ id }) => id === substitute).status, 'covering');
assert.equal(afterCover.find(({ id }) => id === alternate).status, 'teaching');
await assert.rejects(
  () => scalar('select public.school_live_availability($1,$2) result', [outsidePeriod, planDay]),
  /choose|select a period/i,
);
const secondCode = await scalar('select public.school_parent_issue($1) result', [student]);
await user(null,'anon');
assert.equal(await scalar('select public.school_parent_summary($1) result', [parentCode]), null);
assert.equal((await scalar('select public.school_parent_summary($1) result', [secondCode])).name, 'طالب تجريبي');
await user(principal);
await scalar('select public.school_parent_revoke($1) result', [student]);
await user(null,'anon');
assert.equal(await scalar('select public.school_parent_summary($1) result', [secondCode]), null);

await user(teacherUser);
assert.equal((await scalar('select public.school_learning_list() result')).targets[0].subject,'الرياضيات');
const questions=JSON.stringify([{prompt:'What is 2+2?',options:['5','4'],answer:1}]);
const quiz=await scalar("select public.school_learning_create('quiz','متوسط','1','الرياضيات','اختبار الرياضيات','أجب عن السؤال',null,null,$1) result",[questions]);
const lesson=await scalar("select public.school_learning_create('lesson','متوسط','1','الرياضيات','الدرس الأول','التعلم أولًا',null,null,$1) result",[questions]);
await scalar('select public.school_learning_publish($1) result',[lesson]);
const nextLesson=await scalar("select public.school_learning_create('lesson','متوسط','1','الرياضيات','الدرس التالي','التعلم ثانيةً',null,$2,$1) result",[questions,lesson]);
const work=await scalar("select public.school_learning_create('assignment','متوسط','1','الرياضيات','واجب الرياضيات','اكتب جوابك',null,null,'[]') result");
for (const entry of [quiz,work,nextLesson]) await scalar('select public.school_learning_publish($1) result',[entry]);
await user(studentUser);
const learner=await scalar('select public.school_learning_list() result');
assert.equal(learner.items.length,4);
assert.equal('answer' in learner.items.find(w=>w.id===quiz).questions[0],false);
assert.equal(learner.items.find(w=>w.id===nextLesson).locked,true);
await assert.rejects(()=>scalar("select public.school_learning_submit($1,null,'[1]') result",[nextLesson]),/previous lesson/);
await assert.rejects(()=>scalar('select public.school_learning_results($1) result',[quiz]),/assignment/);
assert.equal(await scalar("select public.school_learning_submit($1,null,'[1]') result",[quiz]),100);
assert.equal(await scalar("select public.school_learning_submit($1,null,'[0]') result",[quiz]),100);
assert.equal(await scalar("select public.school_learning_submit($1,null,'[0]') result",[lesson]),0);
assert.equal(await scalar("select public.school_learning_submit($1,null,'[1]') result",[lesson]),100);
assert.equal((await scalar('select public.school_learning_list() result')).items.find(w=>w.id===nextLesson).locked,false);
await scalar("select public.school_learning_submit($1,'إجابة الطالب',null) result",[work]);
await user(teacherUser);
await scalar('select public.school_learning_mark($1,$2,80::smallint) result',[work,student]);
assert.equal((await scalar('select public.school_learning_results($1) result',[work]))[0].score,80);
await user(studentUser);
assert.equal((await scalar('select public.school_learning_list() result')).points,35);
await user(principal);
const homeworkCode=await scalar('select public.school_parent_issue($1) result',[student]);
await user(null,'anon');
const homework=await scalar('select public.school_parent_classwork($1) result',[homeworkCode]);
assert.equal(homework[0].title,'واجب الرياضيات');
assert.equal(Boolean(homework[0].submittedAt),true);
assert.equal('response' in homework[0],false);

await user(teacherUser);
const privateEvidence = await scalar("select public.school_staff_save_evidence(null,1::smallint,'عنوان خاص','نص خاص',false) result");
const evidence = await scalar("select public.school_staff_save_evidence(null,2::smallint,'عنوان مرسل','نص مرسل',true) result");
const attachment = teacherUser+'/'+evidence+'/evidence.pdf';
assert.equal(await scalar('select public.school_staff_evidence_file($1,true) result',[attachment]),true);
await db.exec('reset role');
await sql("insert into storage.objects(bucket_id,name) values('school-staff-evidence',$1)",[attachment]);
await user(teacherUser);
await scalar('select public.school_staff_attach_evidence($1,$2) result',[evidence,attachment]);
await user(principal);
const evidenceForReview=await scalar("select public.school_staff_portfolio() result");
assert.equal(evidenceForReview.entries.length,1);
assert.equal(evidenceForReview.entries[0].id,evidence);
assert.equal(await scalar('select public.school_staff_evidence_file($1,false) result',[attachment]),true);
assert.equal(await scalar('select public.school_staff_evidence_file($1,true) result',[attachment]),false);
await scalar('select public.school_staff_rate($1,5::smallint) result',[teacher]);
const portfolio = () => scalar('select public.school_staff_portfolio() result');
const review = (id, version, marks) => scalar('select public.school_portfolio_review($1,1,$2,$3) result',[id,version,JSON.stringify(marks)]);
const marks = { 3: { level: 4, note: 'خاص بالمدير' }, 5: { level: 3 } };
await assert.rejects(() => review(outsider,0,marks), /unavailable/);
for (const invalid of [{ 12: {} },{ 1: {level: 6} },{ 1: {level: '1'} },{ 1: {note:'a'.repeat(301)} }]) {
  await assert.rejects(() => review(teacher,0,invalid), /Invalid criterion/);
}
assert.equal(await review(teacher,0,marks),1);
await assert.rejects(() => review(teacher,0,{}), /Review changed/);
assert.equal(await review(teacher,1,marks),2);
assert.deepEqual((await portfolio()).reviews[0].marks,marks);
await user(substituteUser);
assert.deepEqual((await portfolio()).entries,[]);
await user(teacherUser);
assert.deepEqual((await portfolio()).reviews,[]);
await assert.rejects(() => review(teacher,0,marks), /Principal required/);
const editEvidence = (version,criteria) => scalar("select public.school_portfolio_save($1,1,$2,$3,'مشروع','شاهد مشترك',true) result",[evidence,version,criteria]);
await assert.rejects(() => editEvidence(2,[3,3]),/Invalid evidence/);
await assert.rejects(() => editEvidence(2,[3,12]),/Invalid evidence/);
assert.equal(await editEvidence(2,[3,5,1]),evidence);
await assert.rejects(() => editEvidence(2,[1]),/Evidence changed/);
assert.deepEqual((await portfolio()).entries.find(row => row.id===evidence).criteria,[3,5,1]);
const archive = snapshot => scalar("select public.school_portfolio_archive(1,'١٤٤٨',$1) result",[JSON.stringify(snapshot)]);
await assert.rejects(() => archive({[evidence]:3}), /Contents changed/);
assert.equal(await archive({[evidence]:3,[privateEvidence]:1}),2);
assert.equal((await portfolio()).cycle,2);
assert.equal(await scalar('select public.school_staff_evidence_file($1,true) result',[attachment]),false);
assert.equal(await scalar('select public.school_staff_evidence_file($1,false) result',[attachment]),true);
await assert.rejects(() => scalar('select public.school_staff_attach_evidence($1,$2) result',[evidence,attachment]),/unavailable/);
await assert.rejects(() => editEvidence(3,[1]),/Year changed/);
await assert.rejects(() => scalar("select public.school_staff_save_evidence($1,1::smallint,'قديم','تعديل',true) result",[privateEvidence]), /Evidence changed/);
await user(principal);
await assert.rejects(() => review(teacher,2,marks),/Year changed/);
const pastPortfolio=await portfolio();
assert.equal(pastPortfolio.entries.length,1);
assert.equal(pastPortfolio.archives[0].label,'١٤٤٨');
assert.equal(pastPortfolio.reviews[0].cycle,1);
assert.equal(pastPortfolio.ratings.find(r=>r.id===teacher).cycle,2);
assert.equal(await scalar('select public.school_staff_evidence_file($1,false) result',[attachment]),true);
const health=await scalar("select public.school_care_create($1,'health','متابعة خاصة') result",[student]);
await user(teacherUser);
assert.equal((await scalar("select public.school_staff_portfolio() result")).ratings.length,0);
assert.equal((await scalar("select public.school_care_list(null,null) result")).cases.length,0);
await assert.rejects(()=>scalar("select public.school_care_create($1,'health','متابعة خاصة') result",[student]),/permission/);
await user(studentUser);
const caseId=await scalar("select public.school_care_create(null,'guidance','أرغب بمقابلة المرشد') result");
assert.equal((await scalar("select public.school_care_list(null,null) result")).cases[0].id,caseId);
await assert.rejects(()=>scalar("select public.school_care_update($1,'resolved') result",[caseId]),/permission/);
await user(principal);
const queue=await scalar("select public.school_care_list(null,null) result");
assert.equal(queue.cases.find(x=>x.id===health).category,'health');
await scalar("select public.school_care_update($1,'resolved') result",[caseId]);
const input=JSON.stringify([{username:'s1001',full_name:'طالب جديد',grade:'متوسط',section:'1'}]);
assert.equal(await scalar('select public.school_qadisiyah_import_students($1) result',[input]),1);
assert.equal(await scalar('select public.school_qadisiyah_import_students($1) result',[input]),0);
assert.equal((await scalar('select public.school_qadisiyah_accounts() result')).accounts[0].username,'s1001');
await assert.rejects(()=>sql("select * from public.school_qadisiyah_student_login('school1','s1001')"),/permission/);
await user(null,'service_role');
assert.equal((await sql("select * from public.school_qadisiyah_student_login('school1','s1001')"))[0].full_name,'طالب جديد');
assert.equal((await sql("select * from public.school_qadisiyah_student_login('school2','s1001')")).length,0);

const imported = (await sql("select * from public.school_qadisiyah_student_login('school1','s1001')"))[0];
const importedUser = '00000000-0000-0000-0000-000000000033';
const bindStudent = (schoolId, userId) => scalar('select public.school_live_bind_student($1,$2,$3) result', [imported.id,schoolId,userId]);
await db.exec('reset role');
await sql('insert into auth.users(id) values($1)', [importedUser]);
await user(principal);
await assert.rejects(() => bindStudent(school, importedUser), /permission/i);
await user(null, 'service_role');
await assert.rejects(() => bindStudent(otherSchool, importedUser), /mismatch/i);
await assert.rejects(() => bindStudent(school, teacherUser), /in use/i);
await bindStudent(school, importedUser);
await bindStudent(school, importedUser);
await user(importedUser);
assert.equal((await scalar('select public.school_live_profile() result')).studentId, imported.id);
assert.equal(await scalar('select public.get_user_school_id($1) result', [importedUser]), school);
assert.deepEqual((await sql('select id from public.students')).map((row) => row.id), [imported.id]);
await user(teacherUser);
const dailyAttendance = (studentId, status) => scalar("select public.save_attendance_batch('2030-01-01',$1) result",
  [JSON.stringify([{ student_id: studentId, status }])]);
assert.equal(await dailyAttendance(imported.id, 'late'), 1);
await assert.rejects(() => dailyAttendance(otherStudent, 'absent'), /outside assignment/i);
await user(importedUser);
assert.equal(await scalar("select status result from public.attendance_records where date='2030-01-01'"), 'late');
await assert.rejects(() => dailyAttendance(imported.id, 'present'), /staff required/i);
await user(teacherUser);
assert.equal(await dailyAttendance(imported.id, 'present'), 1);
assert.equal(await scalar("select count(*)::int result from public.attendance_records where date='2030-01-01'"), 0);

await user(principal);
const staffCircular=await scalar("select public.school_circular_publish('staff','تعميم الإدارة','الاطلاع على الجدول') result");
const allCircular=await scalar("select public.school_circular_publish('all','تعميم المدرسة','الاطلاع متاح للجميع') result");
const enrolledCode=await scalar('select public.school_parent_issue($1) result',[student]);
await user(studentUser);
assert.deepEqual((await scalar('select public.school_circulars_list() result')).items.map(x=>x.id),[allCircular]);
await assert.rejects(()=>scalar('select public.school_circular_ack($1) result',[staffCircular]),/available/);
await scalar('select public.school_circular_ack($1) result',[allCircular]);
await scalar('select public.school_circular_ack($1) result',[allCircular]);
await user(teacherUser);
assert.equal((await scalar('select public.school_circulars_list() result')).items.length,2);
assert.equal((await scalar('select public.school_inbox_threads() result')).enabled,false);
await assert.rejects(()=>scalar('select public.school_inbox_thread($1) result',[student]),/permission/);
await user(null,'anon');
assert.equal((await scalar("select public.school_parent_mail($1,'أرغب في متابعة الواجب') result",[enrolledCode])).at(-1).direction,'parent');
await user(principal);
assert.equal((await scalar('select public.school_inbox_threads() result')).threads[0].unread,1);
assert.equal((await scalar("select public.school_inbox_thread($1,'تمت مراجعة الواجب') result",[student])).at(-1).direction,'school');
assert.equal((await scalar('select public.school_inbox_threads() result')).threads[0].unread,0);
assert.equal((await scalar('select public.school_circulars_list() result')).items.find(x=>x.id===allCircular).readCount,1);
await db.exec('reset role');
assert.equal((await scalar("select count(*)::int result from public.notifications where student_id=$1 and type='attendance'", [student])),1);
await user(null,'anon');
assert.equal((await scalar('select public.school_parent_mail($1) result',[enrolledCode])).at(-1).body,'تمت مراجعة الواجب');
assert.equal(await scalar('select public.school_parent_mail($1) result',['expired']),null);

await db.exec('reset role');
const employee = '00000000-0000-0000-0000-000000000011';
await sql('insert into auth.users values($1)', [employee]);
await user(principal);
await assert.rejects(() => scalar("select public.school_qadisiyah_link_staff($1,$2,$3,'موظف تجريبي','counselor','c01') result",[principal,school,employee]),/permission/);
await user(null,'service_role');
const staffTeacher = await scalar("select public.school_qadisiyah_link_staff($1,$2,$3,'موظف تجريبي','counselor','c01') result",[principal,school,employee]);
assert.ok(staffTeacher);
await user(employee);
const workplace = await scalar('select public.school_live_profile() result');
assert.equal(workplace.role,'teacher');
assert.equal(workplace.teacherId,staffTeacher);
assert.equal((await scalar("select public.school_care_list(null,null) result")).canManage,true);

await user(teacherUser);
const mixedQuestions = [
  { kind:'fill',prompt:'اكتب الإجابة',options:[],answer:'مرحبا بك' },
  { kind:'match',prompt:'طابق الكلمات',prompts:['واحد','اثنان'],options:['2','1'],answer:[1,0] },
  { kind:'order',prompt:'رتّب الأعداد',options:['2','1'],answer:[1,0] },
];
const draft = await scalar("select public.school_learning_create('quiz','متوسط','1','الرياضيات','مسودة','الأسئلة',null,null,$1) result",[JSON.stringify(mixedQuestions)]);
assert.equal(await scalar("select public.school_learning_create('quiz','متوسط','1','الرياضيات','اختبار متنوع','الأسئلة',null,null,$1,$2) result",[JSON.stringify(mixedQuestions),draft]),draft);
await scalar('select public.school_learning_publish($1) result',[draft]);
await assert.rejects(() => scalar("select public.school_learning_create('quiz','متوسط','1','الرياضيات','تعديل بعد الاعتماد','الأسئلة',null,null,$1,$2) result",[JSON.stringify(mixedQuestions),draft]),/unavailable/);
await user(studentUser);
assert.equal((await scalar('select public.school_learning_list() result')).items.find((item)=>item.id===draft).questions.every((q)=>!('answer' in q)),true);
assert.equal(await scalar("select public.school_learning_submit($1,null,$2) result",[draft,JSON.stringify(['  مرحبا   بك ',[1,0],[1,0]])]),100);

await assert.rejects(() => scalar('select public.school_staff_duties() result'), /staff account required/i);
await user(teacherUser);
const teacherDuties = await scalar('select public.school_staff_duties() result');
assert.deepEqual(teacherDuties.roles.map(({ id }) => id), ['teacher']);
await assert.rejects(() => scalar("select public.school_staff_save_duty('digital','0.0','done','x') result"), /staff assignment required/i);
await assert.rejects(() => scalar("select public.school_staff_save_duty('teacher','00.00','done','x') result"), /invalid task/i);
await assert.rejects(() => scalar("select public.school_staff_save_duty('teacher','0.99','done','x') result"), /unknown duty task/i);
await assert.rejects(() => sql('select * from public.school_duty_progress'), /permission denied/i);
await user(principal);
assert.deepEqual((await scalar('select public.school_staff_duties() result')).roles.map(({ id }) => id), ['principal']);
assert.equal((await scalar('select public.school_staff_duty_assignments() result')).roles.length, 10);
await assert.rejects(() => scalar("select public.school_staff_set_duty_assignment($1,'digital',true) result", [outsider]), /invalid duty assignment/i);
await scalar("select public.school_staff_set_duty_assignment($1,'digital',true) result", [teacher]);
await scalar("select public.school_staff_set_duty_assignment($1,'digital',true) result", [substitute]);
await user(teacherUser);
await scalar("select public.school_staff_save_duty('digital','0.0','done','ملاحظة الموظف') result");
assert.deepEqual((await scalar('select public.school_staff_duties() result')).progress, [
  { role: 'digital', task: '0.0', status: 'done', note: 'ملاحظة الموظف' },
]);
await user(substituteUser);
assert.deepEqual((await scalar('select public.school_staff_duties() result')).progress, []);
await user(principal);
assert.deepEqual((await scalar('select public.school_staff_duties() result')).progress, []);
await scalar("select public.school_staff_set_duty_assignment($1,'digital',false) result", [teacher]);
await user(teacherUser);
assert.deepEqual((await scalar('select public.school_staff_duties() result')).progress, []);
await assert.rejects(() => scalar("select public.school_staff_save_duty('digital','0.0','todo','') result"), /staff assignment required/i);
await user(principal);
await scalar("select public.school_staff_set_duty_assignment($1,'digital',true) result", [teacher]);
await user(teacherUser);
assert.equal((await scalar('select public.school_staff_duties() result')).progress[0].status, 'done');
await scalar("select public.school_staff_save_duty('digital','0.0','todo','') result");
assert.deepEqual((await scalar('select public.school_staff_duties() result')).progress, []);

await assert.rejects(() => scalar('select public.school_staff_digital_enroll($1,true) result', [[outsider]]), /choose staff/i);
await scalar('select public.school_staff_digital_enroll($1,true) result', [[substitute, substitute]]);
const digitalTracker = await scalar('select public.school_staff_digital_training() result');
assert.equal(digitalTracker.canTrack, true);
assert.equal(digitalTracker.entries.length, 1);
assert.equal(digitalTracker.entries[0].revision, 0);
const resultSql = "select public.school_staff_digital_save($1,$2,'{true,true,false}','{2,1,0,0,0,0,2}',50,75,'reading',true,'تجربة جماعية') result";
await scalar(resultSql, [substitute, 0]);
assert.equal((await scalar('select public.school_staff_digital_training() result')).entries[0].gain, 0.5);
await assert.rejects(() => scalar(resultSql, [substitute, 0]), (error) => error.code === '40001');
await assert.rejects(
  () => scalar("select public.school_staff_digital_save($1,1,'{false,false}','{0,0,0,0,0,0,0}',null,null,'',false,'') result", [substitute]),
  (error) => error.code === '23514',
);
await scalar('select public.school_staff_digital_enroll($1,false) result', [[substitute]]);
assert.deepEqual((await scalar('select public.school_staff_digital_training() result')).entries, []);
await scalar('select public.school_staff_digital_enroll($1,true) result', [[substitute]]);
assert.equal((await scalar('select public.school_staff_digital_training() result')).entries[0].gain, 0.5);
await user(substituteUser);
assert.deepEqual((await scalar('select public.school_staff_digital_training() result')).entries, []);
await user(principal);
assert.deepEqual(await scalar('select public.school_staff_digital_training() result'), { canTrack: false, staff: [], entries: [] });
await assert.rejects(() => scalar('select public.school_staff_digital_enroll($1,true) result', [[substitute]]), /digital expert assignment required/i);
await user(studentUser);
await assert.rejects(() => scalar('select public.school_staff_digital_training() result'), /staff account required/i);
await assert.rejects(() => scalar('select public.school_classroom_checks_list() result'), /staff account required/i);

await user(teacherUser);
const exitCheck = await scalar("select public.school_classroom_check_start('exit','متوسط','1','الرياضيات','أحل معادلة من خطوتين',null) result");
const exitView = await scalar('select public.school_classroom_check_view($1) result', [exitCheck]);
assert.equal(exitView.check.kind, 'exit');
assert.ok(exitView.students.some(({ studentId }) => studentId === student));
const checkMark = (check, studentId, value) => scalar('select public.school_classroom_check_save($1,$2) result', [
  check, JSON.stringify([{ student_id: studentId, value }]),
]);
await assert.rejects(() => checkMark(exitCheck, otherStudent, 'full'), /valid response/i);
await assert.rejects(() => checkMark(exitCheck, student, 'a'), /valid response/i);
await checkMark(exitCheck, student, 'help');
assert.equal((await scalar('select public.school_classroom_check_view($1) result', [exitCheck])).students.find((r) => r.studentId===student).response, 'help');
await checkMark(exitCheck, student, null);
assert.equal((await scalar('select public.school_classroom_check_view($1) result', [exitCheck])).students.find((r) => r.studentId===student).response, null);
await scalar('select public.school_classroom_check_close($1) result', [exitCheck]);
await assert.rejects(() => checkMark(exitCheck, student, 'full'), (error) => error.code === '40001');
const voteCheck = await scalar("select public.school_classroom_check_start('vote','متوسط','1','الرياضيات','أي اختيار يطابق الناتج؟','b') result");
await assert.rejects(() => checkMark(voteCheck, student, 'full'), /valid response/i);
await checkMark(voteCheck, student, 'b');
const voteView = await scalar('select public.school_classroom_check_view($1) result', [voteCheck]);
assert.equal(voteView.check.correctChoice, 'b');
assert.equal(voteView.students.find((r) => r.studentId===student).response, 'b');
await user(substituteUser);
assert.deepEqual(await scalar('select public.school_classroom_checks_list() result'), []);
await assert.rejects(() => scalar('select public.school_classroom_check_view($1) result', [voteCheck]), /permission/i);
await user(principal);
assert.deepEqual(await scalar('select public.school_classroom_checks_list() result'), []);
await user(studentUser);
await assert.rejects(() => scalar('select public.school_classroom_check_view($1) result', [exitCheck]), /permission/i);
await assert.rejects(() => scalar("select public.school_learning_week('2030-01-06') result"), /staff account required/i);

await user(teacherUser);
const inWeek = await scalar("select public.school_learning_create('plan','متوسط','1','الرياضيات','خطة مؤرخة','أهداف الدرس','2030-01-06T00:00:00+03:00',null,'[]') result");
const weekendWork = await scalar("select public.school_learning_create('assignment','متوسط','1','الرياضيات','واجب السبت','أجب','2030-01-12T23:59:00+03:00',null,'[]') result");
await scalar("select public.school_learning_create('plan','متوسط','1','الرياضيات','خطة الأسبوع التالي','أهداف الدرس','2030-01-13T00:00:00+03:00',null,'[]') result");
await user(principal);
await scalar("select public.school_learning_create('plan','متوسط','2','العلوم','خطة فصل آخر','أهداف الدرس','2030-01-06T00:00:00+03:00',null,'[]') result");
await user(teacherUser);
const weekly = await scalar("select public.school_learning_week('2030-01-10') result");
assert.deepEqual(weekly.map((item) => item.id), [inWeek, weekendWork]);
assert.ok(weekly.every((item) => !Object.hasOwn(item, 'questions') && !Object.hasOwn(item, 'instructions')));
assert.equal(weekly[0].publishedAt, null);

const riyadhToday = await scalar("select (now() at time zone 'Asia/Riyadh')::date::text result");
const riyadhYesterday = await scalar("select ((now() at time zone 'Asia/Riyadh')::date - 1)::text result");
const saveNotice = (id, revision, body, expires, section = '1') => scalar(
  "select public.school_circular_save($1,$2,'all','موعد اللقاء',$3,'متوسط',$4,$5,'staff') result",
  [id, revision, body, section, expires],
);
const circular = async (id) => (await scalar('select public.school_circulars_list() result')).items.find((item) => item.id === id);
const staffStatus = (id) => scalar('select public.school_circular_staff_status($1) result', [id]);
const signature = (id, revision) => scalar('select public.school_circular_ack($1,$2) result', [id, revision]);
const withdrawNotice = (id, revision) => scalar('select public.school_circular_withdraw($1,$2) result', [id, revision]);
await db.exec('reset role');
await sql("insert into public.students(school_id,national_id,full_name,grade,class) values($1,gen_random_uuid()::text,'طالب الفصل الثاني','متوسط','2')", [school]);
await user(principal);
const notice = await saveNotice(null, null, 'سيعقد اللقاء صباحًا.', riyadhToday);
const differentClassNotice = await saveNotice(null, null, 'للفصل الثاني.', null, '2');
await assert.rejects(() => saveNotice(null, null, 'تاريخ سابق.', riyadhYesterday), (error) => error.code === '22023');
await assert.rejects(() => saveNotice(null, null, 'فصل غير متاح.', null, 'غير موجود'), (error) => error.code === '22023');
assert.equal((await circular(notice)).state, 'active');
assert.equal((await circular(notice)).needsAck, false);
assert.ok(!(await staffStatus(notice)).some((person) => person.id === principal || person.id === studentUser));
await user(studentUser);
assert.equal((await circular(notice)).needsAck, false);
assert.equal(await circular(differentClassNotice), undefined);
await assert.rejects(() => signature(notice, 1), /available/i);
await assert.rejects(() => staffStatus(notice), /permission/i);
await user(teacherUser);
assert.equal((await circular(notice)).needsAck, true);
assert.equal((await circular(differentClassNotice)).needsAck, true);
await signature(notice, 1);
await signature(notice, 1);
await assert.rejects(() => withdrawNotice(notice, 1), /permission/i);
await user(principal);
assert.deepEqual((await staffStatus(notice)).filter((person) => person.readAt).map(({ id }) => id), [teacherUser]);
await saveNotice(notice, 1, 'سيعقد اللقاء صباحًا.', null);
assert.equal((await staffStatus(notice)).filter((person) => person.readAt).length, 1);
await saveNotice(notice, 2, 'تغير موعد اللقاء.', null);
assert.equal((await staffStatus(notice)).filter((person) => person.readAt).length, 0);
await assert.rejects(() => withdrawNotice(notice, 2), (error) => error.code === '40001');
await user(teacherUser);
await assert.rejects(() => signature(notice, 2), (error) => error.code === '40001');
await signature(notice, 3);
await db.exec('reset role');
await sql('update public.school_circulars set expires_on=$1 where id=$2', [riyadhYesterday, differentClassNotice]);
const otherPrincipal = '00000000-0000-0000-0000-000000000022';
await sql('insert into auth.users values($1)', [otherPrincipal]);
await sql("insert into public.user_roles(user_id,school_id,role) values($1,$2,'principal')", [otherPrincipal, otherSchool]);
await user(otherPrincipal);
assert.equal(await circular(notice), undefined);
await assert.rejects(() => staffStatus(notice), /available/i);
await assert.rejects(() => withdrawNotice(notice, 3), /permission/i);
await user(teacherUser);
assert.equal(await circular(differentClassNotice), undefined);
await assert.rejects(() => signature(differentClassNotice, 1), /available/i);
await user(principal);
assert.equal((await circular(differentClassNotice)).state, 'expired');
await withdrawNotice(notice, 3);
await withdrawNotice(notice, 3);
assert.equal((await circular(notice)).state, 'withdrawn');
assert.equal((await staffStatus(notice)).filter((person) => person.readAt).length, 1);
await user(studentUser);
assert.equal(await circular(notice), undefined);
await user(null, 'anon');
await assert.rejects(() => staffStatus(notice), /permission/i);

// Daily absence requests are private and anchored to a real exception row.
const excuse = (action, id = null, text = null, path = null, campus = school) => scalar(
  "select public.school_absence_workflow($1,$2,$3,'2030-01-01',$4,$5) result", [action,campus,id,text,path]);
await assert.rejects(() => excuse('list'), /permission/i);
await user(principal);
await dailyAttendance(student, 'absent');
const absence = await scalar("select id result from attendance_records where date='2030-01-01' and student_id=$1", [student]);
await assert.rejects(() => sql("update public.attendance_records set status='excused' where id=$1",[absence]), /row-level security/i);
const file = school + '/' + student + '/' + crypto.randomUUID() + '.pdf';
await db.exec('reset role');
await sql("insert into storage.objects (bucket_id,name,owner_id) values('absence-documents',$1,$2)", [file,studentUser]);
await user(studentUser);
await assert.rejects(() => excuse('submit', otherStudent, 'عذر'), /missing absence/i);
await assert.rejects(() => excuse('submit', absence, 'عذر', file + '.jpg'), /attachment/i);
const submitted = await excuse('submit', absence, 'تقرير', file);
assert.equal(submitted.status,'pending');
assert.equal((await excuse('list'))[0].student_id,student);
await assert.rejects(() => excuse('approved', submitted.id), /reviewer/i);
await assert.rejects(() => excuse('submit', absence, 'مكرر'), /already submitted/i);
await assert.rejects(() => sql('select * from school_private.absence_requests'), /permission/i);
const readFileAllowed = () => scalar("select school_private.absence_file($1,'read') result",[file]);
await user(teacherUser);
assert.deepEqual(await excuse('list'),[]);
assert.equal(await readFileAllowed(),false);
await assert.rejects(() => excuse('approved',submitted.id),/reviewer/i);
await user(otherPrincipal);
await assert.rejects(() => excuse('list'),/membership/i);
assert.deepEqual(await excuse('list',null,null,null,otherSchool),[]);
assert.equal(await readFileAllowed(), false);
await user(principal);
assert.equal(await readFileAllowed(),true);
assert.equal((await excuse('rejected',submitted.id,'مراجعة')).status,'rejected');
await user(studentUser);
const resubmitted = await excuse('submit', absence, 'مستند محدث');
assert.notEqual(submitted.id,resubmitted.id);
await user(principal);
await assert.rejects(() => excuse('approved',submitted.id),/stale/i);
await sql("insert into public.school_settings(school_id,key,value) values($1,'staff_permissions',$2) on conflict(school_id,key) do update set value=excluded.value",
  [school, JSON.stringify({[teacher]: { can_approve_excuses: true }})]);
await user(teacherUser);
assert.equal((await excuse('approved',resubmitted.id)).status,'approved');
await assert.rejects(() => excuse('approved',resubmitted.id),/stale/i);
await user(principal);
await sql("update public.attendance_records set status='late' where id=$1",[absence]);
await sql("delete from public.attendance_records where id=$1",[absence]);
await dailyAttendance(student,'present');
await dailyAttendance(student,'late');
await user(studentUser);
assert.equal(await scalar("select status result from attendance_records where id=$1",[absence]),'excused');
assert.equal((await excuse('list'))[0].status,'approved');
assert.equal(await scalar("select count(*)::int result from notifications where type='absence_excuse_result'"),2);
// The three roles record distinct, immutable steps against the same run.
const center = (run = {}, step = null) => scalar('select public.school_attention_center($1,$2,$3) result',
  [run.first ?? null, run.last ?? null, step]);
await assert.rejects(() => center(), /staff required/i);
await user(null,'anon');
await assert.rejects(() => center(), /permission/i);
await db.exec('reset role');
await sql("select set_config('test.uid',$1,false)",[principal]);
const tracked = await scalar("insert into students(school_id,national_id,full_name,grade,class) values($1,gen_random_uuid()::text,'طالب للمتابعة','متوسط','1') returning id result",[school]);
const schoolDays = (await sql("select d::date::text as day from generate_series($1::date-17,$1::date,interval '1 day') d where extract(dow from d)<5 order by d desc", [base])).map(r=>r.day);
const addDay = (day, status='absent') => sql("insert into attendance_records(student_id,date,status) values($1,$2,$3)",[tracked,day,status]);
await addDay(schoolDays[5]);
await user(principal);
const findRun = (summary) => summary.runs.find(r=>r.name==='طالب للمتابعة');
assert.equal(findRun(await center()),undefined);
await db.exec('reset role');
await addDay(schoolDays[2]);
await user(principal);
const short = findRun(await center());
assert.equal(short.days,1);
await assert.rejects(()=>center(short,'counselor'),/stale/i);
await db.exec('reset role');
await addDay(schoolDays[1],'excused');
await addDay(schoolDays[0]);
await user(principal);
const run = findRun(await center());
assert.deepEqual([run.days,run.excused,run.since,run.latest],[3,1,schoolDays[2],schoolDays[0]]);
await assert.rejects(()=>center(short,'parent'),/stale/i);
await assert.rejects(()=>center(run,'unknown'),/role required/i);
await assert.rejects(()=>sql('select * from school_private.absence_followups'),/permission/i);
await assert.rejects(()=>sql("select * from school_private.absence_runs($1,current_date)",[school]),/permission/i);
await user(otherPrincipal);
assert.deepEqual((await center()).runs,[]);
await assert.rejects(()=>center(run,'parent'),/stale/i);
await user(teacherUser);
const restricted = await center();
assert.deepEqual(restricted.runs,[]);
assert.equal(restricted.parentMail,null);
assert.equal(restricted.care,null);
await assert.rejects(()=>center(run,'parent'),/role required/i);
await db.exec('reset role');
await sql("update teachers set position='student_affairs_deputy' where id=$1",[teacher]);
await sql("update teachers set position='counselor' where id=$1",[substitute]);
await user(teacherUser);
await assert.rejects(()=>center(run,'principal'),/role required/i);
assert.equal(findRun(await center(run,'parent')).done.parent.name,'معلم تجريبي');
await user(substituteUser);
await assert.rejects(()=>center(run,'parent'),/role required/i);
const reviewed = findRun(await center(run,'counselor'));
assert.equal(reviewed.done.counselor.name,'معلم بديل');
assert.ok(reviewed.done.parent.at);
await user(principal);
await assert.rejects(()=>center(run,'parent'),/already recorded/i);
assert.deepEqual(Object.keys(findRun(await center(run,'principal')).done).sort(),['counselor','parent','principal']);
await db.exec('reset role');
// Thursday to Sunday is one continuous run. Skipped weekdays break it.
const thursday = '2025-01-02';
await addDay(thursday);
await addDay('2025-01-05');
const historicRun = async day=>scalar('select days result from school_private.absence_runs($1,$2) where student=$3',[school,day,tracked]);
assert.equal(await historicRun('2025-01-05'),2);
assert.equal(await historicRun('2025-01-09'),undefined);
// Counts follow the existing direct messages inbox, one per unread conversation.
await user(principal);
const pair = await scalar("insert into conversations(school_id,participant_1_id,participant_2_id,initiated_by) values($1,$2,$3,$2) returning id result",[school,principal,teacherUser]);
await sql("insert into messages(conversation_id,sender_id,content) values($1,$2,'طلب'),($1,$2,'متابعة')",[pair,principal]);
assert.equal((await center()).chats,0);
await user(substituteUser);
assert.equal((await center()).chats,0);
await user(teacherUser);
assert.equal((await center()).chats,1);
await sql("update messages set is_read=true where conversation_id=$1",[pair]);
assert.equal((await center()).chats,0);
const pendingChat = await scalar("insert into conversations(school_id,participant_1_id,participant_2_id,initiated_by,status) values($1,$2,$3,$2,'pending') returning id result",[school,teacherUser,substituteUser]);
const sendChat = (thread,sender) => sql("insert into messages(conversation_id,sender_id,content) values($1,$2,'طلب تواصل')",[thread,sender]);
await assert.rejects(()=>sql("insert into messages(conversation_id,sender_id,content) values($1,$2,'طلب'),($1,$2,'ثانٍ')",[pendingChat,teacherUser]),/waiting for recipient/i);
await sendChat(pendingChat,teacherUser);
await assert.rejects(()=>sendChat(pendingChat,teacherUser),/waiting for recipient/i);
await user(principal);
assert.equal((await center()).chats,0);
await assert.rejects(()=>sendChat(pendingChat,principal),/unavailable/i);
await user(substituteUser);
assert.equal((await center()).chats,1);
await assert.rejects(()=>sendChat(pendingChat,substituteUser),/waiting for recipient/i);
await sql("update conversations set status='active' where id=$1",[pendingChat]);
await sendChat(pendingChat,substituteUser);
await user(teacherUser);
assert.equal((await center()).chats,1);
await user(principal);
await sql("update school_settings set value=$2 where school_id=$1 and key='staff_permissions'",
  [school,JSON.stringify({[teacher]:{can_view_all_students:false,can_approve_excuses:false}})]);
await user(teacherUser);
const revokedAccess = await center();
assert.deepEqual(revokedAccess.allowed,[]);
assert.deepEqual(revokedAccess.runs,[]);
assert.equal(revokedAccess.pendingExcuses,null);
// Link approved staff by identifier, never by display name. Verify exact teacher-course pairs.
const staffDirectory=()=>scalar('select public.school_qadisiyah_staff_directory() result');
const matchStaff=rows=>scalar('select public.school_qadisiyah_import_staff($1) result',[JSON.stringify(rows)]);
await assert.rejects(staffDirectory,/principal required/i);
await assert.rejects(()=>matchStaff([]),/principal required/i);
await user(studentUser);
await assert.rejects(staffDirectory,/principal required/i);
await user(principal);
const directory = await staffDirectory();
const initialStaff = directory.find(t=>t.id===teacher);
assert.ok(!directory.some(t=>t.id===outsider));
const pairCourses = [
  {grade:'الأول متوسط',section:'1',subject:'العلوم'},
  {grade:'الثاني متوسط',section:'4',subject:'اللغة العربية'},
];
const staffRow = {teacher_id:teacher,handle:'t1',revision:initialStaff.revision,courses:pairCourses};
await assert.rejects(()=>matchStaff([{...staffRow,teacher_id:outsider}]),/approved staff/i);
await assert.rejects(()=>matchStaff([{...staffRow,handle:'x2'}]),/invalid staff/i);
await assert.rejects(()=>matchStaff([staffRow,staffRow]),/duplicate mapping/i);
await assert.rejects(()=>matchStaff([{...staffRow,courses:[{...pairCourses[0],section:'9'}]}]),/invalid assignment/i);
assert.equal((await staffDirectory()).find(t=>t.id===teacher).handle,null);
await assert.rejects(()=>scalar("select public.school_qadisiyah_import_students($1) result",[JSON.stringify([{username:'test1',full_name:'حساب اختبار',grade:'الأول متوسط',section:'1'}])]),/school_real_student_alias/);
const pairStudents=pairCourses.map((c,i)=>({username:'class'+i,full_name:'طالب الإسناد '+i,grade:c.grade,section:c.section}));
await scalar('select public.school_qadisiyah_import_students($1) result',[JSON.stringify(pairStudents)]);
const firstAlias=(await scalar('select public.school_qadisiyah_accounts() result')).accounts.find(s=>s.username==='class0');
assert.equal(await matchStaff([staffRow]),1);
await assert.rejects(()=>matchStaff([staffRow]),/Staff changed/);
const linkedStaff=(await staffDirectory()).find(t=>t.id===teacher);
assert.equal(linkedStaff.handle,'t1');
assert.deepEqual(linkedStaff.pairs,{'متوسط|1':['الرياضيات'],'الأول متوسط|1':['العلوم'],'الثاني متوسط|4':['اللغة العربية']});
assert.equal(await matchStaff([{...staffRow,revision:linkedStaff.revision}]),0);
await assert.rejects(()=>matchStaff([{...staffRow,handle:'t2',revision:linkedStaff.revision}]),/already linked/i);
await assert.rejects(()=>matchStaff([{...staffRow,teacher_id:substitute,revision:directory.find(t=>t.id===substitute).revision}]),/duplicate key/i);
await user(teacherUser);
const canGrade=sub=>scalar("select public.validate_teacher_assignment($1,$2,$3) result",[teacherUser,firstAlias.studentId,sub]);
assert.equal(await canGrade('العلوم'),true);
assert.equal(await canGrade('اللغة العربية'),false);
const insertScopedGrade = subject=>sql("insert into public.grade_records(student_id,teacher_id,subject,original_grade,current_grade,max_grade) values($1,$2,$3,8,8,10)",[firstAlias.studentId,teacher,subject]);
await assert.rejects(()=>insertScopedGrade('اللغة العربية'), /row-level security|assign|not allowed|permission/i);
await insertScopedGrade('العلوم');
assert.deepEqual(await sql("update public.teachers set teaching_pairs=null where id=$1 returning id",[teacher]),[]);
const afterTargets=(await scalar('select public.school_learning_list() result')).targets;
assert.deepEqual(afterTargets.filter(c=>c.grade==='الأول متوسط'),[pairCourses[0]]);
await assert.rejects(()=>scalar("select public.school_learning_create('lesson','الأول متوسط','1','اللغة العربية','مادة أخرى','محتوى',null,null,'[]') result"), /access|permission|assign|teach|allowed/i);
await user(principal);
await sql("update public.teachers set subjects=array_append(subjects,'نشاط'), classes=array_remove(classes,'الثاني متوسط|4') where id=$1",[teacher]);
const editedStaff=(await staffDirectory()).find(t=>t.id===teacher);
assert.deepEqual(editedStaff.pairs['الأول متوسط|1'].sort(),['العلوم','نشاط'].sort());
assert.equal(editedStaff.pairs['الثاني متوسط|4'],undefined);
// A new source teacher has no access to the entire roster while awaiting assignments.
await db.exec('reset role');
const newUser = await scalar("insert into auth.users values(gen_random_uuid()) returning id result");
await user(null,'service_role');
const createSourceTeacher = handle=>scalar("select public.school_qadisiyah_link_staff($1,$2,$3,'معلم جديد','teacher',$4) result",[principal,school,newUser,handle]);
await assert.rejects(()=>createSourceTeacher('x3'),/source_handle_check/i);
const newTeacher = await createSourceTeacher('t2');
await user(newUser);
assert.deepEqual(await sql('select id from public.students'),[]);
await user(principal);
const newEntry=(await staffDirectory()).find(t=>t.id===newTeacher);
assert.equal(newEntry.handle,'t2');
assert.equal(await matchStaff([{teacher_id:newTeacher,handle:'t2',revision:newEntry.revision,courses:[pairCourses[0]]}]),1);
await user(newUser);
assert.deepEqual(await sql('select id from public.students'),[{id:firstAlias.studentId}]);
// Historical subject-level data must not create current grades, daily absences or notifications.
const snapshot={
  username:'class0',student_id:firstAlias.studentId,handle:'t1',teacher_id:teacher,...pairCourses[0],
  evaluations:{correct:{count:2,degree:1.5},sleep:{count:1,degree:-1}},
  annual:{exam:18.5,medals:['star_of_the_week']},
  attendance:{'2026-10-02':'absent_with_excuse','2026-10-08':'escape'},
};
const readHistory=(term=null,search='',offset=0)=>scalar('select public.school_qadisiyah_history(null,$1,$2,$3) result',[term,search,offset]);
const addHistory=(rows,term=1)=>scalar("select public.school_qadisiyah_import_history(1448,$1,'2026-10-11T12:00:00Z',$2) result",[term,JSON.stringify(rows)]);
await assert.rejects(()=>addHistory([snapshot]),/principal required/i);
await assert.rejects(()=>sql('select * from school_private.academic_history'),/permission/i);
await user(principal);
const liveCounts=()=>sql('select (select count(*) from public.attendance_records) as attendance,(select count(*) from public.grade_records) as grades');
const beforeHistory=await liveCounts();
await assert.rejects(()=>addHistory([snapshot,{...snapshot,student_id:otherStudent}]),/Student mapping/);
assert.equal((await readHistory()).total,0);
for (const invalid of [{attendance:{'2026-02-31':'late'}},{attendance:{'2026-02-02':'other'}},
  {annual:{exam:21,medals:[]}},{annual:{exam:12,medals:['abc','abc']}},{evaluations:{a:{degree:1,count:-1}}},
  {evaluations:{a:{degree:1,count:2,extra:'data'}}},{evaluations:{},annual:null,attendance:{}}]) {
  await assert.rejects(()=>addHistory([{...snapshot,...invalid}]),/Invalid history record/);
}
await assert.rejects(()=>addHistory([{...snapshot,subject:'اللغة العربية'}]),/Teacher mapping/);
await assert.rejects(()=>addHistory([{...snapshot,teacher_id:outsider}]),/Teacher mapping/);
assert.equal(await addHistory([snapshot]),1);
assert.equal(await addHistory([snapshot]),0);
await assert.rejects(()=>addHistory([snapshot],2),/snapshot conflicts/);
await assert.rejects(()=>addHistory([{...snapshot,annual:null}]),/snapshot conflicts/);
assert.deepEqual(await liveCounts(),beforeHistory);
assert.deepEqual((await readHistory()).periods,[{year:1448,term:1}]);
assert.equal((await readHistory(2)).total,0);
assert.equal((await readHistory(null,'علوم')).total,1);
assert.equal((await readHistory(null,'%',0)).total,0);
assert.equal((await readHistory(null,'',20)).rows.length,0);
await user(teacherUser);
const staffHistory=await readHistory();
assert.equal(staffHistory.total,1);
assert.deepEqual(staffHistory.rows[0].annual,snapshot.annual);
assert.deepEqual(staffHistory.rows[0].evaluations,snapshot.evaluations);
assert.deepEqual(staffHistory.rows[0].attendance,snapshot.attendance);
await user(newUser);
assert.deepEqual((await readHistory()).periods,[]);
await user(studentUser);
assert.equal((await readHistory()).total,0);
await assert.rejects(()=>addHistory([snapshot]),/principal required/i);
await db.exec('reset role');
const historyUser = await scalar("insert into auth.users values(gen_random_uuid()) returning id result");
await sql("insert into public.user_roles(user_id,school_id,role) values($1,$2,'student')",[historyUser,school]);
await sql('update public.students set user_id=$1 where id=$2',[historyUser,firstAlias.studentId]);
await user(historyUser);
assert.equal((await readHistory()).total,1);
await user(null,'anon');
await assert.rejects(()=>readHistory(),/permission/i);
// Live observations belong to one teacher, student, class and subject.
const roll = (day=base,subject='الرياضيات')=>scalar("select public.school_class_followup('متوسط','1',$1,$2) result",[subject,day]);
const mark=(rev,action,code=null,exam=null,day=base,id=student,subject='الرياضيات')=>scalar(
  "select public.school_record_followup('متوسط','1',$1,$2,$3,$4,$5,$6,$7) result",[subject,day,id,rev,action,code,exam]);
const myMarks=()=>scalar('select public.school_student_followup() result');
await user(principal);
await assert.rejects(()=>roll(),/assignment required/i);
await assert.rejects(()=>mark(0,'evaluate','correct'),/assignment required/i);
const beforeMarks=await liveCounts();
await user(teacherUser);
await assert.rejects(()=>myMarks(),/Student required/i);
await assert.rejects(()=>sql('select * from school_private.class_events'),/permission/);
await assert.rejects(()=>roll('2100-01-01'),/Invalid day/);
await assert.rejects(()=>roll(base,'العلوم'),/assignment required/i);
await assert.rejects(()=>mark(0,'evaluate','correct',null,base,otherStudent),/member required/i);
await assert.rejects(()=>mark(0,'evaluate','correct',null,base,student,'العلوم'),/assignment required/i);
for (const args of [['exam',null,21],['exam',null,-1],['exam',null,2.345],['evaluate','unknown'],['evaluate','correct',10],['award','fake'],['withdraw','reading']]) {
  await assert.rejects(()=>mark(0,...args),/Invalid observation/);
}
const startMarks=await roll();
assert.equal(Object.keys(startMarks.weights).length,22);
assert.equal(startMarks.students.find(s=>s.id===student).record.revision,0);
const m1=await mark(0,'evaluate','correct');
assert.deepEqual(m1.marks.correct,{count:1,daily:1,points:1});
await assert.rejects(()=>mark(0,'evaluate','correct'),/Record changed/);
const m2=await mark(m1.revision,'evaluate','correct');
assert.equal(m2.marks.correct.count,2);
const m3=await mark(m2.revision,'evaluate','homework_fail');
assert.equal(m3.marks.homework_fail.points,-0.5);
const m4=await mark(m3.revision,'award','reading');
await assert.rejects(()=>mark(m4.revision,'award','reading'),/Invalid observation/);
const m5=await mark(m4.revision,'withdraw','reading');
assert.deepEqual(m5.medals,[]);
const m6=await mark(m5.revision,'undo');
assert.deepEqual(m6.medals,['reading']);
const m7=await mark(m6.revision,'exam',null,17.5);
const m8=await mark(m7.revision,'exam',null,20);
assert.equal((await mark(m8.revision,'undo')).exam,17.5);
await user(substituteUser);
assert.equal((await roll()).students.find(s=>s.id===student).record.revision,0);
await assert.rejects(()=>mark(0,'undo'),/Nothing to undo/);
await user(studentUser);
await assert.rejects(()=>mark(0,'evaluate','special'),/assignment required/i);
const summaryMarks=await myMarks();
assert.equal(summaryMarks.subjects.length,1);
assert.equal(summaryMarks.subjects[0].record.exam,17.5);
assert.equal(summaryMarks.subjects[0].record.revision,undefined);
await user(historyUser);
assert.deepEqual((await myMarks()).subjects,[]);
await user(principal);
assert.deepEqual(await liveCounts(),beforeMarks);

// A backdated observation cannot leak into the next term or replace a later exam.
const previous=await scalar("select ($1::date-1)::text result",[base]);
const endDate=await scalar("select ($1::date+30)::text result",[base]);
await db.exec('reset role');
await sql("insert into public.school_settings(school_id,key,value) values($1,'terms_config',$2) on conflict(school_id,key) do update set value=excluded.value",
  [school,JSON.stringify({dates:{term_1:{startDate:previous,endDate:previous},term_2:{startDate:base,endDate}}})]);
await user(teacherUser);
const past=await roll(previous);
assert.equal(past.start,previous);
const previousRecord=past.students.find(s=>s.id===student).record;
assert.equal(previousRecord.exam,null);
const early=await mark(previousRecord.revision,'evaluate','special',null,previous);
await mark(early.revision,'exam',null,10,previous);
assert.equal((await roll(previous)).students.find(s=>s.id===student).record.exam,10);
const currentMarks=await roll();
assert.equal(currentMarks.start,base);
assert.equal(currentMarks.students.find(s=>s.id===student).record.marks.special,undefined);
await user(studentUser);
const ownTerm=await myMarks();
assert.equal(ownTerm.start,base);
assert.equal(ownTerm.subjects[0].record.exam,17.5);
assert.equal(ownTerm.subjects[0].record.marks.special,undefined);

// The second member sorts after the first, so a conflict tests actual rollback.
await db.exec('reset role');
const peer='eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee';
await sql("insert into public.students(id,school_id,national_id,full_name,grade,class) values($1,$2,gen_random_uuid()::text,'زميل تجريبي','متوسط','1')",[peer,school]);
await user(teacherUser);
await sql("insert into public.attendance_records(student_id,date,status) values($1,$2,'absent'),($1,$3,'absent')",[peer,base,previous]);
const bulk=(members,code,undo=null,day=base)=>scalar(
  "select public.school_batch_followup('متوسط','1','الرياضيات',$1,$2,$3,$4) result",
  [day,members===null ? null : JSON.stringify(members),code,undo]);
const find=(roster,id)=>roster.students.find(s=>s.id===id);
await user(teacherUser);
const fresh=await roll();
assert.equal(find(fresh,peer).absences,1);
assert.equal(fresh.lastBatch,null);
const cohort={[student]:find(fresh,student).record.revision,[peer]:0};
await assert.rejects(()=>sql("select * from school_private.followup_batch_events"),/permission/);
for (const args of [[{},'correct'],[[], 'correct'],[cohort,'bogus'],[{[student]:'0'},'correct']]) {
  await assert.rejects(()=>bulk(...args),/Invalid/);
}
await assert.rejects(()=>bulk({...cohort,[otherStudent]:0},'correct'),/member required/);
await assert.rejects(()=>bulk({...cohort,[peer]:99},'correct'),/Record changed/);
assert.deepEqual(await roll(),fresh);
const firstGroup=await bulk(cohort,'special');
assert.equal(firstGroup.lastBatch.code,'special');
assert.equal(Object.keys(firstGroup.lastBatch.members).length,2);
for (const id of [student,peer]) {
  assert.equal(find(firstGroup,id).record.marks.special.points,1.5);
  assert.equal(firstGroup.lastBatch.members[id],find(firstGroup,id).record.revision);
}
const receipt=firstGroup.lastBatch.id;
assert.deepEqual(await roll(),firstGroup);
await assert.rejects(()=>bulk(cohort,'special'),/Record changed/);
await assert.rejects(()=>bulk(null,null,receipt,previous),/Record changed/);
await user(studentUser);
await assert.rejects(()=>bulk(cohort,'special'),/assignment required/);
assert.equal((await myMarks()).subjects[0].record.marks.special.count,1);
await user(substituteUser);
await assert.rejects(()=>bulk(null,null,receipt),/Record changed/);
await user(teacherUser);
const reverted=await bulk(null,null,receipt);
for (const id of [student,peer]) assert.equal(find(reverted,id).record.marks.special,undefined);
await assert.rejects(()=>bulk(null,null,receipt),/Record changed/);
const secondGroup=await bulk(Object.fromEntries([student,peer].map(id=>[id,find(reverted,id).record.revision])),'miss');
await mark(find(secondGroup,peer).record.revision,'evaluate','correct',null,base,peer);
const updated=await roll();
await assert.rejects(()=>bulk(null,null,secondGroup.lastBatch.id),/Record changed/);
assert.deepEqual(await roll(),updated);
assert.equal(find(updated,student).record.marks.miss.points,-1);
assert.equal(find(updated,peer).record.marks.correct.points,1);
await db.exec('reset role');
await sql("update public.students set class='2' where id=$1",[peer]);
await user(teacherUser);
const transferred=await roll();
assert.equal(transferred.lastBatch,null);
assert.equal(find(transferred,peer),undefined);
await assert.rejects(()=>bulk(null,null,secondGroup.lastBatch.id),/Record changed/);
await user(null,'anon');
await assert.rejects(()=>bulk(cohort,'special'),/permission/i);
// Changing a teacher's weights revalues their own live counts, not archived data.
const scale=(version,code,label,weight,confirm=null)=>scalar(
  "select public.school_set_followup_weight('متوسط','1','الرياضيات',$1,$2,$3,$4,$5,$6) result",
  [base,version,code,label,weight,confirm===null?null:JSON.stringify(confirm)]);
await assert.rejects(()=>scale(0,'correct',null,2),/permission/i);
await user(studentUser);
await assert.rejects(()=>scale(0,'correct',null,2),/assignment required/i);
await user(principal);
const beforeScale=await liveCounts();
await assert.rejects(()=>scale(0,'correct',null,2),/assignment required/i);
await user(teacherUser);
await assert.rejects(()=>sql('select * from school_private.observation_scales'),/permission/i);
for(const [code,label,weight] of [[null,' ',2],[null,'صحيح',2],['fake',null,2],['correct',null,2.25],['correct',null,-101],['correct',null,1],['correct','بديل',2]]) {
  await assert.rejects(()=>scale(0,code,label,weight),/Invalid|Duplicate|Unchanged/);
}
const prior=await scale(0,'correct',null,2);
assert.equal(prior.students,2);
assert.equal(prior.events,3);
assert.equal(prior.before,1);
assert.deepEqual(await roll(),transferred);
const event=await mark(find(transferred,student).record.revision,'evaluate','correct');
await assert.rejects(()=>scale(0,'correct',null,2,prior),/Impact changed/);
const ready=await scale(0,'correct',null,2);
await assert.rejects(()=>scale(0,'correct',null,3,ready),/Impact changed/);
const reweighted=await scale(0,'correct',null,2,ready);
assert.equal(reweighted.version,1);
assert.equal(reweighted.defaults.correct,1);
assert.equal(find(reweighted,student).record.marks.correct.points,6);
assert.equal(find(reweighted,student).record.exam,17.5);
await assert.rejects(()=>scale(0,'correct',null,2,ready),/Scale changed/);
await assert.rejects(()=>mark(event.revision,'evaluate','correct'),/Scale changed/);
await assert.rejects(()=>bulk({[student]:event.revision},'correct'),/Scale changed/);
const custom=await scale(1,null,' قائد  المجموعة ',2.5);
assert.equal(custom.events,0);
const configured=await scale(1,null,'قائد المجموعة',2.5,custom);
const [customKey]=Object.keys(configured.labels);
assert.ok(customKey.startsWith('custom_'));
assert.equal(configured.weights[customKey],2.5);
await assert.rejects(()=>scale(2,null,'قائد المجموعة',1),/Duplicate/);
const customGroup=await scalar("select public.school_batch_followup('متوسط','1','الرياضيات',$1,$2,$3,null,2) result",
  [base,JSON.stringify({[student]:event.revision}),customKey]);
assert.equal(find(customGroup,student).record.marks[customKey].label,'قائد المجموعة');
await user(studentUser);
const mine=(await myMarks()).subjects[0].record;
assert.equal(mine.marks.correct.points,6);
assert.equal(mine.marks[customKey].points,2.5);
assert.equal(mine.marks[customKey].label,'قائد المجموعة');
await user(substituteUser);
assert.equal((await roll()).weights.correct,1);
assert.deepEqual((await roll()).labels,{});
await assert.rejects(()=>mark(0,'evaluate',customKey),/Invalid observation/);
await user(teacherUser);
const toZero=await scale(2,customKey,null,0);
assert.equal(find(await scale(2,customKey,null,0,toZero),student).record.marks[customKey].points,0);
const negatives=await scale(3,customKey,null,-1.5);
assert.equal(find(await scale(3,customKey,null,-1.5,negatives),student).record.marks[customKey].points,-1.5);
const restore=await scale(4,'correct',null,1);
assert.equal(find(await scale(4,'correct',null,1,restore),student).record.marks.correct.points,3);
await user(principal);
assert.deepEqual(await liveCounts(),beforeScale);
assert.deepEqual((await readHistory()).rows[0].evaluations,snapshot.evaluations);

await db.exec('reset role');
const pendingStaff = await scalar("select gen_random_uuid() result");
const pendingUser = await scalar("insert into auth.users values(gen_random_uuid()) returning id result");
await sql(`insert into public.teachers(id,school_id,national_id,full_name,position,is_approved,classes,subjects,teaching_pairs)
  values ($1::uuid,$2,'qadisiyah-pending-'||$1::uuid::text,'موظف مستورد','teacher',false,array['متوسط|1'],array['الرياضيات'],'{"متوسط|1":["الرياضيات"]}'::jsonb)`,
  [pendingStaff,school]);
await sql("insert into public.school_staff_source_accounts(school_id,source_handle,teacher_id) values($1,'t99',$2)",[school,pendingStaff]);
const activatePending = (name) => scalar("select public.school_qadisiyah_link_staff($1,$2,$3,$4,'teacher','t99') result",[principal,school,pendingUser,name]);
await user(principal);
await assert.rejects(()=>activatePending('موظف مستورد'),/permission/);
await user(null,'service_role');
await assert.rejects(()=>activatePending('اسم مختلف'),/name does not match/);
assert.equal(await activatePending('موظف مستورد'),pendingStaff);
await db.exec('reset role');
const [activatedStaff] = await sql("select is_approved,teaching_pairs,national_id from public.teachers where id=$1",[pendingStaff]);
assert.deepEqual(activatedStaff,{is_approved:true,teaching_pairs:{'متوسط|1':['الرياضيات']},national_id:'qadisiyah-staff-'+pendingUser});

// A legacy account becomes a school member only through the server binding.
const legacySchool = await scalar("insert into public.schools(name,code) values('مدرسة اختبار الربط','QADISIYAH') returning id result");
await sql("insert into public.school_live_settings(school_id,brand) values($1,'qadisiyah')",[legacySchool]);
const legacyManager = await scalar("insert into auth.users values(gen_random_uuid()) returning id result");
const legacyTeacher = await scalar("insert into auth.users values(gen_random_uuid()) returning id result");
const pendingLegacy = await scalar("select gen_random_uuid() result");
await sql(`insert into public.teachers(id,school_id,national_id,full_name,position,is_approved,classes,subjects,teaching_pairs)
  values ($1::uuid,$2,'qadisiyah-pending-'||$1::uuid::text,'معلم قديم','teacher',false,array['متوسط|1'],array['الرياضيات'],'{"متوسط|1":["الرياضيات"]}')`,
  [pendingLegacy,legacySchool]);
await sql("insert into public.school_staff_source_accounts(school_id,source_handle,teacher_id) values($1,'t31',$2)",[legacySchool,pendingLegacy]);
const bindLegacy = (handle,id,isManager) => sql('select public.school_bind_legacy_qadisiyah_staff($1,$2,$3)',[handle,id,isManager]);
await user(principal);
await assert.rejects(()=>bindLegacy('a1',legacyManager,true),/permission/);
await user(null,'service_role');
await assert.rejects(()=>bindLegacy('t31',legacyTeacher,true),/Unknown school account/);
await assert.rejects(()=>bindLegacy('x1',legacyTeacher,false),/Unknown school account/);
await bindLegacy('a1',legacyManager,true);
await assert.rejects(()=>bindLegacy('a1',legacyTeacher,true),/Principal already linked/);
await bindLegacy('t31',legacyTeacher,false);
await user(legacyManager);
assert.equal((await scalar('select public.school_live_profile() result')).role,'principal');
await user(legacyTeacher);
const migratedStaff = await scalar('select public.school_live_profile() result');
assert.equal(migratedStaff.role,'teacher');
assert.equal(migratedStaff.teacherId,pendingLegacy);
if (coexist) {
  await db.exec('reset role');
  const original = await db.query('select username, cls from public.students');
  assert.deepEqual(original.rows, [{username: 'legacy-fixture', cls: 'G-1-1'}]);
  console.log('The original Qadisiyah roster remained intact through the integration tests.');
}
await db.close();

console.log('Verified custom teacher weights, live observations, academic history, staff matching, subject scopes, staff alerts, absence follow-up, private absence review, timetable, coverage, attendance, parent access, classroom checks, weekly planning, learning, care, portfolios, enrollment, communications, duties, and digital training.');
