begin;

create table public.school_live_settings (
  school_id uuid primary key references public.schools(id) on delete cascade,
  brand text not null check (brand = 'qadisiyah')
);

create table public.school_periods (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  weekday smallint not null check (weekday between 0 and 4),
  period smallint not null check (period between 1 and 10),
  starts_at time not null,
  ends_at time not null check (ends_at > starts_at),
  grade text not null,
  section text not null,
  subject text not null check (length(btrim(subject)) between 1 and 100),
  teacher_id uuid not null references public.teachers(id) on delete cascade,
  unique (school_id, weekday, period, grade, section),
  unique (school_id, weekday, period, teacher_id)
);

create table public.school_staff_absences (
  school_id uuid not null references public.schools(id) on delete cascade,
  teacher_id uuid not null references public.teachers(id) on delete cascade,
  day date not null check (extract(dow from day) between 0 and 4),
  recorded_by uuid references auth.users(id) on delete set null,
  recorded_at timestamptz not null default now(),
  primary key(school_id,teacher_id,day)
);

create table public.school_period_covers (
  period_id uuid not null references public.school_periods(id) on delete cascade,
  day date not null,
  substitute_id uuid not null references public.teachers(id) on delete cascade,
  primary key (period_id, day)
);
create index school_period_covers_substitute_idx on public.school_period_covers(substitute_id, day);

create table public.school_period_attendance (
  period_id uuid not null references public.school_periods(id) on delete restrict,
  day date not null,
  student_id uuid not null references public.students(id) on delete cascade,
  status text not null check (status in ('present', 'absent', 'late', 'excused')),
  recorded_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (period_id, day, student_id)
);
create index school_period_attendance_student_idx on public.school_period_attendance(student_id, day desc);

alter table public.school_live_settings enable row level security;
alter table public.school_periods enable row level security;
alter table public.school_period_covers enable row level security;
alter table public.school_staff_absences enable row level security;
alter table public.school_period_attendance enable row level security;
revoke all on public.school_live_settings, public.school_periods, public.school_period_covers, public.school_staff_absences, public.school_period_attendance from public, anon, authenticated;

create function public.school_live_profile()
returns jsonb
language sql stable security definer set search_path = ''
as $$
  with school as (
    select r.school_id as id
    from public.user_roles r
    where r.user_id = auth.uid() and r.school_id is not null and r.role in ('principal','teacher','student')
    order by case r.role when 'principal' then 0 when 'teacher' then 1 else 2 end, r.school_id
    limit 1
  ), viewer as (
    select sc.id as school_id, sc.name as school_name, cfg.brand,
           case
             when exists (select 1 from public.user_roles r where r.user_id = auth.uid() and r.school_id = sc.id and r.role = 'principal') then 'principal'
             when t.id is not null then 'teacher'
             when st.id is not null then 'student'
           end as role,
           t.id as teacher_id, st.id as student_id,
           coalesce(t.full_name, st.full_name, pr.full_name, sc.name) as name,
           st.grade, st.class as section,
           coalesce(t.position in ('educational_deputy','vice_principal'), false) as deputy
    from school
    join public.schools sc on sc.id = school.id
    left join public.school_live_settings cfg on cfg.school_id = sc.id
    left join public.profiles pr on pr.user_id = auth.uid()
    left join lateral (
      select t.id, t.full_name, t.position
      from public.teachers t
      where t.school_id = sc.id and t.national_id = pr.national_id and t.is_approved
        and exists (select 1 from public.user_roles r where r.user_id=auth.uid() and r.school_id=sc.id and r.role='teacher')
      order by t.id limit 1
    ) t on true
    left join lateral (
      select st.id, st.full_name, st.grade, st.class
      from public.students st where st.user_id = auth.uid() and st.school_id = sc.id
      order by st.id limit 1
    ) st on true
  )
  select jsonb_build_object(
    'schoolId', school_id, 'schoolName', school_name, 'brand', brand, 'role', role,
    'name', name, 'teacherId', teacher_id, 'studentId', student_id, 'grade', grade, 'section', section,
    'canManage', role = 'principal' or (role = 'teacher' and deputy)
  ) from viewer where role is not null;
$$;

create function public.school_live_enable_brand()
returns void
language plpgsql security definer set search_path = ''
as $$
declare v jsonb := public.school_live_profile();
begin
  if coalesce(v->>'role','') <> 'principal' or strpos(coalesce(v->>'schoolName',''),'القادسية') = 0 then
    raise exception 'The Qadisiyah principal may change the school identity' using errcode = '42501';
  end if;
  insert into public.school_live_settings (school_id, brand)
  values ((v->>'schoolId')::uuid, 'qadisiyah')
  on conflict (school_id) do update set brand = excluded.brand;
end;
$$;

create function public.school_live_timings(p_day date)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v jsonb := public.school_live_profile();
  s uuid := (v->>'schoolId')::uuid;
  t uuid := (v->>'teacherId')::uuid;
  managed boolean := coalesce((v->>'canManage')::boolean, false);
begin
  if s is null then raise exception 'School membership required' using errcode = '42501'; end if;
  if p_day is null then raise exception 'A schedule date is required' using errcode = '22023'; end if;

  return jsonb_build_object(
    'periods', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', p.id, 'weekday', p.weekday, 'period', p.period,
        'startsAt', to_char(p.starts_at,'HH24:MI'), 'endsAt', to_char(p.ends_at,'HH24:MI'),
        'grade',p.grade, 'section',p.section, 'subject',p.subject,
        'teacherId', p.teacher_id, 'teacherName', original.full_name,
        'coverId', c.substitute_id, 'coverName', cover.full_name,
        'needsCover', managed and c.substitute_id is null and exists (
          select 1 from public.school_staff_absences a where a.school_id=s and a.day=p_day and a.teacher_id=p.teacher_id
        ),
        'markedCount', case when managed or coalesce(c.substitute_id,p.teacher_id)=t then (
          select count(*) from public.school_period_attendance a where a.period_id=p.id and a.day=p_day
        ) end))
      from public.school_periods p
      join public.teachers original on original.id = p.teacher_id
      left join public.school_period_covers c on c.period_id = p.id and c.day = p_day
      left join public.teachers cover on cover.id = c.substitute_id
      where p.school_id = s and p.weekday = extract(dow from p_day)
        and (
          managed or p.teacher_id = t or c.substitute_id = t
          or v->>'role' = 'student' and (p.grade, p.section) = (v->>'grade', v->>'section')
        )
    ), '[]'::jsonb),
    'teachers', case when managed then coalesce((
      select jsonb_agg(jsonb_build_object('id', id, 'name', full_name) order by full_name, id)
      from public.teachers where school_id = s and is_approved
    ), '[]'::jsonb) else '[]'::jsonb end,
    'staffAbsences', case when managed then coalesce((
      select jsonb_agg(a.teacher_id order by a.teacher_id) from public.school_staff_absences a
      where a.school_id=s and a.day=p_day
    ),'[]'::jsonb) else '[]'::jsonb end,
    'classes', case when managed then coalesce((
      select jsonb_agg(jsonb_build_object('grade', grade, 'section', class) order by grade, class)
      from (select distinct grade, class from public.students where school_id = s) classes
    ), '[]'::jsonb) else '[]'::jsonb end,
    'myAttendance', case when v->>'role' = 'student' then coalesce((
      select jsonb_agg(jsonb_build_object('subject', p.subject, 'period', p.period, 'day', a.day, 'status', a.status)
        order by a.day desc, p.period)
      from public.school_period_attendance a join public.school_periods p on p.id = a.period_id
      where a.student_id = (v->>'studentId')::uuid and p.school_id = s
        and a.day >= (now() at time zone 'Asia/Riyadh')::date - 30
    ), '[]'::jsonb) else '[]'::jsonb end
  );
end;
$$;

create function public.school_live_week(p_day date)
returns jsonb
language sql stable security invoker set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'day',week_day::date,'periods',public.school_live_timings(week_day::date)->'periods'
  ) order by week_day),'[]'::jsonb)
  from generate_series(
    p_day - extract(dow from p_day)::int,
    p_day - extract(dow from p_day)::int + 4,
    interval '1 day'
  ) as week_day;
$$;

create function public.school_live_add_period(
  p_weekday smallint, p_period smallint, p_start time, p_end time,
  p_grade text, p_section text, p_subject text, p_teacher uuid
)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare v jsonb := public.school_live_profile(); s uuid := (v->>'schoolId')::uuid; result uuid;
begin
  if not coalesce((v->>'canManage')::boolean, false) then
    raise exception 'School schedule permission required' using errcode = '42501';
  end if;
  if not exists(select 1 from public.teachers where id = p_teacher and school_id = s and is_approved)
    or not exists(select 1 from public.students where school_id = s and grade = p_grade and class = p_section) then
    raise exception 'Unknown teacher or class for this school' using errcode = '22023';
  end if;
  -- Use the same lock as cover assignment so simultaneous schedule edits cannot double-book a teacher.
  perform pg_advisory_xact_lock(hashtextextended(s::text, 0));
  if exists (
    select 1 from public.school_periods x
    where x.school_id = s and x.weekday = p_weekday
      and (x.teacher_id = p_teacher or (x.grade, x.section) = (p_grade, p_section))
      and x.starts_at < p_end and p_start < x.ends_at
  ) or exists (
    select 1 from public.school_period_covers c join public.school_periods x on x.id = c.period_id
    where x.school_id = s and x.weekday = p_weekday
      and c.day >= (now() at time zone 'Asia/Riyadh')::date and c.substitute_id = p_teacher
      and (x.period = p_period or (x.starts_at < p_end and p_start < x.ends_at))
  ) then
    raise exception 'The class or teacher already has an overlapping period' using errcode = '23505';
  end if;
  insert into public.school_periods(school_id, weekday, period, starts_at, ends_at, grade, section, subject, teacher_id)
  values(s, p_weekday, p_period, p_start, p_end, p_grade, p_section, btrim(p_subject), p_teacher)
  returning id into result;
  return result;
end;
$$;

create function public.school_live_staff_absence(p_teacher uuid, p_day date, p_absent boolean)
returns void
language plpgsql security definer set search_path = ''
as $$
declare v jsonb := public.school_live_profile(); s uuid := (v->>'schoolId')::uuid;
begin
  if not coalesce((v->>'canManage')::boolean,false) then
    raise exception 'School schedule permission required' using errcode = '42501';
  end if;
  if p_day is null or p_absent is null or extract(dow from p_day)>4 or not exists (
    select 1 from public.teachers where id=p_teacher and school_id=s and is_approved
  ) then raise exception 'Choose an approved teacher and a school day' using errcode = '22023'; end if;
  perform pg_advisory_xact_lock(hashtextextended(s::text, 0));
  if not p_absent then
    delete from public.school_staff_absences where school_id=s and teacher_id=p_teacher and day=p_day;
    return;
  end if;
  if exists (
    select 1 from public.school_period_covers c join public.school_periods p on p.id=c.period_id
    where p.school_id=s and c.day=p_day and c.substitute_id=p_teacher
  ) then raise exception 'Reassign existing substitute periods first' using errcode = '23505'; end if;
  insert into public.school_staff_absences(school_id,teacher_id,day,recorded_by)
  values(s,p_teacher,p_day,auth.uid()) on conflict do nothing;
end;
$$;

create function public.school_live_cover(p_period_id uuid, p_day date, p_teacher uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare v jsonb := public.school_live_profile(); s uuid := (v->>'schoolId')::uuid; p public.school_periods%rowtype;
begin
  if not coalesce((v->>'canManage')::boolean, false) then
    raise exception 'School schedule permission required' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(s::text, 0));
  select * into p from public.school_periods where id = p_period_id and school_id = s;
  if not found or p_day is null or p.weekday <> extract(dow from p_day) or p_day < (now() at time zone 'Asia/Riyadh')::date then
    raise exception 'Select an upcoming period from your school' using errcode = '22023';
  end if;
  if p_teacher is null then
    delete from public.school_period_covers where period_id = p.id and day = p_day;
    return;
  end if;
  if p.teacher_id = p_teacher or not exists(select 1 from public.teachers where id = p_teacher and school_id = s and is_approved) then
    raise exception 'Choose a different approved teacher from your school' using errcode = '22023';
  end if;
  if exists (
    select 1 from public.school_staff_absences a where a.school_id=s and a.day=p_day and a.teacher_id=p_teacher
  ) then raise exception 'Substitute is absent on this school day' using errcode = '22023'; end if;
  if exists (
    select 1 from public.school_periods x
    where x.school_id = s and x.weekday = p.weekday
      and (x.period = p.period or (x.starts_at < p.ends_at and p.starts_at < x.ends_at))
      and (x.teacher_id = p_teacher or exists (
        select 1 from public.school_period_covers c
        where c.period_id = x.id and c.day = p_day and c.substitute_id = p_teacher and x.id <> p.id
      ))
  ) then
    raise exception 'The substitute teacher already has a period at this time' using errcode = '23505';
  end if;
  insert into public.school_period_covers(period_id, day, substitute_id)
  values(p.id, p_day, p_teacher)
  on conflict(period_id, day) do update set substitute_id = excluded.substitute_id;
end;
$$;

create function public.school_live_remove_period(p_period_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare v jsonb := public.school_live_profile(); s uuid := (v->>'schoolId')::uuid;
begin
  if not coalesce((v->>'canManage')::boolean, false) then
    raise exception 'School schedule permission required' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(s::text, 0));
  delete from public.school_periods where id = p_period_id and school_id = s;
  if not found then raise exception 'Period not found' using errcode = '22023'; end if;
end;
$$;

create function public.school_live_period_scope(p_period_id uuid, p_day date)
returns public.school_periods
language plpgsql stable security definer set search_path = ''
as $$
declare v jsonb := public.school_live_profile();
  s uuid := (v->>'schoolId')::uuid; t uuid := (v->>'teacherId')::uuid;
  p public.school_periods%rowtype;
begin
  select * into p from public.school_periods where id = p_period_id and school_id = s;
  if not found or p_day is null or p.weekday <> extract(dow from p_day) or p_day > (now() at time zone 'Asia/Riyadh')::date then
    raise exception 'Choose a past or current period from your school' using errcode = '22023';
  end if;
  if not coalesce((v->>'canManage')::boolean, false)
    and not coalesce(t = coalesce((
      select c.substitute_id from public.school_period_covers c where c.period_id = p.id and c.day = p_day
    ), p.teacher_id), false) then
    raise exception 'You are not assigned to record this period' using errcode = '42501';
  end if;
  return p;
end;
$$;

create function public.school_live_roll(p_period_id uuid, p_day date)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare p public.school_periods := public.school_live_period_scope(p_period_id,p_day);
begin
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', st.id, 'name', st.full_name, 'status', a.status)
      order by st.full_name, st.id)
    from public.students st
    left join public.school_period_attendance a on a.student_id = st.id and a.period_id = p.id and a.day = p_day
    where st.school_id = p.school_id and (st.grade,st.class) = (p.grade,p.section)
  ), '[]'::jsonb);
end;
$$;

create function public.school_live_save_roll(p_period_id uuid, p_day date, p_records jsonb)
returns integer
language plpgsql security definer set search_path = ''
as $$
declare p public.school_periods; affected integer;
begin
  -- The cutoff and substitute assignment are checked inside the same transaction as the write.
  select * into p from public.school_periods where id = p_period_id;
  if not found then raise exception 'Period not found' using errcode = '22023'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p.school_id::text, 0));
  p := public.school_live_period_scope(p_period_id,p_day);

  if jsonb_typeof(p_records) is distinct from 'array' then
    raise exception 'Invalid roster' using errcode = '22023';
  end if;
  if jsonb_array_length(p_records) not between 1 and 200 or exists (
    select 1 from jsonb_to_recordset(p_records) as r(student_id uuid, status text)
    left join public.students st on st.id = r.student_id and st.school_id = p.school_id
      and (st.grade,st.class) = (p.grade,p.section)
    where st.id is null or r.status is null or r.status not in ('present','absent','late','excused')
  ) then
    raise exception 'Roster records do not match the period' using errcode = '22023';
  end if;
  insert into public.school_period_attendance as a(period_id, day, student_id, status, recorded_by)
  select p.id, p_day, r.student_id, r.status, auth.uid()
  from jsonb_to_recordset(p_records) as r(student_id uuid, status text)
  on conflict(period_id, day, student_id) do update
  set status = excluded.status, recorded_by = excluded.recorded_by, updated_at = now()
  where a.status is distinct from excluded.status;
  get diagnostics affected = row_count;
  return affected;
end;
$$;

revoke all on function public.school_live_period_scope(uuid,date) from public, anon, authenticated;
revoke all on function public.school_live_profile(), public.school_live_enable_brand(),
  public.school_live_timings(date), public.school_live_week(date), public.school_live_add_period(smallint,smallint,time,time,text,text,text,uuid),
  public.school_live_staff_absence(uuid,date,boolean), public.school_live_cover(uuid,date,uuid), public.school_live_remove_period(uuid),
  public.school_live_roll(uuid,date), public.school_live_save_roll(uuid,date,jsonb)
  from public, anon, authenticated;
grant execute on function public.school_live_profile(), public.school_live_enable_brand(),
  public.school_live_timings(date), public.school_live_week(date), public.school_live_add_period(smallint,smallint,time,time,text,text,text,uuid),
  public.school_live_staff_absence(uuid,date,boolean), public.school_live_cover(uuid,date,uuid), public.school_live_remove_period(uuid),
  public.school_live_roll(uuid,date), public.school_live_save_roll(uuid,date,jsonb)
  to authenticated;

commit;
