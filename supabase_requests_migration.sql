-- ==========================================
-- Giant Strides: Tutor Student Assignment Requests Migration
-- Allows tutors to request a student assignment; Admin confirms & approves.
-- Run after supabase_assignments_migration.sql in Supabase SQL Editor.
-- ==========================================

CREATE TABLE IF NOT EXISTS public.student_assignment_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tutor_id INTEGER NOT NULL REFERENCES public.tutors(id) ON DELETE CASCADE,
  tutor_name VARCHAR(255) NOT NULL,
  student_name VARCHAR(255) NOT NULL,
  request_type VARCHAR(20) NOT NULL DEFAULT 'primary' CHECK (request_type IN ('primary', 'cover')),
  notes TEXT,
  status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'dismissed')),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
  reviewed_at TIMESTAMP WITH TIME ZONE
);

CREATE INDEX IF NOT EXISTS idx_assignment_requests_status
  ON public.student_assignment_requests (status, created_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS uniq_pending_assignment_request
  ON public.student_assignment_requests (
    tutor_id,
    lower(trim(student_name)),
    request_type
  )
  WHERE status = 'pending';

ALTER TABLE public.student_assignment_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS assignment_requests_select_self_or_admin ON public.student_assignment_requests;
CREATE POLICY assignment_requests_select_self_or_admin ON public.student_assignment_requests
  FOR SELECT TO authenticated
  USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.tutors
      WHERE tutors.id = student_assignment_requests.tutor_id
        AND tutors.auth_user_id = auth.uid()
        AND tutors.status = 'active'
    )
  );

DROP POLICY IF EXISTS assignment_requests_insert_self ON public.student_assignment_requests;
CREATE POLICY assignment_requests_insert_self ON public.student_assignment_requests
  FOR INSERT TO authenticated
  WITH CHECK (
    status = 'pending'
    AND EXISTS (
      SELECT 1 FROM public.tutors
      WHERE tutors.id = student_assignment_requests.tutor_id
        AND tutors.name = student_assignment_requests.tutor_name
        AND tutors.auth_user_id = auth.uid()
        AND tutors.status = 'active'
    )
  );

DROP POLICY IF EXISTS assignment_requests_manage_admin ON public.student_assignment_requests;
CREATE POLICY assignment_requests_manage_admin ON public.student_assignment_requests
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

GRANT SELECT, INSERT, UPDATE, DELETE ON public.student_assignment_requests TO authenticated;

CREATE OR REPLACE FUNCTION public.review_student_assignment_request(
  p_request_id UUID,
  p_decision VARCHAR
)
RETURNS VOID
LANGUAGE PLPGSQL
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_request public.student_assignment_requests%ROWTYPE;
  v_student_id UUID;
  v_matching_students INTEGER;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_admin() THEN
    RAISE EXCEPTION 'Only an admin can review assignment requests.';
  END IF;

  IF p_decision IS NULL OR p_decision NOT IN ('approved', 'dismissed') THEN
    RAISE EXCEPTION 'Choose approve or dismiss.';
  END IF;

  SELECT * INTO v_request
  FROM public.student_assignment_requests
  WHERE id = p_request_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Assignment request not found.';
  END IF;

  IF v_request.status <> 'pending' THEN
    RAISE EXCEPTION 'This request has already been reviewed.';
  END IF;

  IF p_decision = 'approved' THEN
    SELECT count(*) INTO v_matching_students
    FROM public.students
    WHERE active = TRUE
      AND lower(trim(name)) = lower(trim(v_request.student_name));

    IF v_matching_students = 0 THEN
      RAISE EXCEPTION 'Add this student and guardian email to the directory before approving the request.';
    ELSIF v_matching_students > 1 THEN
      RAISE EXCEPTION 'More than one student matches this name. Resolve the duplicate in the directory before approving.';
    END IF;

    SELECT id INTO v_student_id
    FROM public.students
    WHERE active = TRUE
      AND lower(trim(name)) = lower(trim(v_request.student_name));

    PERFORM pg_advisory_xact_lock(hashtextextended(v_student_id::TEXT, 0));

    IF EXISTS (
      SELECT 1
      FROM public.tutor_student_assignments
      WHERE student_id = v_student_id
        AND tutor_id = v_request.tutor_id
        AND active = TRUE
        AND (
          v_request.request_type = 'cover'
          OR assignment_type = 'primary'
        )
    ) THEN
      RAISE EXCEPTION 'This tutor already has an active assignment for this student.';
    END IF;

    UPDATE public.tutor_student_assignments
    SET active = FALSE, ended_at = CURRENT_TIMESTAMP
    WHERE student_id = v_student_id
      AND tutor_id = v_request.tutor_id
      AND active = TRUE;

    INSERT INTO public.tutor_student_assignments (
      student_id, tutor_id, assignment_type, active, notes
    )
    VALUES (
      v_student_id,
      v_request.tutor_id,
      v_request.request_type,
      TRUE,
      COALESCE(NULLIF(trim(v_request.notes), ''), 'Approved tutor request')
    );
  END IF;

  UPDATE public.student_assignment_requests
  SET status = p_decision, reviewed_at = CURRENT_TIMESTAMP
  WHERE id = p_request_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.review_student_assignment_request(UUID, VARCHAR) TO authenticated;
REVOKE ALL ON FUNCTION public.review_student_assignment_request(UUID, VARCHAR) FROM PUBLIC, anon;
