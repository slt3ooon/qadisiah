begin;

-- The teacher's observation register stays separate from published grade_records.
create table school_private.class_events (
  id bigint generated always as identity primary key,
  school_id uuid not null references public.schools on delete cascade,
  teacher_id uuid not null references public.teachers on delete cascade,
  student_id uuid not null references public.students on delete cascade,
  grade text not null,
  section text not null,
  subject text not null,
  day date not null,
  action text not null check(action in ('evaluate','award','withdraw','exam','undo')),
  code text,
  amount numeric,
  reverses bigint unique references school_private.class_events(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index class_events_subject on school_private.class_events(school_id,teacher_id,student_id,subject,day,id desc);
create index class_events_student on school_private.class_events(school_id,student_id,day);
alter table school_private.class_events enable row level security;
revoke all on school_private.class_events from public,anon,authenticated;

create function school_private.followup_weights() returns jsonb language sql immutable set search_path='' as $$
  select '{"correct":1,"miss":-1,"kept_by_heart":0.5,"not_mastered":-1,"mastered":2,
    "not_kept_by_heart":-1,"special":1.5,"kindly":1,"homework_done":0.5,"homework_fail":-0.5,
    "working_class":5,"applied_research":7,"crown":3,"document_check":1,"user_add":6,
    "clipboard_check":-1,"sleep":-5,"unreactive":-1,"forget_book":-0.5,"side_chats":-1,
    "seditious":-1,"mobile_use":-2}'::jsonb;
$$;

-- Each revision preserves the teacher's previous scale. Events retain the
-- amount entered at the time, while the live report uses current weights.
create table school_private.observation_scales (
  school_id uuid not null references public.schools on delete cascade,
  teacher_id uuid not null references public.teachers on delete cascade,
  revision integer not null check (revision>0),
  weights jsonb not null,
  labels jsonb not null,
  created_at timestamptz not null default now(),
  primary key (school_id,teacher_id,revision)
);
alter table school_private.observation_scales enable row level security;
revoke all on school_private.observation_scales from public,anon,authenticated;

create function school_private.followup_scale(sid uuid,tid uuid)
returns jsonb language sql stable set search_path='' as $$
  select coalesce((
    select jsonb_build_object('version',revision,'weights',weights,'labels',labels)
    from school_private.observation_scales where school_id=sid and teacher_id=tid
    order by revision desc limit 1
  ),jsonb_build_object('version',0,'weights',school_private.followup_weights(),'labels','{}'::jsonb));
$$;
revoke all on function school_private.followup_scale(uuid,uuid) from public,anon,authenticated;

-- If the school has not configured dates, explicitly show cumulative results.
create function school_private.followup_start(sid uuid,d date)
returns date language plpgsql stable set search_path='' as $$
declare cfg jsonb; span jsonb; first_day date; last_day date;
begin
  select value into cfg from public.school_settings where school_id=sid and key='terms_config';
  if jsonb_typeof(cfg)='string' then cfg:=(cfg#>>'{}')::jsonb; end if;
  for span in select value from jsonb_each(cfg->'dates') loop
    first_day:=nullif(span->>'startDate','')::date;
    last_day:=nullif(span->>'endDate','')::date;
    if d between first_day and last_day then return first_day; end if;
  end loop;
  return null;
exception when data_exception then return null;
end;
$$;

create function school_private.check_followup_teacher(v jsonb,g text,c text,sub text,d date)
returns void language plpgsql stable set search_path='' as $$
begin
  if v->>'brand' is distinct from 'qadisiyah' or v->>'role' is distinct from 'teacher'
    or not exists (
      select 1 from public.teachers t where t.id=(v->>'teacherId')::uuid and t.school_id=(v->>'schoolId')::uuid
        and t.is_approved and (g||'|'||c)=any(t.classes) and sub=any(t.subjects)
        and (t.teaching_pairs is null or (t.teaching_pairs->(g||'|'||c)) ? sub)
    ) then raise exception 'Class assignment required' using errcode='42501'; end if;
  if d is null or d not between date '2000-01-01' and (now() at time zone 'Asia/Riyadh')::date then
    raise exception 'Invalid day' using errcode='22023'; end if;
end;
$$;

create function school_private.followup_summary(sid uuid,tid uuid,st uuid,g text,c text,sub text,d date,first_day date)
returns jsonb language sql stable set search_path='' as $$
  with cfg as materialized (select school_private.followup_scale(sid,tid) as scale), scope as (
    select e.* from school_private.class_events e
    where e.school_id=sid and e.teacher_id=tid and e.student_id=st and e.subject=sub and e.grade=g and e.section=c
  ), active as (
    select e.* from scope e where e.day<=d and (first_day is null or e.day>=first_day) and e.action<>'undo'
      and not exists(select 1 from scope u where u.reverses=e.id)
  ), counts as (
    select code,count(*) as total,count(*) filter(where day=d) as daily,
      count(*)*((select scale from cfg)->'weights'->>code)::numeric as points,
      (select scale from cfg)->'labels'->>code as label
    from active where action='evaluate' group by code
  ), medals as (
    select distinct on (code) code,action from active where action in ('award','withdraw') order by code,day desc,id desc
  )
  select jsonb_build_object(
    'revision',coalesce((select max(id) from scope),0),
    'last',(select jsonb_build_object('action',action,'code',code,'amount',amount)
      from active where day=d order by id desc limit 1),
    'marks',coalesce((select jsonb_object_agg(code,jsonb_strip_nulls(jsonb_build_object('count',total,'daily',daily,'points',points,'label',label))) from counts),'{}'),
    'medals',coalesce((select jsonb_agg(code order by code) from medals where action='award'),'[]'),
    'exam',(select amount from active where action='exam' order by day desc,id desc limit 1)
  );
$$;

-- One receipt per group, with immutable links to the exact events it created.
create table school_private.followup_batch_events (
  event_id bigint primary key references school_private.class_events(id) on delete cascade,
  receipt uuid not null
);
create index followup_batch_receipt on school_private.followup_batch_events(receipt);
alter table school_private.followup_batch_events enable row level security;
revoke all on school_private.followup_batch_events from public,anon,authenticated;

create function school_private.latest_followup_batch(sid uuid,tid uuid,g text,c text,sub text,d date)
returns jsonb language sql stable set search_path='' as $$
  with entries as (
    select e.id,e.student_id,e.code,b.receipt,exists(
      select 1 from public.students s where s.id=e.student_id and s.school_id=sid and s.grade=g and s.class=c
    ) as enrolled from school_private.class_events e
      join school_private.followup_batch_events b on e.id=b.event_id
    where e.school_id=sid and e.teacher_id=tid and e.grade=g and e.section=c and e.subject=sub and e.day=d
  )
  select case when bool_and(enrolled) then jsonb_build_object('id',receipt,'code',code,'members',jsonb_object_agg(student_id,id)) end
  from entries group by receipt,code order by max(id) desc limit 1;
$$;
revoke all on function school_private.latest_followup_batch(uuid,uuid,text,text,text,date) from public,anon,authenticated;

create function school_private.class_followup(p_grade text,p_section text,p_subject text,p_day date)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  v jsonb:=public.school_live_profile();
  sid uuid:=(v->>'schoolId')::uuid;
  tid uuid:=(v->>'teacherId')::uuid;
  first_day date;
begin
  perform school_private.check_followup_teacher(v,p_grade,p_section,p_subject,p_day);
  first_day:=school_private.followup_start(sid,p_day);
  return school_private.followup_scale(sid,tid)||jsonb_build_object('start',first_day,'defaults',school_private.followup_weights(),
    'lastBatch',school_private.latest_followup_batch(sid,tid,p_grade,p_section,p_subject,p_day),
    'students',coalesce((
    select jsonb_agg(jsonb_build_object('id',s.id,'name',s.full_name,
      'absences',(select count(*) from public.attendance_records a where a.student_id=s.id
        and a.date<=p_day and (first_day is null or a.date>=first_day) and a.status in ('absent','excused')),
      'attendance',(select a.status from public.attendance_records a where a.student_id=s.id and a.date=p_day limit 1),
      'record',school_private.followup_summary(sid,tid,s.id,p_grade,p_section,p_subject,p_day,first_day))
      order by s.full_name,s.id)
    from public.students s where s.school_id=sid and s.grade=p_grade and s.class=p_section
  ),'[]'));
end;
$$;

-- The first request is a read-only preview. On confirmation, lock the
-- same teacher as the recording calls and recompute the impact server-side.
create function school_private.set_followup_weight(p_grade text,p_section text,p_subject text,p_day date,
  p_version integer,p_code text,p_label text,p_weight numeric,p_confirm jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  v jsonb:=public.school_live_profile();
  sid uuid:=(v->>'schoolId')::uuid;
  tid uuid:=(v->>'teacherId')::uuid;
  cfg jsonb;
  entry text:=p_code;
  label text:=btrim(regexp_replace(p_label,'[[:space:]]+',' ','g'));
  previous numeric;
  impact jsonb;
  custom_labels jsonb;
begin
  perform 1 from public.teachers where id=tid and school_id=sid for update;
  perform school_private.check_followup_teacher(v,p_grade,p_section,p_subject,p_day);
  cfg:=school_private.followup_scale(sid,tid);
  custom_labels:=cfg->'labels';
  if p_version is distinct from (cfg->>'version')::integer then
    raise exception 'Scale changed' using errcode='40001'; end if;
  if p_weight is null or p_weight not between -100 and 100 or mod(p_weight,0.5)<>0 then
    raise exception 'Invalid weight' using errcode='22023'; end if;
  if entry is null then
    if label is null or length(label) not between 1 and 50
       or label ~ U&'[[:cntrl:]\200B-\200F\202A-\202E\2066-\2069]' or label !~ '[[:alnum:]ء-ي]' then
      raise exception 'Invalid evaluation label' using errcode='22023'; end if;
    if lower(label) in (select lower(value) from jsonb_each_text(custom_labels))
       or label=any(array['صحيح','خطأ','ممتاز','لم يتقن','حفظ أو إتقان','لم يحفظ','مميز','مؤدب',
       'حل الواجب','لم يحل الواجب','نشاط صفي','بحث وتطبيق','تاج التميز','ملف مكتمل','مبادرة إضافية',
       'ملاحظة سلوكية','نوم في الحصة','غير متفاعل','نسي الكتاب','أحاديث جانبية','إثارة فوضى','استخدام الجوال']) then
      raise exception 'Duplicate evaluation' using errcode='23505'; end if;
  else
    if label is not null or not ((cfg->'weights') ? entry) then
      raise exception 'Invalid evaluation' using errcode='22023'; end if;
    previous:=(cfg->'weights'->>entry)::numeric;
    if previous=p_weight then raise exception 'Unchanged weight' using errcode='22023'; end if;
  end if;
  select jsonb_build_object('version',p_version,'code',entry,'label',label,'before',previous,'after',p_weight,
    'students',count(distinct e.student_id),'events',count(*),'last',max(e.id))
  into impact from school_private.class_events e
    where e.school_id=sid and e.teacher_id=tid and e.action='evaluate' and e.code=entry
      and not exists(select 1 from school_private.class_events u where u.reverses=e.id);
  if p_confirm is null then return impact; end if;
  if p_confirm is distinct from impact then raise exception 'Impact changed' using errcode='40001'; end if;
  if entry is null then
    entry:='custom_'||gen_random_uuid()::text;
    custom_labels:=custom_labels||jsonb_build_object(entry,label);
  end if;
  insert into school_private.observation_scales(school_id,teacher_id,revision,weights,labels)
    values(sid,tid,p_version+1,(cfg->'weights')||jsonb_build_object(entry,p_weight),custom_labels);
  return school_private.class_followup(p_grade,p_section,p_subject,p_day);
end;
$$;

create function public.school_set_followup_weight(p_grade text,p_section text,p_subject text,p_day date,
  p_version integer,p_code text,p_label text,p_weight numeric,p_confirm jsonb)
returns jsonb language sql security invoker set search_path=''
as $$ select school_private.set_followup_weight(p_grade,p_section,p_subject,p_day,p_version,p_code,p_label,p_weight,p_confirm) $$;
revoke all on function school_private.set_followup_weight(text,text,text,date,integer,text,text,numeric,jsonb),
  public.school_set_followup_weight(text,text,text,date,integer,text,text,numeric,jsonb) from public,anon,authenticated;
grant execute on function school_private.set_followup_weight(text,text,text,date,integer,text,text,numeric,jsonb),
  public.school_set_followup_weight(text,text,text,date,integer,text,text,numeric,jsonb) to authenticated;

create function school_private.record_followup(p_grade text,p_section text,p_subject text,p_day date,p_student uuid,
  p_revision bigint,p_action text,p_code text,p_exam numeric,p_version integer default 0)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  v jsonb:=public.school_live_profile();
  sid uuid:=(v->>'schoolId')::uuid;
  tid uuid:=(v->>'teacherId')::uuid;
  first_day date;
  snapshot jsonb;
  cfg jsonb;
  amount numeric;
  undo_id bigint;
begin
  perform 1 from public.teachers where id=tid and school_id=sid for share;
  perform school_private.check_followup_teacher(v,p_grade,p_section,p_subject,p_day);
  perform 1 from public.students where id=p_student and school_id=sid and grade=p_grade and class=p_section for share;
  if not found then raise exception 'Class member required' using errcode='42501'; end if;
  perform pg_advisory_xact_lock(hashtextextended(tid::text||p_student::text||p_subject,5));
  first_day:=school_private.followup_start(sid,p_day);
  cfg:=school_private.followup_scale(sid,tid);
  if p_version is distinct from (cfg->>'version')::integer then
    raise exception 'Scale changed' using errcode='40001'; end if;
  snapshot:=school_private.followup_summary(sid,tid,p_student,p_grade,p_section,p_subject,p_day,first_day);
  if p_revision is distinct from (snapshot->>'revision')::bigint then
    raise exception 'Record changed' using errcode='40001'; end if;
  if p_action='evaluate' and (cfg->'weights') ? p_code and p_exam is null then
    amount:=(cfg->'weights'->>p_code)::numeric;
  elsif p_action in ('award','withdraw') and p_code in ('star_of_the_week','calligraphy','reading','distinguished')
    and p_exam is null and ((snapshot->'medals') ? p_code)=(p_action='withdraw') then
    amount:=case when p_action='award' then 3.5 else -3.5 end;
  elsif p_action='exam' and p_exam between 0 and 20 and p_exam=round(p_exam,2) and p_code is null then
    amount:=p_exam;
  elsif p_action='undo' and p_code is null and p_exam is null then
    select e.id into undo_id from school_private.class_events e
      where e.school_id=sid and e.teacher_id=tid and e.student_id=p_student and e.grade=p_grade
        and e.section=p_section and e.subject=p_subject and e.day=p_day and e.action<>'undo'
        and not exists(select 1 from school_private.class_events u where u.reverses=e.id)
      order by e.id desc limit 1;
    if undo_id is null then raise exception 'Nothing to undo' using errcode='22023'; end if;
  else raise exception 'Invalid observation' using errcode='22023'; end if;
  insert into school_private.class_events(school_id,teacher_id,student_id,grade,section,subject,day,action,code,amount,reverses)
    values(sid,tid,p_student,p_grade,p_section,p_subject,p_day,p_action,p_code,amount,undo_id);
  return school_private.followup_summary(sid,tid,p_student,p_grade,p_section,p_subject,p_day,first_day);
end;
$$;

-- The client supplies an explicit student -> revision map for a new batch.
-- Undo uses only a receipt, never a client-supplied subset of the original group.
create function school_private.batch_followup(p_grade text,p_section text,p_subject text,p_day date,
  p_members jsonb,p_code text,p_undo uuid,p_version integer default 0)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  v jsonb:=public.school_live_profile();
  sid uuid:=(v->>'schoolId')::uuid;
  tid uuid:=(v->>'teacherId')::uuid;
  receipt uuid:=gen_random_uuid();
  previous jsonb;
  item record;
  result jsonb;
begin
  perform 1 from public.teachers where id=tid and school_id=sid for share;
  perform school_private.check_followup_teacher(v,p_grade,p_section,p_subject,p_day);
  perform pg_advisory_xact_lock(hashtextextended(tid::text||p_grade||p_section||p_subject||p_day::text,6));
  if p_undo is not null then
    previous:=school_private.latest_followup_batch(sid,tid,p_grade,p_section,p_subject,p_day);
    if p_members is not null or p_code is not null or (previous->>'id')::uuid is distinct from p_undo then
      raise exception 'Record changed' using errcode='40001'; end if;
    p_members:=previous->'members';
  elsif p_code is null then
    raise exception 'Invalid observation' using errcode='22023';
  end if;
  if jsonb_typeof(p_members) is distinct from 'object' or p_members='{}'::jsonb then
    raise exception 'Invalid selection' using errcode='22023'; end if;
  -- Lock students in deterministic order and reuse single-entry validation.
  -- Any mismatch aborts the entire statement, including already processed students.
  for item in select key::uuid as student,value from jsonb_each(p_members) order by key::uuid loop
    if jsonb_typeof(item.value)<>'number' or item.value::text !~ '^[0-9]{1,18}$' then
      raise exception 'Invalid revision' using errcode='22023'; end if;
    result:=school_private.record_followup(p_grade,p_section,p_subject,p_day,item.student,item.value::text::bigint,
      case when p_undo is null then 'evaluate' else 'undo' end,p_code,null,p_version);
    if p_undo is null then
      insert into school_private.followup_batch_events(event_id,receipt) values((result->>'revision')::bigint,receipt);
    end if;
  end loop;
  return school_private.class_followup(p_grade,p_section,p_subject,p_day);
end;
$$;

create function public.school_batch_followup(p_grade text,p_section text,p_subject text,p_day date,
  p_members jsonb,p_code text,p_undo uuid,p_version integer default 0)
returns jsonb language sql security invoker set search_path=''
as $$ select school_private.batch_followup(p_grade,p_section,p_subject,p_day,p_members,p_code,p_undo,p_version) $$;
revoke all on function school_private.batch_followup(text,text,text,date,jsonb,text,uuid,integer),
  public.school_batch_followup(text,text,text,date,jsonb,text,uuid,integer) from public,anon,authenticated;
grant execute on function school_private.batch_followup(text,text,text,date,jsonb,text,uuid,integer),
  public.school_batch_followup(text,text,text,date,jsonb,text,uuid,integer) to authenticated;

create function school_private.student_followup()
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  v jsonb:=public.school_live_profile();
  sid uuid:=(v->>'schoolId')::uuid;
  st uuid:=(v->>'studentId')::uuid;
  d date:=(now() at time zone 'Asia/Riyadh')::date;
  first_day date;
begin
  if v->>'brand' is distinct from 'qadisiyah' or v->>'role' is distinct from 'student' or st is null then
    raise exception 'Student required' using errcode='42501'; end if;
  first_day:=school_private.followup_start(sid,d);
  return jsonb_build_object('start',first_day,'subjects',coalesce((
    select jsonb_agg(jsonb_build_object('teacher',t.full_name,'subject',x.subject,'record',
      school_private.followup_summary(sid,t.id,st,v->>'grade',v->>'section',x.subject,d,first_day)-'revision'-'last')
      order by x.subject,t.full_name,t.id)
    from (select distinct e.teacher_id,e.subject from school_private.class_events e
      where e.school_id=sid and e.student_id=st and e.grade=v->>'grade' and e.section=v->>'section'
        and e.day<=d and (first_day is null or e.day>=first_day) and e.action<>'undo'
        and not exists(select 1 from school_private.class_events u where u.reverses=e.id)
    ) x join public.teachers t on t.id=x.teacher_id and t.school_id=sid
  ),'[]'));
end;
$$;

create function public.school_class_followup(p_grade text,p_section text,p_subject text,p_day date)
returns jsonb language sql stable security invoker set search_path=''
as $$ select school_private.class_followup(p_grade,p_section,p_subject,p_day) $$;
create function public.school_record_followup(p_grade text,p_section text,p_subject text,p_day date,p_student uuid,
  p_revision bigint,p_action text,p_code text,p_exam numeric,p_version integer default 0)
returns jsonb language sql security invoker set search_path=''
as $$ select school_private.record_followup(p_grade,p_section,p_subject,p_day,p_student,p_revision,p_action,p_code,p_exam,p_version) $$;
create function public.school_student_followup()
returns jsonb language sql stable security invoker set search_path=''
as $$ select school_private.student_followup() $$;

revoke all on function school_private.followup_weights(),school_private.followup_start(uuid,date),
  school_private.followup_summary(uuid,uuid,uuid,text,text,text,date,date),
  school_private.check_followup_teacher(jsonb,text,text,text,date) from public,anon,authenticated;
revoke all on function school_private.class_followup(text,text,text,date),
  school_private.record_followup(text,text,text,date,uuid,bigint,text,text,numeric,integer),school_private.student_followup(),
  public.school_class_followup(text,text,text,date),public.school_record_followup(text,text,text,date,uuid,bigint,text,text,numeric,integer),
  public.school_student_followup() from public,anon,authenticated;
grant execute on function school_private.class_followup(text,text,text,date),
  school_private.record_followup(text,text,text,date,uuid,bigint,text,text,numeric,integer),school_private.student_followup(),
  public.school_class_followup(text,text,text,date),public.school_record_followup(text,text,text,date,uuid,bigint,text,text,numeric,integer),
  public.school_student_followup() to authenticated;

commit;
