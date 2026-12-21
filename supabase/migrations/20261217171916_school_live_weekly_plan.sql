begin;

create index school_classwork_week_idx on public.school_classwork (school_id, due_at)
where due_at is not null;

create function public.school_learning_week(p_day date)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  viewer jsonb := public.school_live_profile();
  sunday date;
begin
  if coalesce(viewer->>'brand','') <> 'qadisiyah' or coalesce(viewer->>'role','') not in ('teacher','principal') then
    raise exception 'Qadisiyah staff account required' using errcode = '42501';
  end if;
  if p_day is null or not isfinite(p_day) then
    raise exception 'Choose a week' using errcode = '22023';
  end if;
  sunday := p_day - extract(dow from p_day)::integer;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', w.id, 'kind', w.kind, 'grade', w.grade, 'section', w.section, 'subject', w.subject,
      'title', w.title, 'dueAt', w.due_at, 'publishedAt', w.published_at
    ) order by w.due_at, w.title, w.id)
    from public.school_classwork w
    where w.school_id=(viewer->>'schoolId')::uuid
      and w.due_at >= (sunday::timestamp at time zone 'Asia/Riyadh')
      and w.due_at < ((sunday+7)::timestamp at time zone 'Asia/Riyadh')
      and public.school_live_teaches(viewer,w.grade,w.section,w.subject)
  ), '[]'::jsonb);
end;
$$;

revoke all on function public.school_learning_week(date) from public, anon, authenticated;
grant execute on function public.school_learning_week(date) to authenticated;

commit;
