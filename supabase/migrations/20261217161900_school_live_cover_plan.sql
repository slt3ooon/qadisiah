begin;

create function public.school_live_cover_plan(p_day date, p_expected jsonb default null)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  viewer jsonb := public.school_live_profile();
  school uuid := (viewer->>'schoolId')::uuid;
  target_weekday int := extract(dow from p_day);
  slot public.school_periods%rowtype;
  candidate uuid;
  candidate_name text;
  assignments jsonb := '[]';
  uncovered jsonb := '[]';
  plan jsonb;
begin
  if not coalesce((viewer->>'canManage')::boolean, false) then
    raise exception 'School schedule permission required' using errcode = '42501';
  end if;
  if p_day is null or target_weekday > 4 or p_day < (now() at time zone 'Asia/Riyadh')::date then
    raise exception 'Select an upcoming school day' using errcode = '22023';
  end if;

  -- Serialize planning and writes with manual edits to this school's timetable.
  perform pg_advisory_xact_lock(hashtextextended(school::text, 0));

  for slot in
    select p.*
    from public.school_periods p
    join public.school_staff_absences a on a.school_id=school and a.teacher_id=p.teacher_id and a.day=p_day
    left join public.school_period_covers c on c.period_id=p.id and c.day=p_day
    where p.school_id=school and p.weekday=target_weekday and c.period_id is null
    order by p.starts_at, p.period, p.grade, p.section, p.id
  loop
    with teaching_load as (
      select p.teacher_id, count(*) filter (where p.weekday=target_weekday) as periods
      from public.school_periods p
      where p.school_id=school
      group by p.teacher_id
    ), cover_assignments as (
      select c.period_id, c.substitute_id as teacher_id
      from public.school_period_covers c join public.school_periods p on p.id=c.period_id
      where p.school_id=school and c.day=p_day
      union all
      select planned."periodId", planned."teacherId"
      from jsonb_to_recordset(assignments) as planned("periodId" uuid, "teacherId" uuid)
    ), cover_load as (
      select c.teacher_id, count(*) as periods
      from cover_assignments c
      group by c.teacher_id
    ), overlapping_periods as (
      select p.id, p.teacher_id
      from public.school_periods p
      where p.school_id=school and p.weekday=target_weekday
        and (p.period=slot.period or (p.starts_at < slot.ends_at and slot.starts_at < p.ends_at))
    ), occupied as (
      select p.teacher_id from overlapping_periods p
      union all
      select c.teacher_id from cover_assignments c join overlapping_periods p on p.id=c.period_id
    )
    select t.id, t.full_name into candidate, candidate_name
    from public.teachers t
    join teaching_load teaching on teaching.teacher_id=t.id
    left join cover_load covers on covers.teacher_id=t.id
    where t.school_id=school and t.is_approved
      and not exists (select 1 from occupied o where o.teacher_id=t.id)
      and not exists (
        select 1 from public.school_staff_absences a where a.school_id=school and a.day=p_day and a.teacher_id=t.id
      )
    order by teaching.periods * 2 + coalesce(covers.periods, 0) * 3,
      coalesce(covers.periods, 0), teaching.periods, t.id
    limit 1;

    if found then
      assignments := assignments || jsonb_build_array(jsonb_build_object(
        'periodId', slot.id, 'teacherId', candidate, 'teacherName', candidate_name,
        'period', slot.period, 'subject', slot.subject, 'grade', slot.grade, 'section', slot.section
      ));
    else
      uncovered := uncovered || jsonb_build_array(slot.id);
    end if;
  end loop;

  plan := jsonb_build_object('assignments', assignments, 'uncovered', uncovered);
  if p_expected is not null then
    if p_expected is distinct from plan then
      raise exception 'The coverage plan has changed' using errcode = '40001';
    end if;
    -- Keep manual and automatic assignments subject to the same write-time rules.
    perform public.school_live_cover(assignment."periodId", p_day, assignment."teacherId")
    from jsonb_to_recordset(assignments) as assignment("periodId" uuid, "teacherId" uuid);
  end if;
  return plan;
end;
$$;

revoke all on function public.school_live_cover_plan(date,jsonb) from public, anon, authenticated;
grant execute on function public.school_live_cover_plan(date,jsonb) to authenticated;

commit;
