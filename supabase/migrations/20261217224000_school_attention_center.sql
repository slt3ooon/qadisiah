begin;

-- Each step belongs to the first daily absence in the run, not a name or a device.
create table school_private.absence_followups (
  first_record uuid not null references public.attendance_records(id) on delete cascade,
  school_id uuid not null references public.schools(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  step text not null check(step in ('parent','counselor','principal')),
  actor uuid not null,
  actor_name text not null,
  recorded_at timestamptz not null default now(),
  primary key (first_record,step)
);
alter table school_private.absence_followups enable row level security;
revoke all on school_private.absence_followups from public,anon,authenticated;
create index followups_by_student on school_private.absence_followups(school_id,student_id);
create index daily_absence_days on public.attendance_records(student_id,date desc) where status in ('absent','excused');

-- Sunday through Thursday as in the Qadisiyah follow-up workflow. A running
-- weekday ordinal allows a Thursday and the following Sunday to be adjacent.
create function school_private.absence_runs(p_school uuid,p_today date)
returns table(student uuid, first_id uuid, last_id uuid, since date, latest date, days integer, excused integer)
language sql stable set search_path=''
as $$
  with dates as (
    select a.student_id,a.id,a.date,a.status,
      (a.date-date '2000-01-02')/7*5+extract(dow from a.date)::int as day_no
    from public.attendance_records a join public.students s on s.id=a.student_id
    where s.school_id=p_school and a.status in ('absent','excused') and a.date<=p_today
      and extract(dow from a.date)<5
  ), runs as (
    select d.*,day_no+row_number() over(partition by student_id order by date desc) as run_no,
      max(day_no) over(partition by student_id) as last_no
    from dates d
  )
  select student_id,(array_agg(id order by date))[1],(array_agg(id order by date desc))[1],
    min(date),max(date),count(*)::int,(count(*) filter(where status='excused'))::int
  from runs where run_no=last_no+1 and
    last_no >= (p_today-date '2000-01-02')/7*5 + least(extract(dow from p_today)::int,5) - 3
  group by student_id;
$$;
revoke all on function school_private.absence_runs(uuid,date) from public,anon,authenticated;

create function school_private.attention_center(p_first uuid,p_last uuid,p_step text)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare
  v jsonb := public.school_live_profile();
  sid uuid := (v->>'schoolId')::uuid;
  today date := (now() at time zone 'Asia/Riyadh')::date;
  duty text;
  steps text[] := '{}';
  target record;
  summary jsonb;
begin
  if auth.uid() is null or sid is null or v->>'role' not in ('teacher','principal') then
    raise exception 'Approved staff required' using errcode='42501';
  end if;
  if v->>'role'='principal' then
    steps := array['parent','counselor','principal'];
  else
    select t.position into duty from public.teachers t
      left join public.school_settings cfg on cfg.school_id=t.school_id and cfg.key='staff_permissions'
      where t.id=(v->>'teacherId')::uuid and t.school_id=sid and t.is_approved
        and coalesce(cfg.value->(t.id::text)->'can_view_all_students','true'::jsonb)='true'::jsonb;
    if duty in ('educational_deputy','student_affairs_deputy','vice_principal') then steps := array['parent'];
    elsif duty in ('counselor','student_counselor') then steps := array['counselor'];
    end if;
  end if;

  if p_first is not null or p_last is not null or p_step is not null then
    if p_step is null or not (p_step=any(steps)) then raise exception 'Follow-up role required' using errcode='42501'; end if;
    if p_first is null or p_last is null then raise exception 'Missing dates' using errcode='22023'; end if;
    perform 1 from public.attendance_records a join public.students s on s.id=a.student_id
      where s.school_id=sid and a.id in (p_first,p_last) order by a.id for update of a;
    select * into target from school_private.absence_runs(sid,today) where first_id=p_first and last_id=p_last;
    if not found or target.days < (case p_step when 'parent' then 1 when 'counselor' then 2 else 3 end) then
      raise exception 'Stale follow-up' using errcode='40001';
    end if;
    insert into school_private.absence_followups(first_record,school_id,student_id,step,actor,actor_name)
      values(p_first,sid,target.student,p_step,auth.uid(),v->>'name')
      on conflict do nothing;
    if not found then raise exception 'Step already recorded' using errcode='40001'; end if;
  end if;

  select jsonb_build_object(
    'today',today, 'allowed',steps,
    'pendingExcuses',case when school_private.may_review_absence(sid) then (
      select count(*) from school_private.absence_requests r join public.students s on s.id=r.student_id and s.school_id=sid
      where r.school_id=sid and r.status='pending') end,
    'care',case when public.school_care_can_manage(v,'guidance') or public.school_care_can_manage(v,'health') then (
      select count(*) from public.school_care_cases c join public.students s on s.id=c.student_id and s.school_id=sid
      where c.school_id=sid and c.status<>'resolved' and public.school_care_can_manage(v,c.category)) end,
    'parentMail',case when public.school_care_can_manage(v,'guidance') then (
      select count(distinct m.student_id) from public.school_parent_messages m join public.students s on s.id=m.student_id and s.school_id=sid
      where m.school_id=sid and m.direction='parent' and m.read_at is null) end,
    'chats',(select count(distinct c.id) from public.conversations c join public.messages m on m.conversation_id=c.id
      where c.school_id=sid and c.status <> 'rejected' and auth.uid() in (c.participant_1_id,c.participant_2_id) and m.sender_id<>auth.uid() and not m.is_read),
    'circulars',(select count(*) from jsonb_array_elements(public.school_circulars_list()->'items') item
      where (item->>'needsAck')::boolean and item->>'readAt' is null),
    'runs',case when cardinality(steps)>0 then coalesce((
      select jsonb_agg(jsonb_build_object(
        'first',r.first_id,'last',r.last_id,'name',s.full_name,'grade',s.grade,'section',s.class,
        'since',r.since,'latest',r.latest,'days',r.days,'excused',r.excused,
        'done',coalesce((select jsonb_object_agg(f.step,jsonb_build_object('name',f.actor_name,'at',f.recorded_at))
          from school_private.absence_followups f where f.first_record=r.first_id and f.school_id=sid and f.student_id=r.student),'{}'::jsonb)
      ) order by r.days desc,r.latest desc,s.full_name,r.first_id)
      from school_private.absence_runs(sid,today) r join public.students s on s.id=r.student and s.school_id=sid
    ),'[]'::jsonb) else '[]'::jsonb end
  ) into summary;
  return summary;
end;
$$;

create function public.school_attention_center(p_first uuid default null,p_last uuid default null,p_step text default null)
returns jsonb language sql security invoker set search_path=''
as $$select school_private.attention_center(p_first,p_last,p_step)$$;
revoke all on function school_private.attention_center(uuid,uuid,text),public.school_attention_center(uuid,uuid,text)
  from public,anon,authenticated;
grant execute on function school_private.attention_center(uuid,uuid,text),public.school_attention_center(uuid,uuid,text)
  to authenticated;

commit;
