import { hasPanelAudience } from "@/lib/parari/ssot-v2/panelAudience";
import { NextRequest, NextResponse } from "next/server";
import { createHash } from "node:crypto";
import { Resend } from "resend";
import { getEffectivePlan, getPlanEntitlements } from "@/lib/billing/plan";
import { getUserBillingByUserId } from "@/lib/billing/supabaseBilling";
import { supabaseAdmin } from "@/lib/billing/supabaseAdmin";
import { splitPageTranslationSsot } from "@/lib/parari/i18n/pageTranslationSsot";
import { EmailExportError, renderEmailPage } from "@/lib/parari/email/renderEmailPage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const reply = (value: object, status: number) => NextResponse.json(value, { status, headers: {"Cache-Control":"private, no-store"} });
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function POST(request: NextRequest) {
  try {
    const token = request.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
    if (!token) return reply({message:"ログインしてください。"},401);
    const { data: { user }, error: authError } = await supabaseAdmin.auth.getUser(token);
    if (authError || !user) return reply({message:"ログイン情報を確認できませんでした。"},401);
    const body = await request.json().catch(() => null) as { workId?: unknown; action?: unknown; digest?: unknown } | null;
    const id = typeof body?.workId === "string" ? body.workId : "";
    const action = body?.action ?? "preview";
    if (!uuid.test(id) || (action !== "preview" && action !== "test")) return reply({message:"リクエストが正しくありません。"},400);
    const [billing, profile] = await Promise.all([
      getUserBillingByUserId(user.id),
      supabaseAdmin.from("profiles").select("is_monitor").eq("user_id",user.id).maybeSingle(),
    ]);
    if (profile.error) throw profile.error;
    const monitor = profile.data?.is_monitor === true;
    if (!getPlanEntitlements(getEffectivePlan(billing),monitor).canExportEpub) return reply({message:"HTMLメール出力には出版機能の利用権限が必要です。"},403);
    const { data: work, error } = await supabaseAdmin.from("parari_books")
      .select("id,owner,title,content,visibility,is_deleted,expires_at").eq("id",id).eq("owner",user.id).maybeSingle();
    if (error) throw error;
    if (!work || work.is_deleted || !work.content || (work.expires_at && Date.parse(work.expires_at) <= Date.now())) return reply({message:"作品が見つかりませんでした。"},404);
    if (!["public","unlisted"].includes(work.visibility ?? "")) return reply({message:"HTMLメールは公開または限定公開のPAGEで利用できます。非公開設定は変更しません。"},422);
    const {data:sale,error:saleError} = await supabaseAdmin.from("commerce_products").select("id").eq("work_id",id).eq("product_type","work").eq("active",true).limit(1).maybeSingle();
    if (saleError) throw saleError;
    if (sale) return reply({message:"販売中の作品はHTMLメール出力できません。"},403);
    if(hasPanelAudience(work.content))return reply({message:"閲覧範囲を設定した作品は、購読者別HTMLメール出力に対応するまで出力できません。"},422);
    const split = splitPageTranslationSsot(work.content);
    if (split.invalid) return reply({message:"作品の翻訳情報を確認できませんでした。"},422);
    // Never put translation drafts or raw SSOT in the email response.
    const result = renderEmailPage(split.source,work.title ?? "", "https://www.parari.app/p/" + encodeURIComponent(id));
    const digest = createHash("sha256").update(result.html).update("\0").update(result.text).digest("hex");
    const from = process.env.PARARI_NEWSLETTER_FROM?.trim();
    const key = process.env.RESEND_API_KEY?.trim();
    // Trial sending is monitor-only. Export itself uses the existing paid publishing entitlement.
    const testEnabled = Boolean(monitor && user.email && user.email_confirmed_at && from && key);
    if (action === "preview") return reply({...result,digest,testEnabled},200);
    if (!testEnabled || !user.email || !key || !from) return reply({message:"テスト送信は確認済みメールアドレスを持つモニター会員で、専用の送信元が設定済みの場合に利用できます。"},403);
    if (body?.digest !== digest) return reply({message:"作品が変更されました。プレビューを更新してください。"},409);
    const subject = "[PARARI TEST] " + result.title.replace(/[\r\n\u0000-\u001f\u007f]/g," ").slice(0,150);
    // Resend persists this key for 24 hours. Limit retries/concurrent requests to a
    // single provider operation per account per 15-minute window across all works.
    const slot = Math.floor(Date.now() / 900000);
    const idempotencyKey = "parari-email-test/" + user.id + "/" + slot;
    const { data: sent, error: sendError } = await new Resend(key).emails.send(
      {from,to:[user.email],subject,html:result.html,text:result.text},
      {idempotencyKey}
    );
    if (sendError || !sent?.id) return reply({message:"テスト送信を受け付けられませんでした。15分間に1回までです。送信元の設定も確認してください。"},429);
    return reply({ok:true,message:"テストメールを送信サービスが受け付けました。受信箱をご確認ください（同じ時間枠の再試行は重複送信されません）。"},200);
  } catch (error) {
    if (error instanceof EmailExportError) return reply({message:error.message},422);
    console.error("[email/export] failed", error instanceof Error ? error.name : "unknown");
    return reply({message:"HTMLメールを生成できませんでした。"},500);
  }
}
