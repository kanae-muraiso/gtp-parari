import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin as db } from "@/lib/billing/supabaseAdmin";
import { canManageClassStudio, classBusinessId } from "@/lib/classBusinessScope";
import { classParticipantMembers } from "@/lib/classCalendarAccess";
import { classIdPattern } from "@/lib/classes";
import { classNotice } from "@/lib/classAdmissionMail";

export const runtime = "nodejs";
const headers = { "Cache-Control": "private, no-store", Vary: "Authorization" };
const reply = (body: object, status = 200) => NextResponse.json(body, { status, headers });
const fail = (message: string, status = 400) => reply({ ok: false, message }, status);
const todayJst = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Tokyo" }).format(new Date());

async function actor(request: NextRequest) {
  const token = request.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) return null;
  const { data, error } = await db.auth.getUser(token);
  return error || !data.user ? null : data.user;
}

export async function GET(request: NextRequest) {
  try {
    const user = await actor(request);
    if (!user) return fail("ログインが必要です。", 401);
    const business = request.nextUrl.searchParams.get("business");
    if (business) {
      if (!await canManageClassStudio(user.id)) return fail("事業を確認してください。", 404);
      const school = await classBusinessId(user.id, business);
      if (!school) return fail("事業を確認してください。", 404);
      const result = await db.from("school_class_withdrawal_requests")
        .select("id,enrollment_id,requested_at,status,ends_on")
        .eq("school_id", school).in("status", ["pending", "accepted"]).order("requested_at", { ascending: false }).limit(500);
      if (result.error) throw result.error;
      const ids = [...new Set(result.data.map(row => row.enrollment_id))];
      const members = ids.length ? await db.from("school_enrollments").select("id,name,status,ends_on").eq("school_id", school).in("id", ids) : { data: [], error: null };
      if (members.error) throw members.error;
      const names = new Map<string, { name: string; status: string }>((members.data ?? []).map(row => [row.id, { name: row.name, status: row.status }] as const));
      return reply({ ok: true, requests: result.data.map(row => ({ ...row, memberName: names.get(row.enrollment_id)?.name ?? "受講者", memberStatus: names.get(row.enrollment_id)?.status })) });
    }
    const school = request.nextUrl.searchParams.get("school");
    const member = request.nextUrl.searchParams.get("member");
    if (!school || !classIdPattern.test(school) || !member || !classIdPattern.test(member)) return fail("受講者を確認してください。");
    const visible = await classParticipantMembers(user.id, school);
    if (!visible.some(row => row.id === member)) return fail("受講者を確認してください。", 404);
    const [enrollment, latest] = await Promise.all([
      db.from("school_enrollments").select("id,status,ends_on").eq("school_id", school).eq("id", member).maybeSingle(),
      db.from("school_class_withdrawal_requests").select("id,status,requested_at,ends_on").eq("school_id", school).eq("enrollment_id", member).order("requested_at", { ascending: false }).limit(1).maybeSingle(),
    ]);
    if (enrollment.error || latest.error) throw enrollment.error ?? latest.error;
    if (!enrollment.data) return fail("受講者を確認してください。", 404);
    return reply({ ok: true, enrollment: enrollment.data, request: latest.data });
  } catch (error) {
    console.error("[class withdrawals] read failed", error instanceof Error ? error.name : "database error");
    return fail("退会情報を取得できませんでした。", 500);
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await actor(request);
    if (!user) return fail("ログインが必要です。", 401);
    const input = await request.json().catch(() => null);
    if (input?.action === "decide") {
      const business = request.nextUrl.searchParams.get("business");
      if (!business || !await canManageClassStudio(user.id)) return fail("事業を確認してください。", 404);
      const school = await classBusinessId(user.id, business);
      if (!school || typeof input.id !== "string" || !classIdPattern.test(input.id) || typeof input.accept !== "boolean") return fail("退会申請を確認してください。");
      const result = await db.rpc("staff_class_withdrawal_decision", {
        p_owner: user.id, p_school: school, p_request: input.id, p_accept: input.accept,
        p_decided_on: input.accept ? todayJst() : null,
      });
      if (result.error?.code === "P0002") return fail("退会申請が見つからないか、すでに処理されています。", 409);
      if (result.error) throw result.error;
      const decision = result.data as { status?: string; endsOn?: string; waivedDues?: number };
      let notification: "sent" | "failed" | "no-recipient" = "failed";
      try {
        const requestRow = await db.from("school_class_withdrawal_requests").select("enrollment_id").eq("id", input.id).eq("school_id", school).maybeSingle();
        if (requestRow.error) throw requestRow.error;
        const member = requestRow.data ? await db.from("school_enrollments").select("id,name,user_id").eq("school_id", school).eq("id", requestRow.data.enrollment_id).maybeSingle() : null;
        if (member?.error) throw member.error;
        const [schoolRow, admission] = await Promise.all([
          db.from("class_schools").select("name").eq("id", school).maybeSingle(),
          requestRow.data ? db.from("school_admission_cases").select("applicant_email,learner_email").eq("school_id", school).eq("enrollment_id", requestRow.data.enrollment_id).order("created_at", { ascending: false }).limit(1) : Promise.resolve(null),
        ]);
        if (schoolRow.error || admission?.error) throw schoolRow.error ?? admission?.error;
        const emails = (admission?.data ?? []).flatMap(row => [row.applicant_email, row.learner_email]);
        if (member?.data?.user_id) {
          const account = await db.auth.admin.getUserById(member.data.user_id);
          if (!account.error && account.data.user?.email) emails.push(account.data.user.email);
        }
        if (!emails.length) notification = "no-recipient";
        else {
          const subject = `${schoolRow.data?.name ?? "クラス"} 退会申請の結果`;
          const text = decision.status === "accepted"
            ? `${member?.data?.name ?? "受講者"} 様\n\n退会申請が承認されました。受講・利用の最終日は ${decision.endsOn ?? "未確定"} です。\n終了月までの月謝やお支払いについてご不明な点があれば、運営者へご確認ください。`
            : `${member?.data?.name ?? "受講者"} 様\n\n退会申請は今回は承認されませんでした。詳しくは運営者へご確認ください。`;
          notification = await classNotice(emails, subject, text, `class-withdrawal-${input.id}-${decision.status}`) ? "sent" : "failed";
        }
      } catch (error) {
        console.error("[class withdrawals] decision notice failed", error instanceof Error ? error.name : "mail lookup error");
      }
      return reply({ ok: true, ...decision, notification });
    }
    const school = input?.schoolId, member = input?.memberId;
    if (typeof school !== "string" || !classIdPattern.test(school) || typeof member !== "string" || !classIdPattern.test(member)) return fail("受講者を確認してください。");
    const visible = await classParticipantMembers(user.id, school);
    if (!visible.some(row => row.id === member)) return fail("受講者を確認してください。", 404);
    const enrollment = await db.from("school_enrollments").select("id,status,ends_on").eq("school_id", school).eq("id", member).maybeSingle();
    if (enrollment.error) throw enrollment.error;
    if (!enrollment.data || enrollment.data.status !== "active" || enrollment.data.ends_on && enrollment.data.ends_on < todayJst()) return fail("在籍中の受講者のみ退会申請できます。", 409);
    if (input.action === "request") {
      if (enrollment.data.ends_on) return fail("退会日はすでに確定しています。", 409);
      const inserted = await db.from("school_class_withdrawal_requests").insert({ school_id: school, enrollment_id: member, requested_by: user.id }).select("id,status,requested_at").single();
      if (inserted.error?.code === "23505") return fail("退会申請はすでに受け付けています。", 409);
      if (inserted.error) throw inserted.error;
      return reply({ ok: true, request: inserted.data });
    }
    if (input.action === "cancel" && typeof input.id === "string" && classIdPattern.test(input.id)) {
      const updated = await db.from("school_class_withdrawal_requests")
        .update({ status: "canceled", decided_by: user.id, decided_at: new Date().toISOString() })
        .eq("id", input.id).eq("school_id", school).eq("enrollment_id", member).eq("requested_by", user.id).eq("status", "pending")
        .select("id,status").maybeSingle();
      if (updated.error) throw updated.error;
      if (!updated.data) return fail("取り消せる退会申請がありません。", 409);
      return reply({ ok: true, request: updated.data });
    }
    return fail("退会操作を確認してください。");
  } catch (error) {
    console.error("[class withdrawals] update failed", error instanceof Error ? error.name : "database error");
    return fail("退会手続きを保存できませんでした。", 500);
  }
}
