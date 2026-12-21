begin;

create function public.school_live_availability(p_period_id uuid, p_day date)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  viewer jsonb := public.school_live_profile();
  school uuid := (viewer->>'schoolId')::uuid;
  slot public.school_periods%rowtype;
begin
  if not coalesce((viewer->>'canManage')::boolean, false) then
    raise exception 'School schedule permission required' using errcode = '42501';
  end if;
  select * into slot from public.school_periods p where p.id=p_period_id and p.school_id=school;
  if not found or p_day is null or slot.weekday <> extract(dow from p_day) then
    raise exception 'Select a period from your school on the chosen day' using errcode = '22023';
  end if;

  return (
    with day_periods as (
      select p.id, p.teacher_id,
        p.period=slot.period or (p.starts_at < slot.ends_at and slot.starts_at < p.ends_at) as overlaps
      from public.school_periods p
      where p.school_id=school and p.weekday=slot.weekday
    ), commitments as (
      select p.teacher_id, p.overlaps, false as is_cover from day_periods p
      union all
      select c.substitute_id, p.overlaps, true
      from day_periods p
      join public.school_period_covers c on c.period_id=p.id and c.day=p_day
    ), daily_load as (
      select c.teacher_id,
        count(*) filter (where not c.is_cover) as teaching_count,
        count(*) filter (where c.is_cover) as cover_count,
        bool_or(c.overlaps and not c.is_cover) as teaching_now,
        bool_or(c.overlaps and c.is_cover) as covering_now
      from commitments c
      group by c.teacher_id
    ), teacher_status as (
      select t.id, t.full_name, coalesce(d.teaching_count, 0) as teaching_count,
        coalesce(d.cover_count, 0) as cover_count,
        case when a.teacher_id is not null then 'absent'
             when d.teaching_now then 'teaching'
             when d.covering_now then 'covering'
             else 'available' end as status
      from public.teachers t
      left join daily_load d on d.teacher_id=t.id
      left join public.school_staff_absences a on a.teacher_id=t.id and a.school_id=school and a.day=p_day
      where t.school_id=school and t.is_approved
    )
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', t.id, 'name', t.full_name, 'status', t.status,
      'teachingCount', t.teaching_count, 'coverCount', t.cover_count
    ) order by t.status <> 'available', t.teaching_count * 2 + t.cover_count * 3,
      t.cover_count, t.teaching_count, t.full_name, t.id), '[]'::jsonb)
    from teacher_status t
  );
end;
$$;

revoke all on function public.school_live_availability(uuid,date) from public, anon, authenticated;
grant execute on function public.school_live_availability(uuid,date) to authenticated;

commit;
