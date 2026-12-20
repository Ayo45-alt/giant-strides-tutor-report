import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function buildReportHtml(report: Record<string, unknown>, studentName: string): string {
  const rows: Array<[string, unknown]> = [
    ["Tutor", report.tutor_name],
    ["Student", studentName],
    ["Class date", report.class_date],
    ["Class type", report.class_type],
    ["Lesson category", report.lesson_category || "Individual"],
    ["Subject / skill", report.subject],
    ["Topic", report.topic],
    ["Assignment given", report.assignment_given],
    ["Assignment details", report.assignment_details || "None"],
    ["Learner observation", report.learner_observation],
    ["Other feedback", report.other_feedback || "None"],
  ];

  if (report.makeup_date) {
    rows.splice(4, 0, ["Make-up for", report.makeup_date]);
  }

  return `
    <div style="font-family:Arial,sans-serif;color:#2d3748;max-width:680px;margin:0 auto;">
      <h2 style="color:#1B4DF5;">Daily Class Report</h2>
      <table style="width:100%;border-collapse:collapse;">
        ${rows.map(([label, value]) => `
          <tr>
            <th style="text-align:left;vertical-align:top;padding:10px;border-bottom:1px solid #e2e8f0;width:180px;">${escapeHtml(label)}</th>
            <td style="padding:10px;border-bottom:1px solid #e2e8f0;white-space:pre-wrap;">${escapeHtml(value)}</td>
          </tr>
        `).join("")}
      </table>
      <p style="font-size:12px;color:#718096;margin-top:20px;">Giant Strides Online School</p>
    </div>`;
}

async function sendMail(url: string, to: string, subject: string, htmlBody: string): Promise<void> {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ to, subject, htmlBody }),
  });
  const responseText = await response.text();

  if (!response.ok) {
    throw new Error(`Mail service returned HTTP ${response.status}.`);
  }

  try {
    const result = JSON.parse(responseText);
    if (result.success === false || result.error) {
      throw new Error(result.error || "Mail service reported a delivery failure.");
    }
  } catch (error) {
    if (error instanceof SyntaxError) return;
    throw error;
  }
}

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (request.method !== "POST") {
    return Response.json({ error: "Method not allowed." }, { status: 405, headers: corsHeaders });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const mailerUrl = Deno.env.get("MAILER_WEBHOOK_URL");
  const authorization = request.headers.get("Authorization");

  if (!supabaseUrl || !serviceRoleKey || !mailerUrl || !authorization) {
    return Response.json({ error: "Email service is not configured." }, { status: 500, headers: corsHeaders });
  }

  try {
    const token = authorization.replace(/^Bearer\s+/i, "");
    const caller = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: userResult, error: userError } = await caller.auth.getUser(token);
    const user = userResult.user;
    if (userError || !user) {
      return Response.json({ error: "Sign in is required." }, { status: 401, headers: corsHeaders });
    }

    const body = await request.json();
    const reportId = Number(body.report_id);
    if (!Number.isSafeInteger(reportId) || reportId <= 0) {
      return Response.json({ error: "A valid report ID is required." }, { status: 400, headers: corsHeaders });
    }

    const [{ data: adminRecord, error: adminError }, { data: tutor, error: tutorError }] = await Promise.all([
      caller.from("admin_users").select("user_id").eq("user_id", user.id).maybeSingle(),
      caller.from("tutors").select("id, name, email, status").eq("auth_user_id", user.id).maybeSingle(),
    ]);
    if (adminError || tutorError) throw adminError || tutorError;
    if (!adminRecord && (!tutor || tutor.status !== "active")) {
      return Response.json({ error: "This account is not authorized to send report emails." }, { status: 403, headers: corsHeaders });
    }

    const { data: report, error: reportError } = await caller
      .from("reports")
      .select("*")
      .eq("id", reportId)
      .maybeSingle();
    if (reportError) throw reportError;
    if (!report) {
      return Response.json({ error: "Report not found." }, { status: 404, headers: corsHeaders });
    }
    if (!adminRecord && report.tutor_name !== tutor.name) {
      return Response.json({ error: "You can only send a report belonging to your tutor account." }, { status: 403, headers: corsHeaders });
    }
    if (report.parent_email_status === "sent") {
      return Response.json(
        { parent_email_status: "sent", already_sent: true },
        { headers: corsHeaders },
      );
    }
    if (report.parent_email_status === "sending") {
      return Response.json({ error: "This report email is already being sent." }, { status: 409, headers: corsHeaders });
    }
    if (!["pending", "failed"].includes(report.parent_email_status)) {
      return Response.json({ error: "This report email is not in a sendable state." }, { status: 409, headers: corsHeaders });
    }

    let studentQuery = caller.from("students").select("id, name").eq("active", true);
    studentQuery = report.student_id
      ? studentQuery.eq("id", report.student_id)
      : studentQuery.eq("name", report.student_name);
    const { data: student, error: studentError } = await studentQuery.maybeSingle();
    if (studentError) throw studentError;
    if (!student) {
      const { error: statusError } = await caller.from("reports").update({ parent_email_status: "failed" }).eq("id", reportId);
      if (statusError) throw statusError;
      return Response.json({ error: "The student record is missing or inactive. Update the student roster before resending." }, { status: 422, headers: corsHeaders });
    }

    const { data: guardian, error: guardianError } = await caller
      .from("student_guardians")
      .select("guardian_email")
      .eq("student_id", student.id)
      .maybeSingle();
    if (guardianError) throw guardianError;
    if (!guardian?.guardian_email) {
      const { error: statusError } = await caller.from("reports").update({ parent_email_status: "failed" }).eq("id", reportId);
      if (statusError) throw statusError;
      return Response.json({ error: "No guardian email is saved for this student. Update the roster before resending." }, { status: 422, headers: corsHeaders });
    }

    const htmlBody = buildReportHtml(report, student.name);
    const subject = `Class report for ${student.name} - ${report.class_date}`;
    const { data: sendingRecord, error: sendingStatusError } = await caller
      .from("reports")
      .update({ parent_email_status: "sending" })
      .eq("id", reportId)
      .eq("parent_email_status", report.parent_email_status)
      .select("id")
      .maybeSingle();
    if (sendingStatusError) throw sendingStatusError;
    if (!sendingRecord) {
      return Response.json({ error: "This report email is already being sent." }, { status: 409, headers: corsHeaders });
    }

    try {
      await sendMail(mailerUrl, guardian.guardian_email, subject, htmlBody);
    } catch (error) {
      const { error: failedStatusError } = await caller
        .from("reports")
        .update({ parent_email_status: "failed" })
        .eq("id", reportId);
      if (failedStatusError) throw failedStatusError;
      throw error;
    }
    const { error: statusError } = await caller
      .from("reports")
      .update({ parent_email_status: "sent", parent_email_sent_at: new Date().toISOString() })
      .eq("id", reportId);
    if (statusError) throw statusError;

    const tutorCopyRequested = body.tutor_copy === true;
    let tutorCopyStatus = tutorCopyRequested ? "pending" : "not_requested";
    let tutorCopySentAt: string | null = null;
    if (tutorCopyRequested) {
      if (tutor?.email) {
        try {
          await sendMail(mailerUrl, tutor.email, `Tutor copy: ${subject}`, htmlBody);
          tutorCopyStatus = "sent";
          tutorCopySentAt = new Date().toISOString();
        } catch {
          tutorCopyStatus = "failed";
        }
      } else {
        tutorCopyStatus = "failed";
      }
    }

    const { error: copyStatusError } = await caller
      .from("reports")
      .update({
        tutor_copy_requested: tutorCopyRequested,
        tutor_copy_status: tutorCopyStatus,
        tutor_copy_sent_at: tutorCopySentAt,
      })
      .eq("id", reportId);
    if (copyStatusError) {
      console.warn("Unable to persist tutor copy status:", copyStatusError.message);
    }

    return Response.json(
      { parent_email_status: "sent", tutor_copy_status: tutorCopyStatus },
      { headers: corsHeaders },
    );
  } catch (error) {
    console.error("Parent report email failed:", error);
    return Response.json(
      { error: error instanceof Error ? error.message : "Parent report email failed." },
      { status: 500, headers: corsHeaders },
    );
  }
});
