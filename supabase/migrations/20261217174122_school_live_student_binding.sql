begin;

-- Finish first sign-in under a row lock. All three references must belong to the same school.
create function public.school_live_bind_student(p_student uuid, p_school uuid, p_user uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare st public.students;
begin
  select * into st from public.students where id=p_student and school_id=p_school for update;
  if not found or p_user is null or (st.user_id is not null and st.user_id<>p_user) then
    raise exception 'Student account mismatch' using errcode='23505';
  end if;
  perform 1 from auth.users where id=p_user for update;
  if not found or exists (select 1 from public.students where user_id=p_user and id<>p_student)
    or exists (select 1 from public.user_roles where user_id=p_user and (role<>'student' or school_id is distinct from p_school))
    or exists (select 1 from public.profiles where user_id=p_user and national_id<>'student-' || p_student::text) then
    raise exception 'Account already in use or unavailable' using errcode='23505';
  end if;
  insert into public.profiles(user_id,national_id,full_name)
    values(p_user,'student-' || p_student::text,st.full_name) on conflict(user_id) do nothing;
  insert into public.user_roles(user_id,role,school_id)
    values(p_user,'student',p_school) on conflict(user_id,role,school_id) do nothing;
  update public.students set user_id=p_user where id=p_student and user_id is null;
end;
$$;
revoke all on function public.school_live_bind_student(uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.school_live_bind_student(uuid,uuid,uuid) to service_role;

commit;
