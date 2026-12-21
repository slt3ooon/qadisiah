begin;

create table public.school_student_aliases (
  school_id uuid not null references public.schools(id) on delete cascade,
  username text not null check (username ~ '^[a-z0-9][a-z0-9._-]{2,39}$'),
  student_id uuid not null unique references public.students(id) on delete cascade,
  primary key(school_id,username)
);
alter table public.school_student_aliases enable row level security;
revoke all on public.school_student_aliases from public, anon, authenticated;

create function public.school_qadisiyah_accounts()
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare v jsonb := public.school_live_profile(); sid uuid := (v->>'schoolId')::uuid;
begin
  if coalesce(v->>'role','') <> 'principal' or v->>'brand' is distinct from 'qadisiyah' then
    raise exception 'Qadisiyah principal required' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'schoolCode',(select code from public.schools where id=sid),
    'accounts', coalesce((
      select jsonb_agg(jsonb_build_object('username',a.username,'name',s.full_name,'grade',s.grade,'section',s.class,'studentId',s.id,
        'active',exists(select 1 from public.student_credentials c where c.student_id=s.id))
        order by s.grade,s.class,s.full_name)
      from public.school_student_aliases a join public.students s on s.id=a.student_id and s.school_id=a.school_id
      where a.school_id=sid
    ),'[]'::jsonb)
  );
end;
$$;

create function public.school_qadisiyah_import_students(p_rows jsonb)
returns integer
language plpgsql security definer set search_path = ''
as $$
declare v jsonb := public.school_live_profile(); sid uuid := (v->>'schoolId')::uuid;
  r record; st public.students%rowtype; affected integer := 0;
begin
  if coalesce(v->>'role','') <> 'principal' or v->>'brand' is distinct from 'qadisiyah' then
    raise exception 'Qadisiyah principal required' using errcode = '42501';
  end if;
  if jsonb_typeof(p_rows) is distinct from 'array' then raise exception 'Invalid roster file' using errcode = '22023'; end if;
  if jsonb_array_length(p_rows) not between 1 and 600 then raise exception 'Import between 1 and 600 students' using errcode = '22023'; end if;
  perform pg_advisory_xact_lock(hashtextextended(sid::text, 1));
  if exists (
    select 1 from jsonb_to_recordset(p_rows) as r(username text) group by lower(btrim(username)) having count(*) > 1
  ) then raise exception 'Duplicate username in roster file' using errcode = '23505'; end if;

  for r in
    select lower(btrim(x.username)) as username, btrim(x.full_name) as full_name, btrim(x.grade) as grade,
      btrim(x.section) as section, x.student_id
    from jsonb_to_recordset(p_rows) x(username text,full_name text,grade text,section text,student_id uuid)
  loop
    if coalesce(r.username,'') !~ '^[a-z0-9][a-z0-9._-]{2,39}$' or coalesce(length(r.full_name),0) not between 2 and 120
      or coalesce(length(r.grade),0) not between 1 and 40 or coalesce(length(r.section),0) not between 1 and 24 then
      raise exception 'Invalid student detail in roster file' using errcode = '22023';
    end if;
    select s.* into st from public.school_student_aliases a join public.students s on s.id=a.student_id and s.school_id=a.school_id
    where a.school_id=sid and a.username=r.username;
    if found then
      if (r.student_id is null or r.student_id=st.id) and (st.full_name,st.grade,st.class) = (r.full_name,r.grade,r.section) then continue; end if;
      raise exception 'Username belongs to a different student record' using errcode = '23505';
    end if;
    if r.student_id is not null then
      select * into st from public.students where id=r.student_id and school_id=sid
        and (full_name,grade,class) = (r.full_name,r.grade,r.section);
      if not found then raise exception 'Student mapping does not match school records' using errcode = '22023'; end if;
    else
      if exists(select 1 from public.students where school_id=sid and (full_name,grade,class)=(r.full_name,r.grade,r.section)) then
        raise exception 'An existing student requires an explicit record mapping' using errcode = '23505';
      end if;
      insert into public.students(school_id, national_id, full_name, grade, class)
      values(sid, 'qadisiyah-' || gen_random_uuid()::text, r.full_name, r.grade, r.section)
      returning * into st;
    end if;

    insert into public.school_student_aliases(school_id,username,student_id) values(sid,r.username,st.id);
    affected := affected+1;
  end loop;

  return affected;
end;
$$;

create function public.school_qadisiyah_student_login(p_school_code text,p_username text)
returns table(id uuid,user_id uuid,full_name text,grade text,class text,school_id uuid)
language sql stable security definer set search_path = ''
as $$
  select s.id,s.user_id,s.full_name,s.grade,s.class,s.school_id
  from public.school_student_aliases a join public.students s on s.id=a.student_id and s.school_id=a.school_id
  join public.school_live_settings b on b.school_id=a.school_id and b.brand='qadisiyah'
  join public.schools sc on sc.id=a.school_id
  where a.username=lower(btrim(p_username)) and lower(sc.code)=lower(btrim(p_school_code))
    and not exists (
      select 1 from public.schools other join public.school_live_settings enabled on enabled.school_id=other.id
      where other.id<>sc.id and enabled.brand='qadisiyah' and lower(other.code)=lower(sc.code)
    )
  limit 1;
$$;

revoke all on function public.school_qadisiyah_accounts(), public.school_qadisiyah_import_students(jsonb),
  public.school_qadisiyah_student_login(text,text) from public, anon, authenticated;
grant execute on function public.school_qadisiyah_accounts(), public.school_qadisiyah_import_students(jsonb) to authenticated;
grant execute on function public.school_qadisiyah_student_login(text,text) to service_role;

commit;
