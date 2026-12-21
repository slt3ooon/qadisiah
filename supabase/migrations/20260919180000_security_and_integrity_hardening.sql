-- Security and data-integrity hardening.
-- This migration intentionally supersedes permissive policies/functions from earlier migrations.

CREATE OR REPLACE FUNCTION public.current_session_is_aal2()
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
  SELECT auth.uid() IS NOT NULL AND COALESCE(auth.jwt() ->> 'aal', 'aal1') = 'aal2'
$$;

CREATE OR REPLACE FUNCTION public.is_approved_school_staff(_user_id uuid, _school_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles ur
    WHERE ur.user_id = _user_id
      AND ur.school_id = _school_id
      AND ur.role = 'principal'::public.user_role
  ) OR EXISTS (
    SELECT 1
    FROM public.teachers t
    JOIN public.profiles p ON p.national_id = t.national_id
    JOIN public.user_roles ur ON ur.user_id = p.user_id
      AND ur.school_id = t.school_id
      AND ur.role = 'teacher'::public.user_role
    WHERE p.user_id = _user_id
      AND t.school_id = _school_id
      AND t.is_approved = true
  )
$$;

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.user_role)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
  SELECT _user_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.user_roles
      WHERE user_id = _user_id AND role = _role
    )
$$;

CREATE OR REPLACE FUNCTION public.get_user_school_id(_user_id uuid)
RETURNS uuid
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
  v_target_school uuid;
  v_caller_school uuid;
BEGIN
  IF auth.uid() IS NULL THEN RETURN NULL; END IF;

  SELECT school_id INTO v_target_school
  FROM public.user_roles
  WHERE user_id = _user_id AND school_id IS NOT NULL
  ORDER BY CASE role WHEN 'principal' THEN 1 WHEN 'teacher' THEN 2 WHEN 'student' THEN 3 ELSE 4 END, id
  LIMIT 1;

  IF _user_id = auth.uid() THEN RETURN v_target_school; END IF;

  SELECT school_id INTO v_caller_school
  FROM public.user_roles
  WHERE user_id = auth.uid() AND school_id IS NOT NULL
  ORDER BY CASE role WHEN 'principal' THEN 1 WHEN 'teacher' THEN 2 WHEN 'student' THEN 3 ELSE 4 END, id
  LIMIT 1;

  IF v_target_school IS NOT DISTINCT FROM v_caller_school THEN
    RETURN v_target_school;
  END IF;

  IF public.has_role(auth.uid(), 'admin'::public.user_role) AND public.current_session_is_aal2() THEN
    RETURN v_target_school;
  END IF;
  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.current_session_is_aal2() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.is_approved_school_staff(uuid, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.has_role(uuid, public.user_role) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_user_school_id(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.current_session_is_aal2() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_approved_school_staff(uuid, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.user_role) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_user_school_id(uuid) TO authenticated, service_role;

-- Roles are provisioned only by trusted server functions. Principals may inspect their school,
-- but cannot insert/update/delete roles and therefore cannot grant themselves platform admin.
-- Older migrations incorrectly attached platform-admin roles to a school. Normalize those rows;
-- school-level authority must come from a separate, explicit school role.
UPDATE public.user_roles SET school_id = NULL WHERE role = 'admin'::public.user_role AND school_id IS NOT NULL;
DROP POLICY IF EXISTS "Principals can manage school roles" ON public.user_roles;
DROP POLICY IF EXISTS "Principals can view school roles" ON public.user_roles;
DROP POLICY IF EXISTS "System can insert roles" ON public.user_roles;
DROP POLICY IF EXISTS "Users can insert their own role" ON public.user_roles;
CREATE POLICY "Principals can view school roles"
ON public.user_roles FOR SELECT TO authenticated
USING (
  school_id = public.get_user_school_id(auth.uid())
  AND public.has_role(auth.uid(), 'principal'::public.user_role)
);
REVOKE INSERT, UPDATE, DELETE ON public.user_roles FROM authenticated, anon;

CREATE OR REPLACE FUNCTION public.enforce_user_role_scope()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.role = 'admin'::public.user_role AND NEW.school_id IS NOT NULL THEN
    RAISE EXCEPTION 'Platform admin roles cannot be school scoped';
  END IF;
  IF NEW.role <> 'admin'::public.user_role AND NEW.school_id IS NULL THEN
    RAISE EXCEPTION 'School roles require a school';
  END IF;
  IF NEW.school_id IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.user_roles r
    WHERE r.user_id = NEW.user_id AND r.school_id IS NOT NULL AND r.school_id <> NEW.school_id
      AND r.id IS DISTINCT FROM NEW.id
  ) THEN
    RAISE EXCEPTION 'A user cannot hold roles in multiple schools';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS enforce_user_role_scope ON public.user_roles;
CREATE TRIGGER enforce_user_role_scope BEFORE INSERT OR UPDATE ON public.user_roles
FOR EACH ROW EXECUTE FUNCTION public.enforce_user_role_scope();

-- Identity fields cannot be changed by their owner after registration.
CREATE OR REPLACE FUNCTION public.guard_profile_identity()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
BEGIN
  IF COALESCE(auth.role(), '') <> 'service_role'
     AND (NEW.user_id IS DISTINCT FROM OLD.user_id OR NEW.national_id IS DISTINCT FROM OLD.national_id) THEN
    RAISE EXCEPTION 'Profile identity fields are immutable';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS guard_profile_identity ON public.profiles;
CREATE TRIGGER guard_profile_identity BEFORE UPDATE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.guard_profile_identity();
DROP POLICY IF EXISTS "Users can insert their profile" ON public.profiles;
REVOKE INSERT ON public.profiles FROM authenticated, anon;
REVOKE UPDATE ON public.profiles FROM authenticated;
GRANT UPDATE (full_name) ON public.profiles TO authenticated;

-- Direct teacher self-provisioning is disabled. register-teacher uses service_role and creates
-- a pending record with position=teacher. Approval and leadership assignment stay with principal.
DROP POLICY IF EXISTS "Authenticated users can request teacher access" ON public.teachers;
DROP POLICY IF EXISTS "Anyone can insert teacher request" ON public.teachers;
REVOKE INSERT ON public.teachers FROM authenticated, anon;

-- Pending teachers can no longer read the student directory.
DROP POLICY IF EXISTS "Teachers can view school students" ON public.students;
CREATE POLICY "Approved teachers can view assigned students"
ON public.students FOR SELECT TO authenticated
USING (
  public.has_role(auth.uid(), 'teacher'::public.user_role)
  AND public.is_approved_school_staff(auth.uid(), school_id)
  AND public.validate_teacher_assignment(auth.uid(), id, NULL)
);

-- Schools: only principals can modify their school. Admin access also requires AAL2.
DROP POLICY IF EXISTS "Principals can update their school" ON public.schools;
DROP POLICY IF EXISTS "Public can view schools" ON public.schools;
DROP POLICY IF EXISTS "Principals can insert schools" ON public.schools;
CREATE POLICY "Principals can update their school"
ON public.schools FOR UPDATE TO authenticated
USING (
  id = public.get_user_school_id(auth.uid())
  AND public.has_role(auth.uid(), 'principal'::public.user_role)
)
WITH CHECK (
  id = public.get_user_school_id(auth.uid())
  AND public.has_role(auth.uid(), 'principal'::public.user_role)
);
DROP POLICY IF EXISTS "Admins can view all schools" ON public.schools;
CREATE POLICY "Admins can view all schools"
ON public.schools FOR SELECT TO authenticated
USING (
  (public.has_role(auth.uid(), 'admin'::public.user_role) AND public.current_session_is_aal2())
  OR id = public.get_user_school_id(auth.uid())
);
DROP POLICY IF EXISTS "Admins can delete schools" ON public.schools;
DROP POLICY IF EXISTS "Authenticated can insert schools during signup" ON public.schools;
REVOKE INSERT ON public.schools FROM authenticated, anon;
REVOKE DELETE ON public.schools FROM authenticated, anon;
REVOKE SELECT ON public.schools FROM authenticated, anon;
GRANT SELECT (id, name, code, school_level, monthly_tests_url, created_at, updated_at)
  ON public.schools TO authenticated;
REVOKE ALL ON public.schools_public FROM PUBLIC, anon;
GRANT SELECT ON public.schools_public TO authenticated;

-- Admin listing is no longer an unauthenticated SECURITY DEFINER data oracle.
CREATE OR REPLACE FUNCTION public.admin_get_schools()
RETURNS TABLE (
  id uuid, name text, code text, school_level text, created_at timestamptz,
  student_count bigint, teacher_count bigint, principal_name text, principal_user_id uuid
)
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin'::public.user_role)
     OR NOT public.current_session_is_aal2() THEN
    RAISE EXCEPTION 'Admin AAL2 session required' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT s.id, s.name, s.code, s.school_level, s.created_at,
    (SELECT count(*) FROM public.students st WHERE st.school_id = s.id),
    (SELECT count(*) FROM public.teachers t WHERE t.school_id = s.id),
    p.full_name, ur.user_id
  FROM public.schools s
  LEFT JOIN public.user_roles ur ON ur.school_id = s.id AND ur.role = 'principal'::public.user_role
  LEFT JOIN public.profiles p ON p.user_id = ur.user_id
  ORDER BY s.created_at DESC;
END;
$$;
REVOKE ALL ON FUNCTION public.admin_get_schools() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_get_schools() TO authenticated;

-- Password and destructive school lifecycle operations moved to admin-school-management Edge
-- so Auth sessions/users and Storage objects can be managed through supported APIs.
CREATE OR REPLACE FUNCTION public.admin_delete_school(p_school_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
BEGIN
  RETURN jsonb_build_object('success', false, 'error', 'Use admin-school-management Edge function');
END;
$$;
CREATE OR REPLACE FUNCTION public.admin_reset_principal_password(p_school_id uuid, p_new_password text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
BEGIN
  RETURN jsonb_build_object('success', false, 'error', 'Use admin-school-management Edge function');
END;
$$;
REVOKE ALL ON FUNCTION public.admin_delete_school(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.admin_reset_principal_password(uuid, text) FROM PUBLIC, anon, authenticated;

-- AAL2 is enforced in the data layer for grade-component administration.
DROP POLICY IF EXISTS "Admins can insert grade components" ON public.grade_components;
DROP POLICY IF EXISTS "Admins can update grade components" ON public.grade_components;
DROP POLICY IF EXISTS "Admins can delete grade components" ON public.grade_components;
CREATE POLICY "Admins can insert grade components" ON public.grade_components FOR INSERT TO authenticated
WITH CHECK (public.has_role(auth.uid(), 'admin'::public.user_role) AND public.current_session_is_aal2());
CREATE POLICY "Admins can update grade components" ON public.grade_components FOR UPDATE TO authenticated
USING (public.has_role(auth.uid(), 'admin'::public.user_role) AND public.current_session_is_aal2())
WITH CHECK (public.has_role(auth.uid(), 'admin'::public.user_role) AND public.current_session_is_aal2());
CREATE POLICY "Admins can delete grade components" ON public.grade_components FOR DELETE TO authenticated
USING (public.has_role(auth.uid(), 'admin'::public.user_role) AND public.current_session_is_aal2());

-- Credential hashes are never directly exposed to browser roles.
DROP POLICY IF EXISTS "Approved school staff can manage student_credentials" ON public.student_credentials;
DROP POLICY IF EXISTS "Students can view own credential status" ON public.student_credentials;
REVOKE ALL ON public.student_credentials FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.check_student_has_password(_student_id uuid)
RETURNS boolean
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE v_school uuid; v_user uuid;
BEGIN
  SELECT school_id, user_id INTO v_school, v_user FROM public.students WHERE id = _student_id;
  IF v_school IS NULL THEN RETURN false; END IF;
  IF v_user IS DISTINCT FROM auth.uid()
     AND NOT (
       public.has_role(auth.uid(), 'principal'::public.user_role)
       AND public.get_user_school_id(auth.uid()) = v_school
     )
     AND NOT (
       public.is_approved_school_staff(auth.uid(), v_school)
       AND public.validate_teacher_assignment(auth.uid(), _student_id, NULL)
     ) THEN
    RAISE EXCEPTION 'Not authorized' USING ERRCODE = '42501';
  END IF;
  RETURN EXISTS (SELECT 1 FROM public.student_credentials WHERE student_id = _student_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.get_school_student_password_status()
RETURNS TABLE(student_id uuid, has_password boolean)
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE v_school uuid := public.get_user_school_id(auth.uid());
BEGIN
  IF v_school IS NULL OR NOT public.has_role(auth.uid(), 'principal'::public.user_role) THEN
    RAISE EXCEPTION 'School principal required' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
  SELECT s.id, EXISTS (SELECT 1 FROM public.student_credentials c WHERE c.student_id = s.id)
  FROM public.students s WHERE s.school_id = v_school;
END;
$$;
REVOKE ALL ON FUNCTION public.check_student_has_password(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_school_student_password_status() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.check_student_has_password(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_school_student_password_status() TO authenticated;
REVOKE ALL ON FUNCTION public.reset_student_password(uuid, text, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.reset_teacher_password(uuid, text) FROM PUBLIC, anon, authenticated;

-- Announcement audience and ownership are enforced by RLS.
DROP POLICY IF EXISTS "School members can view announcements" ON public.announcements;
CREATE POLICY "School members can view permitted announcements"
ON public.announcements FOR SELECT TO authenticated
USING (
  school_id = public.get_user_school_id(auth.uid())
  AND (
    target_audience = 'all'
    OR (target_audience = 'students' AND public.has_role(auth.uid(), 'student'::public.user_role))
    OR (target_audience = 'teachers' AND public.is_approved_school_staff(auth.uid(), school_id))
  )
);
DROP POLICY IF EXISTS "School staff can create announcements" ON public.announcements;
CREATE POLICY "Approved staff can create announcements"
ON public.announcements FOR INSERT TO authenticated
WITH CHECK (
  school_id = public.get_user_school_id(auth.uid())
  AND author_id = auth.uid()
  AND public.is_approved_school_staff(auth.uid(), school_id)
);
DROP POLICY IF EXISTS "Authors can update own announcements" ON public.announcements;
CREATE POLICY "Authors can update own announcements"
ON public.announcements FOR UPDATE TO authenticated
USING (school_id = public.get_user_school_id(auth.uid()) AND author_id = auth.uid() AND public.is_approved_school_staff(auth.uid(), school_id))
WITH CHECK (school_id = public.get_user_school_id(auth.uid()) AND author_id = auth.uid() AND public.is_approved_school_staff(auth.uid(), school_id));
DROP POLICY IF EXISTS "Authors can delete own announcements" ON public.announcements;
CREATE POLICY "Authors or school principals can delete announcements"
ON public.announcements FOR DELETE TO authenticated
USING (
  school_id = public.get_user_school_id(auth.uid())
  AND public.is_approved_school_staff(auth.uid(), school_id)
  AND (author_id = auth.uid() OR public.has_role(auth.uid(), 'principal'::public.user_role))
);

-- Storage writes require approved staff and ownership. Principals may manage their school files.
UPDATE storage.buckets SET public = false WHERE id IN ('announcements', 'activities');
DROP POLICY IF EXISTS "School members can upload announcement files" ON storage.objects;
DROP POLICY IF EXISTS "School members can delete announcement files" ON storage.objects;
DROP POLICY IF EXISTS "School members can view announcement files" ON storage.objects;
DROP POLICY IF EXISTS "School members can upload activity files" ON storage.objects;
DROP POLICY IF EXISTS "School members can view activity files" ON storage.objects;
DROP POLICY IF EXISTS "Authors can update activity files" ON storage.objects;
DROP POLICY IF EXISTS "Authors can delete activity files" ON storage.objects;
CREATE POLICY "School members can view announcement files" ON storage.objects FOR SELECT TO authenticated
USING (
  bucket_id = 'announcements'
  AND ((storage.foldername(name))[1])::uuid = public.get_user_school_id(auth.uid())
);
CREATE POLICY "School members can view activity files" ON storage.objects FOR SELECT TO authenticated
USING (
  bucket_id = 'activities'
  AND ((storage.foldername(name))[1])::uuid = public.get_user_school_id(auth.uid())
);
CREATE POLICY "Approved staff can upload announcement files" ON storage.objects FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'announcements'
  AND ((storage.foldername(name))[1])::uuid = public.get_user_school_id(auth.uid())
  AND public.is_approved_school_staff(auth.uid(), ((storage.foldername(name))[1])::uuid)
  AND owner_id = auth.uid()::text
  AND lower(storage.extension(name)) IN ('jpg', 'jpeg', 'png', 'webp', 'gif', 'pdf')
  AND COALESCE((metadata->>'size')::bigint, 0) <= 10485760
);
CREATE POLICY "Owners or principals can delete announcement files" ON storage.objects FOR DELETE TO authenticated
USING (
  bucket_id = 'announcements'
  AND ((storage.foldername(name))[1])::uuid = public.get_user_school_id(auth.uid())
  AND (owner_id = auth.uid()::text OR public.has_role(auth.uid(), 'principal'::public.user_role))
);
CREATE POLICY "Approved staff can upload activity files" ON storage.objects FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'activities'
  AND ((storage.foldername(name))[1])::uuid = public.get_user_school_id(auth.uid())
  AND public.is_approved_school_staff(auth.uid(), ((storage.foldername(name))[1])::uuid)
  AND owner_id = auth.uid()::text
);
CREATE POLICY "Owners or principals can update activity files" ON storage.objects FOR UPDATE TO authenticated
USING (
  bucket_id = 'activities'
  AND ((storage.foldername(name))[1])::uuid = public.get_user_school_id(auth.uid())
  AND (owner_id = auth.uid()::text OR public.has_role(auth.uid(), 'principal'::public.user_role))
)
WITH CHECK (
  bucket_id = 'activities'
  AND ((storage.foldername(name))[1])::uuid = public.get_user_school_id(auth.uid())
  AND (owner_id = auth.uid()::text OR public.has_role(auth.uid(), 'principal'::public.user_role))
  AND lower(storage.extension(name)) IN ('jpg', 'jpeg', 'png', 'webp', 'gif', 'pdf', 'doc', 'docx', 'ppt', 'pptx', 'xls', 'xlsx', 'csv', 'txt')
  AND COALESCE((metadata->>'size')::bigint, 0) <= 20971520
);
CREATE POLICY "Owners or principals can delete activity files" ON storage.objects FOR DELETE TO authenticated
USING (
  bucket_id = 'activities'
  AND ((storage.foldername(name))[1])::uuid = public.get_user_school_id(auth.uid())
  AND (owner_id = auth.uid()::text OR public.has_role(auth.uid(), 'principal'::public.user_role))
);

CREATE OR REPLACE FUNCTION public.can_manage_school_activities(_school_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
  SELECT _school_id = public.get_user_school_id(auth.uid()) AND (
    public.has_role(auth.uid(), 'principal'::public.user_role)
    OR EXISTS (
      SELECT 1 FROM public.teachers t
      JOIN public.profiles p ON p.national_id = t.national_id
      JOIN public.user_roles ur ON ur.user_id = p.user_id AND ur.school_id = t.school_id AND ur.role = 'teacher'
      WHERE p.user_id = auth.uid() AND t.school_id = _school_id
        AND t.is_approved = true AND t.position = 'activity_leader'
    )
  )
$$;
REVOKE ALL ON FUNCTION public.can_manage_school_activities(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_manage_school_activities(uuid) TO authenticated;

DROP POLICY IF EXISTS "Activity leaders can manage programs" ON public.activity_programs;
CREATE POLICY "Approved activity leaders manage programs" ON public.activity_programs FOR ALL TO authenticated
USING (public.can_manage_school_activities(school_id) AND (author_id = auth.uid() OR public.has_role(auth.uid(), 'principal'::public.user_role)))
WITH CHECK (public.can_manage_school_activities(school_id) AND author_id = auth.uid());
DROP POLICY IF EXISTS "Activity leaders can manage plans" ON public.activity_plans;
CREATE POLICY "Approved activity leaders manage plans" ON public.activity_plans FOR ALL TO authenticated
USING (public.can_manage_school_activities(school_id) AND (author_id = auth.uid() OR public.has_role(auth.uid(), 'principal'::public.user_role)))
WITH CHECK (public.can_manage_school_activities(school_id) AND author_id = auth.uid());
DROP POLICY IF EXISTS "Activity leaders can manage custom sections" ON public.activity_custom_sections;
CREATE POLICY "Approved activity leaders manage custom sections" ON public.activity_custom_sections FOR ALL TO authenticated
USING (public.can_manage_school_activities(school_id) AND (author_id = auth.uid() OR public.has_role(auth.uid(), 'principal'::public.user_role)))
WITH CHECK (public.can_manage_school_activities(school_id) AND author_id = auth.uid());
DROP POLICY IF EXISTS "Activity leaders can manage custom items" ON public.activity_custom_items;
CREATE POLICY "Approved activity leaders manage custom items" ON public.activity_custom_items FOR ALL TO authenticated
USING (public.can_manage_school_activities(school_id) AND (author_id = auth.uid() OR public.has_role(auth.uid(), 'principal'::public.user_role)))
WITH CHECK (public.can_manage_school_activities(school_id) AND author_id = auth.uid());
DROP POLICY IF EXISTS "Activity leaders can manage categories" ON public.outstanding_categories;
CREATE POLICY "Approved activity leaders manage categories" ON public.outstanding_categories FOR ALL TO authenticated
USING (public.can_manage_school_activities(school_id) AND (author_id = auth.uid() OR public.has_role(auth.uid(), 'principal'::public.user_role)))
WITH CHECK (public.can_manage_school_activities(school_id) AND author_id = auth.uid());
DROP POLICY IF EXISTS "Activity leaders can manage entries" ON public.outstanding_entries;
CREATE POLICY "Approved activity leaders manage entries" ON public.outstanding_entries FOR ALL TO authenticated
USING (public.can_manage_school_activities(school_id))
WITH CHECK (public.can_manage_school_activities(school_id));

DROP POLICY IF EXISTS "Approved staff can upload activity files" ON storage.objects;
CREATE POLICY "Approved activity leaders can upload files" ON storage.objects FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'activities'
  AND ((storage.foldername(name))[1])::uuid = public.get_user_school_id(auth.uid())
  AND public.can_manage_school_activities(((storage.foldername(name))[1])::uuid)
  AND owner_id = auth.uid()::text
  AND lower(storage.extension(name)) IN ('jpg', 'jpeg', 'png', 'webp', 'gif', 'pdf', 'doc', 'docx', 'ppt', 'pptx', 'xls', 'xlsx', 'csv', 'txt')
  AND COALESCE((metadata->>'size')::bigint, 0) <= 20971520
);

-- Conversation display identity is derived from server-side identity, and request state can only
-- be decided by the recipient.
CREATE OR REPLACE FUNCTION public.validate_conversation_creation(_initiator uuid, _target uuid, _status text)
RETURNS boolean
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
  v_caller_school uuid;
  v_dms_disabled boolean;
  v_require_approval boolean;
BEGIN
  IF auth.uid() IS NULL
     OR _initiator IS DISTINCT FROM auth.uid()
     OR _target IS NULL
     OR _target = _initiator
     OR _status NOT IN ('active', 'pending') THEN
    RETURN false;
  END IF;

  v_caller_school := public.get_user_school_id(auth.uid());
  IF v_caller_school IS NULL
     OR public.get_user_school_id(_target) IS DISTINCT FROM v_caller_school THEN
    RETURN false;
  END IF;

  SELECT COALESCE(cs.dms_disabled, false), COALESCE(cs.require_approval, true)
  INTO v_dms_disabled, v_require_approval
  FROM (SELECT 1) seed
  LEFT JOIN public.chat_settings cs ON cs.user_id = _target;

  IF public.has_role(auth.uid(), 'principal'::public.user_role) THEN
    RETURN _status = 'active';
  END IF;
  IF v_dms_disabled THEN RETURN false; END IF;
  IF public.has_role(auth.uid(), 'student'::public.user_role) THEN
    RETURN _status = 'pending';
  END IF;
  IF v_require_approval THEN RETURN _status = 'pending'; END IF;
  RETURN _status = 'active';
END;
$$;
REVOKE ALL ON FUNCTION public.validate_conversation_creation(uuid, uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.validate_conversation_creation(uuid, uuid, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.resolve_participant_name(_user_id uuid, _fallback text)
RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
  SELECT CASE
    WHEN _user_id = auth.uid() OR public.get_user_school_id(_user_id) = public.get_user_school_id(auth.uid()) THEN
      COALESCE(
        (SELECT s.full_name FROM public.students s WHERE s.user_id = _user_id LIMIT 1),
        (SELECT p.full_name FROM public.profiles p WHERE p.user_id = _user_id LIMIT 1),
        'مستخدم'
      )
    ELSE 'مستخدم'
  END
$$;
REVOKE ALL ON FUNCTION public.resolve_participant_name(uuid, text) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.resolve_participant_role(_user_id uuid)
RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
  SELECT COALESCE((
    SELECT role::text FROM public.user_roles
    WHERE user_id = _user_id
    ORDER BY CASE role WHEN 'admin' THEN 1 WHEN 'principal' THEN 2 WHEN 'teacher' THEN 3 ELSE 4 END
    LIMIT 1
  ), 'student')
$$;
REVOKE ALL ON FUNCTION public.resolve_participant_role(uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.set_conversation_participant_names()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
BEGIN
  NEW.participant_1_name := public.resolve_participant_name(NEW.participant_1_id, 'مستخدم');
  NEW.participant_2_name := public.resolve_participant_name(NEW.participant_2_id, 'مستخدم');
  NEW.participant_1_type := public.resolve_participant_role(NEW.participant_1_id);
  NEW.participant_2_type := public.resolve_participant_role(NEW.participant_2_id);
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.guard_conversation_update()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE v_recipient uuid;
BEGIN
  IF NEW.participant_1_id IS DISTINCT FROM OLD.participant_1_id
     OR NEW.participant_2_id IS DISTINCT FROM OLD.participant_2_id
     OR NEW.participant_1_type IS DISTINCT FROM OLD.participant_1_type
     OR NEW.participant_2_type IS DISTINCT FROM OLD.participant_2_type
     OR NEW.participant_1_name IS DISTINCT FROM OLD.participant_1_name
     OR NEW.participant_2_name IS DISTINCT FROM OLD.participant_2_name
     OR NEW.school_id IS DISTINCT FROM OLD.school_id
     OR NEW.initiated_by IS DISTINCT FROM OLD.initiated_by
     OR NEW.id IS DISTINCT FROM OLD.id
     OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'Immutable conversation fields cannot be changed';
  END IF;

  IF NEW.status IS DISTINCT FROM OLD.status THEN
    v_recipient := CASE WHEN OLD.participant_1_id = OLD.initiated_by
      THEN OLD.participant_2_id ELSE OLD.participant_1_id END;
    IF OLD.status <> 'pending' OR NEW.status NOT IN ('active', 'rejected') OR auth.uid() <> v_recipient THEN
      RAISE EXCEPTION 'Only the recipient can accept or reject a pending conversation';
    END IF;
  END IF;
  IF pg_trigger_depth() = 1 AND (
    NEW.last_message_text IS DISTINCT FROM OLD.last_message_text
    OR NEW.last_message_at IS DISTINCT FROM OLD.last_message_at
    OR NEW.updated_at IS DISTINCT FROM OLD.updated_at
  ) THEN
    RAISE EXCEPTION 'Conversation message metadata is maintained by the server';
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.set_message_identity()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
BEGIN
  IF NEW.sender_id IS DISTINCT FROM auth.uid() THEN
    RAISE EXCEPTION 'Message sender must match the current user';
  END IF;
  IF char_length(btrim(COALESCE(NEW.content, ''))) < 1 OR char_length(NEW.content) > 4000 THEN
    RAISE EXCEPTION 'Message length must be between 1 and 4000 characters';
  END IF;
  NEW.sender_name := public.resolve_participant_name(auth.uid(), 'مستخدم');
  UPDATE public.conversations
  SET last_message_text = btrim(NEW.content), last_message_at = now(), updated_at = now()
  WHERE id = NEW.conversation_id;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.guard_message_update()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
BEGIN
  IF NEW.id IS DISTINCT FROM OLD.id
     OR NEW.conversation_id IS DISTINCT FROM OLD.conversation_id
     OR NEW.sender_id IS DISTINCT FROM OLD.sender_id
     OR NEW.sender_name IS DISTINCT FROM OLD.sender_name
     OR NEW.content IS DISTINCT FROM OLD.content
     OR NEW.message_type IS DISTINCT FROM OLD.message_type
     OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'Only the read status of a message may be updated';
  END IF;
  IF auth.role() <> 'service_role'
     AND (OLD.sender_id = auth.uid() OR NEW.is_read IS DISTINCT FROM true) THEN
    RAISE EXCEPTION 'Only the recipient may mark a message as read';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS set_conversation_identity ON public.conversations;
CREATE TRIGGER set_conversation_identity BEFORE INSERT ON public.conversations
FOR EACH ROW EXECUTE FUNCTION public.set_conversation_participant_names();
DROP TRIGGER IF EXISTS guard_conversation_update ON public.conversations;
CREATE TRIGGER guard_conversation_update BEFORE UPDATE ON public.conversations
FOR EACH ROW EXECUTE FUNCTION public.guard_conversation_update();

CREATE OR REPLACE FUNCTION public.prevent_duplicate_conversation()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.participant_1_id = NEW.participant_2_id THEN
    RAISE EXCEPTION 'Cannot create a conversation with yourself';
  END IF;
  -- Serialize creation for the same unordered participant pair so two concurrent
  -- requests cannot both pass the duplicate check.
  PERFORM pg_advisory_xact_lock(hashtextextended(
    NEW.school_id::text || ':' ||
    LEAST(NEW.participant_1_id::text, NEW.participant_2_id::text) || ':' ||
    GREATEST(NEW.participant_1_id::text, NEW.participant_2_id::text),
    0
  ));
  IF EXISTS (
    SELECT 1 FROM public.conversations c
    WHERE c.school_id = NEW.school_id AND c.status <> 'rejected'
      AND (
        (c.participant_1_id = NEW.participant_1_id AND c.participant_2_id = NEW.participant_2_id)
        OR (c.participant_1_id = NEW.participant_2_id AND c.participant_2_id = NEW.participant_1_id)
      )
  ) THEN
    RAISE EXCEPTION 'An active conversation already exists';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS prevent_duplicate_conversation ON public.conversations;
CREATE TRIGGER prevent_duplicate_conversation BEFORE INSERT ON public.conversations
FOR EACH ROW EXECUTE FUNCTION public.prevent_duplicate_conversation();

DROP TRIGGER IF EXISTS set_message_identity ON public.messages;
CREATE TRIGGER set_message_identity BEFORE INSERT ON public.messages
FOR EACH ROW EXECUTE FUNCTION public.set_message_identity();
DROP TRIGGER IF EXISTS guard_message_update ON public.messages;
CREATE TRIGGER guard_message_update BEFORE UPDATE ON public.messages
FOR EACH ROW EXECUTE FUNCTION public.guard_message_update();

DROP POLICY IF EXISTS "Users can update messages" ON public.messages;
DROP POLICY IF EXISTS "Recipients can mark messages read" ON public.messages;
CREATE POLICY "Recipients can mark messages read"
ON public.messages FOR UPDATE TO authenticated
USING (
  sender_id <> auth.uid()
  AND conversation_id IN (
    SELECT c.id FROM public.conversations c
    WHERE c.participant_1_id = auth.uid() OR c.participant_2_id = auth.uid()
  )
)
WITH CHECK (
  sender_id <> auth.uid()
  AND is_read = true
  AND conversation_id IN (
    SELECT c.id FROM public.conversations c
    WHERE c.participant_1_id = auth.uid() OR c.participant_2_id = auth.uid()
  )
);

DROP POLICY IF EXISTS "Users can send request message" ON public.messages;
CREATE POLICY "Users can send one request message"
ON public.messages FOR INSERT TO authenticated
WITH CHECK (
  sender_id = auth.uid()
  AND conversation_id IN (
    SELECT c.id FROM public.conversations c
    WHERE c.initiated_by = auth.uid() AND c.status = 'pending'
      AND NOT EXISTS (SELECT 1 FROM public.messages m WHERE m.conversation_id = c.id)
  )
);

CREATE OR REPLACE FUNCTION public.get_conversation_unread_counts()
RETURNS TABLE(conversation_id uuid, unread_count bigint)
LANGUAGE sql STABLE SECURITY INVOKER
SET search_path = public, auth, pg_temp
AS $$
  SELECT m.conversation_id, count(*)::bigint
  FROM public.messages m
  WHERE m.is_read = false AND m.sender_id <> auth.uid()
  GROUP BY m.conversation_id
$$;
REVOKE ALL ON FUNCTION public.get_conversation_unread_counts() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_conversation_unread_counts() TO authenticated;

-- Cross-school reference integrity and trustworthy actor attribution.
CREATE OR REPLACE FUNCTION public.enforce_student_ticket_integrity()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE v_student_school uuid; v_teacher record;
BEGIN
  SELECT school_id INTO v_student_school FROM public.students WHERE id = NEW.student_id;
  IF v_student_school IS NULL OR NEW.school_id IS DISTINCT FROM v_student_school THEN
    RAISE EXCEPTION 'Ticket student and school must match';
  END IF;
  IF auth.role() <> 'service_role' THEN
    IF NOT public.is_approved_school_staff(auth.uid(), NEW.school_id) THEN
      RAISE EXCEPTION 'Approved school staff required';
    END IF;
    SELECT t.id, t.school_id INTO v_teacher
    FROM public.teachers t JOIN public.profiles p ON p.national_id = t.national_id
    WHERE p.user_id = auth.uid() AND t.is_approved = true AND t.school_id = NEW.school_id LIMIT 1;
    IF TG_OP = 'INSERT' THEN NEW.teacher_id := v_teacher.id; END IF;
    IF NEW.status = 'resolved' AND (TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM NEW.status) THEN
      NEW.resolved_by := auth.uid(); NEW.resolved_at := now();
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS enforce_student_ticket_integrity ON public.student_tickets;
CREATE TRIGGER enforce_student_ticket_integrity BEFORE INSERT OR UPDATE ON public.student_tickets
FOR EACH ROW EXECUTE FUNCTION public.enforce_student_ticket_integrity();

DROP POLICY IF EXISTS "School staff can manage student tickets" ON public.student_tickets;
DROP POLICY IF EXISTS "Approved staff can manage student tickets" ON public.student_tickets;
DROP POLICY IF EXISTS "Students can view their own tickets" ON public.student_tickets;

CREATE OR REPLACE FUNCTION public.current_teacher_id(_school_id uuid)
RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
  SELECT t.id FROM public.teachers t
  JOIN public.profiles p ON p.national_id = t.national_id
  JOIN public.user_roles ur ON ur.user_id = p.user_id AND ur.school_id = t.school_id AND ur.role = 'teacher'
  WHERE p.user_id = auth.uid() AND t.school_id = _school_id AND t.is_approved = true
  LIMIT 1
$$;
CREATE OR REPLACE FUNCTION public.can_manage_school_tickets(_school_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
  SELECT _school_id = public.get_user_school_id(auth.uid()) AND (
    public.has_role(auth.uid(), 'principal'::public.user_role)
    OR EXISTS (
      SELECT 1 FROM public.teachers t
      JOIN public.profiles p ON p.national_id = t.national_id
      JOIN public.user_roles ur ON ur.user_id = p.user_id AND ur.school_id = t.school_id AND ur.role = 'teacher'
      WHERE p.user_id = auth.uid() AND t.school_id = _school_id AND t.is_approved = true
        AND t.position IN ('counselor', 'student_counselor', 'student_affairs_deputy', 'educational_deputy')
    )
  )
$$;
REVOKE ALL ON FUNCTION public.current_teacher_id(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.can_manage_school_tickets(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.current_teacher_id(uuid), public.can_manage_school_tickets(uuid) TO authenticated;

CREATE POLICY "Students view own tickets" ON public.student_tickets FOR SELECT TO authenticated
USING (student_id IN (SELECT s.id FROM public.students s WHERE s.user_id = auth.uid()));
CREATE POLICY "Authorized staff view tickets" ON public.student_tickets FOR SELECT TO authenticated
USING (
  school_id = public.get_user_school_id(auth.uid())
  AND public.is_approved_school_staff(auth.uid(), school_id)
  AND (teacher_id = public.current_teacher_id(school_id) OR public.can_manage_school_tickets(school_id))
);
CREATE POLICY "Authorized staff create tickets" ON public.student_tickets FOR INSERT TO authenticated
WITH CHECK (
  school_id = public.get_user_school_id(auth.uid())
  AND public.is_approved_school_staff(auth.uid(), school_id)
  AND (
    public.can_manage_school_tickets(school_id)
    OR public.validate_teacher_assignment(auth.uid(), student_id, subject)
  )
);
CREATE POLICY "Owners or supervisors update tickets" ON public.student_tickets FOR UPDATE TO authenticated
USING (
  school_id = public.get_user_school_id(auth.uid())
  AND (teacher_id = public.current_teacher_id(school_id) OR public.can_manage_school_tickets(school_id))
)
WITH CHECK (
  school_id = public.get_user_school_id(auth.uid())
  AND (teacher_id = public.current_teacher_id(school_id) OR public.can_manage_school_tickets(school_id))
);
CREATE POLICY "Owners or supervisors delete tickets" ON public.student_tickets FOR DELETE TO authenticated
USING (
  school_id = public.get_user_school_id(auth.uid())
  AND (teacher_id = public.current_teacher_id(school_id) OR public.can_manage_school_tickets(school_id))
);

DROP POLICY IF EXISTS "School staff can create notifications" ON public.notifications;
CREATE POLICY "Approved assigned staff create notifications" ON public.notifications FOR INSERT TO authenticated
WITH CHECK (
  school_id = public.get_user_school_id(auth.uid())
  AND public.is_approved_school_staff(auth.uid(), school_id)
  AND student_id IN (
    SELECT s.id FROM public.students s
    WHERE s.school_id = public.get_user_school_id(auth.uid())
  )
  AND (
    public.has_role(auth.uid(), 'principal'::public.user_role)
    OR public.validate_teacher_assignment(auth.uid(), student_id, NULL)
  )
);

CREATE OR REPLACE FUNCTION public.enforce_record_actor()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE v_student_school uuid; v_teacher_id uuid;
BEGIN
  IF auth.role() = 'service_role' THEN RETURN NEW; END IF;
  SELECT school_id INTO v_student_school FROM public.students WHERE id = NEW.student_id;
  SELECT t.id INTO v_teacher_id
  FROM public.teachers t JOIN public.profiles p ON p.national_id = t.national_id
  WHERE p.user_id = auth.uid() AND t.school_id = v_student_school AND t.is_approved = true LIMIT 1;
  IF v_teacher_id IS NULL AND NOT public.has_role(auth.uid(), 'principal'::public.user_role) THEN
    RAISE EXCEPTION 'Approved teacher or principal required';
  END IF;
  NEW.teacher_id := v_teacher_id;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS enforce_attendance_actor ON public.attendance_records;
CREATE TRIGGER enforce_attendance_actor BEFORE INSERT OR UPDATE ON public.attendance_records
FOR EACH ROW EXECUTE FUNCTION public.enforce_record_actor();
DROP TRIGGER IF EXISTS enforce_grade_actor ON public.grade_records;
CREATE TRIGGER enforce_grade_actor BEFORE INSERT OR UPDATE ON public.grade_records
FOR EACH ROW EXECUTE FUNCTION public.enforce_record_actor();

ALTER TABLE public.grade_records ADD COLUMN IF NOT EXISTS component_id uuid REFERENCES public.grade_components(id) ON DELETE SET NULL;
ALTER TABLE public.grade_records ADD COLUMN IF NOT EXISTS term_id text;
ALTER TABLE public.grade_records ADD COLUMN IF NOT EXISTS academic_year text;
ALTER TABLE public.activity_plans ADD COLUMN IF NOT EXISTS file_path text;
ALTER TABLE public.activity_custom_items ADD COLUMN IF NOT EXISTS file_path text;
ALTER TABLE public.grade_records ADD COLUMN IF NOT EXISTS client_operation_id text;
ALTER TABLE public.student_tickets ADD COLUMN IF NOT EXISTS client_operation_id text;
CREATE UNIQUE INDEX IF NOT EXISTS grade_records_client_operation_uidx
  ON public.grade_records(client_operation_id) WHERE client_operation_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS student_tickets_client_operation_uidx
  ON public.student_tickets(client_operation_id) WHERE client_operation_id IS NOT NULL;
ALTER TABLE public.grade_records DROP CONSTRAINT IF EXISTS grade_records_valid_scores;
ALTER TABLE public.grade_records ADD CONSTRAINT grade_records_valid_scores CHECK (
  max_grade > 0 AND original_grade >= 0 AND original_grade <= max_grade
  AND current_grade >= 0 AND current_grade <= max_grade
) NOT VALID;
ALTER TABLE public.schools DROP CONSTRAINT IF EXISTS schools_monthly_tests_url_safe;
ALTER TABLE public.schools ADD CONSTRAINT schools_monthly_tests_url_safe CHECK (
  monthly_tests_url IS NULL OR monthly_tests_url ~* '^https?://'
) NOT VALID;

-- Reject pending teachers for record writes/deletes as well as inserts.
DROP POLICY IF EXISTS "School users can view attendance" ON public.attendance_records;
DROP POLICY IF EXISTS "Students can view their attendance" ON public.attendance_records;
DROP POLICY IF EXISTS "Teachers can manage attendance" ON public.attendance_records;
CREATE POLICY "Approved assigned teachers can manage attendance"
ON public.attendance_records FOR ALL TO authenticated
USING (
  public.has_role(auth.uid(), 'teacher'::public.user_role)
  AND public.is_approved_school_staff(auth.uid(), public.get_user_school_id(auth.uid()))
  AND public.validate_teacher_assignment(auth.uid(), student_id, NULL)
)
WITH CHECK (
  public.has_role(auth.uid(), 'teacher'::public.user_role)
  AND public.is_approved_school_staff(auth.uid(), public.get_user_school_id(auth.uid()))
  AND public.validate_teacher_assignment(auth.uid(), student_id, NULL)
);
DROP POLICY IF EXISTS "School users can view grades" ON public.grade_records;
DROP POLICY IF EXISTS "Students can view their grades" ON public.grade_records;
DROP POLICY IF EXISTS "Staff can manage grades" ON public.grade_records;
DROP POLICY IF EXISTS "Teachers can manage grades" ON public.grade_records;
CREATE POLICY "Approved assigned teachers can manage grades"
ON public.grade_records FOR ALL TO authenticated
USING (
  public.has_role(auth.uid(), 'teacher'::public.user_role)
  AND public.is_approved_school_staff(auth.uid(), public.get_user_school_id(auth.uid()))
  AND public.validate_teacher_assignment(auth.uid(), student_id, subject)
)
WITH CHECK (
  public.has_role(auth.uid(), 'teacher'::public.user_role)
  AND public.is_approved_school_staff(auth.uid(), public.get_user_school_id(auth.uid()))
  AND public.validate_teacher_assignment(auth.uid(), student_id, subject)
);

-- Saving a sheet is atomic: either all selected students are updated, or none are.
CREATE OR REPLACE FUNCTION public.save_attendance_batch(p_date date, p_records jsonb)
RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
  v_school uuid := public.get_user_school_id(auth.uid());
  v_teacher_id uuid;
  v_record jsonb;
  v_student_id uuid;
  v_status text;
  v_is_teacher boolean := public.has_role(auth.uid(), 'teacher'::public.user_role);
  v_count integer;
BEGIN
  IF auth.uid() IS NULL OR v_school IS NULL OR NOT public.is_approved_school_staff(auth.uid(), v_school) THEN
    RAISE EXCEPTION 'Approved school staff required' USING ERRCODE = '42501';
  END IF;
  IF NOT v_is_teacher AND NOT public.has_role(auth.uid(), 'principal'::public.user_role) THEN
    RAISE EXCEPTION 'Teacher or principal required' USING ERRCODE = '42501';
  END IF;
  IF jsonb_typeof(p_records) <> 'array' OR jsonb_array_length(p_records) > 1000 THEN
    RAISE EXCEPTION 'Invalid attendance batch';
  END IF;
  SELECT count(*) INTO v_count FROM jsonb_array_elements(p_records);
  IF v_count <> (SELECT count(DISTINCT value->>'student_id') FROM jsonb_array_elements(p_records)) THEN
    RAISE EXCEPTION 'Duplicate students in attendance batch';
  END IF;

  IF v_is_teacher THEN
    SELECT t.id INTO v_teacher_id
    FROM public.teachers t
    JOIN public.profiles p ON p.national_id = t.national_id
    JOIN public.user_roles ur ON ur.user_id = p.user_id AND ur.school_id = t.school_id AND ur.role = 'teacher'
    WHERE p.user_id = auth.uid() AND t.school_id = v_school AND t.is_approved = true
    LIMIT 1;
    IF v_teacher_id IS NULL THEN RAISE EXCEPTION 'Approved teacher required' USING ERRCODE = '42501'; END IF;
  END IF;

  FOR v_record IN SELECT value FROM jsonb_array_elements(p_records)
  LOOP
    BEGIN
      v_student_id := (v_record->>'student_id')::uuid;
    EXCEPTION WHEN OTHERS THEN
      RAISE EXCEPTION 'Invalid student id';
    END;
    v_status := v_record->>'status';
    IF v_status NOT IN ('present', 'absent', 'late', 'excused') THEN RAISE EXCEPTION 'Invalid attendance status'; END IF;
    IF NOT EXISTS (SELECT 1 FROM public.students WHERE id = v_student_id AND school_id = v_school) THEN
      RAISE EXCEPTION 'Student is outside caller school' USING ERRCODE = '42501';
    END IF;
    IF v_is_teacher AND NOT public.validate_teacher_assignment(auth.uid(), v_student_id, NULL) THEN
      RAISE EXCEPTION 'Teacher is not assigned to student' USING ERRCODE = '42501';
    END IF;
  END LOOP;

  DELETE FROM public.attendance_records a
  WHERE a.date = p_date
    AND a.student_id IN (SELECT (value->>'student_id')::uuid FROM jsonb_array_elements(p_records));
  INSERT INTO public.attendance_records(student_id, teacher_id, date, status)
  SELECT (value->>'student_id')::uuid, v_teacher_id, p_date, value->>'status'
  FROM jsonb_array_elements(p_records)
  WHERE value->>'status' <> 'present';
  RETURN v_count;
END;
$$;
REVOKE ALL ON FUNCTION public.save_attendance_batch(date, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_attendance_batch(date, jsonb) TO authenticated;

CREATE OR REPLACE FUNCTION public.enforce_activity_reference_school()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF TG_TABLE_NAME = 'activity_custom_items' AND NOT EXISTS (
    SELECT 1 FROM public.activity_custom_sections s WHERE s.id = NEW.section_id AND s.school_id = NEW.school_id
  ) THEN RAISE EXCEPTION 'Section and item school must match'; END IF;
  IF TG_TABLE_NAME = 'outstanding_entries' AND NOT EXISTS (
    SELECT 1 FROM public.outstanding_categories c WHERE c.id = NEW.category_id AND c.school_id = NEW.school_id
  ) THEN RAISE EXCEPTION 'Category and entry school must match'; END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS enforce_custom_item_school ON public.activity_custom_items;
CREATE TRIGGER enforce_custom_item_school BEFORE INSERT OR UPDATE ON public.activity_custom_items
FOR EACH ROW EXECUTE FUNCTION public.enforce_activity_reference_school();
DROP TRIGGER IF EXISTS enforce_outstanding_entry_school ON public.outstanding_entries;
CREATE TRIGGER enforce_outstanding_entry_school BEFORE INSERT OR UPDATE ON public.outstanding_entries
FOR EACH ROW EXECUTE FUNCTION public.enforce_activity_reference_school();

-- Dedicated settings tables replace the misuse of rate_limits.blocked_until as JSON storage.
CREATE TABLE IF NOT EXISTS public.system_settings (
  key text PRIMARY KEY,
  value jsonb NOT NULL,
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.school_settings (
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  key text NOT NULL,
  value jsonb NOT NULL,
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (school_id, key)
);
ALTER TABLE public.system_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.school_settings ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Authenticated users can read system settings" ON public.system_settings;
CREATE POLICY "Authenticated users can read system settings" ON public.system_settings FOR SELECT TO authenticated
USING (
  key IN ('system_terms_config', 'system_holidays')
  OR (public.has_role(auth.uid(), 'admin'::public.user_role) AND public.current_session_is_aal2())
);
CREATE POLICY "AAL2 admins manage system settings" ON public.system_settings FOR ALL TO authenticated
USING (public.has_role(auth.uid(), 'admin'::public.user_role) AND public.current_session_is_aal2())
WITH CHECK (public.has_role(auth.uid(), 'admin'::public.user_role) AND public.current_session_is_aal2() AND updated_by = auth.uid());
CREATE POLICY "School members read school settings" ON public.school_settings FOR SELECT TO authenticated
USING (school_id = public.get_user_school_id(auth.uid()));
CREATE POLICY "Principals manage school settings" ON public.school_settings FOR ALL TO authenticated
USING (school_id = public.get_user_school_id(auth.uid()) AND public.has_role(auth.uid(), 'principal'::public.user_role))
WITH CHECK (school_id = public.get_user_school_id(auth.uid()) AND public.has_role(auth.uid(), 'principal'::public.user_role) AND updated_by = auth.uid());
GRANT SELECT ON public.system_settings, public.school_settings TO authenticated;
GRANT INSERT, UPDATE, DELETE ON public.system_settings, public.school_settings TO authenticated;

-- Atomic rate limiting for Edge functions. Only service_role can call it.
CREATE OR REPLACE FUNCTION public.consume_rate_limit(
  p_key text, p_max_attempts integer, p_window_seconds integer, p_block_seconds integer,
  p_reset boolean DEFAULT false
)
RETURNS TABLE(allowed boolean, retry_after_seconds integer, remaining integer)
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE v_row public.rate_limits%ROWTYPE; v_now timestamptz := now();
BEGIN
  IF p_key IS NULL OR char_length(p_key) > 200 OR p_max_attempts < 1
     OR p_window_seconds < 1 OR p_block_seconds < 1 THEN
    RAISE EXCEPTION 'Invalid rate limit arguments';
  END IF;
  INSERT INTO public.rate_limits(key, attempts, updated_at)
  VALUES (p_key, 0, v_now) ON CONFLICT (key) DO NOTHING;
  SELECT * INTO v_row FROM public.rate_limits WHERE key = p_key FOR UPDATE;

  IF p_reset THEN
    UPDATE public.rate_limits SET attempts = 0, blocked_until = NULL, updated_at = v_now WHERE key = p_key;
    RETURN QUERY SELECT true, 0, p_max_attempts; RETURN;
  END IF;
  IF v_row.blocked_until IS NOT NULL AND v_row.blocked_until > v_now THEN
    RETURN QUERY SELECT false, GREATEST(1, ceil(extract(epoch FROM (v_row.blocked_until - v_now)))::integer), 0;
    RETURN;
  END IF;
  IF v_now - v_row.updated_at >= make_interval(secs => p_window_seconds) THEN
    v_row.attempts := 0;
  END IF;
  IF v_row.attempts >= p_max_attempts THEN
    UPDATE public.rate_limits SET blocked_until = v_now + make_interval(secs => p_block_seconds), updated_at = v_now WHERE key = p_key;
    RETURN QUERY SELECT false, p_block_seconds, 0; RETURN;
  END IF;
  UPDATE public.rate_limits
  SET attempts = v_row.attempts + 1, blocked_until = NULL, updated_at = v_now
  WHERE key = p_key;
  RETURN QUERY SELECT true, 0, GREATEST(0, p_max_attempts - v_row.attempts - 1);
END;
$$;
REVOKE ALL ON public.rate_limits FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.consume_rate_limit(text, integer, integer, integer, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_rate_limit(text, integer, integer, integer, boolean) TO service_role;

-- Useful indexes for scoped lists and chronological reads.
CREATE INDEX IF NOT EXISTS idx_students_school_name ON public.students(school_id, full_name);
CREATE INDEX IF NOT EXISTS idx_teachers_school_approved ON public.teachers(school_id, is_approved);
CREATE INDEX IF NOT EXISTS idx_attendance_student_date ON public.attendance_records(student_id, date DESC);
CREATE INDEX IF NOT EXISTS idx_grades_student_date ON public.grade_records(student_id, date DESC);
CREATE INDEX IF NOT EXISTS idx_messages_conversation_created ON public.messages(conversation_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_tickets_school_status_created ON public.student_tickets(school_id, status, created_at DESC);
