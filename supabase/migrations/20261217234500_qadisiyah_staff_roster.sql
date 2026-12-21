begin;

-- Legacy staff codes such as t1 have two characters. x1..x4 are demo accounts.
alter table public.school_staff_source_accounts
  drop constraint school_staff_source_accounts_source_handle_check,
  add constraint school_staff_source_accounts_source_handle_check check (
    source_handle ~ '^[a-z0-9][a-z0-9._-]{1,39}$' and source_handle !~ '^x[1-4]$'
  );
alter table public.school_student_aliases add constraint school_real_student_alias check (username <> 'test1') not valid;

-- Preserve the exact subject set per imported class alongside the two legacy
-- arrays. Array membership alone would authorize every combination.
alter table public.teachers add column teaching_pairs jsonb
  check (jsonb_typeof(teaching_pairs)='object');

create function school_private.adjust_teaching_pairs()
returns trigger language plpgsql set search_path='' as $$
declare
  additions text[];
begin
  if old.teaching_pairs is null or new.teaching_pairs is distinct from old.teaching_pairs then return new; end if;
  -- An explicit addition through the existing principal editor applies to the
  -- whole teacher. A removal must also drop any stale imported pairing.
  additions := array(select unnest(new.subjects) except select unnest(old.subjects));
  select jsonb_object_agg(k, to_jsonb(array(
    select distinct sub from unnest(new.subjects) sub
    where old.teaching_pairs->k is null or (old.teaching_pairs->k) ? sub or sub=any(additions) order by sub
  ))) into new.teaching_pairs from unnest(new.classes) k where k is not null;
  return new;
end;
$$;
revoke all on function school_private.adjust_teaching_pairs() from public,anon,authenticated;
create trigger adjust_teaching_pairs before update of classes,subjects on public.teachers
  for each row execute function school_private.adjust_teaching_pairs();

create function school_private.staff_directory()
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare v jsonb:=public.school_live_profile(); sid uuid:=(v->>'schoolId')::uuid;
begin
  if v->>'role' is distinct from 'principal' or v->>'brand' is distinct from 'qadisiyah' then
    raise exception 'Qadisiyah principal required' using errcode='42501';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id',t.id,'name',t.full_name,'position',t.position,'handle',a.source_handle,
      'classes',coalesce(t.classes,'{}'),'subjects',coalesce(t.subjects,'{}'),'pairs',t.teaching_pairs,
      'revision',md5(jsonb_build_array(t.full_name,t.position,t.classes,t.subjects,t.teaching_pairs,a.source_handle)::text)
    ) order by t.full_name,t.id)
    from public.teachers t left join public.school_staff_source_accounts a on a.school_id=sid and a.teacher_id=t.id
    where t.is_approved and t.school_id=sid
  ),'[]'::jsonb);
end;
$$;
create function public.school_qadisiyah_staff_directory()
returns jsonb language sql stable security invoker set search_path=''
as $$select school_private.staff_directory()$$;

create function school_private.import_staff(p_rows jsonb)
returns integer language plpgsql security definer set search_path='' as $$
declare
  v jsonb:=public.school_live_profile();
  sid uuid:=(v->>'schoolId')::uuid;
  r record;
  t public.teachers%rowtype;
  prior text;
  course record;
  class_key text;
  all_classes text[];
  all_subjects text[];
  pairs jsonb;
  changed integer:=0;
begin
  if v->>'role' is distinct from 'principal' or v->>'brand' is distinct from 'qadisiyah' then
    raise exception 'Qadisiyah principal required' using errcode='42501';
  end if;
  if jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows) not between 1 and 200 then
    raise exception 'Invalid roster' using errcode='22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(sid::text,3));
  if (select count(distinct x.teacher_id) from jsonb_to_recordset(p_rows) x(teacher_id uuid))<>jsonb_array_length(p_rows)
    or (select count(distinct x.handle) from jsonb_to_recordset(p_rows) x(handle text))<>jsonb_array_length(p_rows)
    then raise exception 'Duplicate mapping' using errcode='23505'; end if;

  for r in select * from jsonb_to_recordset(p_rows) x(teacher_id uuid, handle text, revision text, courses jsonb) order by teacher_id loop
    if coalesce(r.handle,'') !~ '^[a-z0-9][a-z0-9._-]{1,39}$' or r.handle ~ '^x[1-4]$'
      or jsonb_typeof(r.courses) is distinct from 'array' or jsonb_array_length(r.courses)>200
      then raise exception 'Invalid staff details' using errcode='22023'; end if;
    select * into t from public.teachers where id=r.teacher_id and school_id=sid and is_approved for update;
    if not found then raise exception 'Approved staff required' using errcode='42501'; end if;
    select source_handle into prior from public.school_staff_source_accounts where school_id=sid and teacher_id=t.id;
    if prior is not null and prior<>r.handle then raise exception 'Already linked' using errcode='23505'; end if;
    if r.revision is distinct from md5(jsonb_build_array(t.full_name,t.position,t.classes,t.subjects,t.teaching_pairs,prior)::text)
      then raise exception 'Staff changed' using errcode='40001'; end if;
    if prior is null then
      insert into public.school_staff_source_accounts(school_id,source_handle,teacher_id) values(sid,r.handle,t.id);
    end if;
    all_classes:=coalesce(t.classes,'{}');
    all_subjects:=coalesce(t.subjects,'{}');
    pairs:=coalesce(t.teaching_pairs,'{}');
    if jsonb_array_length(r.courses)>0 then
      foreach class_key in array all_classes loop
        if not pairs ? class_key then
          pairs:=jsonb_set(pairs,array[class_key],to_jsonb(all_subjects));
        end if;
      end loop;
      for course in select * from jsonb_to_recordset(r.courses) c(grade text,section text,subject text) loop
        if coalesce(course.grade,'') not in ('الأول متوسط','الثاني متوسط','الثالث متوسط')
          or coalesce(course.section,'') !~ '^[1-6]$' or coalesce(length(btrim(course.subject)),0) not between 1 and 120
          or course.subject ~ '[[:cntrl:]]' or btrim(course.subject)<>course.subject
          then raise exception 'Invalid assignment' using errcode='22023'; end if;
        class_key:=course.grade||'|'||course.section;
        if not class_key=any(all_classes) then all_classes:=array_append(all_classes,class_key); end if;
        if not course.subject=any(all_subjects) then all_subjects:=array_append(all_subjects,course.subject); end if;
        if not coalesce((pairs->class_key) ? course.subject,false) then
          pairs:=jsonb_set(pairs,array[class_key],coalesce(pairs->class_key,'[]'::jsonb)||jsonb_build_array(course.subject));
        end if;
      end loop;
      if (all_classes,all_subjects,pairs) is distinct from (t.classes,t.subjects,t.teaching_pairs) then
        update public.teachers set classes=all_classes,subjects=all_subjects,teaching_pairs=pairs where id=t.id;
        changed:=changed+1;
        continue;
      end if;
    end if;
    if prior is null then changed:=changed+1; end if;
  end loop;
  return changed;
end;
$$;
create function public.school_qadisiyah_import_staff(p_rows jsonb)
returns integer language sql security invoker set search_path=''
as $$select school_private.import_staff(p_rows)$$;
revoke all on function school_private.import_staff(jsonb),school_private.staff_directory(),
  public.school_qadisiyah_staff_directory(),public.school_qadisiyah_import_staff(jsonb) from public,anon,authenticated;
grant execute on function school_private.import_staff(jsonb),school_private.staff_directory(),
  public.school_qadisiyah_staff_directory(),public.school_qadisiyah_import_staff(jsonb) to authenticated;

-- Use the same class and subject scope for grade records, learning and class activities.
CREATE OR REPLACE FUNCTION public.validate_teacher_assignment(_teacher_user_id uuid, _student_id uuid, _subject text DEFAULT NULL::text)
RETURNS boolean
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  teacher_rec RECORD;
  student_grade text;
  student_class text;
  student_school uuid;
  class_entry text;
  class_parts text[];
  found_match boolean := false;
BEGIN
  SELECT t.classes, t.subjects, t.school_id, t.teaching_pairs,
    (coalesce(t.position,'teacher')='teacher' and (t.national_id like 'qadisiyah-staff-%' or exists(
      select 1 from public.school_staff_source_accounts a where a.school_id=t.school_id and a.teacher_id=t.id
    ))) as imported_teacher INTO teacher_rec
  FROM public.teachers t
  INNER JOIN public.profiles p ON p.national_id = t.national_id
  WHERE p.user_id = _teacher_user_id
    AND t.is_approved = true;

  IF NOT FOUND THEN RETURN FALSE; END IF;

  IF teacher_rec.imported_teacher AND (coalesce(cardinality(teacher_rec.classes),0)=0
     OR (_subject IS NOT NULL AND coalesce(cardinality(teacher_rec.subjects),0)=0)) THEN
    RETURN FALSE;
  END IF;

  SELECT s.grade, s.class, s.school_id INTO student_grade, student_class, student_school
  FROM public.students s
  WHERE s.id = _student_id AND s.school_id = teacher_rec.school_id;

  IF student_grade IS NULL THEN RETURN FALSE; END IF;

  IF teacher_rec.classes IS NOT NULL AND array_length(teacher_rec.classes, 1) > 0 THEN
    FOREACH class_entry IN ARRAY teacher_rec.classes LOOP
      class_parts := string_to_array(class_entry, '|');
      IF array_length(class_parts, 1) = 2 THEN
        IF class_parts[1] = student_grade AND class_parts[2] = student_class THEN
          found_match := true;
          EXIT;
        END IF;
      ELSE
        IF class_entry = student_class THEN
          found_match := true;
          EXIT;
        END IF;
      END IF;
    END LOOP;
    IF NOT found_match THEN RETURN FALSE; END IF;
  END IF;

  IF _subject IS NOT NULL AND teacher_rec.subjects IS NOT NULL AND array_length(teacher_rec.subjects, 1) > 0 THEN
    IF NOT (_subject = ANY(teacher_rec.subjects)) THEN
      RETURN FALSE;
    END IF;
  END IF;

  IF teacher_rec.teaching_pairs IS NOT NULL AND _subject IS NOT NULL THEN
    RETURN coalesce((teacher_rec.teaching_pairs->(student_grade||'|'||student_class)) ? _subject, false)
      OR coalesce((teacher_rec.teaching_pairs->student_class) ? _subject, false);
  END IF;
  RETURN TRUE;
END;
$$;

create or replace function public.school_live_teaches(
  v jsonb, p_grade text, p_section text, p_subject text default null
) returns boolean
language sql stable security definer set search_path = ''
as $$
  select v is not null and (
    coalesce((v->>'canManage')::boolean, false) or v->>'role' = 'teacher' and exists (
      select 1 from public.teachers t
      where t.id = (v->>'teacherId')::uuid and t.school_id = (v->>'schoolId')::uuid and t.is_approved
        and (
          (p_grade || '|' || p_section = any(t.classes) and (p_subject is null or (p_subject = any(t.subjects) and (t.teaching_pairs is null or (t.teaching_pairs->(p_grade||'|'||p_section)) ? p_subject))))
          or exists (select 1 from public.school_periods p
            where p.school_id=t.school_id and p.teacher_id = t.id and p.grade = p_grade and p.section = p_section and (p_subject is null or p.subject = p_subject))
        )
    )
  );
$$;

create or replace function public.school_learning_list()
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare v jsonb := public.school_live_profile(); sid uuid := (v->>'schoolId')::uuid;
  student uuid := (v->>'studentId')::uuid;
begin
  if sid is null then raise exception 'School membership required' using errcode = '42501'; end if;
  return jsonb_build_object(
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', w.id, 'kind', w.kind, 'title', w.title, 'subject', w.subject,
        'instructions', case when student is null or w.prerequisite_id is null or exists (
          select 1 from public.school_classwork_submissions pre
          where pre.work_id = w.prerequisite_id and pre.student_id = student and pre.score >= 70
        ) then w.instructions else '' end, 'grade', w.grade, 'section', w.section,
        'publishedAt', w.published_at, 'dueAt', w.due_at, 'prerequisiteId', w.prerequisite_id,
        'submissionCount', case when student is null then (select count(*) from public.school_classwork_submissions s where s.work_id = w.id) end,
        'ungradedCount', case when student is null and w.kind='assignment' then (
          select count(*) from public.school_classwork_submissions s where s.work_id=w.id and s.score is null
        ) end,
        'submittedAt', mine.submitted_at, 'score', mine.score, 'response', mine.response,
        'locked', student is not null and w.prerequisite_id is not null and not exists (
          select 1 from public.school_classwork_submissions pre
          where pre.work_id = w.prerequisite_id and pre.student_id = student and pre.score >= 70
        ),
        'questions', case when student is null or (w.prerequisite_id is null or exists (
          select 1 from public.school_classwork_submissions pre
          where pre.work_id = w.prerequisite_id and pre.student_id = student and pre.score >= 70
        )) then coalesce((
          select jsonb_agg(case when student is null then q else q - 'answer' end order by idx)
          from jsonb_array_elements(w.questions) with ordinality as question(q, idx)
        ), '[]'::jsonb) else '[]'::jsonb end
      ) order by w.created_at desc)
      from (
        select item.* from public.school_classwork item
        where item.school_id = sid and (
          student is not null and item.kind <> 'plan' and item.published_at is not null
            and (item.grade, item.section) = (v->>'grade',v->>'section')
          or student is null and public.school_live_teaches(v,item.grade,item.section,item.subject)
        )
        order by item.created_at desc limit 150
      ) w
      left join public.school_classwork_submissions mine on mine.work_id = w.id and mine.student_id = student
    ), '[]'::jsonb),
    'targets', case when student is null then coalesce((
      select jsonb_agg(jsonb_build_object('grade', grade, 'section', section, 'subject', subject) order by grade, section, subject)
      from (
        select p.grade, p.section, p.subject
        from public.school_periods p
        where p.school_id = sid and public.school_live_teaches(v,p.grade,p.section,p.subject)
        union
        select st.grade, st.class, sub.subject from public.teachers t
        join public.students st on st.school_id = t.school_id and (st.grade || '|' || st.class) = any(t.classes)
        cross join lateral unnest(t.subjects) sub(subject)
        where t.school_id = sid and t.is_approved
          and (t.teaching_pairs is null or (t.teaching_pairs->(st.grade||'|'||st.class)) ? sub.subject)
          and (t.id = (v->>'teacherId')::uuid or (v->>'canManage')::boolean)
      ) assignments
    ), '[]'::jsonb) else '[]'::jsonb end,
    'points', coalesce((select sum(p.points) from public.school_achievement_points p where p.school_id = sid and p.student_id = student),0),
    'leaders', case when student is not null then coalesce((
      select jsonb_agg(jsonb_build_object('name', l.full_name, 'points', l.points) order by l.points desc, l.full_name)
      from (
        select st.full_name, sum(p.points) as points
        from public.school_achievement_points p join public.students st on st.id = p.student_id
        where p.school_id = sid and st.school_id = sid
          and (st.grade,st.class) = (v->>'grade',v->>'section')
          and (p.awarded_at at time zone 'Asia/Riyadh')::date >=
            (now() at time zone 'Asia/Riyadh')::date - extract(dow from now() at time zone 'Asia/Riyadh')::integer
        group by st.id, st.full_name order by points desc, st.full_name limit 5
      ) l
    ), '[]'::jsonb) else '[]'::jsonb end
  );
end;
$$;


commit;
