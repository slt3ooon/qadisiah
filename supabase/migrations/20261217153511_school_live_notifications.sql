begin;

create function public.school_live_attendance_notification()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare p public.school_periods%rowtype; v_status text;
begin
  if (tg_op = 'UPDATE' and old.status = new.status) or (tg_op = 'INSERT' and new.status = 'present') then
    return new;
  end if;
  select * into p from public.school_periods where id = new.period_id;
  if not found then return new; end if;
  v_status := case new.status
    when 'absent' then 'غائب' when 'late' then 'متأخر' when 'excused' then 'بعذر' else 'حاضر' end;
  insert into public.notifications(student_id,school_id,title,message,type,metadata)
  values(new.student_id,p.school_id,'تحديث تحضير الحصة',
    p.subject || ' · الحصة ' || p.period::text || ' · ' || new.day::text || ' · ' || v_status,
    'attendance',jsonb_build_object('period_id',p.id,'date',new.day,'status',new.status));
  return new;
end;
$$;
revoke all on function public.school_live_attendance_notification() from public, anon, authenticated;

create trigger school_live_attendance_notifications
after insert or update of status on public.school_period_attendance
for each row execute function public.school_live_attendance_notification();

commit;
