begin;

create table public.school_parent_access (
  student_id uuid primary key references public.students(id) on delete cascade,
  code_hash bytea not null unique,
  expires_at timestamptz not null,
  issued_by uuid references auth.users(id) on delete set null,
  issued_at timestamptz not null default now()
);
alter table public.school_parent_access enable row level security;
revoke all on public.school_parent_access from public, anon, authenticated;

create function public.school_parent_students(p_grade text, p_section text)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare v jsonb := public.school_live_profile();
begin
  if coalesce(v->>'role','') <> 'principal' then
    raise exception 'Only the school principal manages parent codes' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', s.id, 'name', s.full_name, 'expiresAt', p.expires_at)
      order by s.full_name, s.id)
    from public.students s
    left join public.school_parent_access p on p.student_id = s.id and p.expires_at > now()
    where s.school_id = (v->>'schoolId')::uuid and (s.grade, s.class) = (p_grade,p_section)
  ), '[]'::jsonb);
end;
$$;

create function public.school_parent_issue(p_student_id uuid)
returns text
language plpgsql security definer set search_path = ''
as $$
declare v jsonb := public.school_live_profile(); plain_code text;
begin
  if coalesce(v->>'role','') <> 'principal'
    or not exists(select 1 from public.students where id = p_student_id and school_id = (v->>'schoolId')::uuid)
  then raise exception 'Only the school principal can issue this code' using errcode = '42501'; end if;

  plain_code := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  insert into public.school_parent_access(student_id, code_hash, expires_at, issued_by)
  values (p_student_id, sha256(convert_to(plain_code,'UTF8')), now() + interval '90 days', auth.uid())
  on conflict(student_id) do update
  set code_hash = excluded.code_hash, expires_at = excluded.expires_at, issued_by = excluded.issued_by, issued_at = now();
  return plain_code;
end;
$$;

create function public.school_parent_revoke(p_student_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare v jsonb := public.school_live_profile();
begin
  if coalesce(v->>'role','') <> 'principal'
    or not exists(select 1 from public.students where id = p_student_id and school_id = (v->>'schoolId')::uuid)
  then raise exception 'Only the school principal can revoke this code' using errcode = '42501'; end if;
  delete from public.school_parent_access where student_id = p_student_id;
end;
$$;

create function public.school_parent_summary(p_code text)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare student public.students%rowtype;
begin
  if p_code is null or p_code !~ '^[0-9a-f]{64}$' then return null; end if;
  select s.* into student
  from public.school_parent_access p join public.students s on s.id = p.student_id
  where p.code_hash = sha256(convert_to(p_code,'UTF8')) and p.expires_at > now();

  if not found then return null; end if;
  return jsonb_build_object(
    'name', student.full_name,
    'schoolName', (select s.name from public.schools s where s.id = student.school_id),
    'grade', student.grade,
    'section', student.class,
    'periodAttendance', coalesce((
      select jsonb_agg(jsonb_build_object('subject', p.subject, 'period', p.period, 'day', p.day, 'status', p.status)
        order by p.day desc, p.period)
      from (
        select slot.subject, slot.period, a.day, a.status
        from public.school_period_attendance a join public.school_periods slot on slot.id = a.period_id
        where a.student_id = student.id and slot.school_id = student.school_id
        order by a.day desc, slot.period limit 60
      ) p
    ), '[]'::jsonb),
    'dailyAttendance', coalesce((
      select jsonb_agg(jsonb_build_object('day', a.date, 'status', a.status) order by a.date desc)
      from (
        select ar.date, ar.status from public.attendance_records ar
        where ar.student_id = student.id order by ar.date desc limit 30
      ) a
    ), '[]'::jsonb),
    'grades', coalesce((
      select jsonb_agg(jsonb_build_object('subject', g.subject, 'day', g.date, 'score', g.current_grade, 'maxScore', g.max_grade)
        order by g.date desc, g.created_at desc)
      from (
        select gr.subject, gr.date, gr.current_grade, gr.max_grade, gr.created_at
        from public.grade_records gr where gr.student_id = student.id
        order by gr.date desc, gr.created_at desc limit 40
      ) g
    ), '[]'::jsonb)
  );
end;
$$;

revoke all on function public.school_parent_students(text,text), public.school_parent_issue(uuid), public.school_parent_revoke(uuid),
  public.school_parent_summary(text) from public, anon, authenticated;
grant execute on function public.school_parent_students(text,text), public.school_parent_issue(uuid), public.school_parent_revoke(uuid)
  to authenticated;
grant execute on function public.school_parent_summary(text) to anon, authenticated;

commit;
