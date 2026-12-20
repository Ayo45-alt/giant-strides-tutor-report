# Tutor invoices and parent reports

All implementation changes are local until you deploy them. The SQL migration is a file only; it is not run by the app.

## Supabase setup

1. Back up the current Supabase project.
2. Run `supabase_features_migration.sql` in the Supabase SQL Editor.
3. Grant the existing admin account access by running the commented `INSERT INTO public.admin_users` statement at the end of the migration, replacing `ADMIN_EMAIL_HERE` with the admin's Supabase Auth email.
4. In Supabase Auth URL Configuration, allow the local preview URL and the live Cloudflare site URL for email-link redirects.
5. Ensure each tutor has a unique, current email in the admin tutor directory. Tutors use that address for their remembered sign-in.
6. Add active students and one guardian email per student in **Admin Portal → Students & Parents**. Guardian emails are stored separately and are not readable by tutor accounts.

## Parent report email function

The function calls the existing Google Apps Script mail endpoint from Supabase, so its URL is not placed in the public site configuration.

1. Deploy `supabase/functions/send-parent-report/index.ts` as the `send-parent-report` Supabase Edge Function.
2. Configure the Edge Function secret `MAILER_WEBHOOK_URL` with the existing Google Apps Script mail endpoint.
3. Confirm the Apps Script endpoint accepts JSON containing `to`, `subject`, and `htmlBody`, and sends the email before deploying the updated form.

The report is saved before email delivery is attempted. Failed deliveries are recorded on the report and can be retried from the admin report details after correcting the student contact.

## Cloudflare static files

Upload the contents of `public` to the Cloudflare site's root, including `invoice.html`, `invoice.js`, and `giant-strides-logo.png`. The SQL migration and Edge Function are separate from the static folder and need their own Supabase setup above.

## Invoice rules implemented

- Individual: ₦5,000; GCSE: ₦7,000.
- Group: shown as deferred and excluded until session-level group billing is configured.
- The fifth occurrence of a weekday in the invoice month is listed as extra and unpaid.
- A make-up class is payable when its referenced missed date is not a fifth weekday occurrence; its actual teaching date is used for the invoice month.
- Tutors generate their own monthly invoice. Amounts and line items are calculated and saved by the database function; the tutor account cannot directly write invoice amounts.
- Bank details are not collected or stored.
