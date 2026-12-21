begin;

create table public.school_classwork (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  author_id uuid references auth.users(id) on delete set null,
  kind text not null check (kind in ('assignment','quiz','lesson','plan')),
  grade text not null,
  section text not null,
  subject text not null check (length(btrim(subject)) between 1 and 100),
  title text not null check (length(btrim(title)) between 1 and 160),
  instructions text not null check (length(btrim(instructions)) between 1 and 8000),
  due_at timestamptz,
  prerequisite_id uuid references public.school_classwork(id) on delete restrict,
  questions jsonb not null default '[]',
  published_at timestamptz,
  created_at timestamptz not null default now(),
  check (kind = 'lesson' or prerequisite_id is null)
);
create index school_classwork_list_idx on public.school_classwork (school_id, grade, section, published_at);
create index school_classwork_prerequisite_idx on public.school_classwork (prerequisite_id)
where prerequisite_id is not null;

create table public.school_classwork_submissions (
  work_id uuid not null references public.school_classwork(id) on delete restrict,
  student_id uuid not null references public.students(id) on delete cascade,
  response text,
  answers jsonb,
  score smallint check (score between 0 and 100),
  submitted_at timestamptz not null default now(),
  primary key(work_id, student_id)
);
create index school_classwork_submissions_student_idx on public.school_classwork_submissions(student_id);

create table public.school_achievement_points (
  award_id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  work_id uuid references public.school_classwork(id) on delete restrict,
  awarded_by uuid references auth.users(id) on delete set null,
  points integer not null check (points between 1 and 20),
  reason text not null check (length(btrim(reason)) between 1 and 160),
  awarded_at timestamptz not null default now(),
  unique(work_id, student_id)
);
create index school_achievement_points_student_idx on public.school_achievement_points(student_id, awarded_at desc);

alter table public.school_classwork enable row level security;
alter table public.school_classwork_submissions enable row level security;
alter table public.school_achievement_points enable row level security;
revoke all on public.school_classwork, public.school_classwork_submissions, public.school_achievement_points from public, anon, authenticated;

create function public.school_live_teaches(
  v jsonb, p_grade text, p_section text, p_subject text default null
) returns boolean
language sql stable security definer set search_path = ''
as $$
  select v is not null and (
    coalesce((v->>'canManage')::boolean, false) or v->>'role' = 'teacher' and exists (
      select 1 from public.teachers t
      where t.id = (v->>'teacherId')::uuid and t.school_id = (v->>'schoolId')::uuid and t.is_approved
        and (
          (p_grade || '|' || p_section = any(t.classes) and (p_subject is null or p_subject = any(t.subjects)))
          or exists (select 1 from public.school_periods p
            where p.teacher_id = t.id and p.grade = p_grade and p.section = p_section and (p_subject is null or p.subject = p_subject))
        )
    )
  );
$$;

create function public.school_learning_list()
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare v jsonb := public.school_live_profile(); sid uuid := (v->>'schoolId')::uuid;
  student uuid := (v->>'studentId')::uuid;
begin
  if sid is null then raise exception 'School membership required' using errcode = '42501'; end if;
  return jsonb_build_object(
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', w.id, 'kind', w.kind, 'title', w.title, 'subject', w.subject,
        'instructions', case when student is null or w.prerequisite_id is null or exists (
          select 1 from public.school_classwork_submissions pre
          where pre.work_id = w.prerequisite_id and pre.student_id = student and pre.score >= 70
        ) then w.instructions else '' end, 'grade', w.grade, 'section', w.section,
        'publishedAt', w.published_at, 'dueAt', w.due_at, 'prerequisiteId', w.prerequisite_id,
        'submissionCount', case when student is null then (select count(*) from public.school_classwork_submissions s where s.work_id = w.id) end,
        'ungradedCount', case when student is null and w.kind='assignment' then (
          select count(*) from public.school_classwork_submissions s where s.work_id=w.id and s.score is null
        ) end,
        'submittedAt', mine.submitted_at, 'score', mine.score, 'response', mine.response,
        'locked', student is not null and w.prerequisite_id is not null and not exists (
          select 1 from public.school_classwork_submissions pre
          where pre.work_id = w.prerequisite_id and pre.student_id = student and pre.score >= 70
        ),
        'questions', case when student is null or (w.prerequisite_id is null or exists (
          select 1 from public.school_classwork_submissions pre
          where pre.work_id = w.prerequisite_id and pre.student_id = student and pre.score >= 70
        )) then coalesce((
          select jsonb_agg(case when student is null then q else q - 'answer' end order by idx)
          from jsonb_array_elements(w.questions) with ordinality as question(q, idx)
        ), '[]'::jsonb) else '[]'::jsonb end
      ) order by w.created_at desc)
      from (
        select item.* from public.school_classwork item
        where item.school_id = sid and (
          student is not null and item.kind <> 'plan' and item.published_at is not null
            and (item.grade, item.section) = (v->>'grade',v->>'section')
          or student is null and public.school_live_teaches(v,item.grade,item.section,item.subject)
        )
        order by item.created_at desc limit 150
      ) w
      left join public.school_classwork_submissions mine on mine.work_id = w.id and mine.student_id = student
    ), '[]'::jsonb),
    'targets', case when student is null then coalesce((
      select jsonb_agg(jsonb_build_object('grade', grade, 'section', section, 'subject', subject) order by grade, section, subject)
      from (
        select p.grade, p.section, p.subject
        from public.school_periods p
        where p.school_id = sid and public.school_live_teaches(v,p.grade,p.section,p.subject)
        union
        select st.grade, st.class, sub.subject from public.teachers t
        join public.students st on st.school_id = t.school_id and (st.grade || '|' || st.class) = any(t.classes)
        cross join lateral unnest(t.subjects) sub(subject)
        where t.school_id = sid and t.is_approved and (t.id = (v->>'teacherId')::uuid or (v->>'canManage')::boolean)
      ) assignments
    ), '[]'::jsonb) else '[]'::jsonb end,
    'points', coalesce((select sum(p.points) from public.school_achievement_points p where p.school_id = sid and p.student_id = student),0),
    'leaders', case when student is not null then coalesce((
      select jsonb_agg(jsonb_build_object('name', l.full_name, 'points', l.points) order by l.points desc, l.full_name)
      from (
        select st.full_name, sum(p.points) as points
        from public.school_achievement_points p join public.students st on st.id = p.student_id
        where p.school_id = sid and st.school_id = sid
          and (st.grade,st.class) = (v->>'grade',v->>'section')
          and (p.awarded_at at time zone 'Asia/Riyadh')::date >=
            (now() at time zone 'Asia/Riyadh')::date - extract(dow from now() at time zone 'Asia/Riyadh')::integer
        group by st.id, st.full_name order by points desc, st.full_name limit 5
      ) l
    ), '[]'::jsonb) else '[]'::jsonb end
  );
end;
$$;

create function public.school_learning_answer_valid(q jsonb, answer jsonb)
returns boolean
language plpgsql immutable set search_path = ''
as $$
declare kind text := coalesce(q->>'kind','choice'); options integer;
begin
  if kind = 'fill' then
    return jsonb_typeof(answer) = 'string' and coalesce(length(btrim(answer #>> '{}')),0) between 1 and 200;
  end if;
  if jsonb_typeof(q->'options') is distinct from 'array' then return false; end if;
  options := jsonb_array_length(q->'options');
  if kind = 'choice' then
    return case when answer #>> '{}' ~ '^[0-5]$' and jsonb_typeof(answer) = 'number'
      then (answer #>> '{}')::int < options else false end;
  end if;
  if kind not in ('order','match') or jsonb_typeof(answer) is distinct from 'array' then return false; end if;
  return jsonb_array_length(answer)=options
    and not exists (select 1 from jsonb_array_elements(answer) v
      where case when v #>> '{}' ~ '^[0-5]$' and jsonb_typeof(v)='number'
        then (v #>> '{}')::int >= options else true end)
    and (select count(distinct v) from jsonb_array_elements(answer) v) = options;
end;
$$;

create function public.school_learning_create(
  p_kind text, p_grade text, p_section text, p_subject text, p_title text,
  p_instructions text, p_due timestamptz, p_prerequisite uuid, p_questions jsonb, p_draft uuid default null
)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare v jsonb := public.school_live_profile(); sid uuid := (v->>'schoolId')::uuid;
  result uuid; q jsonb;
begin
  if sid is null or not public.school_live_teaches(v,p_grade,p_section,p_subject) then
    raise exception 'Teaching assignment required' using errcode = '42501';
  end if;
  if p_kind is null or p_kind not in ('assignment','quiz','lesson','plan')
    or jsonb_typeof(p_questions) is distinct from 'array' then
    raise exception 'Invalid learning item' using errcode = '22023';
  end if;
  if (p_kind in ('quiz','lesson') and jsonb_array_length(p_questions) not between 1 and 20)
    or (p_kind in ('assignment','plan') and jsonb_array_length(p_questions) <> 0) then
    raise exception 'Invalid question count' using errcode = '22023';
  end if;
  for q in select value from jsonb_array_elements(p_questions) loop
    if coalesce(length(btrim(q->>'prompt')),0) not between 1 and 500
      or not coalesce(public.school_learning_answer_valid(q,q->'answer'),false) then
      raise exception 'Invalid question' using errcode = '22023';
    end if;
    if coalesce(q->>'kind','choice') <> 'fill' then
      if jsonb_array_length(q->'options') not between 2 and 6 or exists (
        select 1 from jsonb_array_elements(q->'options') o where jsonb_typeof(o)<>'string'
          or length(btrim(o #>> '{}')) not between 1 and 200
      ) then raise exception 'Invalid answer choices' using errcode = '22023'; end if;
    end if;
    if q->>'kind'='match' then
      if jsonb_typeof(q->'prompts') is distinct from 'array' then
        raise exception 'Invalid matching prompts' using errcode = '22023';
      end if;
      if jsonb_array_length(q->'prompts')<>jsonb_array_length(q->'options') or exists (
        select 1 from jsonb_array_elements(q->'prompts') as option_value(label) where jsonb_typeof(option_value.label)<>'string'
          or length(btrim(option_value.label #>> '{}')) not between 1 and 200
      ) then raise exception 'Invalid matching prompts' using errcode = '22023'; end if;
    end if;
  end loop;
  if p_prerequisite is not null and (p_kind <> 'lesson' or not exists (
    select 1 from public.school_classwork w where w.id = p_prerequisite and w.school_id = sid and w.kind = 'lesson'
      and (w.grade,w.section,w.subject) = (p_grade,p_section,p_subject) and w.published_at is not null
  )) then raise exception 'Invalid prerequisite' using errcode = '22023'; end if;
  if p_draft is null then
    insert into public.school_classwork(school_id, author_id, kind, grade, section, subject, title, instructions, due_at, prerequisite_id, questions)
    values(sid, auth.uid(), p_kind, p_grade, p_section, p_subject, btrim(p_title), btrim(p_instructions), p_due, p_prerequisite, p_questions)
    returning id into result;
  else
    update public.school_classwork w set kind=p_kind, grade=p_grade, section=p_section, subject=p_subject,
      title=btrim(p_title), instructions=btrim(p_instructions), due_at=p_due, prerequisite_id=p_prerequisite, questions=p_questions
    where w.id=p_draft and w.school_id=sid and w.published_at is null
      and public.school_live_teaches(v,w.grade,w.section,w.subject)
    returning id into result;
    if not found then raise exception 'Draft is unavailable for editing' using errcode = '42501'; end if;
  end if;
  return result;
end;
$$;

create function public.school_learning_publish(p_work_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare v jsonb := public.school_live_profile();
begin
  update public.school_classwork w set published_at = coalesce(w.published_at, now())
  where w.id = p_work_id and w.school_id = (v->>'schoolId')::uuid and public.school_live_teaches(v,w.grade,w.section,w.subject);
  if not found then raise exception 'Teaching assignment required' using errcode = '42501'; end if;
end;
$$;

create function public.school_learning_submit(p_work_id uuid, p_response text, p_answers jsonb)
returns smallint
language plpgsql security definer set search_path = ''
as $$
declare v jsonb := public.school_live_profile(); sid uuid := (v->>'schoolId')::uuid;
  student uuid := (v->>'studentId')::uuid; w public.school_classwork%rowtype;
  calculated smallint; correct integer; awarded integer; changed integer;
begin
  if sid is null or student is null or v->>'role' <> 'student' then
    raise exception 'Student account required' using errcode = '42501';
  end if;
  select * into w from public.school_classwork where id = p_work_id and school_id = sid
    and (grade,section) = (v->>'grade',v->>'section') and published_at is not null and kind <> 'plan';
  if not found or w.kind <> 'lesson' and w.due_at < now() then
    raise exception 'This item is closed or unavailable' using errcode = '22023';
  end if;
  if w.prerequisite_id is not null and not exists (
    select 1 from public.school_classwork_submissions a where a.work_id = w.prerequisite_id
      and a.student_id = student and a.score >= 70
  ) then raise exception 'Complete the previous lesson' using errcode = '22023'; end if;
  if w.kind = 'assignment' then
    if length(coalesce(btrim(p_response),'')) not between 1 and 5000 then
      raise exception 'Enter a response' using errcode = '22023';
    end if;
    p_answers := null;
    awarded := 5;
  else
    if jsonb_typeof(p_answers) is distinct from 'array' then
      raise exception 'Invalid answers' using errcode = '22023';
    end if;
    if jsonb_array_length(p_answers) <> jsonb_array_length(w.questions) or exists (
      select 1 from jsonb_array_elements(w.questions) with ordinality as q(question,idx)
      where not coalesce(public.school_learning_answer_valid(question,p_answers->((idx-1)::int)),false)
    ) then raise exception 'Answer every question' using errcode = '22023'; end if;
    select count(*) into correct from jsonb_array_elements(w.questions) with ordinality as q(question,idx)
    where case when question->>'kind'='fill' then
      lower(regexp_replace(btrim(question->>'answer'),'[[:space:]]+',' ','g'))
        = lower(regexp_replace(btrim(p_answers->>((idx-1)::int)),'[[:space:]]+',' ','g'))
      else question->'answer' = p_answers->((idx-1)::int) end;
    calculated := round(100.0*correct/jsonb_array_length(w.questions));
    p_response := null;
    awarded := case when w.kind = 'quiz' then round(calculated * 0.2) when calculated >= 70 then 10 else 0 end;
  end if;
  insert into public.school_classwork_submissions as answers(work_id, student_id, response, answers, score)
  values(w.id, student, btrim(p_response), p_answers, calculated)
  on conflict(work_id, student_id) do update
  set answers = excluded.answers, score = excluded.score, submitted_at = now()
  where w.kind = 'lesson' and (answers.score is null or excluded.score > answers.score);
  get diagnostics changed = row_count;
  if changed = 0 then
    select score into calculated from public.school_classwork_submissions where work_id = w.id and student_id = student;
    return calculated;
  end if;
  if awarded > 0 then
    insert into public.school_achievement_points(school_id, student_id, work_id, points, reason)
    values(sid, student, w.id, awarded, w.title)
    on conflict(work_id, student_id) do nothing;
  end if;
  return calculated;
end;
$$;

create function public.school_learning_results(p_work_id uuid)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare v jsonb := public.school_live_profile(); w public.school_classwork%rowtype;
begin
  select * into w from public.school_classwork where id = p_work_id and school_id = (v->>'schoolId')::uuid;
  if not found or not public.school_live_teaches(v,w.grade,w.section,w.subject) then
    raise exception 'Teaching assignment required' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('studentId', st.id, 'name', st.full_name, 'submittedAt', s.submitted_at, 'response', s.response, 'score', s.score)
      order by st.full_name, st.id)
    from public.students st left join public.school_classwork_submissions s on st.id = s.student_id and s.work_id = w.id
    where st.school_id = w.school_id and (st.grade,st.class) = (w.grade,w.section)
  ), '[]'::jsonb);
end;
$$;

create function public.school_learning_mark(p_work_id uuid, p_student_id uuid, p_score smallint)
returns void
language plpgsql security definer set search_path = ''
as $$
declare v jsonb := public.school_live_profile(); w public.school_classwork%rowtype;
begin
  select * into w from public.school_classwork where id = p_work_id and school_id = (v->>'schoolId')::uuid and kind = 'assignment';
  if not found or not public.school_live_teaches(v,w.grade,w.section,w.subject) then
    raise exception 'Teaching assignment required' using errcode = '42501';
  end if;
  if p_score is null or p_score not between 0 and 100 then raise exception 'Invalid score' using errcode = '22023'; end if;
  update public.school_classwork_submissions set score = p_score where work_id = w.id and student_id = p_student_id;
  if not found then raise exception 'No submitted assignment' using errcode = '22023'; end if;
end;
$$;

create function public.school_learning_award(p_work_id uuid, p_student_id uuid, p_reason text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare v jsonb := public.school_live_profile(); w public.school_classwork%rowtype;
begin
  select * into w from public.school_classwork where id = p_work_id and school_id = (v->>'schoolId')::uuid;
  if not found or not public.school_live_teaches(v,w.grade,w.section,w.subject) or not exists (
    select 1 from public.students st where st.id = p_student_id and st.school_id = w.school_id
      and (st.grade,st.class) = (w.grade,w.section)
  ) then raise exception 'Teaching assignment required' using errcode = '42501'; end if;
  insert into public.school_achievement_points(school_id, student_id, awarded_by, points, reason)
  values(w.school_id,p_student_id,auth.uid(),5,btrim(p_reason));
end;
$$;

create function public.school_parent_classwork(p_code text)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare student public.students%rowtype;
begin
  if p_code is null or p_code !~ '^[0-9a-f]{64}$' then return null; end if;
  select s.* into student from public.school_parent_access p
  join public.students s on s.id = p.student_id
  where p.code_hash = sha256(convert_to(p_code,'UTF8')) and p.expires_at > now();
  if not found then return null; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('title', a.title, 'subject', a.subject, 'dueAt', a.due_at,
      'submittedAt', a.submitted_at) order by a.created_at desc)
    from (
      select w.title, w.subject, w.due_at, w.created_at, submission.submitted_at
      from public.school_classwork w
      left join public.school_classwork_submissions submission on submission.work_id = w.id and submission.student_id = student.id
      where w.school_id = student.school_id and (w.grade,w.section) = (student.grade,student.class)
        and w.kind = 'assignment' and w.published_at is not null
      order by w.created_at desc limit 25
    ) a
  ), '[]'::jsonb);
end;
$$;

revoke all on function public.school_live_teaches(jsonb,text,text,text), public.school_learning_answer_valid(jsonb,jsonb) from public, anon, authenticated;
revoke all on function public.school_learning_list(), public.school_learning_publish(uuid),
  public.school_learning_create(text,text,text,text,text,text,timestamptz,uuid,jsonb,uuid),
  public.school_learning_submit(uuid,text,jsonb), public.school_learning_results(uuid), public.school_learning_mark(uuid,uuid,smallint),
  public.school_learning_award(uuid,uuid,text), public.school_parent_classwork(text) from public, anon, authenticated;
grant execute on function public.school_learning_list(), public.school_learning_publish(uuid),
  public.school_learning_create(text,text,text,text,text,text,timestamptz,uuid,jsonb,uuid),
  public.school_learning_submit(uuid,text,jsonb), public.school_learning_results(uuid), public.school_learning_mark(uuid,uuid,smallint),
  public.school_learning_award(uuid,uuid,text) to authenticated;
grant execute on function public.school_parent_classwork(text) to anon, authenticated;

commit;
