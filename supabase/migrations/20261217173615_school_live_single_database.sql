begin;

-- Existing dashboards use daily exceptions. A present student has no exception row.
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
    where r.status is null or r.status not in ('present','absent','late','excused')
  ) then raise exception 'Invalid attendance status' using errcode='22023'; end if;

  delete from public.attendance_records a using jsonb_to_recordset(p_records) r(student_id uuid,status text)
    where a.date=p_date and a.student_id=r.student_id and r.status='present';
  insert into public.attendance_records(student_id,teacher_id,date,status)
    select r.student_id,teacher,p_date,r.status from jsonb_to_recordset(p_records) r(student_id uuid,status text)
    where r.status<>'present' order by r.student_id
    on conflict(student_id,date) do update set status=excluded.status,teacher_id=coalesce(excluded.teacher_id,attendance_records.teacher_id);
  return jsonb_array_length(p_records);
end;
$$;

-- Supabase projects can have different default privileges. Use explicit grants for the dashboard.
grant usage on schema public to authenticated, anon, service_role;
grant select,insert,update,delete on all tables in schema public to service_role;
grant usage,select on all sequences in schema public to service_role;
grant select on public.user_roles, public.profiles, public.subjects to authenticated;
grant update(full_name) on public.profiles to authenticated;
grant select,update,delete on public.teachers to authenticated;
grant select,insert,update,delete on public.students, public.attendance_records, public.grade_records,
  public.announcements, public.notifications, public.student_tickets, public.grade_components,
  public.conversations, public.messages, public.chat_settings, public.outstanding_categories,
  public.outstanding_entries, public.activity_programs, public.activity_custom_sections,
  public.activity_custom_items, public.activity_plans to authenticated;

revoke all on public.schools from anon,authenticated;
grant select(id,name,code,school_level,monthly_tests_url,created_at,updated_at),
  update(name,school_level,monthly_tests_url),delete on public.schools to authenticated;
revoke all on public.school_settings, public.system_settings from anon;
revoke truncate,references,trigger on public.school_settings, public.system_settings from authenticated;
revoke all on public.student_credentials from anon,authenticated;
grant select(student_id) on public.student_credentials to authenticated;

drop policy if exists "School members can view students" on public.students;
drop policy if exists "School members can view student tickets" on public.student_tickets;
drop policy if exists "Staff can manage student tickets" on public.student_tickets;
drop policy if exists "Staff can manage attendance" on public.attendance_records;
drop policy if exists "Staff can manage grades" on public.grade_records;
create policy "Assigned staff manage grades" on public.grade_records for all to authenticated
using (public.is_approved_school_staff(auth.uid(), public.get_user_school_id(auth.uid()))
  and exists (select 1 from public.students s where s.id=student_id and s.school_id=public.get_user_school_id(auth.uid()))
  and (public.has_role(auth.uid(),'principal') or public.validate_teacher_assignment(auth.uid(),student_id,subject)));
create policy "School principal manages daily attendance" on public.attendance_records for all to authenticated
using (public.has_role(auth.uid(),'principal') and exists (
  select 1 from public.students s where s.id=student_id and s.school_id=public.get_user_school_id(auth.uid())
));
revoke all on function public.get_school_terms_settings(uuid),public.save_school_terms_settings(uuid,jsonb),
  public.save_system_holidays(jsonb),public.principal_clear_student_password(uuid),
  public.principal_reset_student_password(uuid,text,text),public.save_attendance_batch(date,jsonb)
  from public,anon;
grant execute on function public.get_school_terms_settings(uuid),public.save_school_terms_settings(uuid,jsonb),
  public.save_system_holidays(jsonb),public.principal_clear_student_password(uuid),
  public.principal_reset_student_password(uuid,text,text),public.save_attendance_batch(date,jsonb)
  to authenticated;

commit;
