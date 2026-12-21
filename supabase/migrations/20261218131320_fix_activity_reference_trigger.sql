CREATE OR REPLACE FUNCTION public.enforce_activity_reference_school()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  IF TG_TABLE_NAME = 'activity_custom_items' THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.activity_custom_sections section
      WHERE section.id = NEW.section_id AND section.school_id = NEW.school_id
    ) THEN
      RAISE EXCEPTION 'Section and item school must match';
    END IF;
  ELSIF TG_TABLE_NAME = 'outstanding_entries' THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.outstanding_categories category
      WHERE category.id = NEW.category_id AND category.school_id = NEW.school_id
    ) THEN
      RAISE EXCEPTION 'Category and entry school must match';
    END IF;
  END IF;
  RETURN NEW;
END;
$function$;
