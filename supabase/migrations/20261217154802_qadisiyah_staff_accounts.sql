begin;

create table public.school_staff_source_accounts (
  school_id uuid not null references public.schools(id) on delete cascade,
  source_handle text not null check (source_handle ~ '^[a-z0-9][a-z0-9._-]{2,39}$'),
  teacher_id uuid not null unique references public.teachers(id) on delete cascade,
  primary key(school_id,source_handle)
);
alter table public.school_staff_source_accounts enable row level security;
revoke all on public.school_staff_source_accounts from public, anon, authenticated;

create function public.school_qadisiyah_link_staff(
  p_principal uuid, p_school uuid, p_user uuid, p_name text, p_position text, p_source_handle text
)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare teacher uuid; local_id text := 'qadisiyah-staff-' || p_user::text;
begin
  if not exists (
    select 1 from public.user_roles r join public.school_live_settings s on s.school_id=r.school_id
    where r.user_id=p_principal and r.school_id=p_school and r.role='principal' and s.brand='qadisiyah'
  ) then raise exception 'Qadisiyah principal required' using errcode = '42501'; end if;
  if p_position is null or p_position not in ('teacher','student_affairs_deputy','educational_deputy','counselor','activity_leader','health_coordinator')
    or length(coalesce(btrim(p_name),'')) not between 2 and 120 then
    raise exception 'Invalid staff details' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_school::text, 3));
  if exists (select 1 from public.user_roles where user_id=p_user) then
    raise exception 'This account already has a role' using errcode = '23505';
  end if;
  insert into public.profiles(user_id,national_id,full_name) values(p_user,local_id,btrim(p_name));
  insert into public.user_roles(user_id,role,school_id) values(p_user,'teacher',p_school);
  insert into public.teachers(national_id,full_name,school_id,subjects,classes,is_approved,position)
  values(local_id,btrim(p_name),p_school,'{}','{}',true,p_position) returning id into teacher;
  if nullif(btrim(p_source_handle),'') is not null then
    insert into public.school_staff_source_accounts(school_id,source_handle,teacher_id)
    values(p_school,lower(btrim(p_source_handle)),teacher);
  end if;
  return teacher;
end;
$$;

revoke all on function public.school_qadisiyah_link_staff(uuid,uuid,uuid,text,text,text)
  from public, anon, authenticated;
grant execute on function public.school_qadisiyah_link_staff(uuid,uuid,uuid,text,text,text) to service_role;

commit;
