-- 1. Storage: remove overly broad policies
DROP POLICY IF EXISTS "Authenticated users can upload activity files" ON storage.objects;
DROP POLICY IF EXISTS "Users can delete own activity files" ON storage.objects;
DROP POLICY IF EXISTS "School staff can upload announcement files" ON storage.objects;

CREATE POLICY "School members can upload announcement files"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'announcements'
  AND ((storage.foldername(name))[1])::uuid = public.get_user_school_id(auth.uid())
);

CREATE POLICY "School members can delete announcement files"
ON storage.objects FOR DELETE TO authenticated
USING (
  bucket_id = 'announcements'
  AND ((storage.foldername(name))[1])::uuid = public.get_user_school_id(auth.uid())
);

-- 2. chat_settings: own rows only
DROP POLICY IF EXISTS "Anyone authenticated can view chat settings" ON public.chat_settings;
CREATE POLICY "Users can view own chat settings"
ON public.chat_settings FOR SELECT TO authenticated
USING (user_id = auth.uid());

CREATE OR REPLACE FUNCTION public.get_chat_permissions(_user_id uuid)
RETURNS TABLE (dms_disabled boolean, require_approval boolean)
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(cs.dms_disabled, false), COALESCE(cs.require_approval, false)
  FROM (SELECT 1) x
  LEFT JOIN public.chat_settings cs ON cs.user_id = _user_id
  WHERE auth.uid() IS NOT NULL
    AND public.get_user_school_id(auth.uid()) IS NOT NULL
    AND public.get_user_school_id(_user_id) = public.get_user_school_id(auth.uid())
$$;

REVOKE ALL ON FUNCTION public.get_chat_permissions(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_chat_permissions(uuid) TO authenticated;

-- 3. Conversations: lock immutable columns
CREATE OR REPLACE FUNCTION public.guard_conversation_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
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
    RAISE EXCEPTION 'Only conversation status and last message fields may be updated';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS guard_conversation_update ON public.conversations;
CREATE TRIGGER guard_conversation_update
BEFORE UPDATE ON public.conversations
FOR EACH ROW EXECUTE FUNCTION public.guard_conversation_update();

-- 4. Messages: only is_read may change
CREATE OR REPLACE FUNCTION public.guard_message_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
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
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS guard_message_update ON public.messages;
CREATE TRIGGER guard_message_update
BEFORE UPDATE ON public.messages
FOR EACH ROW EXECUTE FUNCTION public.guard_message_update();

-- 5. National ID lookup scoped to caller's school
CREATE OR REPLACE FUNCTION public.get_user_id_by_national_id(_national_id text)
RETURNS uuid
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p.user_id
  FROM public.profiles p
  WHERE p.national_id = _national_id
    AND auth.uid() IS NOT NULL
    AND public.get_user_school_id(auth.uid()) IS NOT NULL
    AND public.get_user_school_id(p.user_id) = public.get_user_school_id(auth.uid())
  LIMIT 1
$$;

-- 6. Lock down SECURITY DEFINER function execution
REVOKE ALL ON FUNCTION public.get_user_id_by_national_id(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_user_id_by_national_id(text) TO authenticated;

REVOKE ALL ON FUNCTION public.get_user_school_id(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_user_school_id(uuid) TO authenticated;

REVOKE ALL ON FUNCTION public.has_role(uuid, user_role) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, user_role) TO authenticated;

REVOKE ALL ON FUNCTION public.validate_teacher_assignment(uuid, uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.validate_teacher_assignment(uuid, uuid, text) TO authenticated;

REVOKE ALL ON FUNCTION public.refresh_teacher_invite_token(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.refresh_teacher_invite_token(uuid) TO authenticated;

REVOKE ALL ON FUNCTION public.notify_attendance_change() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.notify_grade_change() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.guard_conversation_update() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.guard_message_update() FROM PUBLIC, anon, authenticated;