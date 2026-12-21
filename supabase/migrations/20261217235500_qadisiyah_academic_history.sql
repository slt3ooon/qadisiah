begin;

-- A Qadisiyah export is a snapshot, not a delta or a daily roll call.
create table school_private.academic_history (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools on delete cascade,
  student_id uuid not null references public.students on delete cascade,
  teacher_id uuid not null references public.teachers on delete cascade,
  grade text not null,
  section text not null,
  subject text not null,
  school_year integer not null check (school_year between 1400 and 1599),
  term integer not null check (term between 1 and 3),
  exported_at timestamptz not null,
  imported_at timestamptz not null default now(),
  imported_by uuid references auth.users on delete set null,
  evaluations jsonb not null,
  annual jsonb,
  attendance jsonb not null,
  unique(school_id,student_id,teacher_id,subject,school_year,term),
  unique(school_id,student_id,teacher_id,subject,exported_at)
);
create index academic_history_staff on school_private.academic_history(school_id,teacher_id,school_year,term);
alter table school_private.academic_history enable row level security;
revoke all on school_private.academic_history from public,anon,authenticated;

create function school_private.valid_record(evals jsonb,annual jsonb,attendance jsonb)
returns boolean language plpgsql immutable set search_path='' as $$
declare r record;
begin
  if jsonb_typeof(evals) is distinct from 'object' or jsonb_typeof(attendance) is distinct from 'object'
    or (evals='{}' and attendance='{}' and annual is null) then return false; end if;
  for r in select * from jsonb_each(evals) loop
    if r.key !~ '^[a-zA-Z0-9_-]{1,80}$' or jsonb_typeof(r.value)<>'object'
      or r.value - 'count' - 'degree' <> '{}'
      or jsonb_typeof(r.value->'count') is distinct from 'number'
      or r.value->>'count' !~ '^[1-9][0-9]{0,5}$'
      or jsonb_typeof(r.value->'degree') is distinct from 'number'
      or abs((r.value->>'degree')::numeric)>10000 then return false; end if;
  end loop;
  if annual is not null then
    if jsonb_typeof(annual)<>'object' or annual - 'exam' - 'medals' <> '{}'
      or jsonb_typeof(annual->'exam') is distinct from 'number'
      or (annual->>'exam')::numeric not between 0 and 20
      or jsonb_typeof(annual->'medals') is distinct from 'array' then return false; end if;
    if jsonb_array_length(annual->'medals')<>(select count(distinct m) from jsonb_array_elements(annual->'medals') m
        where jsonb_typeof(m)='string' and (m#>>'{}') ~ '^[a-zA-Z0-9_-]{1,80}$') then return false; end if;
  end if;
  for r in select * from jsonb_each_text(attendance) loop
    if r.key !~ '^20[0-9]{2}-[01][0-9]-[0-3][0-9]$' or r.key::date is null
      or coalesce(r.value,'') not in ('present','absent','late','masters','absent_with_excuse','escape')
      then return false; end if;
  end loop;
  return true;
exception when data_exception then return false;
end;
$$;
revoke all on function school_private.valid_record(jsonb,jsonb,jsonb) from public,anon,authenticated;

create function school_private.import_history(p_year integer,p_term integer,p_exported timestamptz,p_rows jsonb)
returns integer language plpgsql security definer set search_path='' as $$
declare
  v jsonb:=public.school_live_profile();
  sid uuid:=(v->>'schoolId')::uuid;
  r record;
  added integer:=0;
begin
  if v->>'role' is distinct from 'principal' or v->>'brand' is distinct from 'qadisiyah' then
    raise exception 'Qadisiyah principal required' using errcode='42501';
  end if;
  if coalesce(p_year,0) not between 1400 and 1599 or coalesce(p_term,0) not between 1 and 3
     or p_exported is null or not isfinite(p_exported)
     or jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows) not between 1 and 10000
    then raise exception 'Invalid history import' using errcode='22023'; end if;
  perform pg_advisory_xact_lock(hashtextextended(sid::text,4));
  for r in select * from jsonb_to_recordset(p_rows) as x(
    username text,student_id uuid,handle text,teacher_id uuid,grade text,section text,subject text,
    evaluations jsonb,annual jsonb,attendance jsonb
  ) order by teacher_id,student_id,subject loop
    if not school_private.valid_record(r.evaluations,r.annual,r.attendance)
      or r.username='test1' or r.handle ~ '^x[1-4]$' or coalesce(length(btrim(r.subject)),0) not between 1 and 120
      then raise exception 'Invalid history record' using errcode='22023'; end if;
    perform 1 from public.school_student_aliases a
      join public.students s on s.id=a.student_id and s.school_id=a.school_id
      where a.school_id=sid and a.username=r.username and s.id=r.student_id and s.grade=r.grade and s.class=r.section
      for share of s,a;
    if not found then raise exception 'Student mapping changed' using errcode='40001'; end if;
    perform 1 from public.school_staff_source_accounts a
      join public.teachers t on t.id=a.teacher_id and t.school_id=a.school_id
      where a.school_id=sid and a.source_handle=r.handle and t.id=r.teacher_id and t.is_approved
        and (r.grade||'|'||r.section)=any(t.classes) and r.subject=any(t.subjects)
        and (t.teaching_pairs is null or (t.teaching_pairs->(r.grade||'|'||r.section)) ? r.subject)
      for share of t,a;
    if not found then raise exception 'Teacher mapping changed' using errcode='40001'; end if;
    insert into school_private.academic_history(school_id,student_id,teacher_id,grade,section,subject,
      school_year,term,exported_at,imported_by,evaluations,annual,attendance)
    values(sid,r.student_id,r.teacher_id,r.grade,r.section,r.subject,p_year,p_term,p_exported,auth.uid(),
      r.evaluations,r.annual,r.attendance) on conflict do nothing;
    if found then added:=added+1;
    elsif not exists (
      select 1 from school_private.academic_history h where h.school_id=sid and h.student_id=r.student_id
        and h.teacher_id=r.teacher_id and h.subject=r.subject and h.school_year=p_year and h.term=p_term
        and (h.grade,h.section,h.evaluations,h.annual,h.attendance)
          is not distinct from (r.grade,r.section,r.evaluations,r.annual,r.attendance)
    ) then raise exception 'History snapshot conflicts' using errcode='23505'; end if;
  end loop;
  return added;
end;
$$;

create function school_private.read_history(p_year integer,p_term integer,p_search text,p_offset integer)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare v jsonb:=public.school_live_profile(); sid uuid:=(v->>'schoolId')::uuid;
begin
  if coalesce(v->>'role','') not in ('principal','teacher','student') or v->>'brand' is distinct from 'qadisiyah'
    then raise exception 'Qadisiyah account required' using errcode='42501'; end if;
  if coalesce(p_offset,-1)<0 or length(p_search)>120 then raise exception 'Invalid query' using errcode='22023'; end if;
  return (
    with visible as (
      select h.id,h.school_year,h.term,s.full_name as student,t.full_name as teacher,h.subject,h.grade,h.section
      from school_private.academic_history h
      join public.students s on s.id=h.student_id and s.school_id=sid
      join public.teachers t on t.id=h.teacher_id and t.school_id=sid
      where h.school_id=sid and (
        v->>'role'='principal'
        or v->>'role'='student' and h.student_id=(v->>'studentId')::uuid
        or v->>'role'='teacher' and h.teacher_id=(v->>'teacherId')::uuid
          and public.school_live_teaches(v,h.grade,h.section,h.subject)
      )
    ), matched as (
      select * from visible where (p_year is null or school_year=p_year) and (p_term is null or term=p_term)
        and strpos(lower(concat_ws(' ',student,teacher,subject,grade,section)),lower(btrim(coalesce(p_search,''))))>0
    ), page_rows as (
      select * from matched order by school_year desc,term desc,student,subject,id limit 20 offset p_offset
    )
    select jsonb_build_object(
      'periods',coalesce((select jsonb_agg(jsonb_build_object('year',school_year,'term',term)
        order by school_year desc,term desc) from (select distinct school_year,term from visible) a),'[]'::jsonb),
      'total',(select count(*) from matched),
      'rows',coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'year',p.school_year,'term',p.term,
        'student',p.student,'teacher',p.teacher,'subject',p.subject,'grade',p.grade,'section',p.section,
        'evaluations',h.evaluations,'attendance',h.attendance,'annual',h.annual,'exportedAt',h.exported_at)
        order by p.school_year desc,p.term desc,p.student,p.subject,p.id)
        from page_rows p join school_private.academic_history h on h.id=p.id),'[]'::jsonb)
    )
  );
end;
$$;

create function public.school_qadisiyah_import_history(p_year integer,p_term integer,p_exported timestamptz,p_rows jsonb)
returns integer language sql security invoker set search_path=''
as $$select school_private.import_history(p_year,p_term,p_exported,p_rows)$$;
create function public.school_qadisiyah_history(p_year integer,p_term integer,p_search text,p_offset integer)
returns jsonb language sql stable security invoker set search_path=''
as $$select school_private.read_history(p_year,p_term,p_search,p_offset)$$;
revoke all on function public.school_qadisiyah_import_history(integer,integer,timestamptz,jsonb),
  public.school_qadisiyah_history(integer,integer,text,integer),school_private.import_history(integer,integer,timestamptz,jsonb),
  school_private.read_history(integer,integer,text,integer) from public,anon,authenticated;
grant execute on function public.school_qadisiyah_import_history(integer,integer,timestamptz,jsonb),
  public.school_qadisiyah_history(integer,integer,text,integer),school_private.import_history(integer,integer,timestamptz,jsonb),
  school_private.read_history(integer,integer,text,integer) to authenticated;

commit;
