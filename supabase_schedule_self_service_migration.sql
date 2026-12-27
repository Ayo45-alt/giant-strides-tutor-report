-- Tutors' self-entered schedules become active immediately.
-- Run after supabase_schedule_migration.sql in the selected Supabase project.
-- This does not independently verify tutor-entered subjects or weekdays.

CREATE OR REPLACE FUNCTION public.prevent_duplicate_approved_lesson_slot()
RETURNS TRIGGER
LANGUAGE PLPGSQL
AS $$
BEGIN
  IF NEW.status <> 'approved' THEN
    RETURN NEW;
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended(NEW.assignment_id::TEXT, 0));

  IF EXISTS (
    SELECT 1
    FROM public.tutor_lesson_slots existing
    WHERE existing.assignment_id = NEW.assignment_id
      AND lower(trim(existing.subject)) = lower(trim(NEW.subject))
      AND existing.weekday = NEW.weekday
      AND existing.status = 'approved'
      AND existing.id IS DISTINCT FROM NEW.id
      AND (existing.effective_to IS NULL OR existing.effective_to >= NEW.effective_from)
      AND (NEW.effective_to IS NULL OR existing.effective_from <= NEW.effective_to)
  ) THEN
    RAISE EXCEPTION 'An active schedule already exists for this subject and weekday during that period.';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS prevent_duplicate_approved_lesson_slot_before_write
  ON public.tutor_lesson_slots;
CREATE TRIGGER prevent_duplicate_approved_lesson_slot_before_write
  BEFORE INSERT OR UPDATE OF status, assignment_id, subject, weekday, effective_from, effective_to
  ON public.tutor_lesson_slots
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_duplicate_approved_lesson_slot();

DROP POLICY IF EXISTS lesson_slots_insert_assigned_tutor
  ON public.tutor_lesson_slots;
CREATE POLICY lesson_slots_insert_assigned_tutor ON public.tutor_lesson_slots
  FOR INSERT TO authenticated
  WITH CHECK (
    status = 'approved'
    AND reviewed_at IS NULL
    AND reviewed_by IS NULL
    AND EXISTS (
      SELECT 1
      FROM public.tutors t
      JOIN public.tutor_student_assignments a ON a.tutor_id = t.id
      JOIN public.students s ON s.id = a.student_id AND s.active = TRUE
      WHERE t.id = tutor_lesson_slots.tutor_id
        AND t.auth_user_id = auth.uid()
        AND t.status = 'active'
        AND a.id = tutor_lesson_slots.assignment_id
        AND a.student_id = tutor_lesson_slots.student_id
        AND a.active = TRUE
        AND a.assigned_at::DATE <= tutor_lesson_slots.effective_from
    )
  );

UPDATE public.tutor_lesson_slots
SET status = 'approved',
    reviewed_at = NULL,
    reviewed_by = NULL
WHERE status = 'pending';
