import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin as db } from "@/lib/billing/supabaseAdmin";
import { classBusinessId, canManageClassStudio } from "@/lib/classBusinessScope";
import { classParticipantMembers } from "@/lib/classCalendarAccess";
import { classIdPattern } from "@/lib/classes";
import { classAdmissionMail } from "@/lib/classAdmissionMail";
import { parseClassCommunicationPanel, stripClassCommunicationAfterContent, type ClassCommunicationData } from "@/components/parari/panels/classcomm/classCommunicationTypes";

export const runtime = "nodejs";
const headers = { "Cache-Control": "private, no-store", Vary: "Authorization" };
const send = (body: object, status = 200) => NextResponse.json(body, { status, headers });
const fail = (message: string, status = 400) => send({ ok: false, message }, status);
const todayJst = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Tokyo" }).format(new Date());

function findPanelDesign(ssot: string, panelId: string): ClassCommunicationData | null {
  const lines = String(ssot ?? "").replace(/\r\n?/g, "\n").split("\n");
  const openPattern = /^\s*\[CLASSCOMM(?:\s+id\s*:\s*([0-9a-f-]{36}))?[^\]]*\]\s*$/i;
  for (let start = 0; start < lines.length; start += 1) {
    const opening = lines[start].match(openPattern);
    if (opening?.[1]?.toLowerCase() !== panelId.toLowerCase()) continue;
    let depth = 0;
    for (let end = start; end < lines.length; end += 1) {
      if (openPattern.test(lines[end])) depth += 1;
      else if (/^\s*\[\/CLASSCOMM\]\s*$/i.test(lines[end])) {
        depth -= 1;
        if (depth === 0) return parseClassCommunicationPanel(lines.slice(start, end + 1).join("\n"));
      }
    }
  }
  return null;
}

async function findPanelForSchool(schoolId: string, panelId: string): Promise<ClassCommunicationData | null> {
  const owner = await db.from("class_schools").select("owner_user_id").eq("id", schoolId).maybeSingle();
  if (owner.error) throw owner.error;
  if (!owner.data) return null;
  const works = await db.from("parari_books").select("content").eq("owner", owner.data.owner_user_id)
    .or("is_deleted.is.null,is_deleted.eq.false").ilike("content", `%CLASSCOMM id: ${panelId}%`).limit(50);
  if (works.error) throw works.error;
  return (works.data ?? []).map(row => findPanelDesign(String(row.content ?? ""), panelId)).find(Boolean) ?? null;
}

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
      const schoolId = await classBusinessId(user.id, business);
      if (!schoolId) return fail("事業を確認してください。", 404);
      const [pendingRequests, completedRequests, enrollments, pending] = await Promise.all([
        db.from("school_class_panel_communications").select("id,enrollment_id,panel_key,request_text,response_text,status,requested_at,decided_at,revision")
          .eq("school_id", schoolId).eq("status", "pending").order("requested_at", { ascending: false }).limit(300),
        db.from("school_class_panel_communications").select("id,enrollment_id,panel_key,request_text,response_text,status,requested_at,decided_at,revision")
          .eq("school_id", schoolId).neq("status", "pending").order("requested_at", { ascending: false }).limit(100),
        db.from("school_enrollments").select("id,name,status").eq("school_id", schoolId),
        db.from("school_class_panel_communications").select("id", { count: "exact", head: true }).eq("school_id", schoolId).eq("status", "pending"),
      ]);
      if (pendingRequests.error || completedRequests.error || enrollments.error || pending.error)
        throw pendingRequests.error ?? completedRequests.error ?? enrollments.error ?? pending.error;
      const names = new Map((enrollments.data ?? []).map(row => [row.id, row.name]));
      const requests = [...(pendingRequests.data ?? []), ...(completedRequests.data ?? [])];
      return send({ ok: true, pendingCount: pending.count ?? 0, requests: requests.map(row => ({ ...row, memberName: names.get(row.enrollment_id) ?? "受講者" })) });
    }

    const school = request.nextUrl.searchParams.get("school");
    const member = request.nextUrl.searchParams.get("member");
    const panel = request.nextUrl.searchParams.get("panel");
    const ownerPreview = request.nextUrl.searchParams.get("preview") === "1";
    if (!school || !classIdPattern.test(school) || (!ownerPreview && (!member || !classIdPattern.test(member))) || !panel || !classIdPattern.test(panel))
      return fail("通信パネルを確認してください。");
    if (ownerPreview) {
      const owner = await db.from("class_schools").select("owner_user_id").eq("id", school).maybeSingle();
      if (owner.error) throw owner.error;
      if (owner.data?.owner_user_id !== user.id) return fail("通信パネルを確認してください。", 404);
      const design = await findPanelForSchool(school, panel);
      if (!design || design.schoolId !== school || design.mode !== "choice") return fail("自動分岐パネルを確認できません。", 404);
      return send({ ok: true, active: true, mode: "choice", ownerPreview: true,
        choices: design.choices.map(({ id, label }) => ({ id, label })), selectedChoiceId: null });
    }
    const participants = await classParticipantMembers(user.id, school);
    if (!participants.some(row => row.id === member)) return fail("受講者を確認してください。", 404);
    const [enrollment, latest] = await Promise.all([
      db.from("school_enrollments").select("id,status,ends_on").eq("school_id", school).eq("id", member).maybeSingle(),
      db.from("school_class_panel_communications").select("id,panel_key,request_text,response_text,status,requested_at,decided_at,revision")
        .eq("school_id", school).eq("enrollment_id", member).eq("panel_key", panel)
        .order("requested_at", { ascending: false }).limit(1).maybeSingle(),
    ]);
    if (enrollment.error || latest.error) throw enrollment.error ?? latest.error;
    if (!enrollment.data) return fail("受講者を確認してください。", 404);
    const active = enrollment.data.status === "active" && (!enrollment.data.ends_on || enrollment.data.ends_on >= todayJst());
    const design = await findPanelForSchool(school, panel);
    if (!design || design.schoolId !== school) return fail("通信パネルを確認できません。", 404);
    if (request.nextUrl.searchParams.get("after") === "1") {
      if (!active) return fail("在籍中の受講者のみ利用できます。", 403);
      if (design.mode === "choice") {
        const selected = await db.from("school_class_panel_choices").select("choice_key")
          .eq("school_id", school).eq("enrollment_id", member).eq("panel_key", panel).maybeSingle();
        if (selected.error) throw selected.error;
        const choice = design.choices.find(item => item.id === selected.data?.choice_key);
        if (!choice) return fail("選択後の内容はまだ表示できません。", 403);
        return send({ ok: true, selectedChoiceId: choice.id, label: choice.label, bodySsot: stripClassCommunicationAfterContent(choice.bodySsot) });
      }
      if (latest.data?.status !== "approved") return fail("許可後の内容はまだ表示できません。", 403);
      return send({ ok: true, afterSsot: stripClassCommunicationAfterContent(design.afterSsot) });
    }
    if (design.mode === "choice") {
      const selected = await db.from("school_class_panel_choices").select("choice_key")
        .eq("school_id", school).eq("enrollment_id", member).eq("panel_key", panel).maybeSingle();
      if (selected.error) throw selected.error;
      const choices = design.choices.map(({ id, label }) => ({ id, label }));
      const selectedChoiceId = choices.some(choice => choice.id === selected.data?.choice_key) ? selected.data?.choice_key : null;
      return send({ ok: true, active, mode: "choice", choices, selectedChoiceId });
    }
    return send({ ok: true, active, mode: "approval", request: latest.data });
  } catch (error) {
    console.error("[class communications] read failed", error instanceof Error ? error.name : "database error");
    return fail("通信内容を取得できませんでした。", 500);
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await actor(request);
    if (!user) return fail("ログインが必要です。", 401);
    const input = await request.json().catch(() => null);

    if (input?.action === "choose" && input.preview === true &&
      typeof input.schoolId === "string" && classIdPattern.test(input.schoolId) &&
      typeof input.panelId === "string" && classIdPattern.test(input.panelId) &&
      typeof input.choiceId === "string" && classIdPattern.test(input.choiceId)) {
      const owner = await db.from("class_schools").select("owner_user_id").eq("id", input.schoolId).maybeSingle();
      if (owner.error) throw owner.error;
      if (owner.data?.owner_user_id !== user.id) return fail("通信パネルを確認してください。", 404);
      const design = await findPanelForSchool(input.schoolId, input.panelId);
      if (!design || design.schoolId !== input.schoolId || design.mode !== "choice") return fail("自動分岐パネルを確認できません。", 404);
      const choice = design.choices.find(item => item.id === input.choiceId);
      if (!choice) return fail("選択肢を確認してください。", 400);
      return send({ ok: true, ownerPreview: true, selectedChoiceId: choice.id, label: choice.label,
        bodySsot: stripClassCommunicationAfterContent(choice.bodySsot) });
    }

    if (input?.action === "choose" && typeof input.schoolId === "string" && classIdPattern.test(input.schoolId) &&
      typeof input.memberId === "string" && classIdPattern.test(input.memberId) &&
      typeof input.panelId === "string" && classIdPattern.test(input.panelId) &&
      typeof input.choiceId === "string" && classIdPattern.test(input.choiceId)) {
      const participants = await classParticipantMembers(user.id, input.schoolId);
      if (!participants.some(row => row.id === input.memberId)) return fail("受講者を確認してください。", 404);
      const enrollment = await db.from("school_enrollments").select("id,status,ends_on")
        .eq("school_id", input.schoolId).eq("id", input.memberId).maybeSingle();
      if (enrollment.error) throw enrollment.error;
      if (!enrollment.data || enrollment.data.status !== "active" || enrollment.data.ends_on && enrollment.data.ends_on < todayJst())
        return fail("在籍中の受講者のみ選択できます。", 409);
      const design = await findPanelForSchool(input.schoolId, input.panelId);
      if (!design || design.schoolId !== input.schoolId || design.mode !== "choice") return fail("自動分岐のパネルを確認できません。", 404);
      const choice = design.choices.find(item => item.id === input.choiceId);
      if (!choice) return fail("選択肢を確認してください。", 400);
      const saved = await db.from("school_class_panel_choices").upsert({
        school_id: input.schoolId, enrollment_id: input.memberId, panel_key: input.panelId,
        choice_key: choice.id, selected_by: user.id, selected_at: new Date().toISOString(),
      }, { onConflict: "school_id,enrollment_id,panel_key" }).select("choice_key,selected_at").single();
      if (saved.error) throw saved.error;
      return send({ ok: true, selectedChoiceId: choice.id, label: choice.label, bodySsot: stripClassCommunicationAfterContent(choice.bodySsot) });
    }

    if (input?.action === "decide") {
      const business = request.nextUrl.searchParams.get("business");
      if (!business || !await canManageClassStudio(user.id)) return fail("事業を確認してください。", 404);
      const schoolId = await classBusinessId(user.id, business);
      if (!schoolId || typeof input.id !== "string" || !classIdPattern.test(input.id) || !["approved", "denied"].includes(input.status))
        return fail("回答内容を確認してください。");
      const responseText = typeof input.responseText === "string" ? input.responseText.trim() : "";
      if (responseText.length > 5000) return fail("回答は5,000文字以内で入力してください。");
      const updated = await db.from("school_class_panel_communications").update({
        status: input.status, response_text: responseText, decided_at: new Date().toISOString(), decided_by: user.id,
      }).eq("id", input.id).eq("school_id", schoolId).eq("status", "pending")
        .select("id,status,response_text,decided_at,revision").maybeSingle();
      if (updated.error) throw updated.error;
      if (!updated.data) return fail("申請が見つからないか、すでに回答されています。再読み込みしてください。", 409);
      return send({ ok: true, request: updated.data });
    }

    if (input?.action !== "request" || typeof input.schoolId !== "string" || !classIdPattern.test(input.schoolId) ||
      typeof input.memberId !== "string" || !classIdPattern.test(input.memberId) ||
      typeof input.panelId !== "string" || !classIdPattern.test(input.panelId)) return fail("申請内容を確認してください。");
    const participants = await classParticipantMembers(user.id, input.schoolId);
    if (!participants.some(row => row.id === input.memberId)) return fail("受講者を確認してください。", 404);
    const enrollment = await db.from("school_enrollments").select("id,name,status,ends_on")
      .eq("school_id", input.schoolId).eq("id", input.memberId).maybeSingle();
    if (enrollment.error) throw enrollment.error;
    if (!enrollment.data || enrollment.data.status !== "active" || enrollment.data.ends_on && enrollment.data.ends_on < todayJst())
      return fail("在籍中の受講者のみ申請できます。", 409);
    const design = await findPanelForSchool(input.schoolId, input.panelId);
    if (!design || design.schoolId !== input.schoolId || design.mode !== "approval") return fail("主催者への申請パネルを確認できません。", 404);
    const created = await db.from("school_class_panel_communications").insert({
      school_id: input.schoolId, enrollment_id: input.memberId, panel_key: input.panelId,
      requested_by: user.id, request_text: design.prompt.slice(0, 5000),
    }).select("id,panel_key,request_text,status,requested_at,revision").single();
    if (created.error?.code === "23505") return fail("この手続きはすでに回答待ちです。", 409);
    if (created.error) throw created.error;
    let notification: "sent" | "preview_suppressed" | "not_sent" = "not_sent";
    if (process.env.VERCEL_ENV === "preview") {
      notification = "preview_suppressed";
    } else {
      try {
        const school = await db.from("class_schools").select("name,owner_user_id").eq("id", input.schoolId).maybeSingle();
        if (school.error) throw school.error;
        if (school.data?.owner_user_id) {
          const account = await db.auth.admin.getUserById(school.data.owner_user_id);
          const email = account.data.user?.email;
          if (!account.error && email) {
            const base = process.env.NEXT_PUBLIC_APP_URL?.trim() || "https://www.parari.app";
            const inbox = new URL("/my/class-onboarding?business=" + encodeURIComponent(input.schoolId) + "&tab=operation&view=communications", base).href;
            const sent = await classAdmissionMail(
              email,
              `【PARARI】${school.data.name}に通信申請が届きました`,
              `${enrollment.data.name}さんから、通信パネルへの回答待ち申請が届きました。\n\n申請の内容：\n${design.prompt.slice(0, 1500)}\n\nPARARIを開いて回答してください：\n${inbox}`,
              `class-panel-request-${created.data.id}`,
            );
            if (sent) notification = "sent";
          }
        }
      } catch (error) {
        console.error("[class communications] owner notification failed", error instanceof Error ? error.name : "notification error");
      }
    }
    return send({ ok: true, request: created.data, notification }, 201);
  } catch (error) {
    console.error("[class communications] update failed", error instanceof Error ? error.name : "database error");
    return fail("申請または回答を保存できませんでした。", 500);
  }
}
