import "server-only";
import { registrationMailText } from "./classRecruitmentMailContent";
import { supabaseAdmin as db } from "@/lib/billing/supabaseAdmin";
import { classNotice } from "@/lib/classAdmissionMail";

export async function classRegistrationMail(schoolId: string, caseId: string, origin: string, subject: string, body: string, key: string, scheduledAt?: string) {
  const { data: row, error } = await db.from("school_admission_cases")
    .select("applicant_name,applicant_email,learner_email,applicant_audience,registration_token,learner_token")
    .eq("id", caseId).eq("school_id", schoolId).single();
  if (error) throw error;
  const audience = row.applicant_audience === "minor" ? "minor" : "adult";
  const recipients = [classNotice([row.applicant_email], subject,
    registrationMailText(body, origin, audience, row.registration_token, false, row.applicant_name), key, scheduledAt)];
  if (audience === "minor" && row.learner_email && row.learner_email.toLowerCase() !== row.applicant_email?.toLowerCase()) {
    recipients.push(classNotice([row.learner_email], subject,
      registrationMailText(body, origin, audience, row.learner_token, true), key + "-learner", scheduledAt));
  }
  return (await Promise.all(recipients)).every(Boolean);
}
