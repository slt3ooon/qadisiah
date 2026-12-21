begin;

create table public.school_digital_training (
  school_id uuid not null references public.schools(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  teacher_id uuid not null references public.teachers(id) on delete cascade,
  active boolean not null default true,
  attendance boolean[] not null default '{false,false,false}' check (
    array_ndims(attendance)=1 and array_lower(attendance,1)=1
      and cardinality(attendance)=3 and array_position(attendance, null) is null
  ),
  evidence integer[] not null default '{0,0,0,0,0,0,0}' check (
    array_ndims(evidence)=1 and array_lower(evidence,1)=1
      and cardinality(evidence)=7 and array_position(evidence, null) is null and evidence <@ array[0,1,2]
  ),
  pre_score numeric(5,2) check (pre_score between 0 and 100),
  post_score numeric(5,2) check (post_score between 0 and 100),
  accelerator text not null default '' check (accelerator in ('','reading','math','search','speaking','copilot','agent')),
  documented boolean not null default false,
  note text not null default '' check (length(note) <= 300),
  revision integer not null default 0,
  primary key (school_id, owner_id, teacher_id)
);

alter table public.school_digital_training enable row level security;
revoke all on public.school_digital_training from public, anon, authenticated;

create function public.school_staff_digital_training()
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  viewer jsonb := public.school_live_profile();
  school uuid := (viewer->>'schoolId')::uuid;
begin
  if coalesce(viewer->>'brand','') <> 'qadisiyah' or coalesce(viewer->>'role','') not in ('principal','teacher') then
    raise exception 'Qadisiyah staff account required' using errcode = '42501';
  end if;
  if not ('digital' = any(public.school_duty_role_ids(viewer))) then
    return '{"canTrack":false,"staff":[],"entries":[]}'::jsonb;
  end if;

  return jsonb_build_object(
    'canTrack', true,
    'staff', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'name', t.full_name) order by t.full_name, t.id)
      from public.teachers t where t.school_id=school and t.is_approved), '[]'::jsonb),
    'entries', coalesce((select jsonb_agg(jsonb_build_object(
      'teacherId', t.id, 'name', t.full_name, 'attendance', x.attendance, 'evidence', x.evidence,
      'preScore', x.pre_score, 'postScore', x.post_score, 'accelerator', x.accelerator,
      'documented', x.documented, 'note', x.note, 'revision', x.revision,
      'gain', round((x.post_score-x.pre_score) / nullif(100-x.pre_score,0), 2)
    ) order by t.full_name, t.id)
      from public.school_digital_training x join public.teachers t on t.id=x.teacher_id and t.school_id=x.school_id
      where x.school_id=school and x.owner_id=auth.uid() and x.active), '[]'::jsonb)
  );
end;
$$;

create function public.school_staff_digital_enroll(p_teachers uuid[], p_enabled boolean)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  viewer jsonb := public.school_live_profile();
  school uuid := (viewer->>'schoolId')::uuid;
begin
  if not ('digital' = any(public.school_duty_role_ids(viewer))) then
    raise exception 'Digital expert assignment required' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(school::text, 6));
  viewer := public.school_live_profile();
  if (viewer->>'schoolId')::uuid is distinct from school or not ('digital' = any(public.school_duty_role_ids(viewer))) then
    raise exception 'Digital expert assignment required' using errcode = '42501';
  end if;
  if p_teachers is null or cardinality(p_teachers)=0 or p_enabled is null or exists (
    select 1 from unnest(p_teachers) as picked(id)
    where not exists (select 1 from public.teachers t where t.id=picked.id and t.school_id=school and (t.is_approved or not p_enabled))
  ) then
    raise exception 'Choose staff from your school' using errcode = '22023';
  end if;
  if p_enabled then
    insert into public.school_digital_training(school_id, owner_id, teacher_id)
    select school, auth.uid(), picked.id from (select distinct unnest(p_teachers) as id) picked
    on conflict (school_id, owner_id, teacher_id) do update
      set active=true, revision=school_digital_training.revision+1 where not school_digital_training.active;
  else
    update public.school_digital_training
    set active=false, revision=revision+1
    where school_id=school and owner_id=auth.uid() and teacher_id = any(p_teachers) and active;
  end if;
end;
$$;

create function public.school_staff_digital_save(
  p_teacher uuid, p_revision integer, p_attendance boolean[], p_evidence integer[],
  p_pre numeric, p_post numeric, p_accelerator text, p_documented boolean, p_note text
)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  viewer jsonb := public.school_live_profile();
  school uuid := (viewer->>'schoolId')::uuid;
begin
  if not ('digital' = any(public.school_duty_role_ids(viewer))) then
    raise exception 'Digital expert assignment required' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(school::text, 6));
  viewer := public.school_live_profile();
  if (viewer->>'schoolId')::uuid is distinct from school or not ('digital' = any(public.school_duty_role_ids(viewer))) then
    raise exception 'Digital expert assignment required' using errcode = '42501';
  end if;
  -- Check unrounded scores before they enter the numeric(5,2) columns.
  if p_pre not between 0 and 100 or p_post not between 0 and 100 then
    raise exception 'Scores must be percentages from 0 to 100' using errcode = '22023';
  end if;
  update public.school_digital_training
  set attendance=p_attendance, evidence=p_evidence, pre_score=p_pre, post_score=p_post, accelerator=p_accelerator,
    documented=p_documented, note=btrim(coalesce(p_note,'')), revision=revision+1
  where school_id=school and owner_id=auth.uid() and teacher_id=p_teacher and revision=p_revision and active;
  if not found then
    raise exception 'The training entry is unavailable or was updated' using errcode = '40001';
  end if;
end;
$$;

revoke all on function public.school_staff_digital_training(), public.school_staff_digital_enroll(uuid[],boolean),
  public.school_staff_digital_save(uuid,integer,boolean[],integer[],numeric,numeric,text,boolean,text)
  from public, anon, authenticated;
grant execute on function public.school_staff_digital_training(), public.school_staff_digital_enroll(uuid[],boolean),
  public.school_staff_digital_save(uuid,integer,boolean[],integer[],numeric,numeric,text,boolean,text)
  to authenticated;

commit;
