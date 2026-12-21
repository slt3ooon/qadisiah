begin;

alter table public.school_circulars
  add column grade text,
  add column section text,
  add column acknowledgment text not null default 'audience'
    check (acknowledgment in ('audience','staff','none')),
  add column expires_on date,
  add column withdrawn_at timestamptz,
  add column revision integer not null default 1,
  add constraint school_circular_class_pair check (
    (grade is null) = (section is null) and (audience <> 'staff' or grade is null)
  );

create function public.school_circular_reaches(p_circular public.school_circulars, p_viewer jsonb)
returns boolean
language sql immutable set search_path = ''
as $$
  select coalesce(case p_viewer->>'role'
    when 'student' then p_circular.audience in ('students','all') and
      (p_circular.grade is null or (p_circular.grade,p_circular.section)=(p_viewer->>'grade',p_viewer->>'section'))
    when 'teacher' then p_circular.audience in ('staff','all')
    when 'principal' then p_circular.audience in ('staff','all')
    else false end,false);
$$;

create function public.school_circular_requires_ack(p_circular public.school_circulars, p_viewer jsonb, p_user uuid)
returns boolean
language sql immutable set search_path = ''
as $$
  select public.school_circular_reaches(p_circular,p_viewer) and case p_circular.acknowledgment
    when 'audience' then true
    when 'staff' then p_viewer->>'role' in ('principal','teacher') and p_user is distinct from p_circular.author_id
    else false end;
$$;

create or replace function public.school_circulars_list()
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare v jsonb := public.school_live_profile(); sid uuid := (v->>'schoolId')::uuid;
  can_publish boolean := coalesce((v->>'canManage')::boolean,false);
  today date := (now() at time zone 'Asia/Riyadh')::date;
begin
  if sid is null then raise exception 'School membership required' using errcode = '42501'; end if;
  return jsonb_build_object('canPublish',can_publish,'items',coalesce((
    select jsonb_agg(jsonb_build_object('id',c.id,'audience',c.audience,'title',c.title,'body',c.body,
      'createdAt',c.created_at,'grade',c.grade,'section',c.section,'expiresOn',c.expires_on,
      'state',c.state,'revision',c.revision,'acknowledgment',c.acknowledgment,
      'needsAck',c.state='active' and public.school_circular_requires_ack(c.circular,v,auth.uid()),
      'canEdit',can_publish and c.state<>'withdrawn' and (v->>'role'='principal' or c.author_id=auth.uid()),
      'readAt',r.read_at,'readCount',case when can_publish and c.acknowledgment='audience' then (
        select count(*) from public.school_circular_reads cr where cr.circular_id=c.id
      ) end) order by (c.state='active') desc,c.created_at desc,c.id)
    from (
      select c.*,c as circular,case when c.withdrawn_at is not null then 'withdrawn'
        when c.expires_on < today then 'expired' else 'active' end as state
      from public.school_circulars c where c.school_id=sid and (can_publish or (
        c.withdrawn_at is null and (c.expires_on is null or c.expires_on >= today)
        and public.school_circular_reaches(c,v)
      ))
      order by (c.withdrawn_at is null and (c.expires_on is null or c.expires_on >= today)) desc,c.created_at desc,c.id
      limit 100
    ) c left join public.school_circular_reads r on r.circular_id=c.id and r.user_id=auth.uid()
  ),'[]'::jsonb),'classes',case when can_publish then coalesce((
    select jsonb_agg(jsonb_build_object('grade',grade,'section',class) order by grade,class)
    from (select distinct s.grade,s.class from public.students s where s.school_id=sid
      and btrim(s.grade)<>'' and btrim(s.class)<>'') classes
  ),'[]'::jsonb) else '[]'::jsonb end);
end;
$$;

create function public.school_circular_save(p_id uuid,p_revision integer,p_audience text,p_title text,p_body text,
  p_grade text,p_section text,p_expires_on date,p_acknowledgment text)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare v jsonb := public.school_live_profile(); sid uuid := (v->>'schoolId')::uuid;
  previous public.school_circulars;
  today date := (now() at time zone 'Asia/Riyadh')::date;
begin
  if not coalesce((v->>'canManage')::boolean,false) then raise exception 'Publication permission required' using errcode = '42501'; end if;
  if p_id is not null then
    select * into previous from public.school_circulars c where c.id=p_id and c.school_id=sid
      and c.withdrawn_at is null and (v->>'role'='principal' or c.author_id=auth.uid()) for update;
    if not found then raise exception 'Circular edit permission required' using errcode = '42501'; end if;
    if p_revision is distinct from previous.revision then
      raise exception 'عُدّل التعميم في جلسة أخرى. حدّث القائمة قبل الحفظ.' using errcode = '40001';
    end if;
  end if;

  if p_audience is null or p_audience not in ('staff','students','all') or p_acknowledgment is null
    or (p_acknowledgment not in ('staff','none') and not (
      p_id is not null and previous.acknowledgment='audience' and p_acknowledgment='audience'
    )) or (p_audience='students' and p_acknowledgment='staff') then
    raise exception 'اختر فئة مستلمين صالحة.' using errcode = '22023';
  end if;
  if (p_grade is null) <> (p_section is null) or (p_grade is not null and (p_audience='staff' or not exists (
    select 1 from public.students s where s.school_id=sid and (s.grade,s.class)=(p_grade,p_section)
  ))) then raise exception 'اختر فصلًا تابعًا للمدرسة.' using errcode = '22023'; end if;
  if p_expires_on < today and p_expires_on is distinct from previous.expires_on then
    raise exception 'اختر تاريخ انتهاء من اليوم فصاعدًا.' using errcode = '22023';
  end if;

  if p_id is null then
    insert into public.school_circulars(school_id,author_id,audience,title,body,grade,section,expires_on,acknowledgment)
    values(sid,auth.uid(),p_audience,btrim(p_title),btrim(p_body),p_grade,p_section,p_expires_on,p_acknowledgment) returning id into p_id;
    return p_id;
  end if;
  if (previous.title,previous.body,previous.audience,previous.grade,previous.section,previous.acknowledgment) is distinct from
    (btrim(p_title),btrim(p_body),p_audience,p_grade,p_section,p_acknowledgment) then
    delete from public.school_circular_reads r where r.circular_id=p_id;
  end if;
  update public.school_circulars set title=btrim(p_title),body=btrim(p_body),audience=p_audience,
    grade=p_grade,section=p_section,expires_on=p_expires_on,acknowledgment=p_acknowledgment,revision=revision+1
    where id=p_id;
  return p_id;
end;
$$;

create function public.school_circular_withdraw(p_id uuid,p_revision integer)
returns void
language plpgsql security definer set search_path = ''
as $$
declare v jsonb := public.school_live_profile(); c public.school_circulars;
begin
  if not coalesce((v->>'canManage')::boolean,false) then raise exception 'Publication permission required' using errcode = '42501'; end if;
  select * into c from public.school_circulars where id=p_id and school_id=(v->>'schoolId')::uuid
    and (v->>'role'='principal' or author_id=auth.uid()) for update;
  if not found then raise exception 'Circular edit permission required' using errcode = '42501'; end if;
  if c.withdrawn_at is not null then return; end if;
  if p_revision is distinct from c.revision then
    raise exception 'عُدّل التعميم في جلسة أخرى. حدّث القائمة قبل السحب.' using errcode = '40001';
  end if;
  update public.school_circulars set withdrawn_at=now(),revision=revision+1 where id=p_id;
end;
$$;

drop function public.school_circular_ack(uuid);
create function public.school_circular_ack(p_id uuid,p_revision integer default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare v jsonb := public.school_live_profile(); c public.school_circulars;
begin
  select * into c from public.school_circulars where id=p_id and school_id=(v->>'schoolId')::uuid
    and withdrawn_at is null and (expires_on is null or expires_on >= (now() at time zone 'Asia/Riyadh')::date)
    for share;
  if not found or not public.school_circular_requires_ack(c,v,auth.uid()) then
    raise exception 'Circular not available to this member' using errcode = '42501';
  end if;
  if p_revision is distinct from c.revision and not (p_revision is null and c.revision=1 and c.acknowledgment='audience') then
    raise exception 'عُدّل التعميم. حدّث القائمة واقرأ النسخة الحالية قبل التأكيد.' using errcode = '40001';
  end if;
  insert into public.school_circular_reads(circular_id,user_id) values(p_id,auth.uid()) on conflict do nothing;
end;
$$;

create function public.school_circular_staff_status(p_id uuid)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare v jsonb := public.school_live_profile(); sid uuid := (v->>'schoolId')::uuid; c public.school_circulars;
begin
  if not coalesce((v->>'canManage')::boolean,false) then raise exception 'Publication permission required' using errcode = '42501'; end if;
  select * into c from public.school_circulars where id=p_id and school_id=sid and acknowledgment='staff';
  if not found then raise exception 'Circular not available to this member' using errcode = '42501'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('id',staff.user_id,'name',staff.name,'readAt',r.read_at)
      order by (r.read_at is null) desc,staff.name,staff.user_id)
    from (
      select distinct on (ur.user_id) ur.user_id,coalesce(t.full_name,p.full_name,'موظف المدرسة') as name
      from public.user_roles ur
      left join public.profiles p on p.user_id=ur.user_id
      left join public.teachers t on t.school_id=sid and t.national_id=p.national_id and t.is_approved
      where ur.school_id=sid and ur.user_id is distinct from c.author_id
        and (ur.role='principal' or (ur.role='teacher' and t.id is not null))
      order by ur.user_id,case when ur.role='principal' then 0 else 1 end,t.id
    ) staff left join public.school_circular_reads r on r.circular_id=c.id and r.user_id=staff.user_id
  ),'[]'::jsonb);
end;
$$;

revoke all on function public.school_circular_reaches(public.school_circulars,jsonb),
  public.school_circular_requires_ack(public.school_circulars,jsonb,uuid),
  public.school_circular_save(uuid,integer,text,text,text,text,text,date,text),
  public.school_circular_withdraw(uuid,integer),public.school_circular_staff_status(uuid),
  public.school_circular_ack(uuid,integer) from public,anon,authenticated;
grant execute on function public.school_circular_save(uuid,integer,text,text,text,text,text,date,text),
  public.school_circular_withdraw(uuid,integer),public.school_circular_staff_status(uuid),
  public.school_circular_ack(uuid,integer) to authenticated;

commit;
