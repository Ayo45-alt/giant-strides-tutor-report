-- Recurring lesson slots are proposed by tutors and approved by an admin.
-- Run after supabase_features_migration.sql, supabase_assignments_migration.sql,
-- and supabase_requests_migration.sql. Do not run this against production
-- until the test project has been validated.

CREATE TABLE IF NOT EXISTS public.tutor_lesson_slots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  assignment_id UUID NOT NULL REFERENCES public.tutor_student_assignments(id) ON DELETE RESTRICT,
  student_id UUID NOT NULL REFERENCES public.students(id) ON DELETE RESTRICT,
  tutor_id INTEGER NOT NULL REFERENCES public.tutors(id) ON DELETE RESTRICT,
  subject VARCHAR(150) NOT NULL CHECK (length(trim(subject)) > 0),
  lesson_category VARCHAR(30) NOT NULL CHECK (lesson_category IN ('Individual', 'Group', 'GCSE')),
  weekday SMALLINT NOT NULL CHECK (weekday BETWEEN 0 AND 6),
  effective_from DATE NOT NULL DEFAULT CURRENT_DATE,
  effective_to DATE,
  status VARCHAR(20) NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'approved', 'dismissed')),
  notes TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
  reviewed_at TIMESTAMP WITH TIME ZONE,
  reviewed_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  CHECK (effective_to IS NULL OR effective_to >= effective_from)
);

CREATE INDEX IF NOT EXISTS idx_tutor_lesson_slots_tutor_status
  ON public.tutor_lesson_slots (tutor_id, status, weekday);
CREATE INDEX IF NOT EXISTS idx_tutor_lesson_slots_assignment
  ON public.tutor_lesson_slots (assignment_id, status);
CREATE UNIQUE INDEX IF NOT EXISTS uniq_pending_tutor_lesson_slot
  ON public.tutor_lesson_slots (
    assignment_id,
    lower(trim(subject)),
    weekday,
    effective_from
  )
  WHERE status = 'pending';

CREATE OR REPLACE FUNCTION public.protect_approved_lesson_slot()
RETURNS TRIGGER
LANGUAGE PLPGSQL
AS $$
BEGIN
  IF OLD.status = 'approved' THEN
    IF NEW.status NOT IN ('approved', 'dismissed')
      OR NEW.assignment_id IS DISTINCT FROM OLD.assignment_id
      OR NEW.student_id IS DISTINCT FROM OLD.student_id
      OR NEW.tutor_id IS DISTINCT FROM OLD.tutor_id
      OR NEW.subject IS DISTINCT FROM OLD.subject
      OR NEW.lesson_category IS DISTINCT FROM OLD.lesson_category
      OR NEW.weekday IS DISTINCT FROM OLD.weekday
      OR NEW.effective_from IS DISTINCT FROM OLD.effective_from
      OR (
        OLD.effective_to IS NOT NULL
        AND (NEW.effective_to IS NULL OR NEW.effective_to > OLD.effective_to)
      )
    THEN
      RAISE EXCEPTION 'Approved schedule details are historical records. End this slot and request a replacement instead.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS protect_approved_lesson_slot_before_update
  ON public.tutor_lesson_slots;
CREATE TRIGGER protect_approved_lesson_slot_before_update
  BEFORE UPDATE ON public.tutor_lesson_slots
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_approved_lesson_slot();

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

ALTER TABLE public.reports
  ADD COLUMN IF NOT EXISTS lesson_slot_id UUID
    REFERENCES public.tutor_lesson_slots(id) ON DELETE RESTRICT;
CREATE INDEX IF NOT EXISTS idx_reports_lesson_slot_class_date
  ON public.reports (lesson_slot_id, class_date);
CREATE INDEX IF NOT EXISTS idx_reports_lesson_slot_makeup_date
  ON public.reports (lesson_slot_id, makeup_date);

ALTER TABLE public.tutor_invoice_items
  ADD COLUMN IF NOT EXISTS subject VARCHAR(150) NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS schedule_slot_id UUID
    REFERENCES public.tutor_lesson_slots(id) ON DELETE RESTRICT,
  ADD COLUMN IF NOT EXISTS schedule_date DATE;
ALTER TABLE public.tutor_invoice_items
  ALTER COLUMN report_id DROP NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uniq_invoice_scheduled_occurrence
  ON public.tutor_invoice_items (invoice_id, schedule_slot_id, schedule_date)
  WHERE report_id IS NULL;

ALTER TABLE public.tutor_lesson_slots ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS lesson_slots_select_self_or_admin ON public.tutor_lesson_slots;
CREATE POLICY lesson_slots_select_self_or_admin ON public.tutor_lesson_slots
  FOR SELECT TO authenticated
  USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1
      FROM public.tutors
      WHERE tutors.id = tutor_lesson_slots.tutor_id
        AND tutors.auth_user_id = auth.uid()
        AND tutors.status = 'active'
    )
  );

DROP POLICY IF EXISTS lesson_slots_insert_assigned_tutor ON public.tutor_lesson_slots;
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

DROP POLICY IF EXISTS lesson_slots_manage_admin ON public.tutor_lesson_slots;
CREATE POLICY lesson_slots_manage_admin ON public.tutor_lesson_slots
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

GRANT SELECT, INSERT, UPDATE ON public.tutor_lesson_slots TO authenticated;

CREATE OR REPLACE FUNCTION public.review_tutor_lesson_slot(
  p_slot_id UUID,
  p_decision VARCHAR
)
RETURNS VOID
LANGUAGE PLPGSQL
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_slot public.tutor_lesson_slots%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_admin() THEN
    RAISE EXCEPTION 'Only an admin can review lesson schedules.';
  END IF;

  IF p_decision IS NULL OR p_decision NOT IN ('approved', 'dismissed') THEN
    RAISE EXCEPTION 'Choose approve or dismiss.';
  END IF;

  SELECT * INTO v_slot
  FROM public.tutor_lesson_slots
  WHERE id = p_slot_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Lesson schedule request not found.';
  END IF;

  IF v_slot.status <> 'pending' THEN
    RAISE EXCEPTION 'This lesson schedule request has already been reviewed.';
  END IF;

  IF p_decision = 'approved' THEN
    PERFORM pg_advisory_xact_lock(hashtextextended(v_slot.assignment_id::TEXT, 0));

    IF NOT EXISTS (
      SELECT 1
      FROM public.tutor_student_assignments a
      JOIN public.students s ON s.id = a.student_id AND s.active = TRUE
      WHERE a.id = v_slot.assignment_id
        AND a.student_id = v_slot.student_id
        AND a.tutor_id = v_slot.tutor_id
        AND a.active = TRUE
        AND a.assigned_at::DATE <= v_slot.effective_from
    ) THEN
      RAISE EXCEPTION 'This student assignment is no longer active.';
    END IF;

    IF EXISTS (
      SELECT 1
      FROM public.tutor_lesson_slots existing
      WHERE existing.assignment_id = v_slot.assignment_id
        AND lower(trim(existing.subject)) = lower(trim(v_slot.subject))
        AND existing.weekday = v_slot.weekday
        AND existing.status = 'approved'
        AND (existing.effective_to IS NULL OR existing.effective_to >= v_slot.effective_from)
        AND (v_slot.effective_to IS NULL OR existing.effective_from <= v_slot.effective_to)
    ) THEN
      RAISE EXCEPTION 'An approved slot already exists for this subject and weekday during that period.';
    END IF;

    UPDATE public.tutor_lesson_slots
    SET status = p_decision,
        reviewed_at = CURRENT_TIMESTAMP,
        reviewed_by = auth.uid()
    WHERE id = p_slot_id;
  ELSE
    UPDATE public.tutor_lesson_slots
    SET status = p_decision,
        reviewed_at = CURRENT_TIMESTAMP,
        reviewed_by = auth.uid()
    WHERE id = p_slot_id;
  END IF;
END;
$$;

GRANT EXECUTE ON FUNCTION public.review_tutor_lesson_slot(UUID, VARCHAR) TO authenticated;
REVOKE ALL ON FUNCTION public.review_tutor_lesson_slot(UUID, VARCHAR) FROM PUBLIC, anon;

CREATE OR REPLACE FUNCTION public.close_lesson_slots_after_assignment()
RETURNS TRIGGER
LANGUAGE PLPGSQL
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_end_date DATE;
BEGIN
  IF OLD.active = TRUE AND NEW.active = FALSE THEN
    v_end_date := COALESCE(NEW.ended_at::DATE, CURRENT_DATE);
    UPDATE public.tutor_lesson_slots
    SET status = CASE
          WHEN effective_from > v_end_date THEN 'dismissed'
          ELSE status
        END,
        effective_to = CASE
          WHEN effective_from > v_end_date THEN effective_to
          ELSE LEAST(COALESCE(effective_to, v_end_date), v_end_date)
        END,
        reviewed_at = CASE
          WHEN effective_from > v_end_date THEN CURRENT_TIMESTAMP
          ELSE reviewed_at
        END
    WHERE assignment_id = NEW.id
      AND status = 'approved';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS close_lesson_slots_when_assignment_ends
  ON public.tutor_student_assignments;
CREATE TRIGGER close_lesson_slots_when_assignment_ends
  AFTER UPDATE OF active ON public.tutor_student_assignments
  FOR EACH ROW
  EXECUTE FUNCTION public.close_lesson_slots_after_assignment();

CREATE OR REPLACE FUNCTION public.validate_report_lesson_slot()
RETURNS TRIGGER
LANGUAGE PLPGSQL
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_slot public.tutor_lesson_slots%ROWTYPE;
  v_tutor_name TEXT;
  v_student_name TEXT;
  v_scheduled_date DATE;
  v_class_date DATE;
BEGIN
  IF NEW.lesson_slot_id IS NULL THEN
    IF TG_OP = 'UPDATE' AND OLD.lesson_slot_id IS NULL THEN
      RETURN NEW;
    END IF;
    RAISE EXCEPTION 'Choose an approved recurring lesson before submitting this report.';
  END IF;

  IF NEW.class_date IS NULL OR NEW.class_date !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' THEN
    RAISE EXCEPTION 'Enter a valid class date.';
  END IF;
  v_class_date := NEW.class_date::DATE;
  NEW.class_date := v_class_date::TEXT;
  IF v_class_date > CURRENT_DATE THEN
    RAISE EXCEPTION 'Class reports cannot be submitted for a future date.';
  END IF;

  SELECT slot.*
  INTO v_slot
  FROM public.tutor_lesson_slots slot
  WHERE slot.id = NEW.lesson_slot_id
    AND slot.status = 'approved';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'This recurring lesson is not approved or is no longer available.';
  END IF;

  SELECT tutor.name, student.name
  INTO v_tutor_name, v_student_name
  FROM public.tutors tutor
  JOIN public.students student ON student.id = v_slot.student_id
  WHERE tutor.id = v_slot.tutor_id
    AND tutor.status = 'active';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'This recurring lesson is not approved or is no longer available.';
  END IF;

  IF NOT public.is_admin() AND NOT EXISTS (
    SELECT 1
    FROM public.tutors
    WHERE id = v_slot.tutor_id
      AND auth_user_id = auth.uid()
  ) THEN
    RAISE EXCEPTION 'You can only submit reports for your own approved lessons.';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.tutor_student_assignments assignment
    WHERE assignment.id = v_slot.assignment_id
      AND assignment.student_id = v_slot.student_id
      AND assignment.tutor_id = v_slot.tutor_id
      AND v_class_date >= assignment.assigned_at::DATE
      AND (assignment.ended_at IS NULL OR v_class_date <= assignment.ended_at::DATE)
  ) THEN
    RAISE EXCEPTION 'The lesson date is outside this tutor assignment period.';
  END IF;

  IF NEW.class_type NOT IN ('Regular Class', 'Make-up Class') THEN
    RAISE EXCEPTION 'Choose a valid class type.';
  END IF;

  IF NEW.class_type = 'Make-up Class' THEN
    IF NEW.makeup_date IS NULL OR NEW.makeup_date !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' THEN
      RAISE EXCEPTION 'Choose the date of the missed scheduled lesson.';
    END IF;
    v_scheduled_date := NEW.makeup_date::DATE;
    NEW.makeup_date := v_scheduled_date::TEXT;

    IF v_scheduled_date > CURRENT_DATE THEN
      RAISE EXCEPTION 'The missed lesson date cannot be in the future.';
    END IF;
    IF v_class_date <= v_scheduled_date THEN
      RAISE EXCEPTION 'A make-up class date must be after the missed lesson date.';
    END IF;
  ELSE
    IF NULLIF(trim(NEW.makeup_date), '') IS NOT NULL THEN
      RAISE EXCEPTION 'A regular class cannot include a make-up date.';
    END IF;
    v_scheduled_date := v_class_date;
    NEW.makeup_date := NULL;
  END IF;

  IF extract(DOW FROM v_scheduled_date)::SMALLINT <> v_slot.weekday
    OR v_scheduled_date < v_slot.effective_from
    OR (v_slot.effective_to IS NOT NULL AND v_scheduled_date > v_slot.effective_to) THEN
    RAISE EXCEPTION 'The selected date does not match this approved recurring lesson.';
  END IF;

  NEW.tutor_name := v_tutor_name;
  NEW.student_id := v_slot.student_id;
  NEW.student_name := v_student_name;
  NEW.subject := v_slot.subject;
  NEW.lesson_category := v_slot.lesson_category;
  NEW.makeup_month := CASE
    WHEN NEW.makeup_date IS NOT NULL THEN left(NEW.makeup_date, 7)
    ELSE NULL
  END;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS validate_report_lesson_slot_before_insert ON public.reports;
CREATE TRIGGER validate_report_lesson_slot_before_insert
  BEFORE INSERT
  ON public.reports
  FOR EACH ROW
  EXECUTE FUNCTION public.validate_report_lesson_slot();

DROP TRIGGER IF EXISTS validate_report_lesson_slot_before_update ON public.reports;
CREATE TRIGGER validate_report_lesson_slot_before_update
  BEFORE UPDATE OF lesson_slot_id, tutor_name, student_id, student_name,
    class_date, class_type, lesson_category, makeup_date, subject
  ON public.reports
  FOR EACH ROW
  EXECUTE FUNCTION public.validate_report_lesson_slot();

CREATE UNIQUE INDEX IF NOT EXISTS uniq_report_per_scheduled_occurrence
  ON public.reports (
    lesson_slot_id,
    (CASE
      WHEN class_type = 'Make-up Class' AND NULLIF(trim(makeup_date), '') IS NOT NULL
        THEN makeup_date
      ELSE class_date
    END)
  )
  WHERE lesson_slot_id IS NOT NULL;

DROP POLICY IF EXISTS reports_insert_linked_tutor ON public.reports;
CREATE POLICY reports_insert_linked_tutor ON public.reports
  FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.tutor_lesson_slots slot
      JOIN public.tutors tutor ON tutor.id = slot.tutor_id
      WHERE slot.id = reports.lesson_slot_id
        AND slot.status = 'approved'
        AND slot.tutor_id = tutor.id
        AND tutor.auth_user_id = auth.uid()
        AND tutor.name = reports.tutor_name
        AND tutor.status = 'active'
        AND slot.student_id = reports.student_id
    )
  );

-- Fail closed until this schedule-backed version is installed.
CREATE OR REPLACE FUNCTION public.generate_my_invoice(p_month TEXT)
RETURNS UUID
LANGUAGE PLPGSQL
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tutor_id INTEGER;
  v_month DATE;
  v_invoice_id UUID;
BEGIN
  IF auth.uid() IS NULL OR p_month !~ '^[0-9]{4}-[0-9]{2}$' THEN
    RAISE EXCEPTION 'Sign in and provide a month in YYYY-MM format.';
  END IF;

  v_month := to_date(p_month || '-01', 'YYYY-MM-DD');
  IF to_char(v_month, 'YYYY-MM') <> p_month THEN
    RAISE EXCEPTION 'Invalid invoice month.';
  END IF;

  SELECT id INTO v_tutor_id
  FROM public.tutors
  WHERE auth_user_id = auth.uid() AND status = 'active';
  IF v_tutor_id IS NULL THEN
    RAISE EXCEPTION 'No active tutor profile is linked to this account.';
  END IF;

  INSERT INTO public.tutor_invoices (tutor_id, invoice_month)
  VALUES (v_tutor_id, v_month)
  ON CONFLICT (tutor_id, invoice_month)
  DO UPDATE SET generated_at = CURRENT_TIMESTAMP
  RETURNING id INTO v_invoice_id;

  DELETE FROM public.tutor_invoice_items WHERE invoice_id = v_invoice_id;

  INSERT INTO public.tutor_invoice_items (
    invoice_id, report_id, schedule_slot_id, schedule_date, class_date,
    student_name, subject, class_type,
    lesson_category, rate, amount, item_status, note
  )
  SELECT
    v_invoice_id,
    report.id,
    slot.id,
    CASE
      WHEN report.class_type = 'Make-up Class' THEN report.makeup_date::DATE
      ELSE report.class_date::DATE
    END,
    report.class_date::DATE,
    report.student_name,
    slot.subject,
    report.class_type,
    slot.lesson_category,
    CASE slot.lesson_category
      WHEN 'Group' THEN 7500
      WHEN 'GCSE' THEN 7000
      ELSE 5000
    END,
    CASE
      WHEN slot.lesson_category = 'Group' THEN 0
      WHEN report.class_type = 'Make-up Class'
        AND ((extract(day FROM report.makeup_date::DATE)::INTEGER - 1) / 7) + 1 < 5
        THEN CASE slot.lesson_category WHEN 'GCSE' THEN 7000 ELSE 5000 END
      WHEN report.class_type <> 'Make-up Class'
        AND ((extract(day FROM report.class_date::DATE)::INTEGER - 1) / 7) + 1 < 5
        THEN CASE slot.lesson_category WHEN 'GCSE' THEN 7000 ELSE 5000 END
      ELSE 0
    END,
    CASE
      WHEN report.class_type = 'Make-up Class'
        AND ((extract(day FROM report.makeup_date::DATE)::INTEGER - 1) / 7) + 1 = 5
        THEN 'extra'
      WHEN report.class_type <> 'Make-up Class'
        AND ((extract(day FROM report.class_date::DATE)::INTEGER - 1) / 7) + 1 = 5
        THEN 'extra'
      WHEN slot.lesson_category = 'Group' THEN 'deferred'
      ELSE 'payable'
    END,
    CASE
      WHEN report.class_type = 'Make-up Class'
        AND ((extract(day FROM report.makeup_date::DATE)::INTEGER - 1) / 7) + 1 = 5
        THEN 'The missed scheduled slot was the fifth weekday occurrence; not payable.'
      WHEN report.class_type <> 'Make-up Class'
        AND ((extract(day FROM report.class_date::DATE)::INTEGER - 1) / 7) + 1 = 5
        THEN 'Fifth occurrence of this scheduled weekday in the month; not payable.'
      WHEN slot.lesson_category = 'Group'
        THEN 'Group-class payment is deferred until session-level billing is configured.'
      WHEN report.class_type = 'Make-up Class'
        THEN 'Make-up for ' || report.makeup_date
      ELSE NULL
    END
  FROM public.reports report
  JOIN public.tutor_lesson_slots slot ON slot.id = report.lesson_slot_id
  WHERE slot.tutor_id = v_tutor_id
    AND slot.status = 'approved'
    AND report.class_date::DATE >= v_month
    AND report.class_date::DATE < (v_month + INTERVAL '1 month')::DATE;

  INSERT INTO public.tutor_invoice_items (
    invoice_id, report_id, schedule_slot_id, schedule_date, class_date,
    student_name, subject, class_type, lesson_category, rate, amount,
    item_status, note
  )
  SELECT
    v_invoice_id,
    NULL,
    slot.id,
    occurrence.scheduled_timestamp::DATE,
    occurrence.scheduled_timestamp::DATE,
    student.name,
    slot.subject,
    'Regular Class',
    slot.lesson_category,
    CASE slot.lesson_category
      WHEN 'Group' THEN 7500
      WHEN 'GCSE' THEN 7000
      ELSE 5000
    END,
    0,
    'missed',
    'No report or make-up has been submitted for this scheduled occurrence.'
  FROM public.tutor_lesson_slots slot
  JOIN public.students student ON student.id = slot.student_id
  CROSS JOIN LATERAL generate_series(
    GREATEST(v_month, slot.effective_from)::TIMESTAMP,
    LEAST(
      (v_month + INTERVAL '1 month')::DATE - 1,
      COALESCE(slot.effective_to, (v_month + INTERVAL '1 month')::DATE - 1)
    )::TIMESTAMP,
    INTERVAL '1 day'
  ) AS occurrence(scheduled_timestamp)
  WHERE slot.tutor_id = v_tutor_id
    AND slot.status = 'approved'
    AND slot.effective_from < (v_month + INTERVAL '1 month')::DATE
    AND (slot.effective_to IS NULL OR slot.effective_to >= v_month)
    AND extract(DOW FROM occurrence.scheduled_timestamp)::SMALLINT = slot.weekday
    AND occurrence.scheduled_timestamp::DATE <= CURRENT_DATE
    AND ((extract(day FROM occurrence.scheduled_timestamp)::INTEGER - 1) / 7) + 1 < 5
    AND NOT EXISTS (
      SELECT 1
      FROM public.reports report
      WHERE report.lesson_slot_id = slot.id
        AND (
          (
            report.class_type = 'Make-up Class'
            AND report.makeup_date::DATE = occurrence.scheduled_timestamp::DATE
          )
          OR (
            report.class_type <> 'Make-up Class'
            AND report.class_date::DATE = occurrence.scheduled_timestamp::DATE
          )
        )
    );

  UPDATE public.tutor_invoices
  SET total_amount = (
        SELECT COALESCE(SUM(amount), 0)
        FROM public.tutor_invoice_items
        WHERE invoice_id = v_invoice_id AND item_status = 'payable'
      ),
      generated_at = CURRENT_TIMESTAMP
  WHERE id = v_invoice_id;

  RETURN v_invoice_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.generate_my_invoice(TEXT) TO authenticated;
REVOKE ALL ON FUNCTION public.generate_my_invoice(TEXT) FROM PUBLIC, anon;
