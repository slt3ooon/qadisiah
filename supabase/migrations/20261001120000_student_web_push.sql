-- One subscription per browser endpoint. Only the server can read or change subscriptions.
CREATE TABLE IF NOT EXISTS public.push_subscriptions (
  endpoint text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  p256dh text NOT NULL,
  auth_key text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS push_subscriptions_user_id_idx ON public.push_subscriptions (user_id);
ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.push_subscriptions FROM anon, authenticated;
GRANT ALL ON public.push_subscriptions TO service_role;

-- The database owns creation of grade notifications, including offline queue replay
-- and grade changes made outside the teacher dashboard.
CREATE OR REPLACE FUNCTION public.notify_grade_change()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_school_id uuid;
  v_title text;
  v_message text;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF NEW.current_grade IS NOT DISTINCT FROM OLD.current_grade AND
       NEW.max_grade IS NOT DISTINCT FROM OLD.max_grade AND
       NEW.notes IS NOT DISTINCT FROM OLD.notes AND
       NEW.reason IS NOT DISTINCT FROM OLD.reason THEN
      RETURN NEW;
    END IF;
  END IF;

  SELECT school_id INTO v_school_id FROM public.students WHERE id = NEW.student_id;
  IF v_school_id IS NULL THEN RETURN NEW; END IF;

  IF TG_OP = 'INSERT' THEN
    v_title := 'رصد درجة جديدة';
  ELSIF NEW.current_grade IS DISTINCT FROM OLD.current_grade OR NEW.max_grade IS DISTINCT FROM OLD.max_grade THEN
    v_title := 'تعديل درجة';
  ELSE
    v_title := 'تعديل ملاحظة على الدرجة';
  END IF;
  v_message := 'تم تحديث سجلك في ' || NEW.subject || ': ' || NEW.current_grade || '/' || NEW.max_grade;
  IF NULLIF(btrim(NEW.notes), '') IS NOT NULL THEN
    v_message := v_message || ' - ملاحظة: ' || NEW.notes;
  END IF;

  INSERT INTO public.notifications (student_id, school_id, title, message, type, metadata)
  VALUES (NEW.student_id, v_school_id, v_title, v_message, 'grade_change',
    jsonb_build_object('grade_record_id', NEW.id, 'subject', NEW.subject));
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_grade_change_notify ON public.grade_records;
DROP TRIGGER IF EXISTS on_grade_insert ON public.grade_records;
CREATE TRIGGER on_grade_change_notify
AFTER INSERT OR UPDATE ON public.grade_records
FOR EACH ROW EXECUTE FUNCTION public.notify_grade_change();

CREATE OR REPLACE FUNCTION public.notify_student_ticket_change()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF NEW.title IS NOT DISTINCT FROM OLD.title AND
       NEW.content IS NOT DISTINCT FROM OLD.content THEN
      RETURN NEW;
    END IF;
  END IF;

  INSERT INTO public.notifications (student_id, school_id, title, message, type, metadata)
  VALUES (
    NEW.student_id, NEW.school_id,
    CASE WHEN TG_OP = 'INSERT' THEN 'ملاحظة جديدة' ELSE 'تعديل ملاحظة' END,
    coalesce(NULLIF(btrim(NEW.content), ''), NEW.title),
    'ticket', jsonb_build_object(
      'ticket_id', NEW.id, 'ticket_type', NEW.ticket_type,
      'teacher_id', NEW.teacher_id, 'subject', NEW.subject, 'status', NEW.status
    )
  );
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_student_ticket_notify ON public.student_tickets;
CREATE TRIGGER on_student_ticket_notify
AFTER INSERT OR UPDATE ON public.student_tickets
FOR EACH ROW EXECUTE FUNCTION public.notify_student_ticket_change();

-- pg_net sends after commit. The secret is entered in Supabase Vault under
-- student_push_webhook_secret and in the Edge Function environment as PUSH_WEBHOOK_SECRET.
CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;

CREATE OR REPLACE FUNCTION public.dispatch_student_push()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, vault, net, pg_temp
AS $$
DECLARE
  v_secret text;
BEGIN
  IF NEW.type NOT IN ('grade_change', 'ticket') THEN RETURN NEW; END IF;
  SELECT decrypted_secret INTO v_secret
  FROM vault.decrypted_secrets WHERE name = 'student_push_webhook_secret' LIMIT 1;
  IF v_secret IS NULL THEN
    RAISE WARNING 'Student push webhook secret is not configured';
    RETURN NEW;
  END IF;
  PERFORM net.http_post(
    url := 'https://omhmexgifallufywekac.supabase.co/functions/v1/student-push',
    body := jsonb_build_object('action', 'dispatch', 'notification_id', NEW.id),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-webhook-secret', v_secret),
    timeout_milliseconds := 10000
  );
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_student_notification_push ON public.notifications;
CREATE TRIGGER on_student_notification_push
AFTER INSERT ON public.notifications
FOR EACH ROW EXECUTE FUNCTION public.dispatch_student_push();
