import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import axe from 'axe-core';
import { preview } from 'vite';
import { createSchoolLiveFixture } from './fixtures/school-live-db.mjs';

const project = 'gktdejowfezqmgeuvugr';
const schoolEndpoints = {
  school_set_followup_weight: ['p_grade','p_section','p_subject','p_day','p_version','p_code','p_label','p_weight','p_confirm'],
  school_batch_followup: ['p_grade','p_section','p_subject','p_day','p_members','p_code','p_undo','p_version'],
  school_class_followup: ['p_grade','p_section','p_subject','p_day'],
  school_record_followup: ['p_grade','p_section','p_subject','p_day','p_student','p_revision','p_action','p_code','p_exam','p_version'],
  school_student_followup: [],
  school_live_profile: [],
  school_attention_center: ['p_first','p_last','p_step'],
  school_inbox_thread: ['p_student','p_body'],
  school_care_list: ['p_grade','p_section'],
  school_care_create: ['p_student','p_category','p_details'],
  school_care_update: ['p_case','p_status'],
  save_attendance_batch: ['p_date','p_records'],
  school_absence_workflow: ['p_action','p_school','p_id','p_day','p_text','p_attachment'],
  school_qadisiyah_accounts: [],
  school_qadisiyah_import_students: ['p_rows'],
  school_qadisiyah_staff_directory: [],
  school_qadisiyah_history: ['p_year','p_term','p_search','p_offset'],
  school_qadisiyah_import_history: ['p_year','p_term','p_exported','p_rows'],
  school_qadisiyah_import_staff: ['p_rows'],
  school_live_timings: ['p_day'],
  school_live_week: ['p_day'],
  school_live_staff_absence: ['p_teacher', 'p_day', 'p_absent'],
  school_live_availability: ['p_period_id', 'p_day'],
  school_live_cover: ['p_period_id', 'p_day', 'p_teacher'],
  school_live_cover_plan: ['p_day', 'p_expected'],
  school_staff_duties: [],
  school_staff_save_duty: ['p_role', 'p_task', 'p_status', 'p_note'],
  school_staff_duty_assignments: [],
  school_staff_set_duty_assignment: ['p_teacher_id', 'p_role', 'p_enabled'],
  school_staff_digital_training: [],
  school_staff_digital_enroll: ['p_teachers', 'p_enabled'],
  school_staff_digital_save: ['p_teacher', 'p_revision', 'p_attendance', 'p_evidence', 'p_pre', 'p_post', 'p_accelerator', 'p_documented', 'p_note'],
  school_staff_portfolio: [],
  school_portfolio_save: ['p_id','p_cycle','p_revision','p_criteria','p_title','p_summary','p_shared'],
  school_portfolio_review: ['p_teacher','p_cycle','p_revision','p_marks'],
  school_portfolio_archive: ['p_cycle','p_label','p_expected'],
  school_staff_rate: ['p_teacher','p_rating'],
  school_classroom_checks_list: [],
  school_classroom_check_start: ['p_kind', 'p_grade', 'p_section', 'p_subject', 'p_prompt', 'p_correct'],
  school_classroom_check_view: ['p_check_id'],
  school_classroom_check_save: ['p_check_id', 'p_marks'],
  school_classroom_check_close: ['p_check_id'],
  school_live_roll: ['p_period_id', 'p_day'],
  school_live_save_roll: ['p_period_id', 'p_day', 'p_records'],
  school_learning_list: [],
  school_learning_week: ['p_day'],
  school_learning_create: ['p_kind', 'p_grade', 'p_section', 'p_subject', 'p_title', 'p_instructions', 'p_due', 'p_prerequisite', 'p_questions', 'p_draft'],
  school_learning_submit: ['p_work_id', 'p_response', 'p_answers'],
  school_parent_summary: ['p_code'],
  school_parent_classwork: ['p_code'],
  school_parent_mail: ['p_code', 'p_body'],
  school_parent_students: ['p_grade', 'p_section'],
  school_parent_issue: ['p_student_id'],
  school_parent_revoke: ['p_student_id'],
  school_circulars_list: [],
  school_circular_save: ['p_id', 'p_revision', 'p_audience', 'p_title', 'p_body', 'p_grade', 'p_section', 'p_expires_on', 'p_acknowledgment'],
  school_circular_ack: ['p_id', 'p_revision'],
  school_circular_staff_status: ['p_id'],
  school_circular_withdraw: ['p_id', 'p_revision'],
  school_inbox_threads: [],
};
const postgresArrayArguments = {
  school_portfolio_save: ['p_criteria'],
  school_staff_digital_enroll: ['p_teachers'],
  school_staff_digital_save: ['p_attendance', 'p_evidence'],
};

const fixture = await createSchoolLiveFixture();
const { db, ids, scalar, user } = fixture;
let server;
let browser;
let calendarSettings;

function authFixture(id) {
  const expiresAt = Math.floor(Date.now() / 1000) + 3_600;
  const payload = Buffer.from(JSON.stringify({ sub: id, aud: 'authenticated', exp: expiresAt })).toString('base64url');
  return {
    access_token: 'eyJhbGciOiJIUzI1NiJ9.' + payload + '.c2ln',
    refresh_token: 'local-browser-fixture',
    expires_at: expiresAt,
    expires_in: 3_600,
    token_type: 'bearer',
    user: {
      id,
      aud: 'authenticated',
      role: 'authenticated',
      app_metadata: {},
      user_metadata: {},
      created_at: new Date().toISOString(),
    },
  };
}

async function callSchoolEndpoint(name, args, identity) {
  const validArgs = schoolEndpoints[name];
  assert.ok(validArgs && Object.keys(args).every((key) => validArgs.includes(key)), 'Unexpected arguments for ' + name);
  const names = validArgs.filter((key) => Object.hasOwn(args, key));
  const parameters = names.map((key, index) => key + ' => $' + (index + 1)).join(', ');
  const values = names.map((key) => {
    const value = args[key];
    if (postgresArrayArguments[name]?.includes(key)) return value;
    return value !== null && typeof value === 'object' ? JSON.stringify(value) : value;
  });

  return db.transaction(async (tx) => {
    await tx.exec(identity ? 'set local role authenticated' : 'set local role anon');
    await tx.query("select set_config('test.uid', $1, true)", [identity ?? '']);
    const result = await tx.query('select public.' + name + '(' + parameters + ') as result', values);
    return result.rows[0]?.result ?? null;
  });
}

async function createPage(origin, identity, viewport) {
  const context = await browser.newContext({ viewport, locale: 'ar-SA', timezoneId: 'Asia/Riyadh', serviceWorkers: 'block' });
  const session = identity ? authFixture(identity) : null;
  if (session) {
    await context.addInitScript(({ key, value }) => localStorage.setItem(key, value), {
      key: 'sb-' + project + '-auth-token',
      value: JSON.stringify(session),
    });
  }

  const cors = {
    'access-control-allow-origin': origin,
    'access-control-allow-headers': '*',
    'access-control-allow-methods': 'GET, POST, OPTIONS',
  };
  await context.route('**/*', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin === origin || url.protocol === 'data:') return route.continue();
    if (url.origin !== 'https://' + project + '.supabase.co') return route.abort();
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });

    if (url.pathname === '/auth/v1/user' && session) {
      return route.fulfill({ status: 200, json: session.user, headers: cors });
    }
    const rpc = url.pathname.replace(/^\/rest\/v1\/rpc\//, '');
    if (request.method() === 'POST' && identity && rpc === 'get_school_terms_settings') {
      assert.equal(request.postDataJSON().p_school_id, ids.school);
      return route.fulfill({ status: 200, json: calendarSettings, headers: cors });
    }
    if (request.method() === 'POST' && identity && rpc === 'get_system_holidays') {
      return route.fulfill({ status: 200, json: [{ id: 'old-system-entry', name: 'إجازة سابقة', startDate: '2025-06-01', endDate: '2025-06-02', type: 'national' }], headers: cors });
    }
    if (request.method() !== 'POST' || !Object.hasOwn(schoolEndpoints, rpc)) {
      return route.fulfill({ status: 501, json: { message: 'Unexpected fixture endpoint ' + url.pathname }, headers: cors });
    }
    if (identity) assert.equal(request.headers().authorization, 'Bearer ' + session.access_token);
    try {
      const data = await callSchoolEndpoint(rpc, request.postDataJSON() ?? {}, identity);
      return route.fulfill({ status: 200, json: data, headers: cors });
    } catch (error) {
      return route.fulfill({ status: error.code === '42501' ? 403 : 400, json: { code: error.code, message: error.message }, headers: cors });
    }
  });

  const page = await context.newPage();
  page.setDefaultTimeout(15_000);
  return page;
}

// Only the legacy dashboard REST reads use this synthetic roster. Period attendance
// below still exercises the real PostgreSQL procedures through the school fixture.
async function teacherClassPage(origin,classes,students) {
  const reads = {
    profiles: [{ national_id: 'fixture' }],
    teachers: [{ id: ids.teacher, school_id: ids.school, full_name: 'معلم تجريبي',
      is_approved: true, classes, subjects: ['الرياضيات'], position: 'teacher' }],
    students,
    schools: [{ school_level: 'middle' }],
  };
  const page = await createPage(origin, ids.teacherUser, { width: 390, height: 844 });
  await page.route('**/rest/v1/**', route => {
    const request = route.request();
    if (request.method() !== 'GET') return route.fallback();
    const rawTable = new URL(request.url()).pathname.split('/').pop();
    const table = rawTable === 'khofi_students' ? 'students' : rawTable;
    return route.fulfill({ headers: { 'access-control-allow-origin': origin }, json: reads[table] ?? [] });
  });
  await page.goto(origin + '/teacher-dashboard-new');
  return page;
}

async function checkLiveObservations(origin) {
  await db.exec('reset role');
  await db.query(`with added as (
    insert into public.students(school_id,national_id,full_name,grade,class)
    select $1,gen_random_uuid()::text,n,'متوسط','1' from unnest(array['فارس تجريبي','يوسف تجريبي','محمد تجريبي']) n
    returning id,full_name)
    insert into public.attendance_records(student_id,date,status)
    select id,(now() at time zone 'Asia/Riyadh')::date,'absent' from added where full_name='فارس تجريبي'`,[ids.school]);
  const students=(await db.query("select * from public.students where school_id=$1 and grade='متوسط' and class='1'",[ids.school])).rows;
  const page=await teacherClassPage(origin,['متوسط|1'],students);
  const radio=name=>page.getByRole('radio',{name,exact:true});
  const card=page.locator('.q-follow-list > li').filter({hasText:'طالب تجريبي'});
  const quick=name=>card.getByRole('button',{name:name+' · طالب تجريبي',exact:true});
  const capture=async name=>{
    await page.locator('.q-follow-nav').evaluate(el=>window.scrollTo(0,el.getBoundingClientRect().top+window.scrollY-145));
    await page.waitForTimeout(550);
    await auditScreen(page,name);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    if (process.env.SCHOOL_SCREENSHOTS) await page.screenshot({path:process.env.SCHOOL_SCREENSHOTS+'/'+name+'.png'});
  };
  await page.locator('.q-class').first().click();
  await radio('المتابعة').click();
  await quick('صحيح').click();
  await quick('صحيح').locator('b').filter({hasText:'١'}).waitFor();
  await quick('صحيح').click();
  await quick('صحيح').locator('b').filter({hasText:'٢'}).waitFor();
  await quick('مميز').click();
  await quick('مميز').locator('b').waitFor();
  await quick('تراجع عن آخر رصد').click();
  await quick('مميز').locator('b').waitFor({state:'detached'});
  await quick('المزيد من التقييمات').click();
  const medal=card.getByRole('button',{name:'بطل القراءة'});
  await medal.click();
  await card.getByRole('button',{name:'بطل القراءة',pressed:true}).waitFor();
  await quick('المزيد من التقييمات').click();
  await capture('live-followup');
  const theme=page.getByRole('button',{name:'تبديل مظهر الموقع'});
  await theme.click();
  await quick('المزيد من التقييمات').click();
  await capture('live-options-dark');
  assert.equal(await page.getByLabel('تاريخ الرصد').evaluate(el=>getComputedStyle(el).colorScheme),'dark');
  await theme.click();
  await quick('المزيد من التقييمات').click();
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.setViewportSize({width:320,height:800});
  await page.getByLabel('بحث في متابعة الفصل').fill('فارس');
  assert.equal(await page.getByLabel(/اختيار طالب عشوائي/).isDisabled(),true);
  await page.getByLabel('بحث في متابعة الفصل').fill('طالب');
  await page.getByLabel(/اختيار طالب عشوائي/).click();
  await page.getByText('وقع الاختيار على طالب تجريبي').waitFor();
  await radio('أعمال السنة').click();
  const exam=card.getByLabel('درجة اختبار طالب تجريبي');
  await exam.fill('٢١');
  const save=card.getByRole('button',{name:'حفظ الدرجة'});
  assert.ok(await save.isDisabled());
  await exam.fill('١٧٫٥');
  await save.click();
  await card.getByText('١٩٫٥ من ٦٠').waitFor();
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await page.setViewportSize({width:390,height:850});
  await page.getByRole('button',{name:'إلغاء التحديد'}).click();
  await capture('live-year');
  await radio('الحضور').click();
  await radio('المتابعة').click();
  await quick('صحيح').locator('b').filter({hasText:'٢'}).waitFor();
  await checkGroupAndReports(page,radio,quick);
  await checkTeacherWeights(page,radio,card,quick);
  await checkYearRegister(page);
  await page.context().close();

  const mobile=await studentGradesPage(origin);
  await mobile.goto(origin+'/student-dashboard-new?tab=grades');
  await mobile.getByText('متابعتي وأعمال السنة').click();
  await mobile.getByText('١٩٫٥ من ٦٠').waitFor();
  await mobile.getByText('بطل القراءة').waitFor();
  await mobile.getByText('٢٤٫٥',{exact:true}).waitFor();
  await mobile.getByText('8 / 10',{exact:true}).waitFor();
  await mobile.waitForTimeout(500);
  await auditScreen(mobile,'student-live-year');
  if (process.env.SCHOOL_SCREENSHOTS) await mobile.screenshot({path:process.env.SCHOOL_SCREENSHOTS+'/student-live-year.png'});
  await mobile.getByRole('button',{name:'تبديل مظهر الموقع'}).click();
  await mobile.waitForTimeout(450);
  await auditScreen(mobile,'student-live-year-dark');
  assert.ok(await mobile.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await mobile.context().close();
  const web=await studentGradesPage(origin,false);
  await web.goto(origin+'/student-dashboard-new?tab=grades');
  await web.getByText('متابعتي وأعمال السنة').click();
  await web.getByText('١٩٫٥ من ٦٠').waitFor();
  await web.getByText('بطل القراءة').waitFor();
  await web.getByText('٢٤٫٥',{exact:true}).waitFor();
  await web.getByText('تفصيل نقاط التقييم').click();
  await web.getByText(/قائد المجموعة.*١/).waitFor();
  assert.ok(await web.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await web.context().close();
}

async function checkYearRegister(page) {
  const search=page.getByLabel('بحث في متابعة الفصل');
  const dialog=page.getByRole('dialog');
  const capture=async name=>{
    await page.waitForTimeout(450);
    await auditScreen(page,name);
    assert.ok(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    if (process.env.SCHOOL_SCREENSHOTS) await page.screenshot({path:process.env.SCHOOL_SCREENSHOTS+'/'+name+'.png'});
  };
  await page.setViewportSize({width:320,height:800});
  await search.fill('يوسف');
  await page.getByRole('button',{name:'كشف أعمال السنة (١)',exact:true}).click();
  await dialog.getByText('نتائج البحث فقط · ١').waitFor();
  await dialog.locator('summary').click();
  await dialog.getByText('١٨ من ٢٠',{exact:true}).waitFor();
  await capture('year-register-mobile');
  await page.evaluate(()=>{window.print=()=>{document.body.dataset.registerPrinted='true';};});
  await dialog.getByRole('button',{name:'طباعة أو حفظ PDF'}).click();
  assert.equal(await page.evaluate(()=>document.body.dataset.registerPrinted),'true');
  await page.emulateMedia({media:'print'});
  const printed=await page.locator('body').innerText();
  assert.match(printed,/يوسف تجريبي/);
  assert.doesNotMatch(printed,/طالب تجريبي|فارس تجريبي|محمد تجريبي|طباعة أو حفظ/);
  assert.equal(await page.locator('.q-register-print tbody tr').count(),1);
  if (process.env.SCHOOL_SCREENSHOTS) await page.pdf({
    path:process.env.SCHOOL_SCREENSHOTS+'/year-register.pdf',preferCSSPageSize:true,printBackground:true,
  });
  await page.emulateMedia({media:'screen'});
  await page.keyboard.press('Escape');
  await dialog.waitFor({state:'detached'});
  await search.fill('غير موجود');
  assert.ok(await page.getByRole('button',{name:'كشف أعمال السنة (٠)',exact:true}).isDisabled());
  await search.clear();
  await page.setViewportSize({width:1366,height:900});
  await page.getByRole('button',{name:'كشف أعمال السنة (٤)',exact:true}).click();
  await dialog.getByRole('table').waitFor();
  assert.equal(await dialog.getByRole('row').count(),5);
  assert.equal(await dialog.getByRole('rowheader',{name:'فارس تجريبي'}).count(),1);
  await capture('year-register-desktop');
  await page.keyboard.press('Escape');
  await dialog.waitFor({state:'detached'});
}

async function checkTeacherWeights(page,radio,card,quick) {
  const dialog=page.getByRole('dialog');
  const button=name=>dialog.getByRole('button',{name});
  const open=page.getByRole('button',{name:'أوزان التقييم'});
  const value=dialog.getByLabel('قيمة التقييم بالنقاط');
  const capture=async name=>{
    await page.waitForTimeout(450);
    await auditScreen(page,name);
    assert.ok(await dialog.evaluate(e=>e.scrollWidth<=e.clientWidth+1));
    if(process.env.SCHOOL_SCREENSHOTS) await page.screenshot({path:process.env.SCHOOL_SCREENSHOTS+'/'+name+'.png'});
  };
  const accept=async()=>{
    await button('تأكيد الحفظ').click();
    await button('العودة إلى الفصل').click();
    await dialog.waitFor({state:'detached'});
  };
  await open.click();
  await capture('weights-dark');
  await dialog.getByLabel('بحث في التقييمات').fill('صحيح');
  await button('تعديل وزن صحيح').click();
  await value.fill('٠٫٢٥');
  assert.ok(await button('مراجعة الأثر').isDisabled());
  await value.fill('٢٫٥');
  await button('مراجعة الأثر').click();
  await dialog.getByText(/عدد الطلاب المتأثرين ٢ · مرات الرصد ٣/).waitFor();
  await capture('weight-review');
  await accept();
  await card.getByText('٢٢٫٥ من ٦٠').waitFor();
  await page.getByRole('button',{name:'تبديل مظهر الموقع'}).click();
  await page.setViewportSize({width:320,height:800});
  await open.click();
  await button('تعديل وزن صحيح').click();
  await button(/استعادة الوزن الافتراضي/).click();
  assert.equal(await value.inputValue(),'1');
  await button('مراجعة الأثر').click();
  await accept();
  await card.getByText('١٩٫٥ من ٦٠').waitFor();
  await open.click();
  await button('إضافة تقييم مخصص').click();
  await dialog.getByLabel('اسم التقييم').fill('مميز');
  assert.ok(await button('مراجعة الأثر').isDisabled());
  await dialog.getByLabel('اسم التقييم').fill('قائد المجموعة');
  await value.fill('١٫٥');
  await button('مراجعة الأثر').click();
  await dialog.getByText(/لا يوجد رصد سابق/).waitFor();
  await capture('weight-custom');
  await accept();
  await radio('الحضور').click();
  await radio('المتابعة').click();
  await quick('المزيد من التقييمات').click();
  await card.getByRole('button',{name:/قائد المجموعة/}).click();
  await card.getByText(/آخر رصد لليوم · قائد المجموعة/).waitFor();
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await quick('المزيد من التقييمات').click();
  await page.getByRole('button',{name:'تقييم جماعي',exact:true}).click();
  const custom=dialog.getByRole('option',{name:/قائد المجموعة/});
  assert.match(await custom.getAttribute('value'),/^custom_/);
  await page.keyboard.press('Escape');
  await dialog.waitFor({state:'detached'});
  await radio('أعمال السنة').click();
  await card.getByText('١٩٫٥ من ٦٠').waitFor();
  await card.getByText('٢٤٫٥',{exact:true}).first().waitFor();
}

async function checkGroupAndReports(page,radio,quick) {
  const dialog=page.getByRole('dialog');
  const button=name=>dialog.getByRole('button',{name});
  const capture=async name=>{
    await page.waitForTimeout(450);
    assert.ok(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1),'Overflow in '+name);
    await auditScreen(page,name);
    if (process.env.SCHOOL_SCREENSHOTS) await page.screenshot({path:process.env.SCHOOL_SCREENSHOTS+'/'+name+'.png'});
  };
  await page.getByLabel('بحث في متابعة الفصل').clear();
  await page.setViewportSize({width:320,height:800});
  const group=page.getByRole('button',{name:'تقييم جماعي',exact:true});
  await group.click();
  assert.ok(await button(/مراجعة الأسماء/).isDisabled());
  await dialog.getByRole('combobox').selectOption('special');
  assert.ok(await button(/مراجعة الأسماء/).isDisabled());
  await dialog.getByLabel('بحث في التقييم الجماعي').fill('طالب');
  await button('تحديد الظاهرين').click();
  await dialog.getByLabel('بحث في التقييم الجماعي').clear();
  await button(/يوسف تجريبي/).click();
  await capture('batch-select');
  await button(/مراجعة الأسماء/).click();
  await dialog.getByText('عدد الطلاب ٢').waitFor();
  assert.doesNotMatch(await dialog.innerText(),/فارس|محمد/);
  await button('تأكيد الرصد').click();
  await dialog.getByText('حُفظ التقييم الجماعي').waitFor();
  await button('العودة إلى الفصل').click();
  await quick('مميز').locator('b').waitFor();
  await radio('الحضور').click();
  await radio('المتابعة').click();
  await group.click();
  await button(/تراجع عن آخر تقييم جماعي/).click();
  await button('تأكيد التراجع').click();
  await dialog.getByText('تم التراجع عن التقييم الجماعي').waitFor();
  await button('العودة إلى الفصل').click();
  await quick('مميز').locator('b').waitFor({state:'detached'});
  await page.setViewportSize({width:390,height:850});
  for (const name of ['مميز','حل الواجب']) {
    await page.getByRole('button',{name:name+' · يوسف تجريبي'}).click();
    await page.getByRole('button',{name:name+' · يوسف تجريبي'}).locator('b').waitFor();
  }
  const peer=page.locator('.q-follow-list > li').filter({hasText:'يوسف تجريبي'});
  await peer.getByRole('button',{name:/المزيد من التقييمات/}).click();
  for (const name of ['بحث وتطبيق','صحيح']) {
    await peer.locator('.q-options').getByRole('button',{name:new RegExp(name)}).click();
    await peer.getByText(new RegExp('آخر رصد لليوم · '+name)).waitFor();
  }
  await radio('أعمال السنة').click();
  await peer.getByLabel('درجة اختبار يوسف تجريبي').fill('18');
  await peer.getByRole('button',{name:'حفظ الدرجة'}).click();
  await peer.getByText('٢٦ من ٦٠').waitFor();
  await page.getByRole('button',{name:'تحليل الفصل'}).click();
  await dialog.getByText('٤٣٪').waitFor();
  await capture('class-analysis');
  await button(/^الدعم$/).click();
  await dialog.getByText('يوسف تجريبي').waitFor();
  assert.doesNotMatch(await dialog.innerText(),/طالب تجريبي|فارس|محمد/);
  await button('إشعار متابعة فردي').click();
  await dialog.getByText(/نأمل من ولي الأمر/).waitFor();
  await button('العودة للتقرير').click();
  await button('خطة دعم فردية').click();
  await dialog.getByText(/مراجعة بند الواجبات/).waitFor();
  await button('العودة للتقرير').click();
  await button('خطة إثرائية').click();
  await dialog.getByText(/إعداد مشروع تطبيقي/).waitFor();
  await button('العودة للتقرير').click();
  await button('لوحة الشرف').click();
  await button('شهادة تقدير · طالب تجريبي').click();
  await dialog.getByText(/على تفاعله/).waitFor();
  await capture('class-certificate');
  await page.evaluate(()=>{window.print=()=>{document.body.dataset.printRequested="yes";};});
  await button('طباعة أو حفظ PDF').click();
  assert.equal(await page.evaluate(()=>document.body.dataset.printRequested),'yes');
  await page.emulateMedia({media:'print'});
  const printed=await page.locator('body').innerText();
  assert.match(printed,/شهادة شكر وتقدير/);
  assert.equal(printed.match(/طالب تجريبي/g)?.length,1);
  assert.doesNotMatch(printed,/يوسف|محمد|فارس|إضافة شاهد|طباعة أو حفظ/);
  if(process.env.SCHOOL_SCREENSHOTS) await page.pdf({path:process.env.SCHOOL_SCREENSHOTS+'/certificate.pdf',preferCSSPageSize:true,printBackground:true});
  await page.emulateMedia({media:'screen'});
  await page.evaluate(()=>dispatchEvent(new Event('afterprint')));
  await button(/إضافة شاهد نصي خاص/).click();
  await dialog.getByText('حُفظ شاهد خاص في ملف الإنجاز.').waitFor();
  const portfolio=await callSchoolEndpoint('school_staff_portfolio',{},ids.teacherUser);
  assert.ok(portfolio.entries.some(e=>e.summary.includes('طالب تجريبي') && !e.shared && e.criteria.includes(5)));
  const manager=await callSchoolEndpoint('school_staff_portfolio',{},ids.principal);
  assert.ok(!manager.entries.some(e=>e.summary.includes('طالب تجريبي')));
  await page.keyboard.press('Escape');
  await dialog.waitFor({state:'detached'});
  await page.getByRole('button',{name:'تبديل مظهر الموقع'}).click();
  await page.getByRole('button',{name:'تحليل الفصل'}).click();
  await button('لوحة الشرف').click();
  await capture('honors-dark');
  await page.keyboard.press('Escape');
}

async function checkClassDirectory(origin) {
  const classes = ['الأول متوسط', 'الثاني متوسط', 'الثالث متوسط'].flatMap(grade => [1, 2].map(n => grade + '|' + n));
  const students = classes.flatMap((code, index) => Array.from({ length: 3 }, (_, n) => ({
    id: index + '-' + n,
    grade: code.split('|')[0],
    class: code.split('|')[1],
    user_id: n === 0 ? ids.studentUser : null,
    full_name: 'طالب تجريبي ' + (n + 1),
  })));
  const page = await teacherClassPage(origin, classes, students);
  await page.getByRole('button', { name: /الثاني متوسط.*33%/ }).first().waitFor();
  assert.equal(await page.locator('.q-class').count(), 6);
  assert.match(await page.locator('.q-class').nth(2).innerText(), /الثاني متوسط/);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 320, height: 800 });
  await page.getByLabel('بحث في الفصول').fill('الثاني');
  assert.equal(await page.locator('.q-class').count(), 2);
  await page.locator('.q-class').first().click();
  await page.getByRole('group', { name: 'حضور طالب تجريبي 1' }).waitFor();
  assert.equal(await page.locator('.daily-student').count(), 3);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  const save = await page.getByRole('button', { name: /حفظ الحضور .*3/ }).boundingBox();
  const dock = await page.getByRole('navigation', { name: 'التنقل السفلي' }).boundingBox();
  assert.ok(save && dock && save.y + save.height <= dock.y);
  await page.getByRole('button', { name: 'العودة إلى الفصول' }).click();
  assert.equal(await page.locator('.q-class').count(), 2);
  await page.context().close();
}

async function checkChatDelivery(origin) {
  const asUser = (id, query, params = []) => db.transaction(async tx => {
    await tx.exec('set local role authenticated');
    await tx.query("select set_config('test.uid',$1,true)",[id]);
    return (await tx.query(query,params)).rows;
  });
  const [thread] = await asUser(ids.principal,
    'insert into conversations (school_id,initiated_by,participant_1_id,participant_2_id) values ($1,$2,$2,$3) returning id',
    [ids.school,ids.principal,ids.teacherUser]);
  const createChatPage = async id => {
    const page = await createPage(origin,id,{width:390,height:844});
    await page.route('**/rest/v1/**', async route => {
      const request = route.request();
      const url = new URL(request.url());
      const rawTable = url.pathname.split('/').pop();
    const table = rawTable === 'khofi_students' ? 'students' : rawTable;
      const headers = { 'access-control-allow-origin':origin,'access-control-allow-headers':'*',
        'access-control-allow-methods':'GET, POST, OPTIONS, PATCH' };
      const respond = json => route.fulfill({headers,json});
      const query = (q,values) => asUser(id,q,values);
      if (request.method()==='OPTIONS') return route.fulfill({status:204,headers});
      if (table==='user_roles') return respond(await query('select role,school_id from user_roles where user_id=$1',[id]));
      if (table==='profiles') return respond((await query('select full_name from profiles where user_id=$1',[id]))[0] ?? {});
      if (table==='chat_settings') return respond([]);
      if (table==='conversations') return respond(await query("select * from conversations where status<>'rejected'"));
      if (table==='get_conversation_unread_counts') return respond(await query('select * from get_conversation_unread_counts()'));
      if (table!=='messages') return route.fallback();
      if (request.method()==='GET') {
        assert.equal(url.searchParams.get('conversation_id'),'eq.'+thread.id);
        return respond(await query('select * from messages where conversation_id=$1 order by created_at',[thread.id]));
      }
      if (request.method()==='PATCH') {
        assert.deepEqual(request.postDataJSON(),{is_read:true});
        const selected = url.searchParams.get('id').slice(4,-1).split(',');
        return respond(await query('update messages set is_read=true where id=any($1::uuid[]) returning id',[selected]));
      }
      const msg=request.postDataJSON();
      assert.equal(msg.conversation_id,thread.id);
      return respond((await query('insert into messages(conversation_id,sender_id,content) values($1,$2,$3) returning *',
        [msg.conversation_id,msg.sender_id,msg.content]))[0]);
    });
    await page.goto(origin+'/school-life/alerts');
    await page.getByRole('link',{name:/محادثات جديدة/}).click();
    return page;
  };
  const sender=await createChatPage(ids.principal);
  await sender.getByRole('button',{name:/معلم تجريبي/}).click();
  const message = 'موعد لقاء المعلمين بعد الحصة الثانية';
  await sender.getByRole('textbox',{name:'نص الرسالة'}).fill(message);
  await sender.getByRole('button',{name:'إرسال الرسالة'}).click();
  await sender.getByRole('log').getByText(message,{exact:true}).waitFor();
  const teacherSummary = () => callSchoolEndpoint('school_attention_center',{},ids.teacherUser);
  assert.equal((await teacherSummary()).chats,1);
  await sender.context().close();
  const receiver=await createChatPage(ids.teacherUser);
  await receiver.getByText(message,{exact:true}).click();
  await receiver.getByRole('log').getByText(message,{exact:true}).waitFor();
  await receiver.getByRole('textbox',{name:'نص الرسالة'}).waitFor();
  assert.equal((await teacherSummary()).chats,0);
  assert.ok(await receiver.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await receiver.waitForTimeout(500);
  await auditScreen(receiver, 'chat');
  if(process.env.SCHOOL_SCREENSHOTS) {
    await receiver.screenshot({path:process.env.SCHOOL_SCREENSHOTS+'/center-chat.png'});
  }
  await receiver.context().close();
}

const accessIssues = [];
async function auditScreen(page, name) {
  if (!await page.evaluate(() => !!window.axe)) await page.addScriptTag({ content: axe.source });
  const issues = await page.evaluate(async () => {
    const report = await window.axe.run(document, {
      runOnly: { type:'tag', values:['wcag2a','wcag2aa','wcag21a','wcag21aa'] },
    });
    return report.violations.map(issue => [issue.id,issue.nodes.slice(0,4).map(node=>[node.target,node.failureSummary])]);
  });
  if (issues.length) {
    console.error(name, JSON.stringify(issues));
    accessIssues.push(name);
  }
}

async function checkAcademicHistory(origin) {
  const principal = (name,args)=>callSchoolEndpoint(name,args,ids.principal);
  const directory = await principal('school_qadisiyah_staff_directory',{});
  const linked = directory.find(t=>t.handle==='t1');
  assert.equal(linked.id,ids.teacher);
  await principal('school_qadisiyah_import_students',{p_rows:[
    {username:'s777',full_name:'طالب الأرشيف',grade:'الثاني متوسط',section:'4',student_id:null},
  ]});
  const accounts=await principal('school_qadisiyah_accounts',{});
  const account=accounts.accounts.find(a=>a.username==='s777');
  await db.exec('reset role');
  const archivedUser=await scalar('insert into auth.users values(gen_random_uuid()) returning id result');
  await db.query("insert into public.user_roles(user_id,school_id,role) values($1,$2,'student')",[archivedUser,ids.school]);
  await db.query('update public.students set user_id=$1 where id=$2',[archivedUser,account.studentId]);
  const base={teacher_staff_code:'t1',subject:'العلوم',student_username:'اسم من التصدير',class_code:'4-2'};
  const tables={
    profiles:[{role:'teacher',staff_code:'t1',full_name:'معلم من الحزمة',subject:'العلوم'},
      {role:'student',student_username:'s777',full_name:'طالب الأرشيف',class_code:'4-2'}],
    teacher_classes:[{teacher_staff_code:'t1',class_code:'4-2',subject:'العلوم'}],
    kushoof_evaluations:[{...base,eval_key:'correct',degree:1.5,count:4},{...base,eval_key:'homework_fail',degree:-0.5,count:1}],
    kushoof_year_works:[{...base,exam_score:18,medals:['star_of_the_week']}],
    attendance_records:[{...base,recorded_by_staff_code:'t1',day:'2026-09-28',status:'absent_with_excuse'},
      {...base,recorded_by_staff_code:'t1',day:'2026-09-30',status:'late'}],
  };
  const pack={tables,counts:Object.fromEntries(Object.entries(tables).map(([name,values])=>[name,values.length])),
    school:'متوسطة القادسية بالخبر',schemaVersion:'supabase_rls_v1',exportedAt:'2026-10-01T15:15:00Z'};
  const manager=await createPage(origin,ids.principal,{width:390,height:850});
  await manager.goto(origin+'/school-life');
  await manager.getByRole('button',{name:'عرض جميع الخدمات'}).click();
  await manager.getByRole('link',{name:'السجل الدراسي',exact:true}).click();
  await manager.getByText('لا توجد سجلات مؤرشفة في هذه الفترة.').waitFor();
  await manager.getByRole('button',{name:'استيراد السجل الدراسي'}).click();
  const dialog=manager.getByRole('dialog',{name:'استيراد السجل الدراسي'});
  const file=(data)=>dialog.getByLabel('ملف سجل القادسية').setInputFiles({
    name:'history.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data)),
  });
  await file({...pack,counts:{...pack.counts,attendance_records:8}});
  await dialog.getByText(/قائمة حضور المواد غير مكتملة/).waitFor();
  await file(pack);
  const submit=dialog.getByRole('button',{name:'اعتماد السجلات'});
  assert.ok(await submit.isDisabled());
  const mapping=dialog.getByLabel('مطابقة الطالب اسم من التصدير');
  await mapping.selectOption('s777');
  const names=dialog.getByText(/عرض الطلاب \(١\)/);
  await names.click();
  await dialog.getByRole('listitem').filter({hasText:'طالب الأرشيف'}).last().waitFor();
  await names.click();
  await dialog.getByLabel('العام الدراسي الهجري').fill('١٤٤٨');
  await dialog.locator('select').last().selectOption('1');
  await dialog.getByRole('checkbox').check();
  await dialog.evaluate(el=>el.scrollTop=0);
  const capture=async (page,target,name)=>{
    await page.waitForTimeout(450);
    assert.ok(await target.evaluate(el=>el.scrollWidth<=el.clientWidth+1),name+' overflow');
    await auditScreen(page,name);
    if (process.env.SCHOOL_SCREENSHOTS) await page.screenshot({path:process.env.SCHOOL_SCREENSHOTS+'/'+name+'.png'});
  };
  await capture(manager,dialog,'history-preview');
  const args={p_year:null,p_term:null,p_search:'',p_offset:0};
  assert.equal((await principal('school_qadisiyah_history',args)).total,0);
  const sending=manager.waitForRequest(r=>r.url().endsWith('/rpc/school_qadisiyah_import_history') && r.method()==='POST');
  await submit.click();
  const sent=(await sending).postDataJSON();
  assert.equal(sent.p_rows[0].username,'s777');
  assert.doesNotMatch(JSON.stringify(sent),/اسم من التصدير|طالب الأرشيف|معلم من الحزمة/);
  await manager.getByText('عدد سجلات المواد المضافة ١').waitFor();
  await manager.getByRole('heading',{name:/العلوم · طالب الأرشيف/}).waitFor();
  await manager.getByRole('searchbox',{name:'بحث في الأرشيف'}).fill('فصل غير موجود');
  await manager.getByRole('button',{name:'تنفيذ البحث'}).click();
  await manager.getByText('لا توجد نتائج لهذا البحث.').waitFor();
  await manager.getByRole('searchbox',{name:'بحث في الأرشيف'}).clear();
  await manager.getByRole('heading',{name:/العلوم · طالب الأرشيف/}).waitFor();
  await manager.context().close();
  for (const [id,width,name] of [[archivedUser,390,'history-student'],[ids.teacherUser,320,'history-teacher']]) {
    const page=await createPage(origin,id,{width,height:850});
    await page.goto(origin+'/school-life/history');
    await page.getByText(/بنود التقييم/).click();
    await page.getByText('غياب بعذر',{exact:true}).waitFor();
    await page.getByText('٢٧',{exact:true}).waitFor();
    await page.getByText('نجم الأسبوع',{exact:true}).waitFor();
    const negative=page.getByRole('list',{name:'التقييمات'}).getByText('−٠٫٥',{exact:true});
    assert.equal(await negative.count(),2);
    const signedBounds=await negative.evaluateAll(nodes=>nodes.map(el=>el.getBoundingClientRect().left));
    assert.ok(signedBounds[0]<signedBounds[1]);
    assert.equal(await page.getByText('استيراد السجل الدراسي').count(),0);
    await capture(page,page.locator('html'),name);
    await page.evaluate(()=>scrollTo(0,0));
    if (id===archivedUser) {
      await page.setViewportSize({width:1366,height:900});
      await page.getByTitle('التبديل إلى الوضع الليلي').click();
      await capture(page,page.locator('html'),'history-dark');
    }
    await page.context().close();
  }
  assert.equal((await callSchoolEndpoint('school_qadisiyah_history',args,ids.studentUser)).total,0);
}

async function checkStaffImport(origin) {
  const page = await createPage(origin,ids.principal,{width:390,height:850});
  await page.goto(origin+'/school-life');
  await page.getByRole('button',{name:'مطابقة موظفي القادسية'}).click();
  const panel=page.getByRole('dialog',{name:'مطابقة موظفي القادسية'});
  const rows=[
    {role:'teacher',staff_code:'t1',full_name:'معلم من الحزمة',subject:'العلوم'},
    {role:'admin',staff_code:'a2',full_name:'إداري من الحزمة',subject:'التوجيه'},
    {role:'principal',staff_code:'a1',full_name:'مدير من الحزمة'},
    {role:'teacher',staff_code:'x2',full_name:'حساب مستبعد'},
    {role:'student',student_username:'test1',full_name:'طالب مستبعد'},
  ];
  const assignments=[
    {teacher_staff_code:'t1',class_code:'4-2',subject:'العلوم'},
    {teacher_staff_code:'x2',class_code:'1-2',subject:'اللغة العربية'},
  ];
  const file=async (courses)=>panel.getByLabel('حزمة الموظفين والفصول').setInputFiles({
    name:'staff.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({
      school:'متوسطة القادسية بالخبر',schemaVersion:'supabase_rls_v1',
      counts:{profiles:rows.length,teacher_classes:courses.length},
      tables:{profiles:rows,teacher_classes:courses},
    })),
  });
  const capture=async name=>{
    await page.waitForTimeout(450);
    assert.ok(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+1),name+' overflow');
    await auditScreen(page,name);
    if(process.env.SCHOOL_SCREENSHOTS) await page.screenshot({path:process.env.SCHOOL_SCREENSHOTS+'/'+name+'.png'});
  };
  const list=()=>callSchoolEndpoint('school_qadisiyah_staff_directory',{},ids.principal);
  await file([{teacher_staff_code:'t9',class_code:'4-2',subject:'العلوم'}]);
  await panel.getByText(/تعذّرت مطابقة المعلم/).waitFor();
  await file(assignments);
  await panel.getByText(/عدد الموظفين ٢/).waitFor();
  assert.doesNotMatch(await panel.innerText(),/حساب مستبعد|طالب مستبعد|مدير من الحزمة/);
  const choose=panel.getByLabel('مطابقة معلم من الحزمة');
  const next=panel.getByRole('button',{name:/مراجعة المحدد/});
  assert.ok(await next.isDisabled());
  await panel.getByText('إنشاء حساب لهذا الموظف').first().click();
  const newStaff=panel.locator('form').first();
  assert.equal(await newStaff.getByLabel('اسم الموظف').inputValue(),'معلم من الحزمة');
  assert.equal(await newStaff.getByLabel('معرّف القادسية السابق').inputValue(),'t1');
  assert.equal(await newStaff.locator('select[name=position]').inputValue(),'');
  await panel.getByText('إنشاء حساب لهذا الموظف').first().click();
  await choose.selectOption(ids.teacher);
  assert.equal(await panel.getByLabel('مطابقة إداري من الحزمة').locator('option[value="'+ids.teacher+'"]').count(),0);
  await panel.getByRole('searchbox').fill('t1');
  await panel.getByText(/الثاني متوسط.*العلوم/).waitFor();
  await capture('staff-mapping');
  await next.click();
  await panel.getByText(/الاسمان مختلفان/).waitFor();
  assert.equal((await list()).find(t=>t.id===ids.teacher).handle,null);
  await panel.getByRole('button',{name:'تعديل',exact:true}).click();
  await next.click();
  await page.setViewportSize({width:320,height:810});
  await capture('staff-confirm');
  const posting=page.waitForRequest(r=>r.url().endsWith('/rpc/school_qadisiyah_import_staff') && r.method()==='POST');
  await panel.getByRole('button',{name:'اعتماد الربط والإسناد'}).click();
  const payload=(await posting).postDataJSON().p_rows;
  assert.equal(payload.length,1);
  assert.deepEqual(Object.keys(payload[0]).sort(),['courses','handle','revision','teacher_id']);
  assert.deepEqual(payload[0].courses,[{grade:'الثاني متوسط',section:'4',subject:'العلوم'}]);
  await panel.getByText(/تم تحديث سجلات الموظفين · ١/).waitFor();
  await panel.getByText('مرتبط بحساب معلم تجريبي').waitFor();
  assert.ok(await next.isDisabled());
  await page.reload();
  await page.getByRole('button',{name:'مطابقة موظفي القادسية'}).click();
  await file(assignments);
  await panel.getByText('مرتبط بحساب معلم تجريبي').waitFor();
  assert.equal(await panel.getByText('إضافة الإسنادات الناقصة').count(),0);
  assert.equal((await list()).find(t=>t.id===ids.teacher).handle,'t1');
  await page.context().close();
}

async function checkPortfolio(origin) {
  const url = origin + '/school-life/portfolio';
  const teacher = await createPage(origin, ids.teacherUser, {width:390, height:850});
  const principal = await createPage(origin, ids.principal, {width:390, height:850});
  const shot = async (page, name) => {
    await page.waitForTimeout(500);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth), name + ' overflow');
    await auditScreen(page,name);
    if (process.env.SCHOOL_SCREENSHOTS) await page.screenshot({path:process.env.SCHOOL_SCREENSHOTS+'/'+name+'.png'});
  };
  await teacher.goto(url+'?criterion=3');
  const create = teacher.locator('form').filter({hasText:'حفظ الشاهد'}).first();
  assert.equal(await create.locator('select[name=criterion]').inputValue(),'3');
  await create.getByText('ربط بمعايير إضافية').click();
  await create.getByRole('checkbox',{name:'تهيئة بيئة تعليمية'}).check();
  await create.getByLabel('العنوان').fill('أنشطة الفصول التفاعلية');
  await create.getByLabel('وصف الشاهد').fill('تطبيق جماعي يربط توظيف التقنية بتجهيز مساحة التعلّم.');
  await create.getByLabel(/مشاركة مع مدير/).check();
  await create.getByRole('button',{name:'حفظ الشاهد'}).click();
  await teacher.getByRole('heading',{name:'أنشطة الفصول التفاعلية'}).waitFor();
  await create.getByLabel('العنوان').fill('مسودة خاصة');
  await create.getByLabel('وصف الشاهد').fill('محتوى خاص بالمعلم');
  await create.getByRole('button',{name:'حفظ الشاهد'}).click();
  await teacher.getByRole('heading',{name:'مسودة خاصة'}).waitFor();
  await teacher.goto(url);
  await teacher.getByText('٢ من ١١ معيارًا').waitFor();
  await teacher.getByLabel('تصفية حسب المعيار').selectOption('5');
  assert.equal(await teacher.getByRole('heading',{name:'مسودة خاصة'}).count(),0);
  await teacher.evaluate(()=>scrollTo(0,0));
  await shot(teacher,'portfolio-teacher');
  await teacher.setViewportSize({width:320,height:820});
  await teacher.getByText('إضافة شاهد',{exact:true}).click();
  await shot(teacher,'portfolio-small');
  await principal.goto(url);
  const row = principal.getByRole('button',{name:/معلم تجريبي/});
  await row.waitFor();
  await shot(principal,'portfolio-directory');
  await principal.getByLabel('حالة المشاركة').selectOption('empty');
  assert.equal(await row.count(),0);
  await principal.getByLabel('حالة المشاركة').selectOption('shared');
  await principal.getByLabel('بحث باسم المعلم').fill('تجريبي');
  await row.click();
  await principal.getByRole('heading',{name:'أنشطة الفصول التفاعلية'}).waitFor();
  assert.doesNotMatch(await principal.locator('body').innerText(),/مسودة خاصة/);
  await principal.getByRole('button',{name:/توظيف تقنيات.*٤ من ٥/}).click();
  await principal.getByRole('button',{name:/تهيئة بيئة.*٣ من ٥/}).click();
  await principal.getByLabel(/ملاحظة توظيف تقنيات/).fill('ملاحظة لا تُطبع');
  await principal.getByText('١١ من ١٥ نقطة').waitFor();
  await principal.getByRole('button',{name:'حفظ تقييم المعايير'}).click();
  await principal.getByText('التقييم محفوظ').waitFor();
  await principal.reload();
  await row.click();
  await principal.getByText('١١ من ١٥ نقطة').waitFor();
  await principal.getByRole('link',{name:'الانتقال إلى تقييم المعايير'}).click();
  await shot(principal,'portfolio-review');
  await principal.setViewportSize({width:1360,height:900});
  await principal.getByTitle('التبديل إلى الوضع الليلي').click();
  await principal.getByRole('heading',{name:'تقييم المعايير'}).evaluate(el=>el.scrollIntoView());
  await shot(principal,'portfolio-desktop');
  await principal.getByTitle('التبديل إلى الوضع الصباحي').click();
  await teacher.emulateMedia({media:'print'});
  assert.doesNotMatch(await teacher.locator('body').innerText(),/مسودة خاصة|خاص بالمعلم/);
  await teacher.emulateMedia({media:'screen'});
  for (const page of [principal,teacher]) {
    await page.evaluate(()=>{window.print=()=>{};});
    await page.getByRole('button',{name:/طباعة كل الشواهد/}).click();
    await page.emulateMedia({media:'print'});
    const printed = await page.locator('body').innerText();
    assert.equal(printed.match(/أنشطة الفصول التفاعلية/g)?.length,1);
    assert.doesNotMatch(printed,/مسودة خاصة|خاص بالمعلم|تُطبع|تقييم المعايير|معلم بديل/);
    assert.equal(await page.locator('.portfolio-print tbody tr').count(),11);
    if (page === principal && process.env.SCHOOL_SCREENSHOTS) {
      await page.pdf({path:process.env.SCHOOL_SCREENSHOTS+'/portfolio.pdf',preferCSSPageSize:true,printBackground:true});
    }
    await page.emulateMedia({media:'screen'});
    await page.evaluate(()=>dispatchEvent(new Event('afterprint')));
  }
  await teacher.getByText('أرشفة العام',{exact:true}).click();
  await teacher.getByLabel('اسم العام').fill('١٤٤٨');
  await teacher.getByLabel(/أوافق على إقفال/).check();
  await teacher.getByRole('button',{name:'أرشفة وبدء عام جديد'}).click();
  await teacher.getByText('٠ من ١١ معيارًا').waitFor();
  await teacher.getByLabel('عام الملف').selectOption('1');
  await teacher.getByRole('heading',{name:'مسودة خاصة'}).waitFor();
  assert.equal(await teacher.getByText('إدارة الشاهد').count(),0);
  await principal.reload();
  await row.click();
  await principal.getByLabel('عام الملف').selectOption('1');
  await principal.getByText('١١ من ١٥ نقطة').waitFor();
  assert.equal(await principal.getByText('حفظ تقييم المعايير').count(),0);
  await teacher.context().close();
  await principal.context().close();
}

async function checkAttentionCenter(origin, day, code) {
  const endpoint = (name, args, id = ids.principal) => callSchoolEndpoint(name, args, id);
  await endpoint('school_parent_mail',{p_code:code,p_body:'رسالة خاصة من ولي الأمر'},null);
  await endpoint('school_care_create',{p_student:null,p_category:'guidance',p_details:'مقابلة الموجّه هذا الأسبوع'},ids.studentUser);
  const days = [];
  for (let d=shiftDate(day,-1); days.length<2; d=shiftDate(d,-1)) {
    if (new Date(d+'T12:00:00Z').getUTCDay()<5) days.push(d);
  }
  for (const d of days) await endpoint('save_attendance_batch',{p_date:d,p_records:[{student_id:ids.student,status:'absent'}]});
  await endpoint('school_absence_workflow',{p_action:'submit',p_school:ids.school,p_day:days[0],p_text:'مراجعة موعد طبي'},ids.studentUser);
  const getSummary = () => endpoint('school_attention_center',{});
  const summary = await getSummary();
  assert.equal(summary.runs[0].days,3);
  assert.deepEqual([summary.pendingExcuses,summary.care,summary.parentMail],[1,1,1]);
  const page = await createPage(origin, ids.principal, {width:390,height:855});
  const hub = origin + '/school-life/alerts';
  const capture = async name => {
    await page.waitForTimeout(450);
    if(process.env.SCHOOL_SCREENSHOTS) await page.screenshot({path: process.env.SCHOOL_SCREENSHOTS + '/center-' + name + '.png'});
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), name + ' horizontal overflow');
    await auditScreen(page, 'center-' + name);
  };
  await page.goto(hub);
  const action = page.getByRole('button',{name:/توثيق التواصل مع ولي الأمر/});
  await action.waitFor();
  await capture('mobile');
  await page.emulateMedia({ reducedMotion:'reduce' });
  assert.ok(await page.locator('.q-arrive').first().evaluate(el =>
    getComputedStyle(el).animationName === 'none' || parseFloat(getComputedStyle(el).animationDuration) < 0.001));
  await page.emulateMedia({ reducedMotion:'no-preference' });
  await page.getByRole('button',{name:'عرض جميع الخدمات'}).click();
  await page.getByRole('button',{name:'طي قائمة الخدمات'}).click();
  await page.getByLabel('بحث بالطالب أو الفصل').fill('مفقود');
  await page.getByText('لا توجد نتائج لهذا البحث.').waitFor();
  await page.getByLabel('بحث بالطالب أو الفصل').clear();
  await page.setViewportSize({width:320,height:810});
  await action.click();
  await page.getByRole('button',{name:'إلغاء',exact:true}).click();
  assert.deepEqual((await getSummary()).runs[0].done,{});
  await action.click();
  await page.getByRole('button',{name:'تأكيد التوثيق'}).click();
  await page.getByText(/سُجّلت خطوة/).waitFor();
  await page.reload();
  await page.getByText(/أنجزها/).waitFor();
  await page.getByRole('heading',{name:'متابعة الغياب'}).evaluate(el=>window.scrollTo({top:el.getBoundingClientRect().top+window.scrollY-84,behavior:'instant'}));
  await capture('compact');
  await page.getByRole('link',{name:/أعذار للمراجعة/}).click();
  const approve = page.getByRole('button',{name:'اعتماد وتبرير الغياب'});
  await approve.waitFor();
  await approve.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
  await capture('review');
  await approve.click();
  await approve.waitFor({state:'detached'});
  await page.getByRole('link',{name:'العودة إلى ملخص المتابعة'}).click();
  await page.getByRole('link',{name:/٠.*أعذار للمراجعة/}).waitFor();
  assert.equal((await getSummary()).runs[0].excused,2);
  await page.getByRole('link',{name:/بريد أولياء الأمور/}).click();
  const inbox=page.getByRole('region',{name:'بريد أولياء الأمور'});
  await inbox.getByRole('button',{name:/طالب تجريبي/}).click();
  await inbox.getByText('رسالة خاصة من ولي الأمر').waitFor();
  assert.equal((await getSummary()).parentMail,0);
  await page.getByRole('link',{name:'مركز المتابعة',exact:true}).click();
  await page.getByRole('link',{name:/طلبات الرعاية/}).click();
  await page.getByText('مقابلة الموجّه هذا الأسبوع').waitFor();
  await page.getByLabel('حالة المتابعة').selectOption('resolved');
  await page.getByText('لا توجد طلبات متابعة في هذه القائمة.').waitFor();
  assert.equal((await getSummary()).care,0);
  await page.setViewportSize({width:1366,height:900});
  await page.goto(hub);
  await page.getByText(/أنجزها/).waitFor();
  await capture('desktop');
  assert.equal(await page.getByRole('navigation',{name:'خدمات المدرسة'}).evaluate(nav=>
    new Set([...nav.querySelectorAll('a')].map(link=>link.offsetTop)).size),1);
  for (const name of ['متابعة الموجّه الطلابي','قرار المدير']) {
    await page.getByRole('button',{name:new RegExp('توثيق '+name)}).click();
    await page.getByRole('button',{name:'تأكيد التوثيق'}).click();
    await page.getByText('سُجّلت خطوة «'+name+'».').waitFor();
  }
  await page.getByText('لا توجد حالات في هذه القائمة.').waitFor();
  await page.getByRole('button',{name:'مكتملة',exact:true}).click();
  assert.equal(await page.getByText(/أنجزها/).count(),3);
  await page.context().close();
  const studentPage=await createPage(origin,ids.studentUser,{width:320,height:820});
  await studentPage.goto(hub);
  await studentPage.waitForURL(origin+'/school-life');
  assert.equal(await studentPage.getByRole('link',{name:'مركز المتابعة'}).count(),0);
  await studentPage.context().close();
}

async function studentGradesPage(origin,native=true) {
  const page = await createPage(origin, ids.studentUser, { width: native ? 390 : 1280, height: 850 });
  if (!native) await page.addInitScript(id=>sessionStorage.setItem('khofi_push_intro_dismissed_'+id,'true'),ids.student);
  if (native) await page.addInitScript(() => { window.Capacitor = { isNativePlatform: () => true }; });
  const headers = { 'access-control-allow-origin': origin, 'access-control-allow-methods': 'GET,POST,PATCH,OPTIONS',
    'access-control-allow-headers': '*' };
  const sql = async (query, values) => db.transaction(async tx => {
    await tx.exec('set local role authenticated');
    await tx.query("select set_config('test.uid',$1,true)", [ids.studentUser]);
    return (await tx.query(query, values)).rows;
  });
  const studentRows = {
    students: 'select * from students where id=$1',
    attendance_records: 'select * from attendance_records where student_id=$1',
    grade_records: 'select * from grade_records where student_id=$1',
    notifications: 'select * from notifications where student_id=$1 order by created_at desc',
  };
  await page.route('**/rest/v1/**', async route => {
    const req = route.request();
    const url = new URL(req.url());
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    const rawTable = url.pathname.split('/').pop();
    const table = rawTable === 'khofi_students' ? 'students' : rawTable;
    if (req.method() === 'GET' && Object.hasOwn(studentRows, table)) {
      if (table==='students' && !native) assert.equal(url.searchParams.get('user_id'),'eq.'+ids.studentUser);
      else assert.equal(url.searchParams.get(table === 'students' ? 'id' : 'student_id'), 'eq.' + ids.student);
      const rows = await sql(studentRows[table], [ids.student]);
      return route.fulfill({ headers, json: table === 'students' && native ? rows[0] : rows });
    }
    if (req.method() === 'PATCH' && table === 'notifications') {
      assert.deepEqual(req.postDataJSON(), { is_read: true });
      const [notice] = await sql('update notifications set is_read=true where student_id=$1 and id=$2 returning id',
        [ids.student, url.searchParams.get('id').slice(3)]);
      assert.ok(notice);
      return route.fulfill({ headers, json: notice });
    }
    if (table === 'schools' || table === 'school_settings' || table === 'announcements') return route.fulfill({ headers, json: [] });
    return route.fallback();
  });
  return page;
}

async function checkStudentMobile(origin, day) {
  const page=await studentGradesPage(origin);
  const checkWidth = async () => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  const capture = async name => {
    await page.waitForTimeout(500);
    await auditScreen(page, 'student-' + name);
    if (!process.env.SCHOOL_SCREENSHOTS) return;
    await page.screenshot({ path: process.env.SCHOOL_SCREENSHOTS + '/student-' + name + '.png' });
  };
  const home = origin + '/student-dashboard-new';
  await page.goto(home);
  const lesson = page.getByRole('link', { name: /الأعداد الصحيحة/ });
  await lesson.waitFor();
  await checkWidth();
  await capture('home');
  await lesson.click();
  await page.getByRole('button', { name: 'إغلاق التفاصيل' }).waitFor();
  await page.goto(home + '?tab=grades');
  await page.getByText('8 / 10', { exact: true }).waitFor();
  await page.getByText('80.0%', { exact: true }).waitFor();
  await checkWidth();
  await capture('grades');
  const dock = page.getByRole('navigation', { name: 'التنقل السفلي' });
  await page.setViewportSize({ width: 320, height: 790 });
  await dock.getByRole('button', { name: 'الحضور' }).click();
  await page.getByRole('heading', { name: 'سجل الحضور اليومي' }).waitFor();
  await checkWidth();
  await page.getByRole('button', { name: 'تقديم عذر غياب' }).click();
  const form = page.getByRole('dialog');
  await form.getByRole('button', { name: 'موعد طبي' }).click();
  assert.equal(await form.getByRole('textbox').inputValue(), 'موعد طبي');
  assert.ok(await form.evaluate(el => el.scrollWidth <= el.clientWidth));
  await capture('excuse');
  await form.getByRole('textbox').fill('طلب من تطبيق الطالب');
  await form.getByRole('button', { name: 'إرسال العذر للإدارة' }).click();
  await page.getByText('العذر قيد المراجعة', { exact: true }).waitFor();
  const [request] = await callSchoolEndpoint('school_absence_workflow', { p_action: 'list', p_school: ids.school }, ids.principal);
  assert.equal(request.absence_date,day);
  assert.equal(request.reason,'طلب من تطبيق الطالب');
  await callSchoolEndpoint('school_absence_workflow', {
    p_action: 'rejected', p_school: ids.school, p_id: request.id, p_text: 'نحتاج تقريرًا أوضح',
  }, ids.principal);
  await page.reload();
  await page.getByText(/نحتاج تقريرًا أوضح/).waitFor();
  await page.getByRole('button', { name: 'إعادة رفع عذر' }).click();
  await form.getByRole('textbox').fill('تقرير محدّث');
  await form.getByRole('button', { name: 'إرسال العذر للإدارة' }).click();
  await page.getByText('العذر قيد المراجعة', { exact: true }).waitFor();
  const [next] = await callSchoolEndpoint('school_absence_workflow', { p_action: 'list', p_school: ids.school }, ids.principal);
  assert.notEqual(next.id, request.id);
  await callSchoolEndpoint('school_absence_workflow', { p_action: 'approved', p_school: ids.school, p_id: next.id }, ids.principal);
  await page.reload();
  await page.getByText('عذر مقبول', { exact: true }).waitFor();
  await page.getByRole('listitem').getByText('بعذر', { exact: true }).waitFor();
  await checkWidth();
  assert.equal(await page.locator('dl div').filter({hasText:'بعذر'}).locator('dd').innerText(), '1');
  await capture('attendance');
  await dock.getByRole('button', { name: 'حسابي' }).click();
  await page.getByRole('button', { name: 'تغيير كلمة المرور' }).click();
  await page.getByLabel('كلمة المرور الحالية').waitFor();
  await checkWidth();
  await page.goto(home + '?tab=announcements');
  const notice = page.getByRole('listitem').filter({ hasText: 'تحديث تحضير الحصة' });
  await notice.getByText(/متأخر/).waitFor();
  await checkWidth();
  await capture('alerts');
  await notice.getByRole('button', { name: 'تحديد كمقروء' }).click();
  await notice.getByRole('button', { name: 'تحديد كمقروء' }).waitFor({ state: 'detached' });
  await notice.getByRole('link', { name: 'عرض جدول هذا اليوم' }).click();
  await page.waitForURL(origin + '/school-life?date=' + day);
  await page.getByText('متأخر', { exact: true }).waitFor();
  await page.context().close();
}

async function downloadCalendar(page) {
  const downloaded = page.waitForEvent('download');
  await page.getByRole('button', { name: 'تنزيل ملف التقويم', exact: true }).click();
  const file = await downloaded;
  assert.match(file.suggestedFilename(), /^school-week-\d{4}-\d{2}-\d{2}\.ics$/);
  const chunks = [];
  for await (const chunk of await file.createReadStream()) chunks.push(chunk);
  const content = Buffer.concat(chunks).toString('utf8');
  assert.ok(content.startsWith('BEGIN:VCALENDAR\r\n'));
  assert.ok(content.endsWith('END:VCALENDAR\r\n'));
  assert.ok(content.split('\r\n').every((line) => Buffer.byteLength(line) <= 75));
  assert.ok(!content.includes('�'));
  return content.replace(/\r\n /g, '');
}

function shiftDate(date, days) {
  return new Date(Date.parse(date + 'T12:00:00Z') + days * 86_400_000).toISOString().slice(0, 10);
}

try {
  const today = (await scalar("select (now() at time zone 'Asia/Riyadh')::date::text result"));
  const yesterday = shiftDate(today, -1);
  const schoolDay = shiftDate(yesterday, -Math.max(0, new Date(yesterday + 'T12:00:00Z').getUTCDay() - 4));
  const weekday = new Date(schoolDay + 'T12:00:00Z').getUTCDay();
  const holidays = JSON.parse(await readFile(new URL('../src/features/school-life/academic-holidays.json', import.meta.url), 'utf8'));
  const isHoliday = (date) => holidays.some(({ start, end }) => start <= date && date <= end);
  let coverDay = shiftDate(schoolDay, 7);
  while (isHoliday(coverDay) || isHoliday(shiftDate(coverDay, (weekday + 1) % 5 - weekday))) {
    coverDay = shiftDate(coverDay, 7);
  }
  const fixtureHoliday = shiftDate(coverDay, 7);
  calendarSettings = {
    termsCount: 2,
    isConfigured: false,
    customHolidays: [{ id: 'fixture-holiday', name: 'إجازة المدرسة التجريبية', startDate: fixtureHoliday, endDate: fixtureHoliday, type: 'school' }],
  };
  const otherSubject = 'العلوم التطبيقية, سلسلة مراجعة للفصل الثاني; مفاهيم مختارة \\ الجزء الأول';

  await db.query("insert into public.students(school_id,national_id,full_name,grade,class) values($1,gen_random_uuid()::text,'طالب تجريبي آخر','متوسط','2')", [ids.school]);
  const busyTeacher = await scalar("insert into public.teachers(school_id,national_id,full_name,is_approved) values($1,gen_random_uuid()::text,'معلم مشغول',true) returning id result", [ids.school]);
  await user(ids.principal);
  await scalar('select public.school_live_enable_brand() result');
  const period = await scalar(
    "select public.school_live_add_period($1::smallint, 1::smallint, '07:00', '07:45', 'متوسط', '1', 'الرياضيات', $2) result",
    [weekday, ids.teacher],
  );
  await scalar(
    "select public.school_live_add_period($1::smallint, 2::smallint, '08:00', '08:45', 'متوسط', '2', $3, $2) result",
    [(weekday + 1) % 5, ids.substitute, otherSubject],
  );
  await scalar(
    "select public.school_live_add_period($1::smallint, 3::smallint, '07:30', '08:00', 'متوسط', '2', 'العلوم', $2) result",
    [weekday, busyTeacher],
  );

  await user(ids.teacherUser);
  const lesson = await scalar(
    "select public.school_learning_create('lesson','متوسط','1','الرياضيات','الأعداد الصحيحة','تدرّب على جمع الأعداد الصحيحة.',null,null,$1) result",
    [JSON.stringify([{ prompt: 'ما ناتج ٢ + ٢؟', options: ['٣', '٤'], answer: 1 }])],
  );
  await scalar('select public.school_learning_publish($1) result', [lesson]);
  await scalar(
    "select public.school_learning_create('quiz','متوسط','1','الرياضيات','مراجعة قبل الاختبار','اكتب إجاباتك في الأماكن المخصصة.',null,null,$1) result",
    [JSON.stringify([
      { prompt: 'اختر ناتج جمع العددين.', options: ['الاختيار الأول', 'الاختيار الثاني'], answer: 1 },
      { kind: 'fill', prompt: 'أكمل العبارة حول المعادلة.', options: [], answer: 'الإجابة الخاصة بالمعلم' },
      { kind: 'match', prompt: 'طابق كل مفهوم بتعريفه.', prompts: ['المفهوم الأول', 'المفهوم الثاني'], options: ['التعريف الأول', 'التعريف الثاني'], answer: [1, 0] },
      { kind: 'order', prompt: 'رتّب خطوات الحل.', options: ['تحقق من النتيجة', 'احسب المجموع'], answer: [1, 0] },
    ])],
  );

  server = await preview({
    configFile: false,
    root: fileURLToPath(new URL('..', import.meta.url)),
    preview: { host: '127.0.0.1', port: 0, strictPort: true },
  });
  const origin = new URL(server.resolvedUrls.local[0]).origin;
  browser = await chromium.launch({
    executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE,
    headless: true,
  });

  const visitor = await createPage(origin, null, { width: 320, height: 844 });
  const landingHtml = await (await visitor.goto(origin)).text();
  assert.match(landingHtml, /<title>بوابة متوسطة القادسية بالخبر<\/title>/);
  assert.doesNotMatch(landingHtml, /kashoufi\.com|كشوفي/);
  assert.ok(landingHtml.includes('/qadisiyah/manifest.json'));
  await visitor.getByRole('heading', { name: 'بوابة القادسية', exact: true }).waitFor();
  assert.equal(await visitor.title(), 'بوابة متوسطة القادسية بالخبر');
  await visitor.getByRole('link', { name: /^دخول الطلاب/ }).click();
  await visitor.getByRole('heading', { name: 'دخول طلاب القادسية', exact: true }).waitFor();
  assert.equal(await visitor.locator('input[name="username"]').count(), 1);
  assert.ok(await visitor.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  await visitor.context().close();
  await checkClassDirectory(origin);
  const manager = await createPage(origin, ids.principal, { width: 1366, height: 900 });
  await manager.goto(origin);
  await manager.getByRole('link', { name: 'لوحتي', exact: true }).waitFor();
  assert.equal(await manager.getByRole('link', { name: 'لوحتي', exact: true }).getAttribute('href'), '/principal-dashboard');
  await manager.getByRole('main').getByRole('link', { name: 'اليوم الدراسي', exact: true }).click();
  await manager.getByText('رموز متابعة أولياء الأمور', { exact: true }).click();
  const parentPanel = manager.getByText('رموز متابعة أولياء الأمور', { exact: true }).locator('..');
  await parentPanel.getByRole('combobox').selectOption({ index: 1 });
  await parentPanel.getByRole('button', { name: 'إصدار رمز', exact: true }).click();
  const codeField = parentPanel.getByRole('textbox', { name: 'رمز طالب تجريبي' });
  await codeField.waitFor();
  const parentCode = await codeField.inputValue();

  const teacher = await createPage(origin, ids.teacherUser, { width: 1366, height: 900 });
  await teacher.goto(origin + '/school-life');
  await teacher.getByRole('heading', { name: 'جدول الحصص', exact: true }).waitFor();
  await teacher.getByLabel('تاريخ الجدول').fill(schoolDay);
  await teacher.getByRole('button', { name: 'تحضير الحصة', exact: true }).click();
  const roll = teacher.getByRole('group', { name: 'حضور طالب تجريبي', exact: true });
  await roll.getByRole('button', { name: 'متأخر', exact: true }).click();
  assert.equal(await roll.getByRole('button', { name: 'متأخر', exact: true }).getAttribute('aria-pressed'), 'true');
  await teacher.getByLabel('بحث في طلاب الحصة').fill('غير موجود');
  assert.equal(await roll.count(), 0);
  await teacher.getByLabel('بحث في طلاب الحصة').clear();
  assert.equal(await roll.getByRole('button', { name: 'متأخر', exact: true }).getAttribute('aria-pressed'), 'true');
  await teacher.getByRole('button', { name: 'حفظ التحضير', exact: true }).click();
  await teacher.getByText('حُفظ التحضير لهذه الحصة.').waitFor();

  await scalar("select public.save_attendance_batch($1,$2) result", [schoolDay, JSON.stringify([{ student_id: ids.student, status: 'absent' }])]);
  await checkStudentMobile(origin, schoolDay);
  await checkAttentionCenter(origin, schoolDay, parentCode);
  await checkChatDelivery(origin);
  const learner = await createPage(origin, ids.studentUser, { width: 320, height: 820 });
  await learner.goto(origin + '/school-life');
  await learner.getByText('متأخر', { exact: true }).waitFor();
  assert.ok(await learner.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  assert.equal(await learner.getByRole('button', { name: 'تحضير الحصة', exact: true }).count(), 0);
  await learner.getByRole('link', { name: 'التعلّم والواجبات', exact: true }).click();
  await learner.getByRole('button', { name: 'عرض التفاصيل', exact: true }).click();
  assert.equal(await learner.getByRole('button', { name: 'طباعة نموذج الإجابة', exact: true }).count(), 0);
  await learner.getByRole('radio', { name: '٤', exact: true }).check();
  await learner.getByRole('button', { name: 'تحقق من الإجابات', exact: true }).click();
  await learner.getByText(/النتيجة.*١٠٠/).first().waitFor();

  await learner.getByRole('link', { name: 'المصادر الدراسية', exact: true }).click();
  await learner.getByLabel('الصف أو المجموعة').selectOption('أول متوسط');
  assert.equal(await learner.getByRole('link', { name: /الرياضيات — الثاني المتوسط/ }).count(), 0);
  await learner.getByRole('link', { name: /الرياضيات — الأول المتوسط/ }).click();
  await learner.getByText('عرض الدروس حسب الأسبوع').click();
  await learner.getByText('الخطوات الأربع لحل المسألة', { exact: true }).waitFor();
  await learner.getByLabel('الفصل الدراسي').selectOption('2');
  await learner.getByText('النسبة المئوية من عدد', { exact: true }).waitFor();
  assert.ok(await learner.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  assert.equal(await learner.getByRole('link', { name: /الكتب الرقمية في بوابة عين/ }).getAttribute('href'), 'https://ien.edu.sa');
  await learner.getByRole('link', { name: 'ابدأ مراجعة المادة', exact: true }).click();
  const review = learner.getByRole('region', { name: 'التعلّم باللعب', exact: true });
  assert.equal(await review.getByRole('combobox').inputValue(), 'math');
  for (const answer of ['٥', '١٨٠°', '٥٠', '٤٠ سم²', '١٧']) {
    await learner.getByRole('radio', { name: answer, exact: true }).check();
    await learner.getByRole('button', { name: 'تحقق من الإجابة', exact: true }).click();
    await learner.getByText('إجابة صحيحة.', { exact: true }).waitFor();
    await learner.getByRole('button', { name: /^(السؤال التالي|عرض النتيجة)$/ }).click();
  }
  await learner.getByText('٥ إجابات صحيحة من ٥', { exact: true }).waitFor();
  await learner.getByRole('button', { name: 'مطابقة المفاهيم', exact: true }).click();
  await learner.getByLabel('محيط المربع').selectOption('٤ × طول الضلع');
  await learner.getByLabel('العدد الزوجي').selectOption('يقبل القسمة على ٢');
  await learner.getByLabel('الزاوية القائمة').selectOption('٩٠ درجة');
  await learner.getByLabel('المتوسط الحسابي').selectOption('المجموع ÷ العدد');
  await learner.getByRole('button', { name: 'تحقق من المطابقة', exact: true }).click();
  await learner.getByText('٤ مطابقات صحيحة من ٤', { exact: true }).waitFor();
  await learner.getByRole('button', { name: 'سؤال عشوائي', exact: true }).click();
  const firstRandomQuestion = await learner.locator('#resource-practice-question').innerText();
  await learner.getByRole('radio').first().check();
  await learner.getByRole('button', { name: 'تحقق من الإجابة', exact: true }).click();
  await learner.getByRole('button', { name: 'اسحب سؤالًا آخر', exact: true }).click();
  assert.notEqual(await learner.locator('#resource-practice-question').innerText(), firstRandomQuestion);
  assert.ok(await learner.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));

  await teacher.getByRole('link', { name: 'المصادر الدراسية', exact: true }).click();
  await teacher.getByRole('heading', { name: 'الكتب والمكتبة', exact: true }).waitFor();
  assert.equal(await teacher.getByRole('list').filter({ hasText: 'Super Goal 1' }).getByRole('listitem').count(), 12);

  const parent = await createPage(origin, null, { width: 390, height: 844 });
  await parent.goto(origin + '/parent');
  await parent.getByLabel('رمز المتابعة').fill(parentCode);
  await parent.getByRole('button', { name: 'عرض السجل', exact: true }).click();
  await parent.getByRole('heading', { name: 'طالب تجريبي', exact: true }).waitFor();
  await parent.getByText('متأخر', { exact: true }).waitFor();
  await parent.getByRole('button', { name: 'إغلاق السجل', exact: true }).click();

  await parentPanel.getByRole('button', { name: 'إلغاء الرمز', exact: true }).click();
  await parentPanel.getByRole('button', { name: 'تأكيد', exact: true }).click();
  await parentPanel.getByText('أُلغي وصول ولي الأمر.').waitFor();
  await parent.getByLabel('رمز المتابعة').fill(parentCode);
  await parent.getByRole('button', { name: 'عرض السجل', exact: true }).click();
  await parent.getByText('رمز المتابعة غير صالح أو انتهت صلاحيته.').waitFor();

  await db.exec('reset role');
  await manager.setViewportSize({ width: 390, height: 844 });
  await manager.getByLabel('تاريخ الجدول').fill(coverDay);
  await manager.getByText('غياب المعلمين', { exact: true }).click();
  const absencePanel = manager.getByText('غياب المعلمين', { exact: true }).locator('..');
  await absencePanel.getByRole('combobox').selectOption(ids.teacher);
  await absencePanel.getByRole('button', { name: 'تسجيل الغياب', exact: true }).click();
  await manager.getByText('المعلمون المتاحون', { exact: true }).click();
  const finder = manager.getByText('المعلمون المتاحون', { exact: true }).locator('..');
  await finder.getByRole('combobox').selectOption(period);
  await finder.getByRole('list', { name: 'قائمة المعلمين المتاحين', exact: true }).getByText('معلم بديل', { exact: true }).waitFor();
  await finder.getByRole('button', { name: /^غير المتاحين/ }).click();
  const unavailable = finder.getByRole('list', { name: 'قائمة المعلمين غير المتاحين', exact: true });
  await unavailable.getByRole('listitem').filter({ hasText: 'معلم مشغول' }).getByText('لديه حصة', { exact: true }).waitFor();
  await unavailable.getByRole('listitem').filter({ hasText: 'معلم تجريبي' }).getByText('غائب اليوم', { exact: true }).waitFor();

  const mathSlot = manager.getByRole('heading', { name: 'الرياضيات', exact: true }).locator('xpath=ancestor::li[1]');
  await mathSlot.getByText('إدارة التغطية', { exact: true }).click();
  const substituteSelect = mathSlot.getByRole('combobox');
  await substituteSelect.selectOption(ids.substitute);
  assert.deepEqual(await substituteSelect.getByRole('option').evaluateAll((options) => options.map((option) => option.value)), ['', ids.substitute]);
  await mathSlot.getByRole('button', { name: 'حفظ التغطية', exact: true }).click();
  await unavailable.getByRole('listitem').filter({ hasText: 'معلم بديل' }).getByText('مكلّف بتغطية', { exact: true }).waitFor();
  await mathSlot.getByText('التغطية · معلم بديل', { exact: true }).waitFor();
  await substituteSelect.selectOption('');
  await mathSlot.getByRole('button', { name: 'حفظ التغطية', exact: true }).click();
  await mathSlot.getByText('بحاجة إلى معلّم بديل', { exact: true }).waitFor();
  const coveragePanel = manager.getByRole('region', { name: 'توزيع حصص الانتظار', exact: true });
  await coveragePanel.getByRole('button', { name: 'اقترح توزيع الحصص', exact: true }).click();
  await coveragePanel.getByText('معلم بديل', { exact: true }).waitFor();
  assert.equal(await scalar('select count(*)::int result from public.school_period_covers where period_id=$1 and day=$2', [period, coverDay]), 0);
  await coveragePanel.getByRole('button', { name: 'إغلاق الاقتراح', exact: true }).click();
  await coveragePanel.getByRole('button', { name: 'اقترح توزيع الحصص', exact: true }).click();
  await coveragePanel.getByRole('button', { name: 'اعتماد التوزيع', exact: true }).click();
  await coveragePanel.getByText(/تم توزيع الحصص/).waitFor();
  await manager.getByText('التغطية · معلم بديل', { exact: true }).waitFor();
  assert.ok(await manager.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  const substitute = await createPage(origin, ids.substituteUser, { width: 390, height: 844 });
  await substitute.goto(origin + '/school-life');
  await substitute.getByLabel('تاريخ الجدول').fill(coverDay);
  await substitute.getByText('التغطية · معلم بديل', { exact: true }).waitFor();
  assert.equal(await substitute.getByRole('button', { name: 'اقترح توزيع الحصص', exact: true }).count(), 0);
  assert.equal(await substitute.getByText('المعلمون المتاحون', { exact: true }).count(), 0);
  assert.equal(await scalar('select substitute_id result from public.school_period_covers where period_id=$1 and day=$2', [period, coverDay]), ids.substitute);

  await manager.getByRole('button', { name: 'الأسبوع', exact: true }).click();
  const weekly = manager.getByRole('region', { name: 'الجدول الأسبوعي', exact: true });
  await weekly.getByText(otherSubject, { exact: false }).waitFor();
  await weekly.getByLabel('المعلّم في جدول الأسبوع').selectOption(ids.substitute);
  await weekly.getByLabel('الفصل في جدول الأسبوع').selectOption('متوسط|1');
  assert.equal(await weekly.getByText(otherSubject, { exact: false }).count(), 0);
  assert.ok(await manager.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  const exportedWeek = await downloadCalendar(manager);
  assert.equal(exportedWeek.match(/BEGIN:VEVENT/g).length, 1);
  assert.ok(exportedWeek.includes('SUMMARY:الرياضيات\r\n'));
  assert.ok(exportedWeek.includes('DTSTART:' + coverDay.replaceAll('-', '') + 'T040000Z\r\n'));
  assert.ok(exportedWeek.includes('المعلّم البديل معلم بديل'));

  await manager.evaluate(() => { window.print = () => { document.body.dataset.schedulePrintCalled = 'yes'; }; });
  await weekly.getByRole('button', { name: 'طباعة الجدول', exact: true }).click();
  assert.equal(await manager.locator('body').getAttribute('data-schedule-print-called'), 'yes');
  await manager.emulateMedia({ media: 'print' });
  const print = manager.getByRole('article', { name: 'جدول الحصص الأسبوعي', exact: true });
  await print.getByRole('rowheader', { name: 'الرياضيات', exact: true }).waitFor();
  assert.equal(await print.getByText(otherSubject, { exact: false }).count(), 0);
  assert.equal(await manager.locator('#school-main').isVisible(), false);
  await manager.emulateMedia({ media: 'screen' });
  assert.equal(await print.count(), 0);

  await weekly.getByLabel('الفصل في جدول الأسبوع').selectOption('متوسط|2');
  const exportedOtherClass = await downloadCalendar(manager);
  assert.equal(exportedOtherClass.match(/BEGIN:VEVENT/g).length, 1);
  const escapedSubject = otherSubject.replace(/\\/g, '\\\\').replace(/[;,]/g, '\\$&');
  assert.ok(exportedOtherClass.includes('SUMMARY:' + escapedSubject + '\r\n'));

  await learner.goto(origin + '/school-life');
  await learner.getByLabel('تاريخ الجدول').fill(coverDay);
  await learner.getByRole('button', { name: 'الأسبوع', exact: true }).click();
  const studentWeek = learner.getByRole('region', { name: 'الجدول الأسبوعي', exact: true });
  await studentWeek.getByText('التغطية · معلم بديل', { exact: true }).waitFor();
  assert.equal(await studentWeek.getByText(otherSubject, { exact: false }).count(), 0);
  assert.equal(await studentWeek.getByRole('combobox').count(), 0);
  assert.equal((await downloadCalendar(learner)).match(/BEGIN:VEVENT/g).length, 1);

  await learner.getByRole('link', { name: 'التقويم الدراسي', exact: true }).click();
  await learner.getByRole('heading', { name: 'التقويم الدراسي', exact: true }).waitFor();
  const holidayCard = learner.getByRole('heading', { name: 'إجازة المدرسة التجريبية', exact: true }).locator('xpath=ancestor::li[1]');
  await holidayCard.getByText('إعدادات المدرسة', { exact: true }).waitFor();
  assert.equal(await learner.getByRole('heading', { name: 'عودة المعلمين', exact: true }).count(), 0);
  assert.ok(await learner.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  await holidayCard.getByRole('link', { name: 'عرض جدول هذا اليوم', exact: true }).click();
  assert.equal(await learner.getByLabel('تاريخ الجدول').inputValue(), fixtureHoliday);
  await learner.getByRole('heading', { name: 'إجازة المدرسة التجريبية', exact: true }).waitFor();
  await learner.getByText('لا توجد حصص دراسية في الإجازة.', { exact: true }).waitFor();
  await learner.getByRole('button', { name: 'الأسبوع', exact: true }).click();
  const holidayWeek = learner.getByRole('region', { name: 'الجدول الأسبوعي', exact: true });
  await holidayWeek.getByText('إجازة المدرسة التجريبية', { exact: true }).waitFor();
  assert.equal(await holidayWeek.getByRole('button', { name: 'تنزيل ملف التقويم', exact: true }).count(), 0);

  await manager.getByRole('link', { name: 'مهامي الوظيفية', exact: true }).click();
  const assignmentPanel = manager.getByText('التكليفات الوظيفية الإضافية', { exact: true }).locator('..');
  await assignmentPanel.getByText('التكليفات الوظيفية الإضافية', { exact: true }).click();
  await assignmentPanel.getByLabel('الموظف').selectOption(ids.teacher);
  await assignmentPanel.getByLabel('الدور الإضافي').selectOption('digital');
  await assignmentPanel.getByRole('button', { name: 'إضافة التكليف', exact: true }).click();
  await assignmentPanel.getByRole('list', { name: 'التكليفات الإضافية للموظف' }).getByText('الخبير الرقمي', { exact: false }).waitFor();

  await teacher.setViewportSize({ width: 390, height: 844 });
  await teacher.getByRole('link', { name: 'مهامي الوظيفية', exact: true }).click();
  await teacher.getByLabel('الدور الوظيفي').selectOption('digital');
  const taskTitle = 'مطابقة بيانات مدرستي مع نور';
  const dutyRow = teacher.getByRole('listitem').filter({ hasText: taskTitle });
  await dutyRow.getByText(taskTitle, { exact: true }).click();
  await dutyRow.getByLabel('تحديث الحالة').selectOption('done');
  await dutyRow.getByLabel('ملاحظة خاصة بحسابك').fill('ملاحظة شخصية تجريبية');
  await dutyRow.getByRole('button', { name: 'حفظ المهمة', exact: true }).click();
  await dutyRow.getByText('مكتمل', { exact: true }).waitFor();
  await teacher.reload();
  await teacher.getByLabel('الدور الوظيفي').selectOption('digital');
  await dutyRow.getByText(taskTitle, { exact: true }).click();
  assert.equal(await dutyRow.getByLabel('ملاحظة خاصة بحسابك').inputValue(), 'ملاحظة شخصية تجريبية');
  assert.equal(await manager.getByText('ملاحظة شخصية تجريبية', { exact: true }).count(), 0);
  assert.ok(await teacher.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  await teacher.getByRole('link', { name: 'برنامج الخبير الرقمي', exact: true }).click();
  const guide = teacher.getByRole('link', { name: /دليل المعلم المبسّط/ });
  assert.equal(await guide.getAttribute('href'), '/qadisiyah/training/copilot-guide.pdf');
  const guideResponse = await teacher.request.get(origin + '/qadisiyah/training/copilot-guide.pdf');
  assert.equal(guideResponse.status(), 200);
  assert.equal((await guideResponse.body()).subarray(0, 5).toString(), '%PDF-');
  await teacher.getByRole('link', { name: 'أضف شاهد التطبيق إلى ملف الإنجاز', exact: true }).click();
  assert.equal(await teacher.getByRole('combobox', {name:'المعيار',exact:true}).inputValue(), '3');
  await teacher.getByRole('link', { name: 'موارد التطوير المهني', exact: true }).click();
  await teacher.getByRole('button', { name: 'متابعة المعلمين', exact: true }).click();
  await teacher.getByLabel('المعلم لإضافته إلى المتابعة').selectOption(ids.substitute);
  await teacher.getByRole('button', { name: 'إضافة المعلم', exact: true }).click();
  const trainingRow = teacher.getByRole('region', { name: 'متابعة المعلمين', exact: true })
    .locator('details').filter({ has: teacher.getByText('معلم بديل', { exact: true }) });
  await trainingRow.getByText('معلم بديل', { exact: true }).click();
  await trainingRow.getByRole('checkbox', { name: 'اليوم الأول', exact: true }).check();
  await trainingRow.getByLabel('خطة درس أُعدّت باستخدام Copilot').selectOption('2');
  await trainingRow.getByRole('spinbutton', { name: 'القياس القبلي', exact: true }).fill('50');
  await trainingRow.getByRole('spinbutton', { name: 'القياس البعدي', exact: true }).fill('75');
  await trainingRow.getByRole('button', { name: 'حفظ المتابعة', exact: true }).click();
  await trainingRow.getByText(/التحسّن المعياري.*٠[٫.]٥/).waitFor();
  assert.ok(await teacher.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  await assignmentPanel.getByRole('button', { name: 'إزالة التكليف', exact: true }).click();
  await assignmentPanel.getByLabel('الدور الإضافي').getByRole('option', { name: 'الخبير الرقمي', exact: true }).waitFor({ state: 'attached' });
  const afterRevocation = teacher.waitForResponse((response) => response.url().endsWith('/rpc/school_staff_digital_training') && response.request().method() === 'POST');
  await teacher.reload();
  assert.equal((await (await afterRevocation).json()).canTrack, false);
  await teacher.goto(origin + '/school-life/duties');
  await teacher.getByRole('heading', { name: 'المعلم', exact: true }).waitFor();
  assert.equal(await teacher.getByLabel('الدور الوظيفي').count(), 0);
  await learner.goto(origin + '/school-life/duties');
  await learner.getByText('المهام الوظيفية متاحة لمنسوبي متوسطة القادسية.', { exact: true }).waitFor();
  await learner.goto(origin + '/school-life/development');
  await learner.getByText('هذه الموارد متاحة لمنسوبي متوسطة القادسية.', { exact: true }).waitFor();

  await teacher.getByRole('link', { name: 'التعلّم والواجبات', exact: true }).click();
  await teacher.getByText('إعداد درس أو واجب أو اختبار', { exact: true }).click();
  const editor = teacher.getByText('إعداد درس أو واجب أو اختبار', { exact: true }).locator('..');
  await editor.getByLabel('النوع').selectOption('plan');
  await editor.getByLabel('العنوان').fill('خطة درس المعادلات');
  await editor.getByLabel('خطة الحصة').fill('يحل الطالب معادلة من خطوتين.');
  await editor.getByLabel('تاريخ الحصة في الخطة الأسبوعية').fill(coverDay);
  await editor.getByRole('button', { name: 'حفظ المسودة', exact: true }).click();
  await teacher.getByRole('heading', { name: 'خطة درس المعادلات', exact: true }).waitFor();
  await teacher.getByRole('link', { name: 'الخطة الأسبوعية', exact: true }).click();
  await teacher.getByLabel('تاريخ ضمن الأسبوع').fill(coverDay);
  const planned = teacher.getByRole('link', { name: 'خطة درس المعادلات', exact: true });
  await planned.waitFor();
  await teacher.getByRole('button', { name: 'الأسبوع التالي', exact: true }).click();
  assert.equal(await planned.count(), 0);
  await teacher.getByRole('button', { name: 'الأسبوع السابق', exact: true }).click();
  await planned.click();
  await teacher.getByRole('paragraph').filter({ hasText: 'يحل الطالب معادلة من خطوتين.' }).waitFor();
  await learner.goto(origin + '/school-life/weekly-plan');
  await learner.getByText('الخطة الأسبوعية متاحة لمنسوبي متوسطة القادسية.', { exact: true }).waitFor();
  const draftQuiz = teacher.getByRole('article').filter({ has: teacher.getByRole('heading', { name: 'مراجعة قبل الاختبار', exact: true }) });
  await draftQuiz.getByRole('button', { name: 'عرض التفاصيل', exact: true }).click();
  await teacher.evaluate(() => { window.print = () => undefined; });
  await draftQuiz.getByRole('button', { name: 'طباعة ورقة العمل', exact: true }).click();
  await teacher.emulateMedia({ media: 'print' });
  const worksheet = teacher.getByRole('article', { name: 'ورقة العمل', exact: true });
  await worksheet.getByRole('heading', { name: 'مراجعة قبل الاختبار', exact: true }).waitFor();
  assert.equal(await worksheet.getByRole('heading', { level: 3 }).count(), 4);
  assert.equal(await worksheet.getByText('الإجابة الخاصة بالمعلم', { exact: true }).count(), 0);
  assert.equal(await worksheet.getByText('المفهوم الأول', { exact: true }).count(), 1);
  assert.equal(await teacher.locator('#school-main').isVisible(), false);
  await teacher.emulateMedia({ media: 'screen' });
  await teacher.evaluate(() => window.dispatchEvent(new Event('afterprint')));
  await draftQuiz.getByRole('button', { name: 'طباعة نموذج الإجابة', exact: true }).click();
  await teacher.emulateMedia({ media: 'print' });
  const answerSheet = teacher.getByRole('article', { name: 'نموذج الإجابة', exact: true });
  await answerSheet.getByText('الإجابة الخاصة بالمعلم', { exact: true }).waitFor();
  await answerSheet.getByText('المفهوم الأول ← التعريف الثاني · المفهوم الثاني ← التعريف الأول', { exact: true }).waitFor();
  assert.equal(await answerSheet.getByText('اسم الطالب', { exact: true }).count(), 0);
  await teacher.emulateMedia({ media: 'screen' });
  await teacher.evaluate(() => window.dispatchEvent(new Event('afterprint')));
  await teacher.locator('.classwork-print-sheet').waitFor({ state: 'detached' });
  await teacher.getByRole('link', { name: 'أدوات التقويم الصفي', exact: true }).click();
  await teacher.getByRole('heading', { name: 'أدوات التقويم الصفي', exact: true }).waitFor();
  await teacher.getByLabel('الفصل والمادة').selectOption({ index: 1 });
  await teacher.getByLabel('هدف الدرس').fill('حل معادلة من خطوتين');
  await teacher.getByRole('button', { name: 'بدء الجلسة', exact: true }).click();
  const exitSession = teacher.getByRole('region', { name: 'بطاقة الخروج', exact: true });
  await exitSession.getByLabel('طالب تجريبي', { exact: true }).selectOption('help');
  await exitSession.getByRole('button', { name: 'حفظ الرصد', exact: true }).click();
  await exitSession.getByText('حُفظ رصد الجلسة.', { exact: true }).waitFor();
  await teacher.reload();
  assert.equal(await exitSession.getByLabel('طالب تجريبي', { exact: true }).inputValue(), 'help');
  await teacher.evaluate(() => { window.print = () => { document.body.dataset.classroomPrintCalled = 'yes'; }; });
  await exitSession.getByRole('button', { name: 'طباعة بطاقات الخروج', exact: true }).click();
  assert.equal(await teacher.locator('body').getAttribute('data-classroom-print-called'), 'yes');
  await teacher.emulateMedia({ media: 'print' });
  const printedExit = teacher.getByRole('article', { name: 'بطاقات الخروج', exact: true });
  assert.equal(await printedExit.getByRole('heading', { name: 'بطاقة الخروج', exact: true }).count(), 4);
  await teacher.emulateMedia({ media: 'screen' });
  await exitSession.getByRole('button', { name: 'إنهاء الجلسة', exact: true }).click();
  await exitSession.getByText('جلسة منتهية', { exact: true }).waitFor();
  assert.equal(await exitSession.getByLabel('طالب تجريبي', { exact: true }).isDisabled(), true);

  await teacher.getByLabel('نوع الجلسة').selectOption('vote');
  await teacher.getByLabel('سؤال التصويت').fill('ما الخيار الذي يطابق ناتج المسألة؟');
  await teacher.getByLabel('الإجابة الصحيحة (اختياري)').selectOption('b');
  await teacher.getByRole('button', { name: 'بدء الجلسة', exact: true }).click();
  const voteSession = teacher.getByRole('region', { name: 'تصويت البطاقات', exact: true });
  await voteSession.getByRole('combobox', { name: /طالب تجريبي/ }).selectOption('b');
  await voteSession.getByRole('button', { name: 'حفظ الرصد', exact: true }).click();
  await voteSession.getByText('حُفظ رصد الجلسة.', { exact: true }).waitFor();
  await voteSession.getByText(/نسبة الإجابات الصحيحة بين المشاركين.*١٠٠/).waitFor();
  assert.ok(await teacher.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  await teacher.emulateMedia({ media: 'print' });
  const printedVote = teacher.getByRole('article', { name: 'بطاقات التصويت', exact: true });
  assert.equal(await printedVote.locator('.classroom-vote-card').count(), 1);
  assert.equal(await printedVote.getByText('طالب تجريبي', { exact: true }).count(), 0);
  await teacher.emulateMedia({ media: 'screen' });
  await learner.goto(origin + '/school-life/classroom-tools');
  await learner.getByText('هذه الأدوات متاحة لمنسوبي متوسطة القادسية.', { exact: true }).waitFor();

  await manager.getByRole('link', { name: 'التعاميم والبريد', exact: true }).click();
  await manager.getByText('إنشاء تعميم', { exact: true }).click();
  const newNotice = manager.getByText('إنشاء تعميم', { exact: true }).locator('..');
  await newNotice.getByLabel('العنوان', { exact: true }).fill('موعد اللقاء المدرسي');
  await newNotice.getByLabel('يصل إلى', { exact: true }).selectOption('all');
  await newNotice.getByLabel('فصل الطلاب', { exact: true }).selectOption(JSON.stringify(['متوسط', '1']));
  await newNotice.getByLabel('نص التعميم', { exact: true }).fill('يبدأ اللقاء في الحصة الثانية.');
  await newNotice.getByLabel('آخر يوم للعرض (اختياري)', { exact: true }).fill(today);
  await newNotice.getByRole('button', { name: 'نشر التعميم', exact: true }).click();
  await manager.getByText('نُشر التعميم للفئة المختارة.', { exact: true }).waitFor();
  await newNotice.getByText('إنشاء تعميم', { exact: true }).click();

  await learner.getByRole('link', { name: 'التعاميم', exact: true }).click();
  await learner.getByRole('heading', { name: 'موعد اللقاء المدرسي', exact: true }).waitFor();
  assert.equal(await learner.getByRole('button', { name: 'تأكيد الاطلاع', exact: true }).count(), 0);
  assert.ok(await learner.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  await teacher.getByRole('link', { name: 'مركز المتابعة', exact: true }).click();
  await teacher.getByRole('link', { name: /١.*تعاميم لتأكيدها/ }).click();
  await teacher.getByText('بانتظار تأكيدك', { exact: true }).waitFor();
  assert.equal(await teacher.getByText('متابعة تأكيد الاطلاع', { exact: true }).count(), 0);
  await teacher.getByRole('button', { name: 'تأكيد الاطلاع', exact: true }).click();
  await teacher.getByText(/^تم الاطلاع ·/).waitFor();
  await manager.getByText('متابعة تأكيد الاطلاع', { exact: true }).click();
  await manager.getByText('أكّد الاطلاع ١ من ٢', { exact: true }).waitFor();
  await manager.getByText('تعديل التعميم', { exact: true }).click();
  const editNotice = manager.getByText('تعديل التعميم', { exact: true }).locator('..');
  await editNotice.getByLabel('نص التعميم', { exact: true }).fill('تم نقل اللقاء إلى الحصة الثالثة.');
  await editNotice.getByRole('button', { name: 'حفظ التعديل', exact: true }).click();
  await manager.getByText('حُفظ تعديل التعميم.', { exact: true }).waitFor();
  await manager.getByRole('paragraph').filter({ hasText: /^تم نقل اللقاء إلى الحصة الثالثة\.$/ }).waitFor();
  await teacher.reload();
  await teacher.getByRole('button', { name: 'تأكيد الاطلاع', exact: true }).waitFor();
  await manager.getByRole('button', { name: 'سحب التعميم', exact: true }).click();
  const withdraw = manager.getByRole('alertdialog', { name: 'سحب التعميم', exact: true });
  await withdraw.getByRole('button', { name: 'تأكيد السحب', exact: true }).click();
  await manager.getByText('سُحب التعميم من قائمة المستلمين.', { exact: true }).waitFor();
  await manager.getByText('أرشيف التعاميم (١)', { exact: true }).click();
  await manager.getByText('مسحوب', { exact: true }).waitFor();
  await learner.reload();
  await learner.getByText('لا توجد تعاميم منشورة حاليًا.', { exact: true }).waitFor();
  assert.equal(await learner.getByRole('heading', { name: 'موعد اللقاء المدرسي', exact: true }).count(), 0);

  await manager.getByRole('link', { name: 'الجدول والحضور', exact: true }).click();
  await manager.getByText('حسابات طلاب القادسية', { exact: true }).click();
  const pack = {
    schemaVersion: 'supabase_rls_v1', school: 'متوسطة القادسية بالخبر', counts: { profiles: 3 },
    tables: { profiles: [
      { role: 'teacher', staff_code: 't1', full_name: 'معلم من الحزمة' },
      { role: 'student', student_username: 'test1', class_code: '1-1', full_name: 'حساب اختبار' },
      { role: 'student', student_username: 'user234', class_code: '4-2', full_name: 'طالب من الحزمة' },
    ] },
  };
  const selectPack = (data) => manager.getByLabel('معاينة طلاب حزمة القادسية لايف').setInputFiles({
    name: 'qadisiyah_supabase_migration.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(data)),
  });
  await selectPack({ ...pack, school: 'مدرسة أخرى' });
  await manager.getByText(/تحقق من المدرسة ونسخة حزمة الترحيل/).waitFor();
  const importButton = manager.getByRole('button', { name: 'استيراد الحسابات', exact: true });
  assert.ok(await importButton.isDisabled());
  await selectPack(pack);
  await manager.getByText(/عدد الطلاب في المعاينة ١/).waitFor();
  assert.equal(await manager.getByLabel('كشف الحسابات').inputValue(), 'user234\tطالب من الحزمة\tالثاني متوسط\t4');
  assert.equal(await scalar('select count(*)::int result from public.school_student_aliases'), 0);
  await importButton.click();
  await manager.getByText(/عدد الحسابات الجديدة ١/).waitFor();
  await selectPack(pack);
  await importButton.click();
  await manager.getByText(/عدد الحسابات الجديدة ٠/).waitFor();
  assert.equal(await scalar('select count(*)::int result from public.school_student_aliases'), 1);
  const stored = await scalar('select status result from public.school_period_attendance where period_id=$1 and student_id=$2', [period, ids.student]);
  assert.equal(stored, 'late');
  const pointEntries = await scalar('select count(*)::int result from public.school_achievement_points where student_id=$1', [ids.student]);
  assert.equal(pointEntries, 1);
  await checkPortfolio(origin);
  await checkStaffImport(origin);
  await checkAcademicHistory(origin);
  await checkLiveObservations(origin);
  assert.deepEqual(accessIssues, [], 'WCAG checks failed');
  console.log('Verified printed year registers, teacher weights, custom evaluations, batch evaluation and undo, grade analysis, private certificates, classroom observations and year work, academic history import, staff import, portfolio review, archiving and private printing, staff follow-up, mobile student dashboard, grade percentages, period notification links, browser-to-SQL school workflows, classroom checks, workshop tracking, worksheet printing, and circular delivery, acknowledgment, and withdrawal.');
} finally {
  await browser?.close();
  await server?.close();
  await db.close();
}
