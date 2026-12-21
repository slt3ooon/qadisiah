-- Create student_tickets table for smart notes and ticket tracking
CREATE TABLE IF NOT EXISTS public.student_tickets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  teacher_id uuid REFERENCES public.teachers(id) ON DELETE SET NULL,
  subject text,
  ticket_type text NOT NULL DEFAULT 'guardian_call',
  title text NOT NULL,
  content text NOT NULL,
  status text NOT NULL DEFAULT 'open',
  resolved_at timestamptz,
  resolved_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.student_tickets ENABLE ROW LEVEL SECURITY;

-- Policies for student_tickets
DROP POLICY IF EXISTS "School staff can manage student tickets" ON public.student_tickets;
CREATE POLICY "School staff can manage student tickets"
ON public.student_tickets FOR ALL TO authenticated
USING (
  school_id = public.get_user_school_id(auth.uid())
  AND (public.has_role(auth.uid(), 'teacher'::user_role) OR public.has_role(auth.uid(), 'principal'::user_role))
)
WITH CHECK (
  school_id = public.get_user_school_id(auth.uid())
  AND (public.has_role(auth.uid(), 'teacher'::user_role) OR public.has_role(auth.uid(), 'principal'::user_role))
);

-- Policy for students to view their own tickets
DROP POLICY IF EXISTS "Students can view their own tickets" ON public.student_tickets;
CREATE POLICY "Students can view their own tickets"
ON public.student_tickets FOR SELECT TO authenticated
USING (
  student_id IN (SELECT id FROM public.students WHERE national_id IN (SELECT national_id FROM public.profiles WHERE user_id = auth.uid()))
);
