import { structuredIssue, readIssue } from "@/lib/parari/newsletter/workDraft";
import { createHash } from "node:crypto";
import { isContributionBook } from "@/lib/parari/book/contributions";
import { readBookPurpose } from "@/lib/parari/book/mode";
import { parseBookPageRefs } from "@/lib/parari/book/pageRefs";
import {
  field,
  split,
  nextDate,
  issueDraft,
} from "@/lib/parari/newsletter/manual";
import {
  compileBlocks,
  type SafeReaderBlock,
} from "@/lib/parari/reader/compileReaderView";
import { NextRequest, NextResponse } from "next/server";
import { getUserPlanAccess } from "@/lib/billing/access";
import { supabaseAdmin } from "@/lib/billing/supabaseAdmin";
import { isContributionUuid as uuid } from "@/lib/parari/book/contributions";
import {
  isStockCover,
  newBook,
  issueData,
  manuscript,
  inviteList,
  projectRead,
  Invalid,
  unpack,
} from "@/lib/parari/newsletter/edition";
export const runtime = "nodejs";
const headers = { "Cache-Control": "private, no-store" };
const json = (data: object, status = 200) =>
  NextResponse.json(data, { status, headers });
const fail = (error: string, status = 400) => json({ error }, status);
// Check only the edition(s) about to be delivered. Saving an existing draft
// after a plan change must not discard its content.
function restrictedPanels(source?: string) {
  const needs = new Set<
    "canManageForms" | "canManageMembership" | "canManageCalendar"
  >();
  function visit(blocks: SafeReaderBlock[] | null) {
    if (!blocks) throw new Invalid();
    for (const block of blocks) {
      if (block.kind === "carousel")
        block.cards.forEach((card) => visit(card.blocks));
      if (block.kind === "unknown" || block.kind === "pageInfo")
        throw new Invalid();
      if (block.kind !== "panel") continue;
      switch (block.tag) {
        case "FORM":
          needs.add("canManageForms");
          break;
        case "MEMBERSHIP":
          needs.add("canManageMembership");
          break;
        case "CALENDAR":
          needs.add("canManageCalendar");
          break;
        case "VIDEO_MIXER":
          throw new Invalid();
      }
    }
  }
  if (source?.includes("\n[PANEL] "))
    for (const p of unpack(source).panels ?? []) {
      if (p.kind === "article")
        for (const child of p.children)
          if (child.kind === "page") visit(compileBlocks(child.ssot));
    }
  return [...needs];
}
export async function GET(req: NextRequest) {
  const book = req.nextUrl.searchParams.get("book"),
    issue = req.nextUrl.searchParams.get("issue");
  if (!uuid(book) || !uuid(issue)) return fail("missing", 404);
  const { data, error } = await supabaseAdmin.rpc("newsletter_action", {
    p_actor: null,
    p_book: book,
    p_issue: issue,
    p_action: "cover",
    p_data: {},
  });
  if (error || !data?.source) return fail("missing", 404);
  const src = unpack(data.source).cover;
  if (isStockCover(src))
    return new Response(null, {
      status: 302,
      headers: { Location: src, ...headers },
    });
  if (!src.startsWith("data:image/jpeg;base64,")) return fail("missing", 404);
  return new Response(
    Uint8Array.from(Buffer.from(src.split(",")[1], "base64")),
    {
      headers: {
        "Content-Type": "image/jpeg",
        "X-Content-Type-Options": "nosniff",
        ...headers,
      },
    },
  );
}
function due(value: unknown) {
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:00\+09:00$/.test(value) ||
    !Number.isFinite(Date.parse(value))
  )
    throw new Invalid();
  return value;
}
export async function POST(req: NextRequest) {
  try {
    if (!req.headers.get("content-type")?.startsWith("application/json"))
      return fail("invalid");
    const input = await req.json().catch(() => null);
    const { action, book = null, issue = null } = input || {};
    if (
      ![
        "manual",
        "studio",
        "test",
        "proof",
        "ackTest",
        "dropTest",
        "schedule",
        "cancel",
        "reschedule",
        "create",
        "pair",
        "invite",
        "revoke",
        "bind",
        "save",
        "publish",
        "report",
        "read",
        "subscribe",
        "unsubscribe",
        "upgrade",
        "cancelUpgrade",
        "upgrades",
        "approveUpgrade",
        "removeUpgrade",
        "open",
        "confirm",
        "shelf",
      ].includes(action)
    )
      return fail("invalid");
    if (!["studio", "create", "shelf"].includes(action) && !uuid(book))
      return fail("invalid");
    if (
      (issue !== null ||
        ["confirm", "open", "proof", "ackTest", "dropTest"].includes(action)) &&
      !uuid(issue)
    )
      return fail("invalid");
    const token = req.headers
      .get("authorization")
      ?.match(/^Bearer (.+)$/i)?.[1];
    const user = token
      ? (await supabaseAdmin.auth.getUser(token)).data.user
      : null;
    if (!user && (action !== "read" || token)) return fail("login", 401);
    if (action === "manual") {
      if (!user || !uuid(input.page) || input.page === book)
        return fail("invalid");
      const { data: rows, error: workError } = await supabaseAdmin
        .from("parari_books")
        .select("id,content,revision,visibility,is_public")
        .eq("owner", user.id)
        .eq("is_deleted", false)
        .in("id", [book, input.page]);
      if (workError) return fail("unavailable", 503);
      const w = rows?.find((r) => r.id === book),
        p = rows?.find((r) => r.id === input.page);
      if (
        !w ||
        !p ||
        !w.content ||
        !p.content ||
        split(w.content).tag !== "BOOK" ||
        isContributionBook(w.content) ||
        !parseBookPageRefs(w.content).some((r) => r.id === input.page)
      )
        return fail("missing", 404);
      const purpose = readBookPurpose(w.content);
      if (purpose.mode !== "newsletter") return fail("missing", 404);
      if (purpose.newsletterMode !== "general")
        return json({
          message:
            purpose.newsletterMode === "customer"
              ? "顧客向け原稿は一般誌に発行できません。顧客誌の発行画面をご利用ください。"
              : "BOOKの設定で発行対象を選んでください。",
        });
      if(field(w.content,"subscription")==="paid")return json({message:"有料購読の設定は下書き専用です。一般誌には発行できません。"})
      if (w.revision !== input.bookRev || p.revision !== input.pageRev)
        return fail("stale", 409);
      const exposed = [w, p].find(
        (r) => r.is_public || r.visibility !== "private",
      );
      if (exposed)
        return json({
          protect: exposed.id === book ? "BOOK" : "PAGE",
          message:
            "購読者以外が原稿のURLから読める状態です。発行前に非公開にしてください。",
        });
      const { data: studio, error } = await supabaseAdmin.rpc(
        "newsletter_action",
        {
          p_actor: user.id,
          p_action: "studio",
          p_book: null,
          p_issue: null,
          p_data: {},
        },
      );
      if (error || !studio) return fail("unavailable", 503);
      const b = studio.book;
      let binding = false;
      if (b) {
        const link = await supabaseAdmin
          .from("newsletter_work_links")
          .select("work_id")
          .eq("book_id", b.id)
          .maybeSingle();
        if (link.error) return fail("unavailable", 503);
        if (link.data && link.data.work_id !== book)
          return json({
            message:
              "一般誌には別のBOOKが紐付いています。発行元のBOOKを開いてください。",
          });
        binding = !link.data;
        if (studio.schedule)
          return json({
            message:
              "予約済みの号があります。予約の確認・取り消しから確認してください。",
          });
      }
      const title = b?.title || field(w.content, "title"),
        publisher =
          b?.publisher ||
          field(w.content, "publisher") ||
          field(w.content, "author");
      if (!title || !publisher || title.length > 100 || publisher.length > 160)
        return json({
          message:
            "BOOKに誌名（100字以内）と発行者名（160字以内）を入力してください。",
        });
      const info = newBook({
        title,
        publisher,
        intro: field(w.content,"subtitle").slice(0,300),
        design: 0,
        open: false,
      });
      let when, release;
      try {
        when = nextDate(w.content, p.content);
        const draft = structuredIssue(p.content)?readIssue(p.content):issueDraft(p.content);
        if (
          !draft.title ||
          draft.title === "新しいPAGE" ||
          draft.title.length > 120
        )
          return json({
            message: "今号のタイトルをPAGEに120字以内で入力してください。",
          });
        release = { ...issueData(draft, b?.revision ?? 0, true), publisher };
        const needs = restrictedPanels(release.source);
        if (needs.length) {
          const { entitlements } = await getUserPlanAccess(user.id);
          if (needs.some((key) => !entitlements[key]))
            return fail("panel_plan", 403);
        }
      } catch (e) {
        if (
          !(e instanceof Invalid) &&
          e instanceof Error &&
          /^(今号|発行方法|BOOKの|通常の|表紙を)/.test(e.message)
        )
          return json({ message: e.message });
        return json({
          message:
            "本文を確認してください。空の原稿、未対応のパネル、本文SSOTが2万字または画像が6枚を超える原稿は発行できません。",
        });
      }
      const preview = {
        title,
        publisher,
        number: (b?.last_number ?? 0) + 1,
        headline: release.title,
        due: when,
        cover: unpack(release.source).cover,
        subscribers: studio.subscribers ?? 0,
        open: !!b?.open_latest,
        binding,
        existing: !!b,
        ack: !!b?.draft_ack,
      };
      const stamp = createHash("sha256")
        .update(
          JSON.stringify([
            preview,
            user.id,
            w.id,
            w.revision,
            p.id,
            p.revision,
            b?.id,
            b?.revision,
            release.source,
          ]),
        )
        .digest("hex");
      if (input.confirm === undefined)
        return json({ preview: { ...preview, stamp } });
      if (stamp !== input.confirm) return fail("stale", 409);
      const posted = await supabaseAdmin.rpc("newsletter_manual", {
        p_actor: user.id,
        p_work: w.id,
        p_page: p.id,
        p_book: b?.id ?? null,
        p_data: {
          workRev: w.revision,
          pageRev: p.revision,
          revision: b?.revision ?? null,
          info,
          release,
          due: when,
        },
      });
      if (posted.error) {
        const reason = posted.error.message;
        if (["past", "reserved", "issue_limit"].includes(reason))
          return fail(reason, 409);
        if (reason === "stale" || posted.error.code === "23505")
          return fail("stale", 409);
        return fail("unavailable", 503);
      }
      return json(posted.data);
    }
    if (action === "subscribe" && input.consent !== true)
      return fail("consent");
    let payload: object = {};
    if (action === "approveUpgrade" || action === "removeUpgrade") {
      if (
        !uuid(input.reader) ||
        typeof input.requested !== "string" ||
        !Number.isFinite(Date.parse(input.requested))
      )
        return fail("invalid");
      payload = { reader: input.reader, requested: input.requested };
    }
    if (action === "upgrade") {
      if (input.consent !== true) return fail("consent");
      const current = await supabaseAdmin.rpc("newsletter_action", {
        p_actor: user.id,
        p_action: "readEdition",
        p_book: book,
        p_issue: issue,
        p_data: {},
      });
      if (
        current.error ||
        !current.data?.member ||
        current.data.upgrade ||
        !projectRead(current.data, compileBlocks).offer
      )
        return fail("missing", 404);
    }
    if (["create", "pair", "bind"].includes(action)) {
      if (input.org != null && !uuid(input.org)) throw new Invalid();
      if (action === "bind") {
        if (!input.org || !Number.isSafeInteger(input.revision))
          throw new Invalid();
        payload = {
          org: input.org,
          publisher: input.publisher,
          revision: input.revision,
        };
      } else {
        const pair = action === "pair";
        if (pair) {
          const access = await getUserPlanAccess(user.id);
          if (!access.isMonitor && access.effectivePlan === "free")
            return fail("plan", 403);
        }
        payload = {
          ...newBook(
            pair ? { ...input, open: false } : input,
            pair ? "customer" : "general",
          ),
          org: input.org,
          revision: input.revision,
          eligible: pair,
        };
      }
    } else if (action === "invite" || action === "revoke") {
      const { emails, invalid } = inviteList(input.emails);
      if (
        invalid.length ||
        !emails.length ||
        emails.length > (action === "invite" ? 100 : 1)
      )
        throw new Invalid();
      payload = action === "invite" ? { emails } : { email: emails[0] };
    } else if (["cancel", "reschedule"].includes(action)) {
      if (!Number.isSafeInteger(input.revision)) throw new Invalid();
      payload = {
        revision: input.revision,
        due: action === "reschedule" ? due(input.due) : undefined,
      };
    } else if (["save", "publish", "test", "schedule"].includes(action)) {
      if (input.partner != null && !uuid(input.partner)) throw new Invalid();
      const compile = (publish: boolean) =>
        manuscript(
          input.draft || {},
          input.revision,
          publish,
          input.destination ?? "general",
          input.partner ?? null,
          input.publisher,
          input.customerPublisher,
        );
      if (action === "test" || action === "schedule") {
        const destination = input.destination ?? "general";
        const { emails, invalid } = inviteList(
          action === "test" ? input.emails : "",
        );
        if (
          invalid.length ||
          emails.length > 10 ||
          (action === "test" && destination === "both")
        )
          throw new Invalid();
        payload = {
          destination,
          emails,
          draft: compile(false),
          release: compile(true),
          due: action === "schedule" ? due(input.due) : undefined,
        };
      } else payload = compile(action === "publish");
      if (action !== "save") {
        const release = ("release" in payload ? payload.release : payload) as {
          source?: string;
          customer?: { source?: string };
        };
        const needs = [
          ...restrictedPanels(release.source),
          ...restrictedPanels(release.customer?.source),
        ];
        if (needs.length) {
          const { entitlements } = await getUserPlanAccess(user.id);
          if (needs.some((key) => !entitlements[key]))
            return fail("panel_plan", 403);
        }
      }
    }
    const { data, error } = await supabaseAdmin.rpc("newsletter_action", {
      p_actor: user?.id ?? null,
      p_action: action === "read" ? "readEdition" : action,
      p_book: book,
      p_issue: issue,
      p_data: payload,
    });
    if (error) {
      if (["past", "reserved", "issue_limit"].includes(error.message))
        return fail(error.message, 409);
      if (error.code === "23505" || error.message === "stale")
        return fail("stale", 409);
      if (error.message === "missing") return fail("missing", 404);
      if (error.message === "invitation") return fail("invitation", 403);
      if (error.message === "full") return fail("full", 409);
      if (error.message === "unopened") return fail("unopened", 409);
      return fail("unavailable", 503);
    }
    if (action === "proof")
      return json({
        ...projectRead(data, compileBlocks, true),
        cover: unpack(data.source).cover,
      });
    if (action === "read") return json(projectRead(data, compileBlocks));
    if (action === "studio") {
      data.owner = user.id;
      data.entitlements = (await getUserPlanAccess(user.id)).entitlements;
    }
    if (action === "studio" && data.book?.draft)
      data.book.draft = unpack(data.book.draft, data.book.draft_ack);
    if (
      action === "studio" &&
      data.book &&
      !data.book.draft &&
      data.book.last_number > 0
    ) {
      // Reuse only published design metadata. Do not copy text or images to the new draft.
      const latest = await supabaseAdmin.rpc("newsletter_action", {
        p_actor: user.id,
        p_action: "cover",
        p_book: data.book.id,
        p_issue: null,
        p_data: {},
      });
      if (latest.data?.source)
        data.previousDesign = unpack(latest.data.source).design;
    }
    return json(data);
  } catch (e) {
    return e instanceof Invalid ? fail("invalid") : fail("unavailable", 503);
  }
}
