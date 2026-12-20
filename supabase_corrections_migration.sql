-- ==========================================
-- Giant Strides: Auditable Report Corrections Migration
-- Tutors can correct their own reports within 48 hours;
-- every change is logged immutably with before/after snapshots.
-- Run this in Supabase SQL Editor (Giant Strides Test)
-- ==========================================

CREATE TABLE IF NOT EXISTS public.report_audit_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id INTEGER NOT NULL REFERENCES public.reports(id) ON DELETE CASCADE,
  edited_by_user_id UUID,
  edited_by_role VARCHAR(20) NOT NULL CHECK (edited_by_role IN ('tutor', 'admin')),
  edited_by_name VARCHAR(255) NOT NULL,
  reason TEXT NOT NULL CHECK (length(trim(reason)) > 0),
  previous_values JSONB NOT NULL,
  new_values JSONB NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_report_audit_log_report_id
  ON public.report_audit_log (report_id, created_at DESC);

ALTER TABLE public.report_audit_log ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS report_audit_select_self_or_admin ON public.report_audit_log;
CREATE POLICY report_audit_select_self_or_admin ON public.report_audit_log
  FOR SELECT TO authenticated
  USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1
      FROM public.reports r
      JOIN public.tutors t ON t.name = r.tutor_name
      WHERE r.id = report_audit_log.report_id
        AND t.auth_user_id = auth.uid()
        AND t.status = 'active'
    )
  );

CREATE OR REPLACE FUNCTION public.correct_my_report(
  p_report_id INTEGER,
  p_class_date VARCHAR,
  p_class_type VARCHAR,
  p_lesson_category VARCHAR,
  p_makeup_date VARCHAR,
  p_subject VARCHAR,
  p_topic VARCHAR,
  p_assignment_given VARCHAR,
  p_assignment_details TEXT,
  p_learner_observation TEXT,
  p_other_feedback TEXT,
  p_reason TEXT
)
RETURNS VOID
LANGUAGE PLPGSQL
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_report public.reports%ROWTYPE;
  v_tutor_name TEXT;
  v_is_admin BOOLEAN := public.is_admin();
  v_role VARCHAR(20);
  v_editor_name VARCHAR(255);
  v_prev JSONB;
  v_next JSONB;
  v_makeup_month VARCHAR(20);
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sign in is required.';
  END IF;

  IF p_reason IS NULL OR length(trim(p_reason)) = 0 THEN
    RAISE EXCEPTION 'Please provide a reason for this correction.';
  END IF;

  SELECT * INTO v_report FROM public.reports WHERE id = p_report_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Report not found.';
  END IF;

  IF v_is_admin THEN
    v_role := 'admin';
    v_editor_name := COALESCE(auth.jwt() ->> 'email', 'Admin');
  ELSE
    SELECT name INTO v_tutor_name
    FROM public.tutors
    WHERE auth_user_id = auth.uid()
      AND status = 'active'
    LIMIT 1;

    IF v_tutor_name IS NULL OR v_tutor_name <> v_report.tutor_name THEN
      RAISE EXCEPTION 'You can only edit your own submitted reports.';
    END IF;

    IF v_report.created_at < (CURRENT_TIMESTAMP - INTERVAL '48 hours') THEN
      RAISE EXCEPTION 'Reports can only be edited within 48 hours of submission. Contact Admin for older corrections.';
    END IF;

    v_role := 'tutor';
    v_editor_name := v_tutor_name;
  END IF;

  v_makeup_month := CASE
    WHEN p_class_type = 'Make-up Class' AND p_makeup_date IS NOT NULL AND length(trim(p_makeup_date)) >= 7
      THEN left(trim(p_makeup_date), 7)
    ELSE NULL
  END;

  v_prev := jsonb_build_object(
    'class_date', v_report.class_date,
    'class_type', v_report.class_type,
    'lesson_category', v_report.lesson_category,
    'makeup_date', v_report.makeup_date,
    'subject', v_report.subject,
    'topic', v_report.topic,
    'assignment_given', v_report.assignment_given,
    'assignment_details', v_report.assignment_details,
    'learner_observation', v_report.learner_observation,
    'other_feedback', v_report.other_feedback
  );

  v_next := jsonb_build_object(
    'class_date', p_class_date,
    'class_type', p_class_type,
    'lesson_category', p_lesson_category,
    'makeup_date', CASE WHEN p_class_type = 'Make-up Class' THEN p_makeup_date ELSE NULL END,
    'subject', p_subject,
    'topic', p_topic,
    'assignment_given', p_assignment_given,
    'assignment_details', COALESCE(p_assignment_details, ''),
    'learner_observation', p_learner_observation,
    'other_feedback', COALESCE(p_other_feedback, '')
  );

  INSERT INTO public.report_audit_log (
    report_id, edited_by_user_id, edited_by_role, edited_by_name,
    reason, previous_values, new_values
  )
  VALUES (
    p_report_id, auth.uid(), v_role, v_editor_name,
    trim(p_reason), v_prev, v_next
  );

  UPDATE public.reports
  SET
    class_date = p_class_date,
    class_type = p_class_type,
    lesson_category = p_lesson_category,
    makeup_date = CASE WHEN p_class_type = 'Make-up Class' THEN p_makeup_date ELSE NULL END,
    makeup_month = v_makeup_month,
    subject = p_subject,
    topic = p_topic,
    assignment_given = p_assignment_given,
    assignment_details = COALESCE(p_assignment_details, ''),
    learner_observation = p_learner_observation,
    other_feedback = COALESCE(p_other_feedback, '')
  WHERE id = p_report_id;
END;
$$;

GRANT SELECT ON public.report_audit_log TO authenticated;
GRANT EXECUTE ON FUNCTION public.correct_my_report(
  INTEGER, VARCHAR, VARCHAR, VARCHAR, VARCHAR, VARCHAR, VARCHAR, VARCHAR, TEXT, TEXT, TEXT, TEXT
) TO authenticated;
REVOKE ALL ON FUNCTION public.correct_my_report(
  INTEGER, VARCHAR, VARCHAR, VARCHAR, VARCHAR, VARCHAR, VARCHAR, VARCHAR, TEXT, TEXT, TEXT, TEXT
) FROM PUBLIC, anon;
