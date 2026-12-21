begin;

create function public.school_bind_legacy_qadisiyah_staff(p_handle text, p_user uuid, p_is_principal boolean)
returns void language plpgsql security definer set search_path='' as $$
declare
  school uuid;
  staff public.teachers%rowtype;
  identifier text := 'qadisiyah-legacy-staff-' || p_handle;
begin
  if (p_is_principal is true and p_handle is distinct from 'a1')
    or (p_is_principal is false and coalesce(p_handle,'') !~ '^[at][1-9][0-9]?$')
    or p_is_principal is null then
    raise exception 'Unknown school account' using errcode='42501';
  end if;

  select s.id into strict school from public.schools s
  join public.school_live_settings cfg on cfg.school_id=s.id
  where s.code='QADISIYAH' and cfg.brand='qadisiyah';
  perform pg_advisory_xact_lock(hashtextextended(school::text,3));

  if exists (select 1 from public.user_roles r where r.user_id=p_user) then
    raise exception 'Account already linked' using errcode='23505';
  end if;

  if p_is_principal then
    if exists (select 1 from public.user_roles r where r.school_id=school and r.role='principal') then
      raise exception 'Principal already linked' using errcode='23505';
    end if;
    insert into public.profiles(user_id,national_id,full_name) values(p_user,identifier,'مدير متوسطة القادسية');
    insert into public.user_roles(user_id,role,school_id) values(p_user,'principal',school);
  else
    select t.* into strict staff from public.teachers t
    join public.school_staff_source_accounts a on a.teacher_id=t.id and a.school_id=t.school_id
    where a.school_id=school and a.source_handle=p_handle and not t.is_approved
      and t.national_id='qadisiyah-pending-'||t.id::text
    for update of t;
    insert into public.profiles(user_id,national_id,full_name) values(p_user,identifier,staff.full_name);
    insert into public.user_roles(user_id,role,school_id) values(p_user,'teacher',school);
    update public.teachers set national_id=identifier,is_approved=true where id=staff.id and school_id=school;
  end if;
end;
$$;
revoke all on function public.school_bind_legacy_qadisiyah_staff(text,uuid,boolean) from public,anon,authenticated;
grant execute on function public.school_bind_legacy_qadisiyah_staff(text,uuid,boolean) to service_role;

commit;
