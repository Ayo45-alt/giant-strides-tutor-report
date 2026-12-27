-- ==========================================
-- Giant Strides: Tutor-Student Assignments & History Migration
-- Run this in Supabase SQL Editor (Giant Strides Test)
-- ==========================================

CREATE TABLE IF NOT EXISTS public.tutor_student_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  tutor_id INTEGER NOT NULL REFERENCES public.tutors(id) ON DELETE CASCADE,
  assignment_type VARCHAR(20) NOT NULL DEFAULT 'primary' CHECK (assignment_type IN ('primary', 'cover')),
  active BOOLEAN NOT NULL DEFAULT TRUE,
  assigned_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ended_at TIMESTAMP WITH TIME ZONE,
  notes TEXT
);

CREATE INDEX IF NOT EXISTS idx_assignments_student ON public.tutor_student_assignments (student_id, active);
CREATE INDEX IF NOT EXISTS idx_assignments_tutor ON public.tutor_student_assignments (tutor_id, active);

CREATE UNIQUE INDEX IF NOT EXISTS uniq_active_assignment_per_tutor_student
  ON public.tutor_student_assignments (student_id, tutor_id)
  WHERE active = TRUE;

ALTER TABLE public.tutor_student_assignments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS assignments_select_self_or_admin ON public.tutor_student_assignments;
CREATE POLICY assignments_select_self_or_admin ON public.tutor_student_assignments
  FOR SELECT TO authenticated
  USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.tutors
      WHERE tutors.id = tutor_student_assignments.tutor_id
        AND tutors.auth_user_id = auth.uid()
        AND tutors.status = 'active'
    )
  );

DROP POLICY IF EXISTS assignments_manage_admin ON public.tutor_student_assignments;
CREATE POLICY assignments_manage_admin ON public.tutor_student_assignments
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- Restrict tutor student visibility to only currently assigned active students
DROP POLICY IF EXISTS students_select_tutors_or_admin ON public.students;
CREATE POLICY students_select_tutors_or_admin ON public.students
  FOR SELECT TO authenticated
  USING (
    public.is_admin()
    OR (
      active = TRUE
      AND EXISTS (
        SELECT 1
        FROM public.tutor_student_assignments a
        JOIN public.tutors t ON t.id = a.tutor_id
        WHERE a.student_id = students.id
          AND a.active = TRUE
          AND t.auth_user_id = auth.uid()
          AND t.status = 'active'
      )
    )
  );

-- Fail closed until the schedule migration can validate a specific approved slot.
DROP POLICY IF EXISTS reports_insert_linked_tutor ON public.reports;
CREATE POLICY reports_insert_linked_tutor ON public.reports
  FOR INSERT TO authenticated
  WITH CHECK (FALSE);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.tutor_student_assignments TO authenticated;
