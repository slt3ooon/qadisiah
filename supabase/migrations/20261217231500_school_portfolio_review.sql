begin;

-- One private file can substantiate several criteria. Keep the primary criterion
-- field for existing clients and the existing evidence/attachment identity.
alter table public.school_staff_evidence
  add column other_criteria smallint[] not null default '{}',
  add column cycle integer not null default 1,
  add column revision integer not null default 1;
create index evidence_teacher_cycle on public.school_staff_evidence(school_id,teacher_id,cycle);

create table school_private.portfolio_archives (
  school_id uuid not null references public.schools on delete cascade,
  teacher_id uuid not null references public.teachers on delete cascade,
  cycle integer not null,
  label text not null check(char_length(btrim(label)) between 1 and 40),
  archived_at timestamptz not null default now(),
  primary key(school_id, teacher_id, cycle),
  unique(school_id,teacher_id,label)
);
create table school_private.portfolio_reviews (
  school_id uuid not null references public.schools on delete cascade,
  teacher_id uuid not null references public.teachers on delete cascade,
  assessor uuid not null references auth.users on delete cascade,
  cycle integer not null,
  revision integer not null,
  marks jsonb not null,
  updated_at timestamptz not null default now(),
  primary key(school_id,teacher_id,assessor,cycle)
);
alter table school_private.portfolio_archives enable row level security;
alter table school_private.portfolio_reviews enable row level security;
revoke all on school_private.portfolio_archives,school_private.portfolio_reviews from public,anon,authenticated;

create function school_private.portfolio_cycle(sid uuid,tid uuid)
returns integer language sql stable set search_path=''
as $$select coalesce(max(a.cycle),0)+1 from school_private.portfolio_archives a
     where a.school_id=sid and a.teacher_id=tid$$;
revoke all on function school_private.portfolio_cycle(uuid,uuid) from public,anon,authenticated;

create or replace function public.school_staff_portfolio()
returns jsonb language plpgsql stable security definer set search_path=''
as $$
declare
  v jsonb := public.school_live_profile();
  sid uuid := (v->>'schoolId')::uuid;
  tid uuid := (v->>'teacherId')::uuid;
  manager boolean := v->>'role'='principal';
begin
  if sid is null or coalesce(v->>'role','') not in ('teacher','principal') then
    raise exception 'School staff account required' using errcode='42501';
  end if;
  return jsonb_build_object(
    'cycle',case when not manager then school_private.portfolio_cycle(sid,tid) end,
    'entries',coalesce((
      select jsonb_agg(jsonb_build_object(
        'id',e.id,'teacherId',t.id,'teacherName',t.full_name,'title',e.title,'summary',e.summary,
        'criterion',e.criterion,'criteria',array_prepend(e.criterion,e.other_criteria),
        'attachment',e.attachment,'shared',e.shared,'createdAt',e.created_at,'revision',e.revision,'cycle',e.cycle)
        order by e.cycle desc,e.created_at desc,e.id)
      from public.school_staff_evidence e join public.teachers t on t.school_id=e.school_id and t.id=e.teacher_id
      where e.school_id=sid and t.is_approved and
        ((manager and e.shared) or (not manager and t.id=tid and e.owner_id=auth.uid()))
    ),'[]'::jsonb),
    'archives',coalesce((
      select jsonb_agg(jsonb_build_object('teacherId',a.teacher_id,'cycle',a.cycle,'label',a.label,'at',a.archived_at)
        order by a.cycle desc) from school_private.portfolio_archives a
      where a.school_id=sid and ((not manager and a.teacher_id=tid) or (manager and (
        exists(select 1 from public.school_staff_evidence e where e.school_id=sid and e.teacher_id=a.teacher_id and e.cycle=a.cycle and e.shared)
        or exists(select 1 from school_private.portfolio_reviews r where r.school_id=sid and r.teacher_id=a.teacher_id and r.cycle=a.cycle and r.assessor=auth.uid())
      )))
    ),'[]'::jsonb),
    'ratings',case when manager then coalesce((
      select jsonb_agg(jsonb_build_object('id',t.id,'name',t.full_name,'rating',r.rating,
        'cycle',school_private.portfolio_cycle(sid,t.id)) order by t.full_name,t.id)
      from public.teachers t left join public.school_staff_ratings r on r.teacher_id=t.id and r.school_id=sid and r.assessor_id=auth.uid()
      where t.school_id=sid and t.is_approved
    ),'[]'::jsonb) else '[]'::jsonb end,
    'reviews',case when manager then coalesce((
      select jsonb_agg(jsonb_build_object('teacherId',r.teacher_id,'cycle',r.cycle,'marks',r.marks,'revision',r.revision))
      from school_private.portfolio_reviews r join public.teachers t on t.id=r.teacher_id and t.school_id=sid and t.is_approved
      where r.school_id=sid and r.assessor=auth.uid()
    ),'[]'::jsonb) else '[]'::jsonb end
  );
end;
$$;

-- All writes to a teacher's file serialize against the start of a new year.
create function school_private.portfolio_save(p_id uuid,p_cycle integer,p_revision integer,p_criteria smallint[],
  p_title text,p_summary text,p_shared boolean)
returns uuid language plpgsql security definer set search_path=''
as $$
declare
  v jsonb := public.school_live_profile();
  sid uuid := (v->>'schoolId')::uuid;
  tid uuid := (v->>'teacherId')::uuid;
  result uuid;
  active integer;
begin
  if sid is null or tid is null or v->>'role' is distinct from 'teacher' then
    raise exception 'Teacher account required' using errcode='42501';
  end if;
  if p_criteria is null or array_ndims(p_criteria) is distinct from 1 or array_lower(p_criteria,1)<>1
    or cardinality(p_criteria) not between 1 and 11
    or cardinality(p_criteria)<>(select count(distinct x) from unnest(p_criteria) x where x between 1 and 11)
    or p_shared is null or nullif(btrim(p_title),'') is null or nullif(btrim(p_summary),'') is null then
    raise exception 'Invalid evidence' using errcode='22023';
  end if;
  perform 1 from public.teachers where id=tid and school_id=sid and is_approved for update;
  if not found then raise exception 'Teacher required' using errcode='42501'; end if;
  active := school_private.portfolio_cycle(sid,tid);
  if p_cycle is distinct from active then raise exception 'Year changed' using errcode='40001'; end if;
  if p_id is null then
    insert into public.school_staff_evidence(school_id,teacher_id,owner_id,criterion,other_criteria,title,summary,shared,cycle)
    values(sid,tid,auth.uid(),p_criteria[1],p_criteria[2:11],btrim(p_title),btrim(p_summary),p_shared,active)
    returning id into result;
  else
    update public.school_staff_evidence set criterion=p_criteria[1],other_criteria=p_criteria[2:11],
      title=btrim(p_title),summary=btrim(p_summary),shared=p_shared,revision=revision+1
    where id=p_id and teacher_id=tid and school_id=sid and owner_id=auth.uid() and cycle=active and revision=p_revision
    returning id into result;
    if not found then raise exception 'Evidence changed' using errcode='40001'; end if;
  end if;
  return result;
end;
$$;
create function public.school_portfolio_save(p_id uuid,p_cycle integer,p_revision integer,p_criteria smallint[],
  p_title text,p_summary text,p_shared boolean)
returns uuid language sql security invoker set search_path=''
as $$select school_private.portfolio_save(p_id,p_cycle,p_revision,p_criteria,p_title,p_summary,p_shared)$$;

-- Preserve the original single-criterion RPC for legacy records. Do not let a
-- client unaware of linked criteria silently drop those links or edit an archive.
create or replace function public.school_staff_save_evidence(p_id uuid,p_criterion smallint,p_title text,p_summary text,p_shared boolean)
returns uuid language plpgsql security definer set search_path=''
as $$
declare v jsonb := public.school_live_profile(); rev integer;
begin
  select revision into rev from public.school_staff_evidence where id=p_id and owner_id=auth.uid() and cardinality(other_criteria)=0;
  return school_private.portfolio_save(p_id,school_private.portfolio_cycle((v->>'schoolId')::uuid,(v->>'teacherId')::uuid),
    rev,array[p_criterion],p_title,p_summary,p_shared);
end;
$$;

create function school_private.portfolio_archive(p_cycle integer,p_label text,p_expected jsonb)
returns integer language plpgsql security definer set search_path=''
as $$
declare
  v jsonb := public.school_live_profile();
  sid uuid := (v->>'schoolId')::uuid;
  tid uuid := (v->>'teacherId')::uuid;
  snapshot jsonb;
  total integer;
begin
  if sid is null or tid is null or v->>'role' is distinct from 'teacher' then
    raise exception 'Teacher required' using errcode='42501';
  end if;
  if coalesce(char_length(btrim(p_label)),0) not between 1 and 40 then raise exception 'Invalid year' using errcode='22023'; end if;
  perform 1 from public.teachers where id=tid and school_id=sid and is_approved for update;
  if not found then raise exception 'Teacher required' using errcode='42501'; end if;
  select jsonb_object_agg(e.id,e.revision),count(*) into snapshot,total from public.school_staff_evidence e
    where e.school_id=sid and e.teacher_id=tid and e.cycle=p_cycle;
  if total=0 or snapshot is distinct from p_expected or p_cycle is distinct from school_private.portfolio_cycle(sid,tid)
    then raise exception 'Contents changed' using errcode='40001'; end if;
  insert into school_private.portfolio_archives(school_id,teacher_id,cycle,label) values(sid,tid,p_cycle,btrim(p_label));
  return total;
end;
$$;
create function public.school_portfolio_archive(p_cycle integer,p_label text,p_expected jsonb)
returns integer language sql security invoker set search_path=''
as $$select school_private.portfolio_archive(p_cycle,p_label,p_expected)$$;

create function school_private.portfolio_review(p_teacher uuid,p_cycle integer,p_revision integer,p_marks jsonb)
returns integer language plpgsql security definer set search_path=''
as $$
declare
  v jsonb := public.school_live_profile();
  sid uuid := (v->>'schoolId')::uuid;
  next_rev integer;
begin
  if sid is null or v->>'role' is distinct from 'principal' then raise exception 'Principal required' using errcode='42501'; end if;
  perform 1 from public.teachers where id=p_teacher and school_id=sid and is_approved for update;
  if not found then raise exception 'Teacher unavailable' using errcode='42501'; end if;
  if p_cycle is distinct from school_private.portfolio_cycle(sid,p_teacher) or p_revision is null
    then raise exception 'Year changed' using errcode='40001'; end if;
  if jsonb_typeof(p_marks) is distinct from 'object' then raise exception 'Invalid review' using errcode='22023'; end if;
  if exists(select 1 from jsonb_each(p_marks) m where m.key !~ '^([1-9]|10|11)$' or jsonb_typeof(m.value)<>'object'
    or m.value - 'level' - 'note' <> '{}'::jsonb
    or (m.value ? 'level' and (jsonb_typeof(m.value->'level')<>'number' or m.value->>'level' !~ '^[1-5]$'))
    or (m.value ? 'note' and (jsonb_typeof(m.value->'note')<>'string' or length(m.value->>'note')>300)))
  then raise exception 'Invalid criterion' using errcode='22023'; end if;
  if p_revision=0 then
    insert into school_private.portfolio_reviews(school_id,teacher_id,assessor,cycle,revision,marks)
      values(sid,p_teacher,auth.uid(),p_cycle,1,p_marks) on conflict do nothing returning revision into next_rev;
  else
    update school_private.portfolio_reviews set marks=p_marks,revision=revision+1,updated_at=now()
      where school_id=sid and teacher_id=p_teacher and cycle=p_cycle and assessor=auth.uid() and revision=p_revision
      returning revision into next_rev;
  end if;
  if next_rev is null then raise exception 'Review changed' using errcode='40001'; end if;
  return next_rev;
end;
$$;
create function public.school_portfolio_review(p_teacher uuid,p_cycle integer,p_revision integer,p_marks jsonb)
returns integer language sql security invoker set search_path=''
as $$select school_private.portfolio_review(p_teacher,p_cycle,p_revision,p_marks)$$;

revoke all on function school_private.portfolio_save(uuid,integer,integer,smallint[],text,text,boolean),
  public.school_portfolio_save(uuid,integer,integer,smallint[],text,text,boolean),
  school_private.portfolio_archive(integer,text,jsonb),public.school_portfolio_archive(integer,text,jsonb),
  school_private.portfolio_review(uuid,integer,integer,jsonb),public.school_portfolio_review(uuid,integer,integer,jsonb)
  from public,anon,authenticated;
grant execute on function school_private.portfolio_save(uuid,integer,integer,smallint[],text,text,boolean),
  public.school_portfolio_save(uuid,integer,integer,smallint[],text,text,boolean),
  school_private.portfolio_archive(integer,text,jsonb),public.school_portfolio_archive(integer,text,jsonb),
  school_private.portfolio_review(uuid,integer,integer,jsonb),public.school_portfolio_review(uuid,integer,integer,jsonb)
  to authenticated;

create or replace function public.school_staff_evidence_file(p_object text, p_write boolean)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select auth.uid() is not null and exists (
    select 1 from public.school_staff_evidence e
    cross join lateral (select public.school_live_profile() as v) viewer
    where e.school_id = (v->>'schoolId')::uuid
      and (
        e.owner_id = auth.uid() and v->>'role' = 'teacher' and e.teacher_id=(v->>'teacherId')::uuid
          and (not p_write or e.cycle=school_private.portfolio_cycle(e.school_id,e.teacher_id))
          and p_object = any(array[e.owner_id::text || '/' || e.id::text || '/evidence.pdf',
            e.owner_id::text || '/' || e.id::text || '/evidence.png', e.owner_id::text || '/' || e.id::text || '/evidence.jpg',
            e.owner_id::text || '/' || e.id::text || '/evidence.webp'])
        or not p_write and v->>'role' = 'principal' and e.shared and e.attachment = p_object
      )
  );
$$;

create or replace function public.school_staff_attach_evidence(p_id uuid, p_attachment text)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform 1 from public.teachers t join public.school_staff_evidence e on t.id=e.teacher_id
    where e.id=p_id and e.owner_id=auth.uid() for update of t;
  if not public.school_staff_evidence_file(p_attachment,true) or not exists (
    select 1 from storage.objects where bucket_id='school-staff-evidence' and name=p_attachment
  ) then raise exception 'Evidence file is unavailable' using errcode = '42501'; end if;
  update public.school_staff_evidence set attachment=p_attachment,revision=revision+1
  where id=p_id and owner_id=auth.uid() and split_part(p_attachment,'/',2) = p_id::text;
  if not found then raise exception 'Evidence entry not found' using errcode = '42501'; end if;
end;
$$;

commit;
