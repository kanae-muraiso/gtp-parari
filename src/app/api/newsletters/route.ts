import { NextRequest, NextResponse } from "next/server";
import { getUserPlanAccess } from "@/lib/billing/access";
import { supabaseAdmin } from "@/lib/billing/supabaseAdmin";
import { isContributionUuid as uuid } from "@/lib/parari/book/contributions";
import {
  newBook,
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
  if (/^\/newsletter\/lake\/[0-7]\.webp$/.test(src))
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
    if (action === "subscribe" && input.consent !== true)
      return fail("consent");
    let payload: object = {};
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
          ...newBook(pair ? { ...input, open: false } : input),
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
    }
    const { data, error } = await supabaseAdmin.rpc("newsletter_action", {
      p_actor: user?.id ?? null,
      p_action: action,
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
      return json({ ...projectRead(data), cover: unpack(data.source).cover });
    if (action === "read") return json(projectRead(data));
    if (action === "studio") data.owner = user.id;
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
