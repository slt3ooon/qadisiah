begin;

create table public.school_circulars (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  author_id uuid references auth.users(id) on delete set null,
  audience text not null check (audience in ('staff','students','all')),
  title text not null check (length(btrim(title)) between 1 and 140),
  body text not null check (length(btrim(body)) between 1 and 6000),
  created_at timestamptz not null default now()
);
create index school_circulars_school_idx on public.school_circulars(school_id,created_at desc);

create table public.school_circular_reads (
  circular_id uuid not null references public.school_circulars(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  read_at timestamptz not null default now(),
  primary key(circular_id,user_id)
);
create index school_circular_reads_user_idx on public.school_circular_reads(user_id);

create table public.school_parent_messages (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  sender_id uuid references auth.users(id) on delete set null,
  direction text not null check (direction in ('parent','school')),
  body text not null check (length(btrim(body)) between 1 and 1500),
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index school_parent_messages_thread_idx on public.school_parent_messages(school_id,student_id,created_at desc);

alter table public.school_circulars enable row level security;
alter table public.school_circular_reads enable row level security;
alter table public.school_parent_messages enable row level security;
revoke all on public.school_circulars,public.school_circular_reads,public.school_parent_messages from public, anon, authenticated;

create function public.school_circulars_list()
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare v jsonb := public.school_live_profile(); sid uuid := (v->>'schoolId')::uuid;
  can_publish boolean := coalesce((v->>'canManage')::boolean,false);
begin
  if sid is null then raise exception 'School membership required' using errcode = '42501'; end if;
  return jsonb_build_object('canPublish',can_publish,'items',coalesce((
    select jsonb_agg(jsonb_build_object('id',c.id,'audience',c.audience,'title',c.title,'body',c.body,'createdAt',c.created_at,
      'readAt',r.read_at,'readCount',case when can_publish then (
        select count(*) from public.school_circular_reads cr where cr.circular_id=c.id
      ) end) order by c.created_at desc)
    from (
      select * from public.school_circulars c where c.school_id=sid
        and (can_publish or c.audience='all' or c.audience=case when v->>'role'='student' then 'students' else 'staff' end)
      order by c.created_at desc limit 100
    ) c left join public.school_circular_reads r on r.circular_id=c.id and r.user_id=auth.uid()
  ),'[]'::jsonb));
end;
$$;

create function public.school_circular_publish(p_audience text,p_title text,p_body text)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare v jsonb := public.school_live_profile(); result uuid;
begin
  if not coalesce((v->>'canManage')::boolean,false) then raise exception 'Publication permission required' using errcode = '42501'; end if;
  insert into public.school_circulars(school_id,author_id,audience,title,body)
  values((v->>'schoolId')::uuid,auth.uid(),p_audience,btrim(p_title),btrim(p_body)) returning id into result;
  return result;
end;
$$;

create function public.school_circular_ack(p_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare v jsonb := public.school_live_profile();
begin
  if not exists(
    select 1 from public.school_circulars c where c.id=p_id and c.school_id=(v->>'schoolId')::uuid
      and (c.audience='all' or c.audience=case when v->>'role'='student' then 'students' else 'staff' end)
  ) then raise exception 'Circular not available to this member' using errcode = '42501'; end if;
  insert into public.school_circular_reads(circular_id,user_id) values(p_id,auth.uid()) on conflict do nothing;
end;
$$;

create function public.school_parent_message_history(p_school uuid,p_student uuid)
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object('id',m.id,'direction',m.direction,'body',m.body,
    'createdAt',m.created_at) order by m.created_at,m.id),'[]'::jsonb)
  from (
    select * from public.school_parent_messages m where m.school_id=p_school and m.student_id=p_student
    order by m.created_at desc,m.id desc limit 100
  ) m;
$$;

create function public.school_parent_mail(p_code text,p_body text default null)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare student public.students%rowtype;
begin
  if p_code is null or p_code !~ '^[0-9a-f]{64}$' then return null; end if;
  select s.* into student from public.school_parent_access p join public.students s on s.id=p.student_id
  where p.code_hash=sha256(convert_to(p_code,'UTF8')) and p.expires_at>now();
  if not found then return null; end if;
  if p_body is not null then
    perform pg_advisory_xact_lock(hashtextextended(student.id::text,2));
    perform 1 from public.school_parent_access p where p.student_id=student.id
      and p.code_hash=sha256(convert_to(p_code,'UTF8')) and p.expires_at>now() for share;
    if not found then return null; end if;
    if (select count(*) from public.school_parent_messages m where m.student_id=student.id
      and m.school_id=student.school_id and m.direction='parent' and m.created_at>now()-interval '24 hours') >= 10 then
      raise exception 'Parent message limit reached' using errcode = '22023';
    end if;
    insert into public.school_parent_messages(school_id,student_id,direction,body)
    values(student.school_id,student.id,'parent',btrim(p_body));
  end if;
  return public.school_parent_message_history(student.school_id,student.id);
end;
$$;

create function public.school_inbox_threads()
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare v jsonb := public.school_live_profile(); sid uuid := (v->>'schoolId')::uuid;
begin
  if sid is null then raise exception 'School membership required' using errcode = '42501'; end if;
  return jsonb_build_object('enabled',public.school_care_can_manage(v,'guidance'),'threads',case
    when public.school_care_can_manage(v,'guidance') then coalesce((
      select jsonb_agg(jsonb_build_object('studentId',s.id,'studentName',s.full_name,'grade',s.grade,'section',s.class,
        'updatedAt',latest.updated_at,'unread',latest.unread) order by latest.updated_at desc)
      from (
        select student_id,max(created_at) updated_at,count(*) filter(where direction='parent' and read_at is null) unread
        from public.school_parent_messages where school_id=sid group by student_id order by max(created_at) desc limit 200
      ) latest join public.students s on s.id=latest.student_id and s.school_id=sid
    ),'[]'::jsonb) else '[]'::jsonb end);
end;
$$;

create function public.school_inbox_thread(p_student uuid,p_body text default null)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare v jsonb := public.school_live_profile(); sid uuid := (v->>'schoolId')::uuid;
begin
  if not public.school_care_can_manage(v,'guidance') or not exists (
    select 1 from public.students where id=p_student and school_id=sid
  ) then raise exception 'School inbox permission required' using errcode = '42501'; end if;
  if p_body is not null then
    insert into public.school_parent_messages(school_id,student_id,sender_id,direction,body)
    values(sid,p_student,auth.uid(),'school',btrim(p_body));
  end if;
  update public.school_parent_messages set read_at=now()
  where school_id=sid and student_id=p_student and direction='parent' and read_at is null;
  return public.school_parent_message_history(sid,p_student);
end;
$$;

revoke all on function public.school_parent_message_history(uuid,uuid) from public, anon, authenticated;
revoke all on function public.school_circulars_list(),public.school_circular_publish(text,text,text),public.school_circular_ack(uuid),
  public.school_parent_mail(text,text),public.school_inbox_threads(),public.school_inbox_thread(uuid,text) from public, anon, authenticated;
grant execute on function public.school_circulars_list(),public.school_circular_publish(text,text,text),public.school_circular_ack(uuid),
  public.school_inbox_threads(),public.school_inbox_thread(uuid,text) to authenticated;
grant execute on function public.school_parent_mail(text,text) to anon,authenticated;

commit;
