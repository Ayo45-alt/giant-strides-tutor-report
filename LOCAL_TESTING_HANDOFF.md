# Giant Strides local testing handoff

This note records the current state and the safe next steps. It deliberately contains no API keys, passwords, sign-in links, or mailer secrets.

## What we are trying to do

Build and test locally, without deploying the new website, so tutors can:

1. Sign in once on a device with a remembered Supabase Auth session.
2. Submit daily reports using an authenticated tutor identity and a student from a school roster.
3. Generate an invoice from saved reports without entering or editing amounts.
4. Send the report immediately to one student's guardian, with an optional tutor copy selected by the tutor.

All work in the repository is local. No code has been pushed or deployed from this work.

## Agreed feature behavior

- Each class is one hour.
- Individual rate: ₦5,000 per class.
- GCSE rate: ₦7,000 per class.
- Group rate: ₦7,500, but group invoice amounts are intentionally deferred/excluded until group sessions can be billed without paying once per student.
- The report's class-type field remains separate from the billing category. The intended class types are Regular and Make-up; Extra/Assessment is not to be added to the form.
- The monthly invoice must be rebuilt around actual scheduled lesson slots. The earlier fifth-weekday-only logic is insufficient for payment and must not be used to pay tutors.
- Tutors generate their own invoices. The database function calculates invoice items and totals; the tutor UI does not accept an amount.
- Each student has one maintained guardian contact. Guardian emails are kept in a separate table and should not be exposed to tutors.
- Tutors should see only students currently assigned to them. Admins can add temporary cover assignments; tutor transfers and pauses must update the current roster without deleting the student or old reports. Preserve assignment history.
- Invoices are intended to be used to pay tutors, so payment must be validated against an admin-maintained schedule for each tutor/student/subject assignment. Do not treat tutor-entered reports on their own as proof of payable work.
- Parent report email should be sent immediately after report submission. Tutors choose whether they also receive a copy.
- The user wants sign-in messages to come from the same sending email identity used for report emails. Supabase Auth still needs compatible SMTP configuration for that identity; the report mail webhook by itself is not Supabase SMTP.
- Bank details are not part of the invoice.
- Additional agreed features for a later implementation step:
  - Bulk student/guardian spreadsheet import with validation, preview, and duplicate checks.
  - A warning when a tutor submits another report for the same student and class date; warn rather than hard-block because more than one lesson may genuinely occur that day.
  - An auditable report-correction history that preserves the original and records who changed what, when, and why. The exact tutor/admin correction workflow is not yet decided.

## Local implementation

The local changes include:

- Tutor sign-in and report form in `public/index.html` / `public/app.js`.
- Monthly invoice UI in `public/invoice.html` / `public/invoice.js`.
- Admin student/guardian roster and parent-email retry UI in `public/admin.html` / `public/admin.js`.
- Local database migration: `supabase_features_migration.sql`.
- Parent-mail Edge Function: `supabase/functions/send-parent-report/index.ts`.
- Setup notes: `FEATURES_SETUP.md`.

The migration file was accidentally empty during setup. It has since been restored locally and is non-empty. Do not paste or run an empty editor buffer.

## Current local preview and explicit boundary

- The local Node preview server was last confirmed listening at `http://localhost:3000/`.
- The user has explicitly asked the assistant not to open, test, or interact with the local browser pages. The user will do the browser testing themselves. Continue to honor that.
- Do not send a sign-in request on the user's behalf. Do not test browser flows.
- `public/config.js` was checked after the user's edit: its URL host was `gylgaqafhtdeblvaygn.supabase.co`, the host shown in the user's Giant Strides Test Data API screenshot. Its key had the `sb_publishable_` format. This only verifies the host and key format, not that the key belongs to that project.
- The local sign-in page displayed **“Failed to fetch”** after the user tried requesting a link. That means the browser could not complete its network request to Supabase Auth; it is not evidence that an email was sent or that the email address was rejected.
- The next troubleshooting action is to have the user privately confirm that both the URL and publishable key in `public/config.js` were copied from the *same* Giant Strides Test project, and that the test project is active and Email sign-in is enabled. Never ask the user to paste a key or magic link into chat. Do not switch to or modify production to troubleshoot.

## Test Supabase project status

From the user's screenshots and statements:

- A separate project named **Giant Strides Test** was created. In screenshots, its branch displayed `main · PRODUCTION`; verify the project name, not just the branch badge, before any manual dashboard changes.
- The Table Editor showed `tutors`, `students`, `student_guardians`, `admin_users`, `tutor_invoices`, and `tutor_invoice_items`, which indicates the base schema and feature migration were applied to this test project.
- The tutor list showed 73 records. The user searched for Mary and found other Mary-named tutors, but no `Mary Jane` test record.
- The user chose to use Mary Jane, was instructed to add a separate `Mary Jane` row with `ayologr8@gmail.com` in the *test* project, and confirmed they had done so. This has not been independently checked.
- The Auth Users screen showed no users before the sign-in request. The intended flow uses the form's magic link to create/use an Auth user; do not use the dashboard's “Add user” button for this flow.
- It is not confirmed whether localhost redirect URLs were saved in the test project's Authentication → URL Configuration.
- The test student roster and guardian contacts are not confirmed populated. A tutor cannot submit a valid test report until at least one active test student is present.
- Current local implementation does not yet enforce tutor-specific assignments: its student policy permits every active student to be read by any linked active tutor. Implement assignment history and update both the roster UI and RLS before relying on tutor-specific visibility.

## Production incident and present state

The user inadvertently applied the feature migration to the existing Supabase project that powers the live website. This was a real cloud change; the live code was not deployed.

Observed and reported:

- The old live form began failing report inserts with an RLS policy error because it submits anonymously while the migration introduced authenticated-only report insertion.
- The user ran the advised SQL to restore the public report-insert policy (and public tutor-list read policy) for the existing live form.
- The report-count query returned **124 December reports**, confirming the records were still present.
- The dashboard issue was addressed by adding the user's admin Auth account to `public.admin_users`; the user said the dashboard was working again.
- The current production database therefore has feature schema/RLS changes plus the manual compatibility/admin-policy corrections. Existing report rows were not deleted by the migration.

Do not rerun the feature migration on production, do not run the base setup script on production, and do not deploy the updated frontend or Edge Function to the live site during local testing. If production behavior breaks again, stop and diagnose before executing any additional SQL.

## Email behavior: two separate mail paths

1. **Magic-link sign-in:** Sent by Supabase Auth. The user wants its sender identity to match report-email sender. Configure compatible SMTP credentials for that sending account in Supabase Auth; a Google Apps Script webhook alone is not SMTP.
2. **Guardian report and optional tutor copy:** The intended design is for `send-parent-report` Edge Function to look up the guardian privately and call the existing mail webhook using `{to, subject, htmlBody}`. The tutor decides whether to receive a copy. The test Edge Function has not been deployed/configured, `MAILER_WEBHOOK_URL` has not been set, and the webhook's request/response contract has not been verified. Therefore report emails are not ready to test.

Do not send real guardian emails during testing. Use test-only addresses and confirm the email integration before enabling sends.

## Safe next steps, in order

1. Keep the local server available for the user; do not open the browser pages.
2. Help the user resolve **Failed to fetch** without exposing keys: have them verify that the exact project URL and publishable key in local `public/config.js` both come from Giant Strides Test; check that project's status and Email Auth provider; verify the localhost redirect allowlist. The expected local redirect addresses are:
   - `http://localhost:3000/`
   - `http://localhost:3000/index.html`
   - `http://localhost:3000/invoice.html`
3. The user requests the magic link from their local page and verifies sign-in themselves. Do not trigger it on their behalf.
4. Add one or more test-only active students and test-only guardian emails in the test project. Ensure a test tutor account is linked. Set up an admin account in the test project only if the user needs to use the roster UI.
5. Test report and invoice behavior only after test data exists. The user owns the browser interactions and report submission decisions.
6. To test parent email, first deploy the Edge Function to the test project, configure its webhook secret, verify the mailer contract using test addresses, and confirm the user explicitly wants a send test.
7. Leave production data, policies, Auth users, and deployment alone unless the user explicitly asks for a production change.

## Items not yet verified

- The test project's Auth redirect allowlist and Email provider settings.
- Whether the publishable key currently in local config belongs to the shown test URL.
- Successful magic-link delivery/sign-in and tutor-account linking.
- Test student/guardian roster contents.
- Invoice SQL/RLS behavior on a fresh isolated project.
- Edge Function deployment and compatibility/delivery through the existing mail webhook.
- End-to-end report email delivery.

## Additional product requirements agreed, not yet implemented

- Bulk import of the maintained student/guardian roster, with preview and validation before saving. Define safe duplicate handling before implementation; do not silently merge similarly named students.
- Duplicate-report warning for the same student and class date. It should permit a confirmed second class/report rather than block it.
- Corrections should be auditable and preserve the original report. Decide whether tutors may directly edit their own recent submissions or instead submit a correction request for an admin to apply.
- Invoice line-by-line detail belongs on the generated invoice page and its printable/downloadable PDF, not in the daily report form. The current invoice page already shows date, student, class type/category, rate, amount, and reasons for extra/unpaid items; assess whether to improve this during user testing.
- Email delivery status should distinguish guardian delivery from the optional tutor copy. Current implementation tracks parent status and provides admin retry for failures; separate tutor-copy delivery status is not persisted.
- Tutor roster visibility is agreed: show students with a current assignment to that tutor, including temporary cover explicitly assigned by an admin. Preserve dated assignment history when a student is paused or moves to another tutor; do not delete the student or their reports.
- Strict payment validation is agreed: an admin-maintained lesson assignment/schedule is authoritative. Each assignment should represent one tutor + student + subject + billing category/rate and include weekly frequency, scheduled weekday(s)/time(s), and effective start/end dates. Separate subjects for one student, and separate weekly lessons of a subject, must be distinguishable.
- The report form should let the tutor choose only an active assigned lesson, then derive student, subject, category, and rate from it. The actual class date must match a scheduled occurrence to be payable. Submission can happen later, but must not let a tutor make an off-schedule entered date payable.
- The invoice must be calculated server-side from scheduled occurrences and associated reports, enforce no more than one payable report per scheduled slot, preserve schedule history, and show unfilled/missed slots and any non-payable exceptions clearly. A duplicate report for the same slot should warn and must not create another payable line.
- Make-ups must link to a specific missed scheduled slot and replace it rather than add payment on top. The exact handling when a make-up crosses invoice months, and when an out-of-schedule lesson is approved, still need policy decisions before implementation.
- Provide the admin a clear schedule-by-tutor/student/subject view. Bulk import/export is preferred to reduce setup effort for the large roster, with preview, validation, and no silent merges.
- Do not use the currently implemented invoice calculation for real tutor payments. It checks calendar weekday occurrences but does not enforce each student's/tutor's scheduled subject-specific lesson slots or the maximum allowed sessions per assignment.

