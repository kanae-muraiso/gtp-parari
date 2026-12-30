import {hasNewInvalidSimulators} from "@/lib/parari/simulator/workValidation";
import { isNewsletterBook, isNewsletterDraft, publishedNewsletterBook } from "@/lib/parari/newsletter/issues";
import { parseBookPageRefs, readBookWorkTitle } from "@/lib/parari/book/pageRefs";
import { protectedSaleWorkIds } from "@/lib/parari/sales/server";
import { characterGrowthIssue, workKind, workUsage, pageCount as countPagePanels } from "@/lib/parari/limits/workLimits";
import {exceedsGameQuota,mayAffectGameQuota,GAME_LIMIT_MESSAGE} from "@/lib/parari/limits/gameQuota";
import { loadOwnedWorks } from "@/lib/parari/limits/loadOwnedWorks";
import { reconcilePageTranslationSource } from "@/lib/parari/i18n/pageTranslationSource";
import { splitPageTranslationSsot } from "@/lib/parari/i18n/pageTranslationSsot";
import { parseBlocks } from "@/lib/parari/ssot-v2/parseBlocks";
import { parseVideoMixer } from "@/lib/parari/video-mixer/videoMixerSsot";
// src/app/api/works/update/route.ts
// 2026-07-11 JST
//
// PARARI作品の保存API。
// ページ数と公開作品数をサーバー側で確認し、
// Free / Plusの上限を超える保存を拒否する。

import { NextRequest, NextResponse } from "next/server";
import {
  getEffectivePlan,
  getPlanLimits,
} from "@/lib/billing/plan";
import {isVideoMixerMonitor} from "@/lib/billing/productMonitor";
import {getVideoAccess,canEditVideoWork} from "@/lib/billing/videoAccess";
import { supabaseAdmin } from "@/lib/billing/supabaseAdmin";
import { getUserBillingByUserId } from "@/lib/billing/supabaseBilling";

export const runtime = "nodejs";

type UpdateWorkBody = {
  workId?: unknown;
  title?: unknown;
  content?: unknown;
  stableSlug?: unknown;
  openingLanguage?: unknown;
  publishIssue?: {issueId?:unknown; issueRevision?:unknown};
    expectedRevision?: unknown;
};

type CurrentWorkRow = {
  id: string;
  owner: string;
  title: string | null;
  content: string | null;
  created_at: string | null;
  is_deleted: boolean | null;
  visibility: string | null;
  stable_slug: string | null;
    revision: number;
};

type MonitorProfileRow = {
  is_monitor: boolean | null;
};

async function getIsMonitorUser(userId: string): Promise<boolean> {
  const { data, error } = await supabaseAdmin
    .from("profiles")
    .select("is_monitor")
    .eq("user_id", userId)
    .maybeSingle();

  if (error) {
    console.error(
      "[api/works/update] monitor profile load failed:",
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

function normalizeWorkId(value: unknown): string | null {
  const workId = String(value ?? "").trim();

  if (!workId || workId.length > 200) {
    return null;
  }

  return workId;
}

function normalizeTitle(value: unknown): string {
  const title = String(value ?? "").trim();

  return title ? title.slice(0, 300) : "Untitled";
}

function normalizeContent(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }

  // 異常に大きな更新を防ぐ暫定上限。
  if (value.length > 5_000_000) {
    return null;
  }

  return value;
}

function normalizeExpectedRevision(value: unknown): number | null {
  if (
    typeof value !== "number" ||
    !Number.isInteger(value) ||
    value < 1
  ) {
    return null;
  }

  return value;
}

const SITE_SLUG_RE =
  /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const RESERVED_SITE_SLUGS = new Set([
  "admin",
  "api",
  "auth",
  "editor",
  "editor-v2",
  "login",
  "logout",
  "my",
  "new",
  "p",
  "profile",
  "signup",
  "works",
]);

function normalizeSiteSlug(
  value: unknown,
): string | null {
  const slug = String(value ?? "")
    .trim()
    .toLowerCase();

  if (
    slug.length < 3 ||
    slug.length > 50 ||
    !SITE_SLUG_RE.test(slug) ||
    RESERVED_SITE_SLUGS.has(slug)
  ) {
    return null;
  }

  return slug;
}

function isWebContent(
  content: string | null | undefined,
): boolean {
  return /^\s*\[(WEB|WEBINFO)\b/i.test(
    String(content ?? ""),
  );
}

export async function POST(request: NextRequest) {
  try {
    const token = getBearerToken(request);

    if (!token) {
      return NextResponse.json(
        {
          ok: false,
          message: "作品を保存するにはログインが必要です。",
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
      | UpdateWorkBody
      | null;

      const workId = normalizeWorkId(body?.workId);
      const content = normalizeContent(body?.content);
      const title = normalizeTitle(readBookWorkTitle(content) || body?.title);

      const expectedRevision =
        normalizeExpectedRevision(body?.expectedRevision);

      const requestedStableSlug =
        body?.stableSlug === undefined
          ? undefined
          : normalizeSiteSlug(body.stableSlug);

      if (
        !workId ||
        content === null ||
        expectedRevision === null ||
        (
          body?.stableSlug !== undefined &&
          requestedStableSlug === null
        )
      ) {
      return NextResponse.json(
        {
          ok: false,
          message: "保存データが正しくありません。",
        },
        { status: 400 },
      );
    }

    const { data: currentData, error: currentError } =
      await supabaseAdmin
        .from("parari_books")
      .select(
        "id,owner,title,content,is_deleted,stable_slug,revision,visibility,created_at",
      )
      .eq("id", workId)
        .maybeSingle();

    if (currentError) {
      console.error(
        "[api/works/update] current work load failed:",
        currentError,
      );

      return NextResponse.json(
        {
          ok: false,
          message: "現在の作品情報を確認できませんでした。",
        },
        { status: 500 },
      );
    }

    const currentWork = currentData as CurrentWorkRow | null;
    if(!currentWork||currentWork.is_deleted===true)return NextResponse.json({ok:false,message:"Work not found."},{status:404});
      
      const isOwner = currentWork?.owner === user.id;

      let isEditor = false;

      if (!isOwner) {
        const {
          data: collaborator,
          error: collaboratorError,
        } = await supabaseAdmin
          .from("parari_work_collaborators")
          .select("role")
          .eq("work_id", workId)
          .eq("user_id", user.id)
          .maybeSingle();

        if (collaboratorError) {
          console.error(
            "[api/works/update] collaborator check failed:",
            collaboratorError,
          );

          return NextResponse.json(
            {
              ok: false,
              message: "共同編集権限を確認できませんでした。",
            },
            { status: 500 },
          );
        }

        isEditor = collaborator?.role === "editor";
      }

      if (!isOwner && !isEditor) {
        return NextResponse.json(
          {
            ok: false,
            code: "EDIT_PERMISSION_REQUIRED",
            message: "この作品を編集する権限がありません。",
          },
          { status: 403 },
        );
      }

      if(body?.openingLanguage!==undefined&&!isOwner)return NextResponse.json({ok:false,code:"OWNER_REQUIRED",message:"Only the author can change the opening language."},{status:403});
      const ownerUserId = currentWork.owner;

      if (currentWork.revision !== expectedRevision) {
        return NextResponse.json(
          {
            ok: false,
            code: "REVISION_CONFLICT",
            currentRevision: currentWork.revision,
            message:
              "この作品は別の保存処理で更新されています。最新版を読み込んでから続けてください。",
          },
          { status: 409 },
        );
      }

    // Newsletter publication reuses this save, including the same owner,
    // revision, quotas and single BOOK update. Validate the saved private PAGE
    // and the exact proposed outline/cover, rather than accepting draft metadata
    // or a cover supplied independently by the client.
    if(body?.publishIssue!==undefined) {
      const publication=body.publishIssue;
      const issueId=normalizeWorkId(publication?.issueId);
      const issueRevision=normalizeExpectedRevision(publication?.issueRevision);
      if(!isOwner||!issueId||!issueRevision||!isNewsletterBook(currentWork.content??""))return NextResponse.json({ok:false,message:"発行するNEWSLETTERを確認してください。"},{status:400});
      const {data:issue,error:issueError}=await supabaseAdmin.from("parari_books").select("id,owner,title,content,visibility,is_deleted,expires_at,revision").eq("id",issueId).eq("owner",user.id).maybeSingle();
      if(issueError)throw issueError;
      if(!issue||issue.is_deleted||issue.revision!==issueRevision||(issue.expires_at&&Date.parse(issue.expires_at)<=Date.now())||!isNewsletterDraft(issue,currentWork.id,new Set(parseBookPageRefs(currentWork.content??"").map(ref=>ref.id))))return NextResponse.json({ok:false,message:"下書きが変更されました。再読み込みしてください。"},{status:409});
      if((await protectedSaleWorkIds([issueId])).has(issueId))return NextResponse.json({ok:false,message:"販売対象のPAGEは無料ニュースレターに発行できません。"},{status:403});
      try {
        if(content!==publishedNewsletterBook(currentWork.content??"",issue))return NextResponse.json({ok:false,message:"表紙または発行する号が変更されました。再読み込みしてください。"},{status:409});
      } catch(error) {return NextResponse.json({ok:false,message:error instanceof Error?error.message:"発行できませんでした。"},{status:400});}
    }

    if(hasNewInvalidSimulators(content,currentWork.content??""))return NextResponse.json({ok:false,code:"INVALID_SIMULATOR",message:"SIMULATORの設定と初期計算結果を確認してください。"},{status:400});
    const nextBlocks = parseBlocks(content).filter(block => block.kind !== "text" || block.raw.trim());
    const mixers = nextBlocks.filter(block => block.kind === "panel" && block.tag === "VIDEO_MIXER");
    const alreadyMixer=parseBlocks(currentWork.content??"").some(b=>b.kind==="panel"&&b.tag==="VIDEO_MIXER");
    if(alreadyMixer&&!mixers.length)return NextResponse.json({ok:false,code:"VIDEO_COMPOSITION_TYPE_LOCKED",message:"A VIDEO COMPOSITION must retain its VIDEO MIXER panel. Create a separate PAGE for other work."},{status:403});
    if (mixers.length) {
      // Until public composition support exists, only the private owner workspace
      // can save a standalone PAGE with one mixer. Never infer access from SSOT.
      if (!isOwner || currentWork.visibility !== "private" || nextBlocks.length !== 2 || nextBlocks[0].kind !== "panel" || nextBlocks[0].tag !== "PAGE" || mixers.length !== 1 || nextBlocks[1] !== mixers[0] || !/^visibility:\s*private\s*$/im.test(nextBlocks[0].raw)) {
        return NextResponse.json({ok:false,message:"VIDEO COMPOSITION requires one private PAGE and one VIDEO MIXER."},{status:400});
      }
      try { parseVideoMixer(mixers[0].raw); } catch { return NextResponse.json({ok:false,message:"Invalid VIDEO MIXER settings."},{status:400}); }
    }

    const nextIsWeb = isWebContent(content);

    const nextStableSlug =
      nextIsWeb && requestedStableSlug !== undefined
        ? requestedStableSlug
        : currentWork.stable_slug;

    if (nextIsWeb && !nextStableSlug) {
      return NextResponse.json(
        {
          ok: false,
          code: "WEB_SLUG_REQUIRED",
          message:
            "WEBサイトのslugを入力してください。",
        },
        { status: 400 },
      );
    }

    if (nextIsWeb && nextStableSlug) {
      const {
        data: duplicateWork,
        error: duplicateError,
      } = await supabaseAdmin
        .from("parari_books")
        .select("id")
        .eq("owner", ownerUserId)
        .eq("stable_slug", nextStableSlug)
        .neq("id", workId)
        .or(
          "is_deleted.is.null,is_deleted.eq.false",
        )
        .limit(1)
        .maybeSingle<{ id: string }>();

      if (duplicateError) {
        console.error(
          "[api/works/update] stable slug duplicate check failed:",
          duplicateError,
        );

        return NextResponse.json(
          {
            ok: false,
            message:
              "サイトURLの重複を確認できませんでした。",
          },
          { status: 500 },
        );
      }

      if (duplicateWork) {
        return NextResponse.json(
          {
            ok: false,
            code: "WEB_SLUG_ALREADY_USED",
            message:
              "このサイトURLはすでに使用されています。",
          },
          { status: 409 },
        );
      }
    }

      const isMonitor = await getIsMonitorUser(ownerUserId);
      const billing = await getUserBillingByUserId(ownerUserId);
    const effectivePlan = getEffectivePlan(billing);
    const limits = getPlanLimits(effectivePlan);
    if(effectivePlan==="free"&&!isMonitor&&(mayAffectGameQuota(content)||mayAffectGameQuota(currentWork.content))){
      const owned=await loadOwnedWorks(ownerUserId);
      const row=owned.find(w=>w.id===workId);
      if(!row)return NextResponse.json({ok:false,message:"作品を確認できませんでした。"},{status:409});
      if(exceedsGameQuota(owned,{...row,content}))return NextResponse.json({ok:false,code:"GAME_LIMIT_REACHED",message:GAME_LIMIT_MESSAGE},{status:403});
    }
    if(mixers.length){const access=getVideoAccess(billing,isMonitor,await loadOwnedWorks(ownerUserId),isVideoMixerMonitor(user.app_metadata));const already=parseBlocks(currentWork.content??"").some(b=>b.kind==="panel"&&b.tag==="VIDEO_MIXER");if(!(already?canEditVideoWork(access,workId):access.canCreate))return NextResponse.json({ok:false,code:"VIDEO_LIMIT_REACHED",message:"FREE includes one editable VIDEO MIXER work. Upgrade to PLUS to edit additional works."},{status:403});}
    // 2026-10-31 JST — PART: Preserve existing oversize content; block only growth.
    if (!isMonitor) {
      const issue = characterGrowthIssue(splitPageTranslationSsot(currentWork.content ?? "").source, splitPageTranslationSsot(content).source, limits);
      if (issue) return NextResponse.json({ok:false,code:"PAGE_CHARACTER_LIMIT_REACHED",message:issue + " 原稿は切り詰めていません。分割するか、原稿をダウンロードして保管してください。"},{status:403});
      if (workKind(currentWork.content) !== "book" && workKind(content) === "book") {
        const usage = workUsage(await loadOwnedWorks(ownerUserId));
        if (limits.bookLimit !== null && usage.bookCount >= limits.bookLimit)
          return NextResponse.json({ok:false,code:"BOOK_LIMIT_REACHED",message:`BOOKは${limits.bookLimit}冊までです。元の作品は保持されています。`},{status:403});
      }
    }


    // ----------------------------------------------------
    // WEBサイト数制限
    //
    // 通常作品をWEB形式へ変更する更新でも、新規作成時と同じ上限を守る。
    // すでにWEB形式の作品を編集する場合は、既存超過があっても保存を許可する。
    // ----------------------------------------------------

    const currentIsWeb = isWebContent(currentWork.content);
    const webLimit = isMonitor ? null : limits.webWorkLimit;

    if (
      nextIsWeb &&
      !currentIsWeb &&
      webLimit !== null
    ) {
      const {
        data: activeWorks,
        error: activeWorksError,
      } = await supabaseAdmin
        .from("parari_books")
        .select("id, content")
        .eq("owner", ownerUserId)
        .neq("id", workId)
        .or("is_deleted.is.null,is_deleted.eq.false");

      if (activeWorksError) {
        console.error(
          "[api/works/update] web count failed:",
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
        isWebContent(work.content),
      ).length;

      if (currentWebCount >= webLimit) {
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
                : "現在のプランではWEBサイトを3個まで作成できます。",
          },
          { status: 403 },
        );
      }
    }

    // ----------------------------------------------------
    // ページ数制限
    //
    // 既存作品がすでに上限を超えている場合でも、
    // ページ数を増やさない修正やページ削除は許可する。
    // ----------------------------------------------------

    const currentPageCount = countPagePanels(currentWork.content);
    const nextPageCount = countPagePanels(content);
    const pageLimit = isMonitor ? null : limits.pageLimitPerWork;

    if (
      pageLimit !== null &&
      nextPageCount > pageLimit &&
      nextPageCount > currentPageCount
    ) {
      return NextResponse.json(
        {
          ok: false,
          code: "PAGE_LIMIT_REACHED",
          plan: effectivePlan,
          currentPageCount,
          nextPageCount,
          limit: pageLimit,
          message:
            effectivePlan === "free"
              ? `無料プランでは、1 BOOKにつき${pageLimit} PAGEまでです。元のBOOKと本文は保持されています。`
              : `現在のプランでは、1 BOOKにつき${pageLimit} PAGEまでです。元のBOOKと本文は保持されています。`,
        },
        { status: 403 },
      );
    }

    let canonicalContent:string;
    try { canonicalContent=reconcilePageTranslationSource(currentWork.content??"",content,currentWork.created_at,body?.openingLanguage); }
    catch { return NextResponse.json({ok:false,code:"TRANSLATION_STATE_CONFLICT",message:"多言語データを保護するため保存できませんでした。原稿は変更していません。"},{status:409}); }
    const updatedAt = new Date().toISOString();

      const updatePayload: {
        title: string;
        content: string;
        updated_at: string;
        updated_by: string;
        stable_slug?: string | null;
      } = {
        title,
        content:canonicalContent,
        updated_at: updatedAt,
        updated_by: user.id,
      };

    if (nextIsWeb) {
      updatePayload.stable_slug =
        nextStableSlug;
    }

      const {
        data: updatedWork,
        error: updateError,
      } = await supabaseAdmin
        .from("parari_books")
        .update(updatePayload)
        .eq("id", workId)
        .eq("owner", ownerUserId)
        .eq("revision", expectedRevision)
        .select("revision,updated_at,updated_by")
        .maybeSingle();;

    if (updateError) {
      console.error(
        "[api/works/update] update failed:",
        updateError,
      );

      return NextResponse.json(
        {
          ok: false,
          message: `保存に失敗しました: ${updateError.message}`,
        },
        { status: 500 },
      );
    }

      if (!updatedWork) {
        return NextResponse.json(
          {
            ok: false,
            code: "REVISION_CONFLICT",
            message:
              "この作品は別の保存処理で更新されています。最新版を読み込んでから続けてください。",
          },
          { status: 409 },
        );
      }
      
      return NextResponse.json({
        ok: true,
        id: workId,
        plan: effectivePlan,
        isMonitor,
        
        pageCount: nextPageCount,
        pageLimit,
        
        updatedAt: updatedWork.updated_at ?? updatedAt,
        revision: updatedWork.revision,
        updatedBy: updatedWork.updated_by,
        stableSlug:
          nextIsWeb
            ? nextStableSlug
            : currentWork.stable_slug,
      });
  } catch (error) {
    console.error(
      "[api/works/update] unexpected error:",
      error,
    );

    return NextResponse.json(
      {
        ok: false,
        message: "作品保存処理で予期しないエラーが発生しました。",
      },
      { status: 500 },
    );
  }
}
