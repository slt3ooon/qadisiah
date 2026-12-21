begin;

create table public.school_staff_evidence (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  teacher_id uuid not null references public.teachers(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  criterion smallint not null check (criterion between 1 and 11),
  title text not null check (length(btrim(title)) between 1 and 150),
  summary text not null check (length(btrim(summary)) between 1 and 5000),
  attachment text,
  shared boolean not null default false,
  created_at timestamptz not null default now()
);
create index school_staff_evidence_school_idx on public.school_staff_evidence(school_id, owner_id);

create table public.school_staff_ratings (
  school_id uuid not null references public.schools(id) on delete cascade,
  teacher_id uuid not null references public.teachers(id) on delete cascade,
  rating smallint not null check (rating between 1 and 5),
  assessor_id uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key(school_id,teacher_id)
);

create table public.school_care_cases (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  created_by uuid references auth.users(id) on delete set null,
  category text not null check (category in ('guidance','health','permission','visit')),
  details text not null check (length(btrim(details)) between 1 and 2500),
  status text not null default 'open' check (status in ('open','in_progress','resolved')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index school_care_cases_scope_idx on public.school_care_cases(school_id,created_at desc);

alter table public.school_staff_evidence enable row level security;
alter table public.school_staff_ratings enable row level security;
alter table public.school_care_cases enable row level security;
revoke all on public.school_staff_evidence, public.school_staff_ratings, public.school_care_cases from public, anon, authenticated;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('school-staff-evidence','school-staff-evidence',false,10485760,array['application/pdf','image/png','image/jpeg','image/webp'])
on conflict(id) do nothing;

create function public.school_staff_evidence_file(p_object text, p_write boolean)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select auth.uid() is not null and exists (
    select 1 from public.school_staff_evidence e
    cross join lateral (select public.school_live_profile() as v) viewer
    where e.school_id = (v->>'schoolId')::uuid
      and (
        e.owner_id = auth.uid() and v->>'role' = 'teacher'
          and p_object = any(array[e.owner_id::text || '/' || e.id::text || '/evidence.pdf',
            e.owner_id::text || '/' || e.id::text || '/evidence.png', e.owner_id::text || '/' || e.id::text || '/evidence.jpg',
            e.owner_id::text || '/' || e.id::text || '/evidence.webp'])
        or not p_write and v->>'role' = 'principal' and e.shared and e.attachment = p_object
      )
  );
$$;

create policy school_staff_evidence_upload on storage.objects for insert to authenticated
with check(bucket_id = 'school-staff-evidence' and public.school_staff_evidence_file(name, true));

create policy school_staff_evidence_read on storage.objects for select to authenticated
using(bucket_id = 'school-staff-evidence' and public.school_staff_evidence_file(name, false));

create policy school_staff_evidence_replace on storage.objects for update to authenticated
using(bucket_id = 'school-staff-evidence' and public.school_staff_evidence_file(name, true))
with check(bucket_id = 'school-staff-evidence' and public.school_staff_evidence_file(name, true));

create function public.school_staff_portfolio()
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare v jsonb := public.school_live_profile(); sid uuid := (v->>'schoolId')::uuid; is_principal boolean := v->>'role' = 'principal';
begin
  if sid is null or coalesce(v->>'role','') not in ('principal','teacher') then
    raise exception 'School staff account required' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'entries', coalesce((
      select jsonb_agg(jsonb_build_object('id', e.id, 'criterion', e.criterion, 'title', e.title, 'summary', e.summary,
        'attachment', e.attachment, 'shared', e.shared, 'teacherName', t.full_name, 'createdAt', e.created_at)
        order by e.criterion,e.created_at desc)
      from public.school_staff_evidence e join public.teachers t on t.id = e.teacher_id
      where e.school_id = sid and (e.owner_id = auth.uid() or is_principal and e.shared)
    ), '[]'::jsonb),
    'ratings', case when is_principal then coalesce((
      select jsonb_agg(jsonb_build_object('id',t.id,'name',t.full_name,'rating',r.rating) order by t.full_name,t.id)
      from public.teachers t left join public.school_staff_ratings r on r.teacher_id = t.id and r.school_id = sid
      where t.school_id = sid and t.is_approved
    ),'[]'::jsonb) else '[]'::jsonb end
  );
end;
$$;

create function public.school_staff_save_evidence(p_id uuid, p_criterion smallint, p_title text, p_summary text, p_shared boolean)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare v jsonb := public.school_live_profile(); sid uuid := (v->>'schoolId')::uuid; result uuid;
begin
  if sid is null or coalesce(v->>'role','') <> 'teacher' then
    raise exception 'Teacher account required' using errcode = '42501';
  end if;
  if p_id is null then
    insert into public.school_staff_evidence(school_id,teacher_id,owner_id,criterion,title,summary,shared)
    values(sid,(v->>'teacherId')::uuid,auth.uid(),p_criterion,btrim(p_title),btrim(p_summary),p_shared)
    returning id into result;
  else
    update public.school_staff_evidence set criterion=p_criterion, title=btrim(p_title), summary=btrim(p_summary), shared=p_shared
    where id=p_id and owner_id=auth.uid() and school_id=sid returning id into result;
    if not found then raise exception 'Evidence entry not found' using errcode = '42501'; end if;
  end if;
  return result;
end;
$$;

create function public.school_staff_attach_evidence(p_id uuid, p_attachment text)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.school_staff_evidence_file(p_attachment,true) or not exists (
    select 1 from storage.objects where bucket_id='school-staff-evidence' and name=p_attachment
  ) then raise exception 'Evidence file is unavailable' using errcode = '42501'; end if;
  update public.school_staff_evidence set attachment=p_attachment
  where id=p_id and owner_id=auth.uid() and split_part(p_attachment,'/',2) = p_id::text;
  if not found then raise exception 'Evidence entry not found' using errcode = '42501'; end if;
end;
$$;

create function public.school_staff_rate(p_teacher uuid, p_rating smallint)
returns void
language plpgsql security definer set search_path = ''
as $$
declare v jsonb := public.school_live_profile(); sid uuid := (v->>'schoolId')::uuid;
begin
  if coalesce(v->>'role','') <> 'principal'
    or not exists(select 1 from public.teachers where id=p_teacher and school_id=sid and is_approved) then
    raise exception 'Principal account required' using errcode = '42501';
  end if;
  insert into public.school_staff_ratings (school_id,teacher_id,rating,assessor_id)
  values(sid,p_teacher,p_rating,auth.uid())
  on conflict(school_id,teacher_id) do update set rating=excluded.rating, assessor_id=excluded.assessor_id, updated_at=now();
end;
$$;

create function public.school_care_can_manage(v jsonb, category text)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce(v->>'role' = 'principal' or exists (
    select 1 from public.teachers t where t.id = (v->>'teacherId')::uuid and t.school_id = (v->>'schoolId')::uuid
      and t.is_approved and (
        category = 'health' and t.position = 'health_coordinator'
        or category <> 'health' and t.position in ('counselor','student_counselor','student_affairs_deputy','educational_deputy','vice_principal')
      )
  ),false);
$$;

create function public.school_care_list(p_grade text default null,p_section text default null)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare v jsonb := public.school_live_profile(); sid uuid := (v->>'schoolId')::uuid; student boolean := v->>'role' = 'student';
  has_scope boolean := public.school_care_can_manage(v,'guidance') or public.school_care_can_manage(v,'health');
begin
  if sid is null then raise exception 'School membership required' using errcode = '42501'; end if;
  return jsonb_build_object(
    'canManage',has_scope,
    'categories', (
      select jsonb_agg(x.category order by x.position) from
      (values ('guidance',1),('health',2),('permission',3),('visit',4)) x(category,position)
      where x.category='guidance' or public.school_care_can_manage(v,x.category)
    ),
    'cases',coalesce((
      select jsonb_agg(jsonb_build_object('id',c.id,'studentName',s.full_name,'category',c.category,
        'createdAt',c.created_at,'status',c.status,'canManage',public.school_care_can_manage(v,c.category),
        'details',c.details) order by c.created_at desc)
      from (
        select c.* from public.school_care_cases c where c.school_id=sid
          and (
            c.created_by=auth.uid() and (not student or c.student_id=(v->>'studentId')::uuid and c.category='guidance')
            or public.school_care_can_manage(v,c.category)
          )
        order by c.created_at desc limit 150
      ) c join public.students s on s.id=c.student_id and s.school_id=sid
    ),'[]'::jsonb),
    'classes',case when not student then coalesce((
      select jsonb_agg(jsonb_build_object('grade',grade,'section',class) order by grade,class)
      from (select distinct grade,class from public.students s where s.school_id=sid
        and (has_scope or public.school_live_teaches(v,s.grade,s.class))) groups
    ),'[]'::jsonb) else '[]'::jsonb end,
    'students',case when not student and p_grade is not null and p_section is not null
      and (has_scope or public.school_live_teaches(v,p_grade,p_section)) then coalesce((
        select jsonb_agg(jsonb_build_object('id',id,'name',full_name) order by full_name,id)
        from public.students where school_id=sid and (grade,class)=(p_grade,p_section)
      ),'[]'::jsonb) else '[]'::jsonb end
  );
end;
$$;

create function public.school_care_create(p_student uuid,p_category text,p_details text)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare v jsonb := public.school_live_profile(); sid uuid := (v->>'schoolId')::uuid;
  st public.students%rowtype; result uuid;
begin
  if sid is null then raise exception 'School membership required' using errcode = '42501'; end if;
  if v->>'role'='student' then
    if p_category is distinct from 'guidance' then raise exception 'Guidance request required' using errcode = '42501'; end if;
    p_student := (v->>'studentId')::uuid;
  end if;
  select * into st from public.students where id=p_student and school_id=sid;
  if not found or v->>'role' <> 'student' and not (
    public.school_care_can_manage(v,p_category)
    or p_category='guidance' and public.school_live_teaches(v,st.grade,st.class)
  ) then raise exception 'Care case permission required' using errcode = '42501'; end if;
  insert into public.school_care_cases (school_id,student_id,created_by,category,details)
  values (sid,st.id,auth.uid(),p_category,btrim(p_details)) returning id into result;
  return result;
end;
$$;

create function public.school_care_update(p_case uuid,p_status text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare v jsonb := public.school_live_profile();
begin
  update public.school_care_cases c set status=p_status,updated_at=now()
  where c.id=p_case and c.school_id=(v->>'schoolId')::uuid and public.school_care_can_manage(v,c.category);
  if not found then raise exception 'Care case permission required' using errcode = '42501'; end if;
end;
$$;

revoke all on function public.school_care_can_manage(jsonb,text) from public, anon, authenticated;
revoke all on function public.school_staff_evidence_file(text,boolean), public.school_staff_portfolio(),
  public.school_staff_save_evidence(uuid,smallint,text,text,boolean), public.school_staff_attach_evidence(uuid,text),
  public.school_staff_rate(uuid,smallint), public.school_care_list(text,text), public.school_care_create(uuid,text,text),
  public.school_care_update(uuid,text) from public, anon, authenticated;
grant execute on function public.school_staff_evidence_file(text,boolean), public.school_staff_portfolio(),
  public.school_staff_save_evidence(uuid,smallint,text,text,boolean), public.school_staff_attach_evidence(uuid,text),
  public.school_staff_rate(uuid,smallint), public.school_care_list(text,text), public.school_care_create(uuid,text,text),
  public.school_care_update(uuid,text) to authenticated;

commit;
