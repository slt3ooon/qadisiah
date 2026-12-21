begin;

-- Receive an authenticated operator's full directory snapshot. Existing rows
-- can be edited in Kashoufi, so differences are counted for review.
create function public.school_reconcile_qadisiyah_directory(p_rows jsonb,p_apply boolean default false)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  target_school uuid;
  result jsonb;
  expected integer;
  added integer;
begin
  if jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows) not between 1 and 900 then
    raise exception 'Invalid full directory snapshot' using errcode='22023';
  end if;
  if exists(select 1 from jsonb_array_elements(p_rows) item where jsonb_typeof(item) is distinct from 'object'
    or item - 'username' - 'full_name' - 'cls' <> '{}'::jsonb
    or coalesce(item->>'username','') !~ '^s[0-9]{4}$'
    or coalesce(item->>'cls','') !~ '^[1-5]-[1-3]$'
    or length(btrim(coalesce(item->>'full_name',''))) not between 2 and 120
    or item->>'full_name' ~ '[[:cntrl:]]')
    or (select count(distinct item->>'username') from jsonb_array_elements(p_rows) item) <> jsonb_array_length(p_rows) then
    raise exception 'Directory contains incompatible or duplicate records' using errcode='22023';
  end if;
  select s.id into strict target_school from public.schools s
  join public.school_live_settings b on b.school_id=s.id and b.brand='qadisiyah'
  where s.code='QADISIYAH';
  if p_apply is true then perform pg_advisory_xact_lock(hashtextextended(target_school::text,1)); end if;

  with incoming as (
    select r.username,btrim(r.full_name) full_name,
      (array['الأول متوسط','الثاني متوسط','الثالث متوسط'])[right(r.cls,1)::int] grade,split_part(r.cls,'-',1) section
    from jsonb_to_recordset(p_rows) r(username text,full_name text,cls text)
  ), existing as (
    select a.username,s.full_name,s.grade,s.class section
    from public.school_student_aliases a join public.students s on s.id=a.student_id and s.school_id=a.school_id
    where a.school_id=target_school
  )
  select jsonb_build_object(
    'new',count(*) filter (where e.username is null),
    'onlyOnDestination',count(*) filter (where i.username is null),
    'needsReview',count(*) filter (where i.username is not null and e.username is not null
      and (i.full_name,i.grade,i.section) is distinct from (e.full_name,e.grade,e.section)),
    'unchanged',count(*) filter (where (i.full_name,i.grade,i.section)=(e.full_name,e.grade,e.section))
  ) into result from incoming i full join existing e using(username);

  if p_apply is not true then return result || '{"added":0}'::jsonb; end if;
  expected := (result->>'new')::integer;
  if expected=0 then return result || '{"added":0}'::jsonb; end if;
  if (result->>'onlyOnDestination')::integer>0 then
    raise exception 'Review incomplete snapshot before adding students' using errcode='22023';
  end if;

  with incoming as materialized (
    select gen_random_uuid() student_id,r.username,btrim(r.full_name) full_name,
      (array['الأول متوسط','الثاني متوسط','الثالث متوسط'])[right(r.cls,1)::int] grade,split_part(r.cls,'-',1) section
    from jsonb_to_recordset(p_rows) r(username text,full_name text,cls text)
    where not exists(select 1 from public.school_student_aliases a where a.school_id=target_school and a.username=r.username)
  ), inserted as (
    insert into public.students(id,school_id,national_id,full_name,grade,class)
    select i.student_id,target_school,'qadisiyah-'||i.student_id::text,i.full_name,i.grade,i.section from incoming i
    where not exists(select 1 from public.students s where s.school_id=target_school and
      (s.full_name,s.grade,s.class)=(i.full_name,i.grade,i.section))
    returning id
  )
  insert into public.school_student_aliases(school_id,username,student_id)
  select target_school,i.username,i.student_id from incoming i join inserted s on s.id=i.student_id;
  get diagnostics added=row_count;
  if added <> expected then
    raise exception 'Student name conflicts with destination' using errcode='23505';
  end if;
  return result || jsonb_build_object('added',added);
end;
$$;
revoke all on function public.school_reconcile_qadisiyah_directory(jsonb,boolean) from public,anon,authenticated;
grant execute on function public.school_reconcile_qadisiyah_directory(jsonb,boolean) to service_role;

commit;
