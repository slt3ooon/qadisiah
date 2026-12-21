
-- Create notifications table for grade changes
CREATE TABLE public.notifications (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  student_id UUID NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  school_id UUID NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'grade_change',
  is_read BOOLEAN NOT NULL DEFAULT false,
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

-- Students can view their own notifications
CREATE POLICY "Students can view own notifications"
ON public.notifications
FOR SELECT
USING (student_id IN (
  SELECT id FROM students WHERE user_id = auth.uid()
));

-- Students can update (mark as read) their own notifications
CREATE POLICY "Students can update own notifications"
ON public.notifications
FOR UPDATE
USING (student_id IN (
  SELECT id FROM students WHERE user_id = auth.uid()
));

-- Teachers and principals can insert notifications for their school
CREATE POLICY "School staff can create notifications"
ON public.notifications
FOR INSERT
WITH CHECK (school_id = get_user_school_id(auth.uid()));

-- Function to auto-create notification on grade change
CREATE OR REPLACE FUNCTION public.notify_grade_change()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_school_id UUID;
  v_student_name TEXT;
  v_title TEXT;
  v_message TEXT;
BEGIN
  SELECT school_id, full_name INTO v_school_id, v_student_name
  FROM students WHERE id = NEW.student_id;

  IF NEW.adjustment > 0 THEN
    v_title := 'زيادة في الدرجة 📈';
    v_message := 'تمت زيادة درجتك في ' || NEW.subject || ' بمقدار +' || NEW.adjustment || ' لتصبح ' || NEW.current_grade || '/' || NEW.max_grade;
  ELSIF NEW.adjustment < 0 THEN
    v_title := 'نقصان في الدرجة 📉';
    v_message := 'تم خصم ' || ABS(NEW.adjustment) || ' من درجتك في ' || NEW.subject || ' لتصبح ' || NEW.current_grade || '/' || NEW.max_grade;
  ELSE
    v_title := 'تسجيل درجة جديدة 📝';
    v_message := 'تم تسجيل درجة ' || NEW.current_grade || '/' || NEW.max_grade || ' في ' || NEW.subject;
  END IF;

  IF NEW.reason IS NOT NULL AND NEW.reason != '' THEN
    v_message := v_message || ' - السبب: ' || NEW.reason;
  END IF;

  INSERT INTO public.notifications (student_id, school_id, title, message, type, metadata)
  VALUES (NEW.student_id, v_school_id, v_title, v_message, 'grade_change', jsonb_build_object(
    'grade_record_id', NEW.id,
    'subject', NEW.subject,
    'adjustment', NEW.adjustment,
    'current_grade', NEW.current_grade,
    'max_grade', NEW.max_grade
  ));

  RETURN NEW;
END;
$$;

-- Trigger on grade_records insert
CREATE TRIGGER on_grade_change_notify
AFTER INSERT ON public.grade_records
FOR EACH ROW
EXECUTE FUNCTION public.notify_grade_change();
