begin;

-- Existing staff policies allow direct writes. Only the review function may
-- create an excused status or change an excused day.
create policy reviewed_absence_insert on public.attendance_records as restrictive
  for insert to authenticated with check (status <> 'excused');
create policy reviewed_absence_update on public.attendance_records as restrictive
  for update to authenticated using (status <> 'excused') with check (status <> 'excused');
create policy reviewed_absence_delete on public.attendance_records as restrictive
  for delete to authenticated using (status <> 'excused');

-- A stale roll or offline queue must not undo the reviewer's decision.
create or replace function public.save_attendance_batch(p_date date, p_records jsonb)
returns integer language plpgsql security definer set search_path = ''
as $$
declare
  viewer jsonb := public.school_live_profile();
  school uuid := (viewer->>'schoolId')::uuid;
  teacher uuid := (viewer->>'teacherId')::uuid;
begin
  if school is null or viewer->>'role' not in ('principal','teacher') then
    raise exception 'Approved school staff required' using errcode='42501';
  end if;
  if p_date is null or jsonb_typeof(p_records) is distinct from 'array' then
    raise exception 'Invalid attendance batch' using errcode='22023';
  end if;
  if jsonb_array_length(p_records)>1000 or jsonb_array_length(p_records) <> (
    select count(distinct r.student_id) from jsonb_to_recordset(p_records) r(student_id uuid)
  ) then raise exception 'Invalid or duplicate student' using errcode='22023'; end if;
  if exists (
    select 1 from jsonb_to_recordset(p_records) r(student_id uuid,status text)
    left join public.students s on s.id=r.student_id and s.school_id=school
    where s.id is null or (viewer->>'role'='teacher' and not public.validate_teacher_assignment(auth.uid(),s.id,null))
  ) then raise exception 'Student outside assignment' using errcode='42501'; end if;
  if exists (
    select 1 from jsonb_to_recordset(p_records) r(status text)
    where r.status is null or r.status not in ('present','absent','late')
  ) then raise exception 'Invalid attendance status' using errcode='22023'; end if;

  delete from public.attendance_records a using jsonb_to_recordset(p_records) r(student_id uuid,status text)
    where a.date=p_date and a.student_id=r.student_id and r.status='present' and a.status<>'excused';
  insert into public.attendance_records(student_id,teacher_id,date,status)
    select r.student_id,teacher,p_date,r.status from jsonb_to_recordset(p_records) r(student_id uuid,status text)
    where r.status<>'present' order by r.student_id
    on conflict(student_id,date) do update set status=excluded.status,teacher_id=coalesce(excluded.teacher_id,attendance_records.teacher_id)
    where attendance_records.status<>'excused';
  return jsonb_array_length(p_records);
end;
$$;

-- Absence reports belong to the student's daily attendance, never the shared settings blob.
create schema if not exists school_private;
revoke all on schema school_private from public, anon;
grant usage on schema school_private to authenticated;

create table school_private.absence_requests (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  attendance_id uuid not null unique references public.attendance_records(id) on delete cascade,
  absence_date date not null,
  reason text not null check (char_length(btrim(reason)) between 1 and 2000),
  attachment_path text unique,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  review_notes text check (char_length(review_notes)<=1000),
  reviewer_name text,
  reviewed_at timestamptz,
  reviewed_by uuid,
  created_at timestamptz not null default now()
);
create index absence_by_school on school_private.absence_requests(school_id,created_at desc);
create index absence_by_student on school_private.absence_requests(student_id,absence_date);
alter table school_private.absence_requests enable row level security;
revoke all on school_private.absence_requests from public, anon, authenticated;

create function school_private.may_review_absence(p_school uuid)
returns boolean language sql stable security definer set search_path=''
as $$
  with viewer as (select public.school_live_profile() v)
  select coalesce(auth.uid() is not null and (v->>'schoolId')::uuid=p_school and (
    v->>'role'='principal' or (v->>'role'='teacher' and exists (
      select 1 from public.teachers t
      left join public.school_settings cfg on cfg.school_id=t.school_id and cfg.key='staff_permissions'
      where t.id=(v->>'teacherId')::uuid and t.school_id=p_school and t.is_approved and
        coalesce((cfg.value->(t.id::text)->'can_approve_excuses')='true'::jsonb,
          lower(t.position) in ('student_affairs_deputy','counselor','student_counselor','educational_deputy'))
    ))
  ),false) from viewer;
$$;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('absence-documents','absence-documents',false,10485760,array['application/pdf','image/jpeg','image/png','image/webp']);

create function school_private.absence_file(p_path text,p_operation text)
returns boolean language plpgsql stable security definer set search_path=''
as $$
declare v jsonb := public.school_live_profile(); sid uuid := (v->>'schoolId')::uuid;
begin
  if auth.uid() is null or sid is null or p_path is null then return false; end if;
  if p_operation='read' and school_private.may_review_absence(sid) then
    return exists(select 1 from school_private.absence_requests r where r.school_id=sid and r.attachment_path=p_path);
  end if;
  if v->>'role'<>'student' or v->>'studentId' is null
    or p_path !~ ('^'||sid::text||'/'||(v->>'studentId')||'/[0-9a-f-]{36}[.](pdf|jpeg|png|webp)$') then return false; end if;
  return p_operation='read' or not exists(select 1 from school_private.absence_requests r where r.attachment_path=p_path);
end;
$$;

create policy absence_upload on storage.objects for insert to authenticated
  with check (bucket_id='absence-documents' and school_private.absence_file(name,'write'));
create policy absence_read on storage.objects for select to authenticated
  using (bucket_id='absence-documents' and school_private.absence_file(name,'read'));
create policy absence_discard on storage.objects for delete to authenticated
  using (bucket_id='absence-documents' and school_private.absence_file(name,'discard'));

-- Privileged part is confined to this schema. Caller identity and school are always
-- derived from the authenticated session; no client-provided student or reviewer.
create function school_private.absence_workflow(p_action text,p_school uuid,p_id uuid,p_day date,p_text text,p_attachment text)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare
  v jsonb := public.school_live_profile();
  sid uuid := (v->>'schoolId')::uuid;
  learner uuid := (v->>'studentId')::uuid;
  reviewer boolean := school_private.may_review_absence(sid);
  rec public.attendance_records%rowtype;
  request school_private.absence_requests%rowtype;
begin
  if auth.uid() is null or sid is null or p_school is distinct from sid then
    raise exception 'School membership required' using errcode='42501';
  end if;
  if p_action='list' then
    return (select coalesce(jsonb_agg((to_jsonb(r)||jsonb_build_object(
      'student_name',s.full_name,'grade',s.grade,'class_name',s.class,'student_national_id',s.national_id))
      order by r.created_at desc),'[]'::jsonb)
      from school_private.absence_requests r join public.students s on s.id=r.student_id and s.school_id=r.school_id
      where r.school_id=sid and (reviewer or (v->>'role'='student' and r.student_id=learner)));
  elsif p_action='submit' then
    if v->>'role'<>'student' or learner is null then raise exception 'Student required' using errcode='42501'; end if;
    select * into rec from public.attendance_records where student_id=learner and date=p_day
      and (p_id is null or id=p_id) and status='absent' for update;
    if not found then raise exception 'Missing absence' using errcode='22023'; end if;
    if p_attachment is not null and (not school_private.absence_file(p_attachment,'write') or not exists(
      select 1 from storage.objects where bucket_id='absence-documents' and name=p_attachment and owner_id=auth.uid()::text
    )) then raise exception 'Attachment unavailable' using errcode='42501'; end if;

    insert into school_private.absence_requests as r(school_id,student_id,attendance_id,absence_date,reason,attachment_path)
      values(sid,learner,rec.id,p_day,btrim(p_text),p_attachment)
      on conflict(attendance_id) do update set id=gen_random_uuid(), reason=excluded.reason,
        attachment_path=excluded.attachment_path,created_at=now(),status='pending',reviewer_name=null,
        reviewed_by=null,reviewed_at=null,review_notes=null
      where r.status='rejected' and r.student_id=learner and r.school_id=sid
      returning * into request;
    if not found then raise exception 'Request already submitted' using errcode='40001'; end if;
  elsif p_action in ('approved','rejected') then
    if not reviewer then raise exception 'Reviewer required' using errcode='42501'; end if;
    select a.* into rec from public.attendance_records a join school_private.absence_requests r on r.attendance_id=a.id
      join public.students s on s.id=a.student_id and s.school_id=sid
      where r.id=p_id and r.school_id=sid and r.student_id=a.student_id and r.absence_date=a.date
        and r.status='pending' and a.status='absent' for update of a;
    if not found then raise exception 'Stale request' using errcode='40001'; end if;
    update school_private.absence_requests set status=p_action,reviewed_by=auth.uid(),reviewer_name=v->>'name',
      reviewed_at=now(),review_notes=nullif(btrim(p_text),'') where id=p_id and status='pending' returning * into request;
    if not found then raise exception 'Stale request' using errcode='40001'; end if;
    if p_action='approved' then
      update public.attendance_records set status='excused' where id=rec.id;
    end if;
    insert into public.notifications(student_id,school_id,title,message,type,metadata)
    values(rec.student_id,sid,case when p_action='approved' then 'تم قبول عذر الغياب' else 'تم رفض عذر الغياب' end,
      'تاريخ الغياب '||rec.date::text,'absence_excuse_result',jsonb_build_object('date',rec.date,'status',p_action));
  else
    raise exception 'Unknown action' using errcode='22023';
  end if;
  return to_jsonb(request);
end;
$$;

create function public.school_absence_workflow(p_action text,p_school uuid,p_id uuid default null,
  p_day date default null,p_text text default null,p_attachment text default null)
returns jsonb language sql security invoker set search_path=''
as $$select school_private.absence_workflow(p_action,p_school,p_id,p_day,p_text,p_attachment)$$;

revoke all on function school_private.may_review_absence(uuid),school_private.absence_file(text,text),
  school_private.absence_workflow(text,uuid,uuid,date,text,text),
  public.school_absence_workflow(text,uuid,uuid,date,text,text) from public,anon,authenticated;
grant execute on function school_private.absence_file(text,text),school_private.absence_workflow(text,uuid,uuid,date,text,text),
  public.school_absence_workflow(text,uuid,uuid,date,text,text) to authenticated;

commit;
