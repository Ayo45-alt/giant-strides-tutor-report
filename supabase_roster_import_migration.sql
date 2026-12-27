-- Atomic Admin import for the current tutor/student/guardian roster.
-- Run after supabase_schedule_self_service_migration.sql.

ALTER TABLE public.tutor_student_assignments
  ADD COLUMN IF NOT EXISTS subject_suggestions TEXT[] NOT NULL DEFAULT '{}';

CREATE OR REPLACE FUNCTION public.import_tutor_student_roster(
  p_rows JSONB,
  p_add_missing_tutors BOOLEAN DEFAULT FALSE
)
RETURNS JSONB
LANGUAGE PLPGSQL
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_row JSONB;
  v_tutor_name TEXT;
  v_tutor_email TEXT;
  v_student_name TEXT;
  v_guardian_email TEXT;
  v_tutor_id INTEGER;
  v_student_id UUID;
  v_assignment_id UUID;
  v_tutor_matches INTEGER;
  v_student_matches INTEGER;
  v_existing_tutor_email TEXT;
  v_tutor_status TEXT;
  v_existing_guardian_email TEXT;
  v_tutor_auth_user_id UUID;
  v_student_active BOOLEAN;
  v_subjects TEXT[];
  v_tutors_created INTEGER := 0;
  v_students_created INTEGER := 0;
  v_guardians_created INTEGER := 0;
  v_assignments_created INTEGER := 0;
  v_assignments_updated INTEGER := 0;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_admin() THEN
    RAISE EXCEPTION 'Only an admin can import the tutor/student roster.';
  END IF;

  IF p_rows IS NULL OR jsonb_typeof(p_rows) <> 'array' THEN
    RAISE EXCEPTION 'Upload a roster containing at least one tutor/student row.';
  END IF;

  IF jsonb_array_length(p_rows) = 0 THEN
    RAISE EXCEPTION 'Upload a roster containing at least one tutor/student row.';
  END IF;

  IF jsonb_array_length(p_rows) > 1000 THEN
    RAISE EXCEPTION 'Import the roster in batches of no more than 1000 rows.';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('public.import_tutor_student_roster', 0));

  FOR v_row IN SELECT value FROM jsonb_array_elements(p_rows)
  LOOP
    v_tutor_name := NULLIF(trim(v_row ->> 'tutor_name'), '');
    v_tutor_email := lower(NULLIF(trim(v_row ->> 'tutor_email'), ''));
    v_student_name := NULLIF(trim(v_row ->> 'student_name'), '');
    v_guardian_email := lower(NULLIF(trim(v_row ->> 'guardian_email'), ''));

    IF v_tutor_name IS NULL OR v_student_name IS NULL
      OR v_tutor_email IS NULL
      OR v_tutor_email !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' THEN
      RAISE EXCEPTION 'Every roster row needs a tutor name, valid tutor email, and student name.';
    END IF;

    IF v_guardian_email IS NOT NULL
      AND v_guardian_email !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' THEN
      RAISE EXCEPTION 'A roster row has an invalid guardian email for student "%".', v_student_name;
    END IF;

    SELECT count(*) INTO v_tutor_matches
    FROM public.tutors
    WHERE lower(trim(email)) = v_tutor_email;

    IF v_tutor_matches > 1 THEN
      RAISE EXCEPTION 'Tutor email "%" matches multiple directory records; resolve the duplicate before importing.', v_tutor_email;
    ELSIF v_tutor_matches = 1 THEN
      SELECT id, status INTO v_tutor_id, v_tutor_status
      FROM public.tutors
      WHERE lower(trim(email)) = v_tutor_email;
      IF v_tutor_status = 'inactive' THEN
        RAISE EXCEPTION 'Tutor "%" is inactive. Reactivate the tutor before importing this assignment.', v_tutor_name;
      END IF;
    ELSE
      SELECT count(*) INTO v_tutor_matches
      FROM public.tutors
      WHERE lower(trim(name)) = lower(v_tutor_name);

      IF v_tutor_matches > 1 THEN
        RAISE EXCEPTION 'Tutor name "%" matches multiple directory records; resolve the duplicate before importing.', v_tutor_name;
      ELSIF v_tutor_matches = 1 THEN
        SELECT id, email, auth_user_id, status
        INTO v_tutor_id, v_existing_tutor_email, v_tutor_auth_user_id, v_tutor_status
        FROM public.tutors
        WHERE lower(trim(name)) = lower(v_tutor_name)
        FOR UPDATE;

        IF v_tutor_status = 'inactive' THEN
          RAISE EXCEPTION 'Tutor "%" is inactive. Reactivate the tutor before importing this assignment.', v_tutor_name;
        END IF;

        IF NULLIF(trim(v_existing_tutor_email), '') IS NOT NULL
          AND lower(trim(v_existing_tutor_email)) <> v_tutor_email THEN
          RAISE EXCEPTION 'Tutor "%" has a different email in the directory. Reconcile the tutor record before importing.', v_tutor_name;
        END IF;

        IF NULLIF(trim(v_existing_tutor_email), '') IS NULL THEN
          IF v_tutor_auth_user_id IS NOT NULL THEN
            RAISE EXCEPTION 'Tutor "%" already has a linked login but no directory email. Reconcile the tutor record before importing.', v_tutor_name;
          END IF;
          UPDATE public.tutors SET email = v_tutor_email WHERE id = v_tutor_id;
        END IF;
      ELSE
        IF NOT COALESCE(p_add_missing_tutors, FALSE) THEN
          RAISE EXCEPTION 'Tutor "%" is not in the directory. Enable adding missing tutor records or add this tutor first.', v_tutor_name;
        END IF;

        IF EXISTS (
          SELECT 1 FROM public.tutors
          WHERE lower(trim(email)) = v_tutor_email
        ) THEN
          RAISE EXCEPTION 'Tutor email "%" is already in use.', v_tutor_email;
        END IF;

        INSERT INTO public.tutors (name, email, status)
        VALUES (v_tutor_name, v_tutor_email, 'active')
        RETURNING id INTO v_tutor_id;
        v_tutors_created := v_tutors_created + 1;
      END IF;
    END IF;

    SELECT count(*) INTO v_student_matches
    FROM public.students
    WHERE lower(trim(name)) = lower(v_student_name);

    IF v_student_matches > 1 THEN
      RAISE EXCEPTION 'Student name "%" matches multiple directory records; resolve the duplicate before importing.', v_student_name;
    ELSIF v_student_matches = 1 THEN
      SELECT id, active INTO v_student_id, v_student_active
      FROM public.students
      WHERE lower(trim(name)) = lower(v_student_name)
      FOR UPDATE;

      IF NOT v_student_active THEN
        RAISE EXCEPTION 'Student "%" is inactive. Reactivate or reconcile the student record before importing.', v_student_name;
      END IF;
    ELSE
      IF v_guardian_email IS NULL THEN
        RAISE EXCEPTION 'Student "%" is missing a guardian email and does not already exist in the directory.', v_student_name;
      END IF;

      INSERT INTO public.students (name, active)
      VALUES (v_student_name, TRUE)
      RETURNING id INTO v_student_id;
      v_students_created := v_students_created + 1;
    END IF;

    SELECT guardian_email INTO v_existing_guardian_email
    FROM public.student_guardians
    WHERE student_id = v_student_id
    FOR UPDATE;

    IF FOUND THEN
      IF v_guardian_email IS NOT NULL
        AND lower(trim(v_existing_guardian_email)) <> v_guardian_email THEN
        RAISE EXCEPTION 'Student "%" has a different guardian email in the directory. Reconcile the contact before importing.', v_student_name;
      END IF;
    ELSIF v_guardian_email IS NOT NULL THEN
      INSERT INTO public.student_guardians (student_id, guardian_email)
      VALUES (v_student_id, v_guardian_email);
      v_guardians_created := v_guardians_created + 1;
    ELSE
      RAISE EXCEPTION 'Student "%" has no guardian email in the roster or directory.', v_student_name;
    END IF;

    SELECT COALESCE(array_agg(subject ORDER BY subject), '{}')
    INTO v_subjects
    FROM (
      SELECT DISTINCT trim(value) AS subject
      FROM jsonb_array_elements_text(
        CASE
          WHEN jsonb_typeof(v_row -> 'subjects') = 'array' THEN v_row -> 'subjects'
          ELSE '[]'::JSONB
        END
      ) AS item(value)
      WHERE trim(value) <> ''
    ) AS clean_subjects;

    SELECT id INTO v_assignment_id
    FROM public.tutor_student_assignments
    WHERE student_id = v_student_id
      AND tutor_id = v_tutor_id
      AND active = TRUE
    FOR UPDATE;

    IF FOUND THEN
      UPDATE public.tutor_student_assignments assignment
      SET assignment_type = 'primary',
          subject_suggestions = (
        SELECT COALESCE(array_agg(subject ORDER BY subject), '{}')
        FROM (
          SELECT DISTINCT ON (lower(trim(value))) trim(value) AS subject
          FROM unnest(COALESCE(assignment.subject_suggestions, '{}') || v_subjects) AS item(value)
          WHERE trim(value) <> ''
          ORDER BY lower(trim(value)), trim(value)
        ) AS merged_subjects
      )
      WHERE assignment.id = v_assignment_id;
      v_assignments_updated := v_assignments_updated + 1;
    ELSE
      INSERT INTO public.tutor_student_assignments (
        student_id, tutor_id, assignment_type, active, notes, subject_suggestions
      )
      VALUES (
        v_student_id, v_tutor_id, 'primary', TRUE,
        'Imported from current tutor/student roster', v_subjects
      );
      v_assignments_created := v_assignments_created + 1;
    END IF;
  END LOOP;

  RETURN jsonb_build_object(
    'tutors_created', v_tutors_created,
    'students_created', v_students_created,
    'guardians_created', v_guardians_created,
    'assignments_created', v_assignments_created,
    'assignments_updated', v_assignments_updated
  );
END;
$$;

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

GRANT EXECUTE ON FUNCTION public.import_tutor_student_roster(JSONB, BOOLEAN) TO authenticated;
REVOKE ALL ON FUNCTION public.import_tutor_student_roster(JSONB, BOOLEAN) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.review_student_assignment_request(UUID, VARCHAR) TO authenticated;
REVOKE ALL ON FUNCTION public.review_student_assignment_request(UUID, VARCHAR) FROM PUBLIC, anon;
