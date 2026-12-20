-- Run this migration manually in the Supabase SQL Editor before deployment.
-- It is intentionally not executed by the application.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

ALTER TABLE public.tutors
  ADD COLUMN IF NOT EXISTS email VARCHAR(255),
  ADD COLUMN IF NOT EXISTS status VARCHAR(20) NOT NULL DEFAULT 'active',
  ADD COLUMN IF NOT EXISTS auth_user_id UUID UNIQUE REFERENCES auth.users(id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS public.students (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(255) NOT NULL UNIQUE,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS public.student_guardians (
  student_id UUID PRIMARY KEY REFERENCES public.students(id) ON DELETE CASCADE,
  guardian_email VARCHAR(320) NOT NULL CHECK (length(trim(guardian_email)) > 0),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE public.reports
  ADD COLUMN IF NOT EXISTS class_type VARCHAR(50) NOT NULL DEFAULT 'Regular Class',
  ADD COLUMN IF NOT EXISTS makeup_date VARCHAR(20),
  ADD COLUMN IF NOT EXISTS makeup_month VARCHAR(20),
  ADD COLUMN IF NOT EXISTS student_id UUID REFERENCES public.students(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS lesson_category VARCHAR(30) NOT NULL DEFAULT 'Individual',
  ADD COLUMN IF NOT EXISTS parent_email_status VARCHAR(20) NOT NULL DEFAULT 'pending',
  ADD COLUMN IF NOT EXISTS parent_email_sent_at TIMESTAMP WITH TIME ZONE;

CREATE TABLE IF NOT EXISTS public.admin_users (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (SELECT 1 FROM public.admin_users WHERE user_id = auth.uid());
$$;

CREATE OR REPLACE FUNCTION public.is_tutor()
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.tutors
    WHERE auth_user_id = auth.uid() AND status = 'active'
  );
$$;

CREATE OR REPLACE FUNCTION public.link_tutor_account()
RETURNS INTEGER
LANGUAGE PLPGSQL
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  matched_tutors INTEGER;
  linked_tutor_id INTEGER;
  verified_email TEXT := lower(trim(auth.jwt() ->> 'email'));
BEGIN
  IF auth.uid() IS NULL OR verified_email IS NULL OR verified_email = '' THEN
    RAISE EXCEPTION 'Sign in with a verified tutor email address.';
  END IF;

  SELECT count(*) INTO matched_tutors
  FROM public.tutors
  WHERE lower(trim(email)) = verified_email AND status = 'active';

  IF matched_tutors <> 1 THEN
    RAISE EXCEPTION 'This email must match exactly one active tutor. Contact the administrator.';
  END IF;

  UPDATE public.tutors
  SET auth_user_id = auth.uid()
  WHERE lower(trim(email)) = verified_email
    AND status = 'active'
    AND (auth_user_id IS NULL OR auth_user_id = auth.uid())
  RETURNING id INTO linked_tutor_id;

  IF linked_tutor_id IS NULL THEN
    RAISE EXCEPTION 'This tutor account is already linked to another login. Contact the administrator.';
  END IF;

  RETURN linked_tutor_id;
END;
$$;

CREATE TABLE IF NOT EXISTS public.tutor_invoices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tutor_id INTEGER NOT NULL REFERENCES public.tutors(id) ON DELETE RESTRICT,
  invoice_month DATE NOT NULL CHECK (extract(day FROM invoice_month) = 1),
  total_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  generated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (tutor_id, invoice_month)
);

CREATE TABLE IF NOT EXISTS public.tutor_invoice_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id UUID NOT NULL REFERENCES public.tutor_invoices(id) ON DELETE CASCADE,
  report_id INTEGER NOT NULL REFERENCES public.reports(id) ON DELETE RESTRICT,
  class_date DATE NOT NULL,
  student_name VARCHAR(255) NOT NULL,
  class_type VARCHAR(50) NOT NULL,
  lesson_category VARCHAR(30) NOT NULL,
  rate NUMERIC(12, 2) NOT NULL,
  amount NUMERIC(12, 2) NOT NULL,
  item_status VARCHAR(20) NOT NULL,
  note TEXT,
  UNIQUE (invoice_id, report_id)
);

ALTER TABLE public.tutors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.students ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_guardians ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tutor_invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tutor_invoice_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow public read access to tutors" ON public.tutors;
DROP POLICY IF EXISTS "Allow admin full access to tutors" ON public.tutors;
DROP POLICY IF EXISTS "Allow public report submissions" ON public.reports;
DROP POLICY IF EXISTS "Allow admin full access to reports" ON public.reports;
DROP POLICY IF EXISTS tutors_select_self_or_admin ON public.tutors;
CREATE POLICY tutors_select_self_or_admin ON public.tutors
  FOR SELECT TO authenticated
  USING (public.is_admin() OR auth_user_id = auth.uid());
DROP POLICY IF EXISTS tutors_manage_admin ON public.tutors;
CREATE POLICY tutors_manage_admin ON public.tutors
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS reports_select_self_or_admin ON public.reports;
CREATE POLICY reports_select_self_or_admin ON public.reports
  FOR SELECT TO authenticated
  USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.tutors
      WHERE tutors.auth_user_id = auth.uid()
        AND tutors.name = reports.tutor_name
        AND tutors.status = 'active'
    )
  );
DROP POLICY IF EXISTS reports_insert_linked_tutor ON public.reports;
CREATE POLICY reports_insert_linked_tutor ON public.reports
  FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.tutors
      WHERE tutors.auth_user_id = auth.uid()
        AND tutors.name = reports.tutor_name
        AND tutors.status = 'active'
    )
    AND EXISTS (
      SELECT 1 FROM public.students
      WHERE students.id = reports.student_id
        AND students.name = reports.student_name
        AND students.active = TRUE
    )
    AND class_type IN ('Regular Class', 'Make-up Class')
    AND lesson_category IN ('Individual', 'Group', 'GCSE')
  );
DROP POLICY IF EXISTS reports_manage_admin ON public.reports;
CREATE POLICY reports_manage_admin ON public.reports
  FOR UPDATE TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());
DROP POLICY IF EXISTS reports_delete_admin ON public.reports;
CREATE POLICY reports_delete_admin ON public.reports
  FOR DELETE TO authenticated
  USING (public.is_admin());

DROP POLICY IF EXISTS students_select_tutors_or_admin ON public.students;
CREATE POLICY students_select_tutors_or_admin ON public.students
  FOR SELECT TO authenticated
  USING ((active AND public.is_tutor()) OR public.is_admin());
DROP POLICY IF EXISTS students_manage_admin ON public.students;
CREATE POLICY students_manage_admin ON public.students
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());
DROP POLICY IF EXISTS guardians_manage_admin ON public.student_guardians;
CREATE POLICY guardians_manage_admin ON public.student_guardians
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());
DROP POLICY IF EXISTS admin_users_self_select ON public.admin_users;
CREATE POLICY admin_users_self_select ON public.admin_users
  FOR SELECT TO authenticated
  USING (user_id = auth.uid());

DROP POLICY IF EXISTS invoices_select_owner_or_admin ON public.tutor_invoices;
CREATE POLICY invoices_select_owner_or_admin ON public.tutor_invoices
  FOR SELECT TO authenticated
  USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.tutors
      WHERE tutors.id = tutor_invoices.tutor_id
        AND tutors.auth_user_id = auth.uid()
        AND tutors.status = 'active'
    )
  );
DROP POLICY IF EXISTS invoice_items_select_owner_or_admin ON public.tutor_invoice_items;
CREATE POLICY invoice_items_select_owner_or_admin ON public.tutor_invoice_items
  FOR SELECT TO authenticated
  USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1
      FROM public.tutor_invoices
      JOIN public.tutors ON tutors.id = tutor_invoices.tutor_id
      WHERE tutor_invoices.id = tutor_invoice_items.invoice_id
        AND tutors.auth_user_id = auth.uid()
        AND tutors.status = 'active'
    )
  );

CREATE OR REPLACE FUNCTION public.generate_my_invoice(p_month TEXT)
RETURNS UUID
LANGUAGE PLPGSQL
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tutor_id INTEGER;
  v_tutor_name TEXT;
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

  SELECT id, name INTO v_tutor_id, v_tutor_name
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
    invoice_id, report_id, class_date, student_name, class_type,
    lesson_category, rate, amount, item_status, note
  )
  SELECT
    v_invoice_id,
    report.id,
    report.class_date::DATE,
    report.student_name,
    report.class_type,
    COALESCE(report.lesson_category, 'Individual'),
    CASE COALESCE(report.lesson_category, 'Individual')
      WHEN 'Group' THEN 7500
      WHEN 'GCSE' THEN 7000
      ELSE 5000
    END,
    CASE
      WHEN report.lesson_category = 'Group' THEN 0
      WHEN report.class_type = 'Make-up Class'
        AND NULLIF(trim(report.makeup_date), '') IS NOT NULL
        AND ((extract(day FROM NULLIF(trim(report.makeup_date), '')::DATE)::INTEGER - 1) / 7) + 1 < 5
        THEN CASE report.lesson_category WHEN 'GCSE' THEN 7000 ELSE 5000 END
      WHEN report.class_type <> 'Make-up Class'
        AND ((extract(day FROM report.class_date::DATE)::INTEGER - 1) / 7) + 1 < 5
        THEN CASE report.lesson_category WHEN 'GCSE' THEN 7000 ELSE 5000 END
      ELSE 0
    END,
    CASE
      WHEN report.class_type = 'Make-up Class'
        AND NULLIF(trim(report.makeup_date), '') IS NOT NULL
        AND ((extract(day FROM NULLIF(trim(report.makeup_date), '')::DATE)::INTEGER - 1) / 7) + 1 = 5
        THEN 'extra'
      WHEN report.class_type <> 'Make-up Class'
        AND ((extract(day FROM report.class_date::DATE)::INTEGER - 1) / 7) + 1 = 5
        THEN 'extra'
      WHEN report.lesson_category = 'Group' THEN 'deferred'
      WHEN report.class_type = 'Make-up Class'
        AND NULLIF(trim(report.makeup_date), '') IS NOT NULL
        AND ((extract(day FROM NULLIF(trim(report.makeup_date), '')::DATE)::INTEGER - 1) / 7) + 1 < 5
        THEN 'payable'
      WHEN report.class_type <> 'Make-up Class'
        AND ((extract(day FROM report.class_date::DATE)::INTEGER - 1) / 7) + 1 < 5
        THEN 'payable'
      ELSE 'extra'
    END,
    CASE
      WHEN report.class_type = 'Make-up Class' AND NULLIF(trim(report.makeup_date), '') IS NULL
        THEN 'Original missed date is required to determine make-up eligibility.'
      WHEN report.class_type = 'Make-up Class'
        AND ((extract(day FROM NULLIF(trim(report.makeup_date), '')::DATE)::INTEGER - 1) / 7) + 1 = 5
        THEN 'Original missed date was the fifth weekday occurrence; not payable.'
      WHEN report.class_type <> 'Make-up Class'
        AND ((extract(day FROM report.class_date::DATE)::INTEGER - 1) / 7) + 1 = 5
        THEN 'Fifth occurrence of this weekday in the month; not payable.'
      WHEN report.lesson_category = 'Group'
        THEN 'Group-class payment is deferred until session-level billing is configured.'
      WHEN report.class_type = 'Make-up Class'
        THEN 'Make-up for ' || report.makeup_date
      ELSE NULL
    END
  FROM public.reports AS report
  WHERE report.tutor_name = v_tutor_name
    AND report.class_date::DATE >= v_month
    AND report.class_date::DATE < (v_month + INTERVAL '1 month')::DATE;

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

CREATE OR REPLACE FUNCTION public.mark_my_report_email_failed(p_report_id INTEGER)
RETURNS BOOLEAN
LANGUAGE PLPGSQL
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tutor_name TEXT;
  v_updated INTEGER;
BEGIN
  SELECT name INTO v_tutor_name
  FROM public.tutors
  WHERE auth_user_id = auth.uid() AND status = 'active';
  IF v_tutor_name IS NULL THEN
    RAISE EXCEPTION 'No active tutor profile is linked to this account.';
  END IF;

  UPDATE public.reports
  SET parent_email_status = 'failed'
  WHERE id = p_report_id
    AND tutor_name = v_tutor_name
    AND parent_email_status = 'pending';

  GET DIAGNOSTICS v_updated = ROW_COUNT;
  RETURN v_updated = 1;
END;
$$;

GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_tutor() TO authenticated;
GRANT EXECUTE ON FUNCTION public.link_tutor_account() TO authenticated;
GRANT EXECUTE ON FUNCTION public.generate_my_invoice(TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.mark_my_report_email_failed(INTEGER) TO authenticated;
REVOKE ALL ON FUNCTION public.link_tutor_account() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.generate_my_invoice(TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.mark_my_report_email_failed(INTEGER) FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.tutors, public.reports, public.students, public.student_guardians TO authenticated;
GRANT SELECT ON public.tutor_invoices, public.tutor_invoice_items TO authenticated;
GRANT USAGE, SELECT ON SEQUENCE public.tutors_id_seq, public.reports_id_seq TO authenticated;

-- Grant admin access to the existing Supabase admin login after running this file:
-- INSERT INTO public.admin_users (user_id)
-- SELECT id FROM auth.users WHERE lower(email) = lower('ADMIN_EMAIL_HERE')
-- ON CONFLICT DO NOTHING;
