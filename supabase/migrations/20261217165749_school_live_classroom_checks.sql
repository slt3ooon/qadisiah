begin;

create table public.school_classroom_checks (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('exit','vote')),
  grade text not null,
  section text not null,
  subject text not null check (length(subject) between 1 and 100),
  prompt text not null check (length(prompt) between 1 and 300),
  correct_choice text check (correct_choice is null or (kind='vote' and correct_choice in ('a','b','c','d'))),
  created_at timestamptz not null default now(),
  closed_at timestamptz
);
create index school_classroom_checks_owner_idx on public.school_classroom_checks(school_id,owner_id,created_at desc);

create table public.school_classroom_check_roster (
  check_id uuid not null references public.school_classroom_checks(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  card_number integer not null check(card_number>0),
  response text check(response in ('full','partial','help','a','b','c','d')),
  primary key (check_id,student_id),
  unique (check_id,card_number)
);

alter table public.school_classroom_checks enable row level security;
alter table public.school_classroom_check_roster enable row level security;
revoke all on public.school_classroom_checks, public.school_classroom_check_roster from public, anon, authenticated;

create function public.school_classroom_check_summary(p_check public.school_classroom_checks)
returns jsonb
language sql stable set search_path = ''
as $$
  select jsonb_build_object('id', p_check.id, 'kind', p_check.kind, 'grade', p_check.grade,
    'section', p_check.section, 'subject', p_check.subject, 'prompt', p_check.prompt,
    'correctChoice', p_check.correct_choice, 'createdAt', p_check.created_at, 'closedAt', p_check.closed_at);
$$;

create function public.school_classroom_checks_list()
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  viewer jsonb := public.school_live_profile();
  school uuid := (viewer->>'schoolId')::uuid;
begin
  if coalesce(viewer->>'brand','') <> 'qadisiyah' or coalesce(viewer->>'role','') not in ('teacher','principal') then
    raise exception 'Qadisiyah staff account required' using errcode = '42501';
  end if;
  return coalesce((select jsonb_agg(public.school_classroom_check_summary(c) order by c.created_at desc, c.id)
    from (select c.* from public.school_classroom_checks c
        where c.school_id=school and c.owner_id=auth.uid()
          and public.school_live_teaches(viewer,c.grade,c.section,c.subject)
        order by c.created_at desc, c.id limit 100) c), '[]'::jsonb);
end;
$$;

create function public.school_classroom_check_start(
  p_kind text, p_grade text, p_section text, p_subject text, p_prompt text, p_correct text
)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  viewer jsonb := public.school_live_profile();
  school uuid := (viewer->>'schoolId')::uuid;
  check_id uuid;
begin
  if coalesce(viewer->>'brand','') <> 'qadisiyah' or coalesce(viewer->>'role','') not in ('teacher','principal')
    or not coalesce(public.school_live_teaches(viewer,p_grade,p_section,p_subject),false) then
    raise exception 'Teaching assignment required' using errcode = '42501';
  end if;
  if p_kind is null or p_kind not in ('exit','vote') or length(coalesce(btrim(p_prompt),'')) not between 1 and 300
    or (p_correct is not null and (p_kind <> 'vote' or p_correct not in ('a','b','c','d'))) then
    raise exception 'Invalid classroom check' using errcode = '22023';
  end if;
  insert into public.school_classroom_checks(school_id,owner_id,kind,grade,section,subject,prompt,correct_choice)
    values(school,auth.uid(),p_kind,p_grade,p_section,p_subject,btrim(p_prompt),p_correct) returning id into check_id;
  insert into public.school_classroom_check_roster(check_id,student_id,card_number)
    select check_id,s.id,row_number() over (order by s.full_name,s.id)::integer
    from public.students s where s.school_id=school and s.grade=p_grade and s.class=p_section;
  if not found then raise exception 'Choose a class with a roster' using errcode = '22023'; end if;
  return check_id;
end;
$$;

create function public.school_classroom_check_view(p_check_id uuid)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  viewer jsonb := public.school_live_profile();
  current_check public.school_classroom_checks%rowtype;
begin
  select * into current_check from public.school_classroom_checks c
    where c.id=p_check_id and c.school_id=(viewer->>'schoolId')::uuid and c.owner_id=auth.uid();
  if not found or coalesce(viewer->>'brand','') <> 'qadisiyah'
    or not coalesce(public.school_live_teaches(viewer,current_check.grade,current_check.section,current_check.subject),false) then
    raise exception 'Classroom check permission required' using errcode = '42501';
  end if;
  return jsonb_build_object('check', public.school_classroom_check_summary(current_check),
    'students', coalesce((select jsonb_agg(jsonb_build_object(
      'studentId', r.student_id, 'name', s.full_name, 'cardNumber', r.card_number, 'response', r.response
    ) order by r.card_number)
      from public.school_classroom_check_roster r join public.students s on s.id=r.student_id
      where r.check_id=p_check_id and s.school_id=current_check.school_id), '[]'::jsonb));
end;
$$;

create function public.school_classroom_check_save(p_check_id uuid,p_marks jsonb)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  viewer jsonb := public.school_live_profile();
  current_check public.school_classroom_checks%rowtype;
  choices text[];
begin
  select * into current_check from public.school_classroom_checks c
    where c.id=p_check_id and c.school_id=(viewer->>'schoolId')::uuid and c.owner_id=auth.uid()
    for update;
  if not found or coalesce(viewer->>'brand','') <> 'qadisiyah'
    or not coalesce(public.school_live_teaches(viewer,current_check.grade,current_check.section,current_check.subject),false) then
    raise exception 'Classroom check permission required' using errcode = '42501';
  end if;
  if current_check.closed_at is not null then
    raise exception 'Classroom check is closed' using errcode = '40001';
  end if;
  if jsonb_typeof(p_marks) is distinct from 'array' then raise exception 'Invalid response list' using errcode = '22023'; end if;
  choices := case when current_check.kind='exit' then array['full','partial','help'] else array['a','b','c','d'] end;
  if exists (select 1 from jsonb_to_recordset(p_marks) as mark(student_id uuid,value text)
    where (mark.value is not null and not (mark.value=any(choices))) or not exists (
      select 1 from public.school_classroom_check_roster r join public.students s on s.id=r.student_id
      where r.check_id=p_check_id and r.student_id=mark.student_id and s.school_id=current_check.school_id
    ))
    or (select count(distinct mark.student_id) from jsonb_to_recordset(p_marks) as mark(student_id uuid)) <> jsonb_array_length(p_marks) then
    raise exception 'Choose one valid response for each student' using errcode = '22023';
  end if;
  update public.school_classroom_check_roster r set response=mark.value
    from jsonb_to_recordset(p_marks) as mark(student_id uuid,value text)
    where r.check_id=p_check_id and r.student_id=mark.student_id;
end;
$$;

create function public.school_classroom_check_close(p_check_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare viewer jsonb := public.school_live_profile();
begin
  update public.school_classroom_checks c set closed_at=coalesce(c.closed_at,now())
    where c.id=p_check_id and c.school_id=(viewer->>'schoolId')::uuid and c.owner_id=auth.uid()
      and viewer->>'brand'='qadisiyah' and public.school_live_teaches(viewer,c.grade,c.section,c.subject);
  if not found then raise exception 'Classroom check permission required' using errcode = '42501'; end if;
end;
$$;

revoke all on function public.school_classroom_check_summary(public.school_classroom_checks),
  public.school_classroom_checks_list(), public.school_classroom_check_start(text,text,text,text,text,text),
  public.school_classroom_check_view(uuid), public.school_classroom_check_save(uuid,jsonb),
  public.school_classroom_check_close(uuid) from public, anon, authenticated;
grant execute on function public.school_classroom_checks_list(),
  public.school_classroom_check_start(text,text,text,text,text,text), public.school_classroom_check_view(uuid),
  public.school_classroom_check_save(uuid,jsonb), public.school_classroom_check_close(uuid) to authenticated;

commit;
