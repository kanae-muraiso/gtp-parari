import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/billing/supabaseAdmin";
import { isContributionUuid as uuid } from "@/lib/parari/book/contributions";
import {
  newBook,
  issueData,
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
export async function POST(req: NextRequest) {
  try {
    if (!req.headers.get("content-type")?.startsWith("application/json"))
      return fail("invalid");
    const input = await req.json().catch(() => null);
    const { action, book = null, issue = null } = input || {};
    if (
      ![
        "studio",
        "create",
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
      (issue !== null || ["confirm", "open"].includes(action)) &&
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
    const payload =
      action === "create"
        ? newBook(input)
        : action === "save" || action === "publish"
          ? issueData(input.draft || {}, input.revision, action === "publish")
          : {};
    const { data, error } = await supabaseAdmin.rpc("newsletter_action", {
      p_actor: user?.id ?? null,
      p_action: action,
      p_book: book,
      p_issue: issue,
      p_data: payload,
    });
    if (error) {
      if (error.code === "23505" || error.message === "stale")
        return fail("stale", 409);
      if (error.message === "missing") return fail("missing", 404);
      if (error.message === "full") return fail("full", 409);
      if (error.message === "unopened") return fail("unopened", 409);
      return fail("unavailable", 503);
    }
    if (action === "read") return json(projectRead(data));
    if (action === "studio" && data.book?.draft)
      data.book.draft = unpack(data.book.draft, data.book.draft_ack);
    return json(data);
  } catch (e) {
    return e instanceof Invalid ? fail("invalid") : fail("unavailable", 503);
  }
}
