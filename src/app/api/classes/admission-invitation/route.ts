import { classApplicationReturn } from "@/lib/classEnrollmentNotice";
import { classRegistrationMail } from "@/lib/classRegistrationMail";
import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin as db } from "@/lib/billing/supabaseAdmin";
import { classNotice } from "@/lib/classAdmissionMail";
import { classMeetingUrl, classIdPattern } from "@/lib/classes";
import { readClassAdmissionPolicy } from "@/lib/classAdmissionPolicy";

import { classInterviewExpired, classToday, parseApplication, parseBriefingDesign, renderBriefingMail, type BriefingFollowup } from "@/lib/classBriefingWorkflow";

const headers = { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" };
const send = (body: object, status = 200) => NextResponse.json(body, { status, headers });

async function handle(request: NextRequest, write: boolean) {
  const missing = () => send({ ok: false, message: "この案内は利用できません。教室にお問い合わせください。" }, 404);
  const token = request.headers.get("x-class-invitation");
  if (!token || !classIdPattern.test(token)) return missing();
  try {
    const candidate = await db.from("school_admission_cases")
      .select("id,school_id,starts_on,deadline,payment,consent_at,agreed_terms,revision,briefing,test,applicant_email,applicant_name,name,learner_email,briefing_followup,applicant_user_id,application_fields,requested_class_id,applicant_audience,recruitment_offer_id")
      .eq("invite_token", token).eq("decision", "approved").is("enrollment_id", null).maybeSingle();
    if (candidate.error) throw candidate.error;
    const row = candidate.data;
    const today = new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10);
    const expiresAt = (row?.briefing_followup as BriefingFollowup | null)?.expiresAt;
    const interview = expiresAt !== undefined;
    if (interview && classInterviewExpired(expiresAt)) return send({ ok: false, message: "入会案内の有効期限が切れました。教室に再発行をご依頼ください。" }, 410);
    if (!row || (!row.starts_on && !row.briefing_followup) || (!interview && (!row.deadline || row.deadline < today)) ||
      !["skip", "done"].includes(row.briefing) || !["skip", "graded"].includes(row.test)) return missing();
    if (!row.applicant_email) {
      const accessToken = request.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
      if (!accessToken) return send({ ok: false, message: "モニター用アカウントでログインしてください。" }, 401);
      const { data: { user }, error } = await db.auth.getUser(accessToken);
      if (error || !user) return missing();
      const viewer = await db.from("profiles").select("is_monitor").eq("user_id", user.id).maybeSingle();
      if (viewer.error) throw viewer.error;
      if (viewer.data?.is_monitor !== true) return missing();
    }
    const [setting, school, recruitment] = await Promise.all([
      db.from("school_admission_settings").select("labels,terms").eq("school_id", row.school_id).maybeSingle(),
      db.from("class_schools").select("name,owner_user_id").eq("id", row.school_id).is("archived_at", null).maybeSingle(),
      db.from("school_recruitment").select("application_text,payment_url,arrival_text,payment_mode").eq("school_id", row.school_id).maybeSingle(),
    ]);
    if (setting.error || school.error || recruitment.error) throw setting.error ?? school.error ?? recruitment.error;
    if (!school.data) return missing();
    const policy = await readClassAdmissionPolicy(row.school_id,row.requested_class_id,{terms:setting.data?.terms??"",payment:row.payment});
    const terms = policy.terms;
    const owner = await db.from("profiles").select("is_monitor").eq("user_id", school.data.owner_user_id).maybeSingle();
    if (owner.error) throw owner.error;
    if (owner.data?.is_monitor !== true) return missing();
    const returnHref = !write ? await classApplicationReturn(row.school_id, row.recruitment_offer_id).catch(() => null) : null;
    if (row.briefing_followup) {
      const flow = row.briefing_followup as BriefingFollowup;
      const design = parseBriefingDesign(flow.design);
      if (!design || !row.applicant_email || !Array.isArray(flow.firstDays)) return missing();
      const accessToken = request.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
      if (!accessToken) return send({ ok: false, loginRequired: true, message: "申込の案内を受け取ったアカウントでログインしてください。" }, 401);
      const { data: { user }, error } = await db.auth.getUser(accessToken);
      if (error || !user || !user.email_confirmed_at ||
        (row.applicant_user_id ? row.applicant_user_id !== user.id : user.email?.toLowerCase() !== row.applicant_email.toLowerCase()))
        return send({ ok: false, loginRequired: true, message: "案内を受け取ったメールアドレスで登録・ログインしてください。" }, 401);
      const classes = db.from("school_classes").select("starts_at,location,starts_on,cadence").eq("school_id", row.school_id);
      const schedule = await (row.requested_class_id ? classes.eq("id", row.requested_class_id) : classes.order("starts_on").order("id"))
        .limit(1).maybeSingle();
      if (schedule.error) throw schedule.error;
      const startTime = schedule.data?.starts_at?.slice(0, 5) ?? "";
      const arrival = design.arrival || schedule.data?.location || "";
      const firstDays = flow.firstDays.filter(day => day >= classToday());
      const agreed = Boolean(row.consent_at && row.agreed_terms === terms && row.application_fields);
      const minor = design.audience === "minor";
      const options = recruitment.data;
      const paymentUrl = interview && !row.requested_class_id && row.payment === "advance" && options?.payment_mode === "advance" ? classMeetingUrl(options.payment_url) : null;
      const arrivalNotice = interview && !row.requested_class_id && row.payment === "onsite" && options?.payment_mode === "onsite" ? options.arrival_text : null;
      const paymentNotice = row.requested_class_id ? policy.paymentMethod === "bank_transfer"
        ? [policy.paymentInstructions, "入金確認後に入会が確定します。"].filter(Boolean).join("\n")
        : policy.paymentMethod === "onsite" ? "現地払いです。教室で受領確認後に入会が確定します。"
        : policy.paymentMethod === "credit_card" ? "カード決済連携は未接続です。支払方法は教室から別途ご案内します。"
        : "支払い不要です。" : null;
      if (!write) return send({ ok: true, returnHref, school: school.data.name, terms, label: setting.data?.labels?.admission ?? "入会",
        startsOn: row.starts_on, deadline: row.deadline, expiresAt, ...(interview ? { paymentNotice } : {}),
        ...(interview && agreed ? { paymentUrl, arrival: arrivalNotice } : {}), revision: row.revision, agreed, applicationText: recruitment.data?.application_text,
        followup: { interview, design: { rules: design.rules, schoolLabel: design.schoolLabel, audience: design.audience, firstDay: design.firstDay },
          firstDays, startTime, arrival, prefill: { ...row.application_fields, name: row.name, ...(minor ? { guardianName: row.applicant_name, guardianEmail: row.applicant_email,
            email: row.learner_email } : { email: row.applicant_email }) } } });
      const input = await request.json().catch(() => null);
      if (agreed && row.applicant_user_id === user.id) return send({ ok: true, startsOn: row.starts_on, ...(interview ? { paymentUrl, arrival: arrivalNotice, paymentNotice } : {}) });
      const fields = input?.fields && parseApplication(design, input.fields, row.applicant_email);
      const firstDay = interview ? null : design.firstDay === "choose" ? input?.firstDay : row.starts_on;
      if (input?.agree !== true || input.terms !== terms || input.revision !== row.revision || !fields || (!interview && !firstDays.includes(firstDay)))
        return send({ ok: false, message: "必須項目、同意、初日をご確認ください。案内が更新された場合は再読み込みしてください。" }, 409);
      if (!interview && design.firstDay === "choose") {
        if (row.requested_class_id) {
          const valid = schedule.data ? await db.rpc("school_class_runs_on", {
            p_class: row.requested_class_id, p_first: schedule.data.starts_on, p_cadence: schedule.data.cadence, p_day: firstDay,
          }) : null;
          if (valid?.error) throw valid.error;
          if (valid?.data !== true) return send({ ok: false, message: "希望クラスの予定が変更されました。教室にご確認ください。" }, 409);
        }
        const occurrence = await db.rpc("class_recurrences", { p_school: row.school_id, p_day: firstDay });
        if (occurrence.error) throw occurrence.error;
        if (!occurrence.data?.length) return send({ ok: false, message: "選んだ初日の予定が変更されました。教室にご確認ください。" }, 409);
      }
      const update = db.from("school_admission_cases").update({
        consent_at: new Date().toISOString(), agreed_terms: terms, application_fields: fields, applicant_user_id: user.id,
        starts_on: firstDay, name: fields.name, applicant_name: minor ? fields.guardianName : fields.name,
        learner_email: minor ? fields.email ?? null : null, revision: row.revision + 1,
      }).eq("id", row.id).eq("invite_token", token).eq("revision", row.revision).eq("decision", "approved")
        .is("enrollment_id", null);
      if (interview) update.gt("briefing_followup->>expiresAt", new Date().toISOString());
      const updated = await update.select("id").maybeSingle();
      if (updated.error) throw updated.error;
      if (!updated.data) return send({ ok: false, message: "案内が更新されました。再読み込みしてください。" }, 409);
      const recipients = [row.applicant_email, minor ? fields.email : null];
      if (interview) {
        const confirmed = await classRegistrationMail(row.school_id, row.id, request.nextUrl.origin, school.data.name + "の入会申込受付",
          ["入会申込を受け付けました。初回日程は教室からの案内をお待ちください。", arrivalNotice, paymentNotice, paymentUrl ? "支払いページ " + paymentUrl : ""].filter(Boolean).join("\n\n"),
          "class-interview-received-" + row.id);
        return send({ ok: true, startsOn: null, confirmation: confirmed, paymentUrl, arrival: arrivalNotice, paymentNotice });
      }
      const when = [firstDay, startTime].filter(Boolean).join(" ");
      const mailValues = { school: school.data.name, when, where: arrival };
      const receipt = renderBriefingMail(design, "received", { subject: school.data.name + "の申込受付",
        body: "お申し込みを受け付けました。" }, mailValues);
      const start = renderBriefingMail(design, "booked", { subject: school.data.name + "の初日のご案内",
        body: "初日のご案内です。" }, mailValues);
      const [confirmed, scheduled] = await Promise.all([
        classNotice(recipients, receipt.subject, receipt.body, `briefing-receipt-${row.id}-${row.revision}`),
        classRegistrationMail(row.school_id, row.id, request.nextUrl.origin, start.subject, start.body + "\n初日 " + when + (arrival ? "\n集合場所 " + arrival : ""),
          `briefing-first-day-${row.id}-${row.revision}`),
      ]);
      return send({ ok: true, startsOn: firstDay, confirmation: confirmed && scheduled });
    }
    let guardianUserId: string | null = null;
    if (row.applicant_audience === "minor" || row.applicant_audience === "adult") {
      const token = request.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
      const account = token ? await db.auth.getUser(token) : null;
      const user = account?.data.user;
      if (account?.error || !user?.email_confirmed_at || !row.applicant_email ||
        (row.applicant_user_id ? row.applicant_user_id !== user.id : user.email?.toLowerCase() !== row.applicant_email.toLowerCase()))
        return send({ ok: false, loginRequired: true, message: (row.applicant_audience === "minor" ? "保護者" : "本人") + "のメールアドレスでPARARIに登録・ログインし、入会手続きをしてください。" }, 401);
      guardianUserId = user.id;
    }
    const options = recruitment.data;
    const paymentUrl = !row.requested_class_id && row.payment === "advance" && options?.payment_mode === "advance" ? classMeetingUrl(options.payment_url) : null;
    const arrival = !row.requested_class_id && row.payment === "onsite" && options?.payment_mode === "onsite" ? options.arrival_text : null;
    const paymentNotice = row.requested_class_id ? policy.paymentMethod === "bank_transfer"
      ? [policy.paymentInstructions, "入金確認後に入会が確定します。"].filter(Boolean).join("\n")
      : policy.paymentMethod === "onsite" ? "現地払いです。教室で受領確認後に入会が確定します。"
      : policy.paymentMethod === "credit_card" ? "カード決済連携は未接続です。支払方法は教室から別途ご案内します。"
      : "支払い不要です。" : null;
    if (!write) return send({ ok: true, returnHref, school: school.data.name, terms, label: setting.data?.labels?.admission ?? "入会",
      startsOn: row.starts_on, deadline: row.deadline, payment: row.payment, revision: row.revision,
      applicationText: options?.application_text, paymentUrl, arrival, paymentNotice, agreed: Boolean(row.consent_at && row.agreed_terms === terms && (!row.applicant_audience || row.applicant_user_id)) });

    const input = await request.json().catch(() => null);
    if (input?.agree !== true || input.terms !== terms || input.revision !== row.revision) {
      return send({ ok: false, message: "案内が更新されました。再読み込みしてください。" }, 409);
    }
    const result = await db.from("school_admission_cases")
      .update({ consent_at: new Date().toISOString(), agreed_terms: terms, revision: row.revision + 1,
        ...(guardianUserId ? { applicant_user_id: guardianUserId } : {}) })
      .eq("id", row.id).eq("invite_token", token).eq("revision", row.revision).is("enrollment_id", null).select("id").maybeSingle();
    if (result.error) throw result.error;
    if (!result.data) return send({ ok: false, message: "案内が更新されました。再読み込みしてください。" }, 409);
    if (row.applicant_email) await classNotice([row.applicant_email, row.learner_email], school.data.name + "の申込確認",
      ["お申し込みを受け付けました。", arrival, paymentNotice, paymentUrl ? "支払いページ " + paymentUrl : null].filter(Boolean).join("\n\n"),
      `class-invite-consent-${row.id}-${row.revision}`);
    return send({ ok: true, paymentUrl, arrival, paymentNotice });
  } catch (error) {
    console.error("[class invitation] failed", error instanceof Error ? error.name : "database error");
    return send({ ok: false, message: "案内を取得できませんでした。" }, 500);
  }
}

export const GET = (request: NextRequest) => handle(request, false);
export const POST = (request: NextRequest) => handle(request, true);
