import {hasNewInvalidSimulators} from "@/lib/parari/simulator/workValidation";
import { readBookWorkTitle } from "@/lib/parari/book/pageRefs";
import { workKind, workUsage, contentIssues } from "@/lib/parari/limits/workLimits";
import {exceedsGameQuota,mayAffectGameQuota,GAME_LIMIT_MESSAGE} from "@/lib/parari/limits/gameQuota";
import { loadOwnedWorks } from "@/lib/parari/limits/loadOwnedWorks";
import { parseBlocks } from "@/lib/parari/ssot-v2/parseBlocks";
import { parseLecture } from "@/lib/parari/lecture/lectureSsot";
import { parseVideoMixer } from "@/lib/parari/video-mixer/videoMixerSsot";
// src/app/api/works/create/route.ts
// 2026-07-11 JST
//
// PARARI作品の新規作成API。
// ユーザーの有効プランと現在作品数をサーバー側で確認し、
// Free / Plusの作品作成上限を超えるinsertを拒否する。

import { NextRequest, NextResponse } from "next/server";
import {
  getEffectivePlan,
  getPlanLimits,
  getPlanEntitlements,
  isAtOrOverLimit,
} from "@/lib/billing/plan";
import {isVideoMixerMonitor} from "@/lib/billing/productMonitor";
import {getVideoAccess,isScopedMonitorComposition} from "@/lib/billing/videoAccess";
import { supabaseAdmin } from "@/lib/billing/supabaseAdmin";
import { getUserBillingByUserId } from "@/lib/billing/supabaseBilling";

export const runtime = "nodejs";

type CreateWorkBody = {
  createRequestId?: unknown;
  parentBookId?: unknown;
  sourcePageId?: unknown;
  stableSlug?: unknown;
  template?: {
    kind?: unknown;
    initialTitle?: unknown;
    ssot?: unknown;
    privateImport?: unknown;
    privateWork?: unknown;
    diaryMode?: unknown;
    collaborationComposition?: unknown;
    videoComposition?: unknown;
    lectureComposition?: unknown;
  };
};

type MonitorProfileRow = {
  is_monitor: boolean | null;
};

type UsernameProfileRow = {
  username: string | null;
};

async function getProfileUsername(
  userId: string,
): Promise<string> {
  const { data, error } = await supabaseAdmin
    .from("profiles")
    .select("username")
    .eq("user_id", userId)
    .maybeSingle();

  if (error) {
    console.error(
      "[api/works/create] username profile load failed:",
      error,
    );
    throw new Error("Failed to load profile username");
  }

  return String(
    (data as UsernameProfileRow | null)?.username ?? "",
  ).trim();
}

async function getIsMonitorUser(userId: string): Promise<boolean> {
  const { data, error } = await supabaseAdmin
    .from("profiles")
    .select("is_monitor")
    .eq("user_id", userId)
    .maybeSingle();

  if (error) {
    console.error(
      "[api/works/create] monitor profile load failed:",
      error,
    );
    throw new Error("Failed to load monitor profile");
  }

  return (data as MonitorProfileRow | null)?.is_monitor === true;
}

function getBearerToken(request: NextRequest): string | null {
  const authorization = request.headers.get("authorization") ?? "";
  const matched = authorization.match(/^Bearer\s+(.+)$/i);

  return matched?.[1] ?? null;
}

function normalizeKind(value: unknown): "page" | "book" | "web" | null {
  if (value === "page" || value === "book" || value === "web") {
    return value;
  }

  return null;
}

function normalizeCreateRequestId(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }

  const normalized = value.trim();

  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      normalized,
    )
  ) {
    return null;
  }

  return normalized;
}

function normalizeStableSlug(value: unknown): string | null {
  const slug = String(value ?? "").trim();

  if (!slug) {
    return null;
  }

  if (slug.length > 160) {
    return null;
  }

  if (!/^[a-zA-Z0-9_-]+$/.test(slug)) {
    return null;
  }

  return slug;
}

const RESERVED_WEB_SLUGS = new Set([
  "admin",
  "api",
  "billing",
  "dev",
  "editor",
  "editor-v2",
  "login",
  "my",
  "new",
  "p",
  "profile",
  "settings",
  "signup",
  "tools",
  "works",
]);

function getWebSlugError(
  value: string,
): string | null {
  if (value.length < 3 || value.length > 50) {
    return "URL名は3〜50文字で入力してください。";
  }

  if (
    !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value)
  ) {
    return "URL名には半角英小文字・数字・ハイフンのみ使用できます。";
  }

  if (RESERVED_WEB_SLUGS.has(value)) {
    return "このURL名は予約されているため使用できません。";
  }

  return null;
}

function normalizeTitle(value: unknown): string {
  const title = String(value ?? "").trim();

  if (!title) {
    return "Untitled";
  }

  return title.slice(0, 300);
}

function isWebWorkContent(
  value: string | null,
): boolean {
  return /^\s*\[(WEB|WEBINFO)\b/i.test(
    String(value ?? ""),
  );
}

function normalizeSsot(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }

  // 異常に大きなリクエストを防ぐため、現段階では5MBを上限にする。
  if (value.length > 5_000_000) {
    return null;
  }

  return value;
}

export async function POST(request: NextRequest) {
  try {
    const token = getBearerToken(request);

    if (!token) {
      return NextResponse.json(
        {
          ok: false,
          message: "作品を作成するにはログインが必要です。",
        },
        { status: 401 },
      );
    }

    const {
      data: { user },
      error: userError,
    } = await supabaseAdmin.auth.getUser(token);

    if (userError || !user) {
      return NextResponse.json(
        {
          ok: false,
          message: "ログイン情報を確認できませんでした。",
        },
        { status: 401 },
      );
    }

    const body = (await request.json().catch(() => null)) as
      | CreateWorkBody
      | null;

    const kind = normalizeKind(body?.template?.kind);
    const stableSlug = normalizeStableSlug(body?.stableSlug);
    const ssot = normalizeSsot(body?.template?.ssot);
    const initialTitle = normalizeTitle(readBookWorkTitle(ssot) || body?.template?.initialTitle);

      const createRequestIdRaw = body?.createRequestId;
      const createRequestId =
        normalizeCreateRequestId(createRequestIdRaw);

      if (
        createRequestIdRaw !== undefined &&
        createRequestId === null
      ) {
        return NextResponse.json(
          {
            ok: false,
            message: "createRequestId が不正です。",
          },
          { status: 400 },
        );
      }
      
    if (!kind || !stableSlug || ssot === null) {
      return NextResponse.json(
        {
          ok: false,
          message: "作品作成データが正しくありません。",
        },
        { status: 400 },
      );
    }

    const [isMonitor, billing] = await Promise.all([
      getIsMonitorUser(user.id),
      getUserBillingByUserId(user.id),
    ]);
    const effectivePlan = getEffectivePlan(billing);
    const limits = getPlanLimits(effectivePlan);
    // Diary format selection is not an authorization grant. Normal work quotas still apply.
    if(body?.template?.diaryMode!==undefined){
      const mode=body.template.diaryMode;
      if(kind!=="book"||(mode!=="personal"&&mode!=="exchange"))return NextResponse.json({ok:false,message:"Invalid diary format."},{status:400});
      if(mode==="exchange"&&!getPlanEntitlements(effectivePlan,isMonitor).canCollaborate)return NextResponse.json({ok:false,code:"COLLABORATION_REQUIRES_PLUS",message:"Exchange diary requires PLUS or higher."},{status:403});
    }
    if(body?.template?.collaborationComposition===true){
      if(kind!=="book")return NextResponse.json({ok:false,message:"Invalid collaboration format."},{status:400});
      if(!getPlanEntitlements(effectivePlan,isMonitor).canCollaborate)return NextResponse.json({ok:false,code:"COLLABORATION_REQUIRES_PLUS",message:"Collaboration requires PLUS or higher."},{status:403});
    }
    // PDF import must be authorized at the server, not only hidden in the UI.
    if (body?.template?.privateImport === true && !getPlanEntitlements(effectivePlan, isMonitor).canExportEpub) {
      return NextResponse.json({
        ok: false, code: "PDF_IMPORT_REQUIRES_PAID",
        message: "PDFインポートは有料会員向け機能です。",
      }, { status: 403 });
    }
    const composition = body?.template?.videoComposition === true;
    const lectureComposition = body?.template?.lectureComposition === true;
    const videoMonitor=isVideoMixerMonitor(user.app_metadata);
    // The first VIDEO COMPOSITION release is owner-private and exactly PAGE + one mixer.
    // Do not expose a public/general-purpose media editor through generic creation.
    if(hasNewInvalidSimulators(ssot))return NextResponse.json({ok:false,code:"INVALID_SIMULATOR",message:"SIMULATORの設定と初期計算結果を確認してください。"},{status:400});
    const blocks = parseBlocks(ssot).filter(block => block.kind !== "text" || block.raw.trim());
    if (lectureComposition) {
      if (composition || kind !== "page" || blocks.length !== 2 || blocks[0].kind !== "panel" || blocks[0].tag !== "PAGE" || blocks[1].kind !== "panel" || blocks[1].tag !== "LECTURE" || !/^visibility:\s*private\s*$/im.test(blocks[0].raw)) return NextResponse.json({ok:false,message:"LECTURE requires one private PAGE and one LECTURE panel."},{status:400});
      try { if(parseLecture(blocks[1].raw).projectId!==null) throw Error("Already bound"); } catch { return NextResponse.json({ok:false,message:"Invalid LECTURE settings."},{status:400}); }
    }
    const mixers = blocks.filter(block => block.kind === "panel" && block.tag === "VIDEO_MIXER");
    if (composition || mixers.length) {
      if (!composition || kind !== "page" || blocks.length !== 2 || blocks[0].kind !== "panel" || blocks[0].tag !== "PAGE" || mixers.length !== 1 || blocks[1] !== mixers[0] || !/^visibility:\s*private\s*$/im.test(blocks[0].raw)) {
        return NextResponse.json({ok:false,message:"VIDEO COMPOSITION requires one private PAGE and one VIDEO MIXER."},{status:400});
      }
      try { parseVideoMixer(mixers[0].raw); } catch { return NextResponse.json({ok:false,message:"Invalid VIDEO MIXER settings."},{status:400}); }

    }
    const workLimit = isMonitor ? null : limits.workLimit;

    if (kind === "web") {
      const username = await getProfileUsername(
        user.id,
      );

      if (!username) {
        return NextResponse.json(
          {
            ok: false,
            code: "USERNAME_REQUIRED_FOR_WEB",
            message:
              "WEBサイトを作成するには、先にユーザー名を設定してください。",
          },
          { status: 403 },
        );
      }

      const webLimit = isMonitor
        ? null
        : limits.webWorkLimit;

      const {
        data: activeWorks,
        error: activeWorksError,
      } = await supabaseAdmin
        .from("parari_books")
        .select("id, content")
        .eq("owner", user.id)
        .or("is_deleted.is.null,is_deleted.eq.false");

      if (activeWorksError) {
        console.error(
          "[api/works/create] web count failed:",
          activeWorksError,
        );

        return NextResponse.json(
          {
            ok: false,
            message:
              "現在のWEBサイト数を確認できませんでした。",
          },
          { status: 500 },
        );
      }

      const currentWebCount = (
        activeWorks ?? []
      ).filter((work) =>
        isWebWorkContent(work.content),
      ).length;

      if (
        webLimit !== null &&
        currentWebCount >= webLimit
      ) {
        return NextResponse.json(
          {
            ok: false,
            code: "WEB_LIMIT_REACHED",
            plan: effectivePlan,
            currentCount: currentWebCount,
            limit: webLimit,
            message:
              effectivePlan === "free"
                ? "FreeプランではWEBサイトを1個まで作成できます。複数のWEBサイトを作成するにはPlusをご利用ください。"
                : "PlusプランではWEBサイトを3個まで作成できます。",
          },
          { status: 403 },
        );
      }

      const webSlugError =
        getWebSlugError(stableSlug);

      if (webSlugError) {
        return NextResponse.json(
          {
            ok: false,
            code: "INVALID_WEB_SLUG",
            message: webSlugError,
          },
          { status: 400 },
        );
      }

      const {
        data: existingSlugRows,
        error: existingSlugError,
      } = await supabaseAdmin
        .from("parari_books")
        .select("id")
        .eq("owner", user.id)
        .or("is_deleted.is.null,is_deleted.eq.false")
        .or(
          [
            `stable_slug.eq.${stableSlug}`,
            `slug.eq.${stableSlug}`,
            `custom_slug.eq.${stableSlug}`,
          ].join(","),
        )
        .limit(1);

      if (existingSlugError) {
        console.error(
          "[api/works/create] web slug check failed:",
          existingSlugError,
        );

        return NextResponse.json(
          {
            ok: false,
            message:
              "URLが利用可能か確認できませんでした。",
          },
          { status: 500 },
        );
      }

      if (
        Array.isArray(existingSlugRows) &&
        existingSlugRows.length > 0
      ) {
        return NextResponse.json(
          {
            ok: false,
            code: "WEB_SLUG_ALREADY_USED",
            message:
              "このURL名はすでに使用されています。別のURL名を入力してください。",
          },
          { status: 409 },
        );
      }
    }

    // 2026-10-31 JST — PART: Books and contained PAGEs have independent quotas.
    const owned = await loadOwnedWorks(user.id);
    const usage = workUsage(owned);
    const currentWorkCount = videoMonitor ? workUsage(owned.filter(w=>!isScopedMonitorComposition(w))).standaloneCount : usage.standaloneCount;
    const actualKind = workKind(ssot);
    if (actualKind !== kind) return NextResponse.json({ok:false,message:"作品形式が本文と一致しません。"},{status:400});
      if (createRequestId) {
        const {
          data: existingWork,
          error: existingWorkError,
        } = await supabaseAdmin
          .from("parari_books")
          .select("id, stable_slug")
          .eq("owner", user.id)
          .eq("create_request_id", createRequestId)
          .maybeSingle();

        if (existingWorkError) {
          console.error(
            "[api/works/create] idempotency lookup failed:",
            existingWorkError,
          );

          return NextResponse.json(
            {
              ok: false,
              message: "作品作成の重複確認に失敗しました。",
            },
            { status: 500 },
          );
        }

        if (existingWork?.id) {
          return NextResponse.json({
            ok: true,
            id: existingWork.id,
            stableSlug: existingWork.stable_slug,
            reused: true,
            plan: effectivePlan,
            isMonitor,
            currentCount: currentWorkCount,
            limit: workLimit,
          });
        }
      }

      if (composition && !getVideoAccess(billing,isMonitor,owned,videoMonitor).canCreate) return NextResponse.json({ok:false,code:"VIDEO_LIMIT_REACHED",message:"FREE includes one VIDEO MIXER work. Edit or delete it, or upgrade to PLUS."},{status:403});
      if (!isMonitor) {
        const issues = contentIssues(ssot, limits);
        if (issues.length) return NextResponse.json({ok:false,code:"CONTENT_LIMIT_REACHED",message:issues.join("\n")},{status:403});
        const parent = typeof body?.parentBookId === "string" ? owned.find(w => w.id === body.parentBookId && workKind(w.content) === "book") : undefined;
        const source = typeof body?.sourcePageId === "string" ? owned.find(w => w.id === body.sourcePageId && workKind(w.content) === "page") : undefined;
        if ((body?.parentBookId && !parent) || (body?.sourcePageId && !source)) return NextResponse.json({ok:false,message:"元の作品を確認できませんでした。"},{status:403});
        const internalPage = kind === "page" && !!(parent || source);
        // Finite account-wide PAGE pool also bounds interrupted/unattached split results.
        const pool = limits.bookLimit === null || limits.pageLimitPerWork === null || workLimit === null ? null : limits.bookLimit * limits.pageLimitPerWork + workLimit;
        if (kind === "book" && isAtOrOverLimit(usage.bookCount, limits.bookLimit))
          return NextResponse.json({ok:false,code:"BOOK_LIMIT_REACHED",message:`BOOKは${limits.bookLimit}冊まで作成できます。既存のBOOKはそのまま保持されます。`},{status:403});
        if (!(composition&&videoMonitor) && kind !== "book" && !internalPage && isAtOrOverLimit(currentWorkCount, workLimit))
          return NextResponse.json({ok:false,code:"WORK_LIMIT_REACHED",message:`独立したPAGE・WEBは合計${workLimit}作品までです。BOOK内のPAGEは含みません。`},{status:403});
        if (kind === "page" && isAtOrOverLimit(usage.pageCount, pool))
          return NextResponse.json({ok:false,code:"PAGE_POOL_LIMIT_REACHED",message:"保存できるPAGEの総数に達しました。不要な独立PAGEを整理してください。"},{status:403});
      }

    const initialVisibility = composition || lectureComposition || body?.template?.privateImport === true || body?.template?.privateWork === true || body?.template?.collaborationComposition === true || body?.template?.diaryMode === "personal" || body?.template?.diaryMode === "exchange" ? "private" : "unlisted";
    if(effectivePlan==="free"&&!isMonitor&&mayAffectGameQuota(ssot)&&exceedsGameQuota(owned,{id:"new-game-quota-check",content:ssot,visibility:initialVisibility,is_public:false}))return NextResponse.json({ok:false,code:"GAME_LIMIT_REACHED",message:GAME_LIMIT_MESSAGE},{status:403});
    const { data, error } = await supabaseAdmin
        .from("parari_books")
        .insert({
          owner: user.id,
          title: initialTitle,
          stable_slug: stableSlug,
          create_request_id: createRequestId,
          content: ssot,
          visibility: initialVisibility,
          is_public: false,
          is_deleted: false,
          render_mode: kind === "book" ? "page" : "scroll",
          physical_pagination: false,
          updated_at: new Date().toISOString(),
        })
        .select("id, stable_slug")
        .single();

      if (error?.code === "23505" && createRequestId) {
        const {
          data: existingWork,
          error: existingWorkError,
        } = await supabaseAdmin
          .from("parari_books")
          .select("id, stable_slug")
          .eq("owner", user.id)
          .eq("create_request_id", createRequestId)
          .maybeSingle();

        if (!existingWorkError && existingWork?.id) {
          return NextResponse.json({
            ok: true,
            id: existingWork.id,
            stableSlug: existingWork.stable_slug,
            reused: true,
            plan: effectivePlan,
            isMonitor,
            currentCount: currentWorkCount + 1,
            limit: workLimit,
          });
        }
      }

      if (error || !data?.id) {
        console.error("[api/works/create] insert failed:", error);

        return NextResponse.json(
          {
            ok: false,
            message: `作品作成に失敗しました: ${
              error?.message ?? "unknown error"
            }`,
          },
          { status: 500 },
        );
      }

      return NextResponse.json({
        ok: true,
        id: data.id,
        stableSlug: data.stable_slug,
        plan: effectivePlan,
        isMonitor,
        currentCount: currentWorkCount + 1,
        limit: workLimit,
      });
  } catch (error) {
    console.error("[api/works/create] unexpected error:", error);

    return NextResponse.json(
      {
        ok: false,
        message: "作品作成処理で予期しないエラーが発生しました。",
      },
      { status: 500 },
    );
  }
}
