
-- Create trigger function for attendance notifications
CREATE OR REPLACE FUNCTION public.notify_attendance_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_school_id UUID;
  v_student_name TEXT;
  v_title TEXT;
  v_message TEXT;
BEGIN
  SELECT school_id, full_name INTO v_school_id, v_student_name
  FROM students WHERE id = NEW.student_id;

  IF v_school_id IS NULL THEN RETURN NEW; END IF;

  IF NEW.status = 'absent' THEN
    v_title := 'تسجيل غياب ❌';
    v_message := 'تم تسجيل غيابك بتاريخ ' || NEW.date::text;
  ELSIF NEW.status = 'late' THEN
    v_title := 'تسجيل تأخر ⏰';
    v_message := 'تم تسجيل تأخرك بتاريخ ' || NEW.date::text;
  ELSE
    RETURN NEW;
  END IF;

  IF NEW.notes IS NOT NULL AND NEW.notes != '' THEN
    v_message := v_message || ' - ملاحظة: ' || NEW.notes;
  END IF;

  INSERT INTO public.notifications (student_id, school_id, title, message, type, metadata)
  VALUES (NEW.student_id, v_school_id, v_title, v_message, 'attendance', jsonb_build_object(
    'attendance_id', NEW.id,
    'status', NEW.status,
    'date', NEW.date::text
  ));

  RETURN NEW;
END;
$$;

-- Create trigger for attendance notifications
DROP TRIGGER IF EXISTS on_attendance_insert ON public.attendance_records;
CREATE TRIGGER on_attendance_insert
  AFTER INSERT ON public.attendance_records
  FOR EACH ROW
  EXECUTE FUNCTION public.notify_attendance_change();

-- Create trigger for grade notifications (was missing as trigger)
DROP TRIGGER IF EXISTS on_grade_insert ON public.grade_records;
CREATE TRIGGER on_grade_insert
  AFTER INSERT ON public.grade_records
  FOR EACH ROW
  EXECUTE FUNCTION public.notify_grade_change();
