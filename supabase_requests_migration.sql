-- ==========================================
-- Giant Strides: Tutor Student Assignment Requests Migration
-- Allows tutors to request a student assignment; Admin confirms & approves.
-- Run this in Supabase SQL Editor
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
