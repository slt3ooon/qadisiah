begin;

-- The original sign-in page already displays this directory. Keep the public
-- payload to a name, account identifier and sign-in group. Authentication
-- continues through the staff login endpoint.
create function public.school_qadisiyah_staff_picker()
returns table(handle text, display_name text, staff_group text)
language sql stable security definer set search_path=''
as $$
  with school as (
    select s.id from public.schools s
    join public.school_live_settings b on b.school_id=s.id and b.brand='qadisiyah'
    where lower(s.code)='qadisiyah'
  )
  select a.source_handle, t.full_name,
    case when a.source_handle ~ '^a' then 'administration' else 'teacher' end
  from school s
  join public.school_staff_source_accounts a on a.school_id=s.id
  join public.teachers t on t.id=a.teacher_id and t.school_id=s.id
  where a.source_handle ~ '^[at][1-9][0-9]?$'
  union all
  select 'a1'::text, 'مدير المدرسة'::text, 'administration'::text
  from school
  where not exists (
    select 1 from public.school_staff_source_accounts a
    where a.school_id=school.id and a.source_handle='a1'
  );
$$;

revoke all on function public.school_qadisiyah_staff_picker() from public,anon,authenticated;
grant execute on function public.school_qadisiyah_staff_picker() to anon,authenticated;

commit;
