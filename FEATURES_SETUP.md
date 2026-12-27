# Tutor invoices and parent reports

All implementation changes are local until you deploy them. The SQL migration is a file only; it is not run by the app.

## Supabase setup

For a **new Supabase project only**, apply the base setup and feature migrations in dependency order: `supabase_setup.sql`, `supabase_features_migration.sql`, `supabase_assignments_migration.sql`, `supabase_requests_migration.sql`, `supabase_schedule_migration.sql`, `supabase_schedule_self_service_migration.sql`, and `supabase_roster_import_migration.sql`.

For the existing production project, back it up and inspect which schema changes and policies are already present before applying anything. Do not rerun `supabase_setup.sql` or a feature migration that has already been applied; apply only confirmed-missing migrations, in dependency order. The roster migration adds subject suggestions and the atomic Admin import RPC; it must follow the assignments and schedule migrations.

Grant the existing admin account access by running the commented `INSERT INTO public.admin_users` statement in the feature migration only if that access row is missing, replacing `ADMIN_EMAIL_HERE` with the admin's Supabase Auth email. In Supabase Auth URL Configuration, allow the local preview URL and the live Cloudflare site URL for email-link redirects.

Tutors use their unique, current directory email for sign-in. Admins can add current regular relationships in **Admin Portal → Assignments** or import the current tutor–student roster from **Admin Portal → Import Current Tutor–Student Roster**. The importer previews matches, blocks ambiguous identities and guardian-email conflicts, and creates missing tutors only when the Admin enables that option and confirms the import. Existing guardian contacts are never overwritten. A student can have multiple regular tutors; use End / Pause to stop an old assignment rather than replacing another tutor.

The roster's subject values are suggestions only. Tutors confirm or edit them and enter each subject's billing category and recurring weekday(s) during first sign-in schedule setup. The workbook's class/grade values do not determine billing category, and no weekdays are inferred.

For students not yet assigned, a tutor may submit a regular/cover assignment request; Admin checks the student directory and approves or dismisses it. Approval does not end another tutor's regular assignment. Tutors cannot approve their own requests.

After an assignment is active, the tutor enters or confirms the subject, billing category, and recurring weekday(s) in **Tutor Portal → My Assigned Students**. Each selected weekday becomes a separate slot and is immediately available on the report form without Admin schedule approval. Tutors' subjects and weekdays are self-entered and are not independently verified; invoices check reports against those schedules. Admin can still end a slot, and tutors should submit schedule changes as a replacement so old reports keep their original terms. Lesson clock times are not stored or used for payment checks.

On sign-in to the Daily Report page, tutors with assigned students who do not yet have a current schedule are guided through a one-time schedule setup. They enter one row per subject, select its regular weekday(s), and may add more subjects for each student. Saving activates the schedules and opens the report form. Tutors still need the complete current student assignment roster loaded before this setup can cover all their students.

## Parent report email function

The function calls the existing Google Apps Script mail endpoint from Supabase, so its URL is not placed in the public site configuration.

1. Deploy `supabase/functions/send-parent-report/index.ts` as the `send-parent-report` Supabase Edge Function.
2. Configure the Edge Function secret `MAILER_WEBHOOK_URL` with the existing Google Apps Script mail endpoint.
3. Confirm the Apps Script endpoint accepts JSON containing `to`, `subject`, and `htmlBody`, and sends the email before deploying the updated form.

The report is saved before email delivery is attempted. Failed deliveries are recorded on the report and can be retried from the admin report details after correcting the student contact.

## Cloudflare static files

Upload the contents of `public` to the Cloudflare site's root, including `invoice.html`, `invoice.js`, and `giant-strides-logo.png`. The SQL migration and Edge Function are separate from the static folder and need their own Supabase setup above.

## Schedule-based invoice rules

- Individual: ₦5,000; GCSE: ₦7,000.
- Group: shown as deferred and excluded until session-level group billing is configured.
- Tutors can report only against a saved lesson slot. The database enforces tutor ownership, student, subject, billing category, weekday, schedule dates, and a single report per scheduled occurrence. Tutors can set their own schedules; these are not independently verified.
- The fifth occurrence of a scheduled weekday in a month is listed as extra and unpaid, matching the four-week payment rule.
- A make-up must reference a specific missed occurrence for the same approved lesson. It replaces that occurrence, cannot be reported twice, and is invoiced in the month the make-up actually happened. A make-up for a fifth weekday occurrence is unpaid.
- Tutors generate their own invoice; rates and line items are calculated server-side from their saved lesson slots, and tutors cannot write invoice amounts.
- Admin verifies invoices one tutor at a time by selecting that tutor and month in **Monthly Invoices**. The Admin page displays the tutor-generated schedule-checked total, payable lines, unpaid fifth occurrences, missing scheduled lessons, and deferred group lessons. Ask the tutor to generate the invoice first; lines without approved schedule slots are flagged as legacy/unverified.
- Bank details are not collected or stored.

Older reports without a saved slot are excluded from schedule-backed invoices. Previously generated invoices must not be treated as validated payroll records. No timetable images need to be uploaded: tutors enter recurring weekday slots in the portal. The ten timetable examples support this simple weekly-slot model, but do not independently verify each tutor's entries.

## Correction audit trail

The optional `supabase_corrections_migration.sql` creates a record of who changed a report, why, and the before/after values. It is an audit history for resolving mistakes or disputes, not a tutor correction-request inbox. Its tutor self-edit function is not currently connected to a form; keep it unapplied unless that editing behavior is wanted.
