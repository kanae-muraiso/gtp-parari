import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/billing/supabaseAdmin";
import { compileAuthorizedWork } from "@/lib/parari/reader/compileAuthorizedWork";
import { buildSavedPageTranslationManifest } from "@/lib/parari/i18n/buildSavedPageTranslationManifest";
import { decodePageTranslationRow } from "@/lib/parari/i18n/pageTranslationStorage";
import { selectPageContentLocale } from "@/lib/parari/i18n/pageContentLocale";
import { applyPageTranslation } from "@/lib/parari/i18n/pageTranslationFields";
import { UI_LOCALES } from "@/lib/parari/i18n/locale";
import type { PageTranslationEdition } from "@/lib/parari/i18n/pageContentLocale";

export const runtime = "nodejs";

const headers = { "Cache-Control": "private, no-store" };
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const slugPattern = /^[a-zA-Z0-9_-]{1,128}$/;

export async function GET(request: NextRequest) {
  const identifier = request.nextUrl.searchParams.get("id")?.trim() ?? "";
  if (!identifier || identifier.length > 128) {
    return NextResponse.json({ ok: false }, { status: 400, headers });
  }

  const byId = uuidPattern.test(identifier);
  if (!byId && !slugPattern.test(identifier)) {
    return NextResponse.json({ ok: false }, { status: 404, headers });
  }

  // Use the privileged key ONLY inside this server route. Never return hidden
  // rows or entire result sets to a browser.
  let query = supabaseAdmin.from("parari_books")
    .select("id,title,content,owner,is_public,visibility,slug,stable_slug,custom_slug,render_mode,physical_pagination,entry_mode,updated_at,is_deleted,expires_at,created_at");
  query = byId
    ? query.eq("id", identifier)
    : query.or(["slug", "stable_slug", "custom_slug"]
        .map(field => `${field}.eq.${identifier}`).join(","));
  const { data, error } = await query.limit(2);
  if (error || data?.length !== 1 || data[0].is_deleted ||
      (data[0].expires_at && Date.parse(data[0].expires_at) <= Date.now())) {
    return NextResponse.json({ ok: false }, { status: 404, headers });
  }

  const work = data[0];
  const token = request.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
  const { data: auth } = token
    ? await supabaseAdmin.auth.getUser(token)
    : { data: { user: null } };
  const userId = auth.user?.id ?? null;
  const isOwner = Boolean(userId && userId === work.owner);

  const publicWork = work.visibility === "public";
  // Legacy share links may use a short stable_slug or custom_slug. Keep
  // exact-link compatibility during migration. This prevents enumeration but
  // does NOT make a guessable short URL into a cryptographic secret.
  const unlistedWithBearer = work.visibility === "unlisted" &&
    (byId ? identifier.toLowerCase() === work.id.toLowerCase()
      : [work.slug, work.stable_slug, work.custom_slug].includes(identifier));
  // An active sale must never become readable merely because its listing is public.
  const { data: activeSale, error: saleError } = await supabaseAdmin
    .from("commerce_products").select("id")
    .eq("work_id", work.id).eq("product_type", "work")
    .eq("active", true).limit(1).maybeSingle();
  // A failed sale lookup must never be treated as "not for sale".
  if (saleError) {
    return NextResponse.json({ ok: false }, { status: 503, headers });
  }
  let authorized = ((publicWork || unlistedWithBearer) && !activeSale) || isOwner;
  let hasPurchasedAccess = false;

  if (!authorized && userId) {
    const { data: collaborator } = await supabaseAdmin
      .from("parari_work_collaborators").select("role")
      .eq("work_id", work.id).eq("user_id", userId).maybeSingle();
    authorized = collaborator?.role === "editor";
  }
  if (!authorized && userId) {
    const now = new Date().toISOString();
    const { data: entitlement } = await supabaseAdmin
      .from("commerce_entitlements").select("id")
      .eq("user_id", userId).eq("work_id", work.id)
      .eq("status", "active").lte("starts_at", now)
      .or(`expires_at.is.null,expires_at.gt.${now}`)
      .or("remaining_uses.is.null,remaining_uses.gt.0")
      .limit(1).maybeSingle();
    authorized = Boolean(entitlement);
    hasPurchasedAccess = authorized;
  }
  if (!authorized) {
    return NextResponse.json({ ok: false }, { status: 404, headers });
  }
  // The server may resolve referenced PAGEs, but only after it verifies
  // the parent work and each separately sold PAGE. Never return source SSOT.
  const compiled = await compileAuthorizedWork(work, userId, { includePersonalLecture: isOwner });
  if (compiled.error) {
    return NextResponse.json({ ok: false }, { status: 503, headers });
  }
  if (!compiled.reader) {
    return NextResponse.json({ ok: false, message: "この作品の表示形式を準備できませんでした。" }, { status: 422, headers });
  }
  // This runs only after all existing work access and purchase checks.
  // Never expose draft rows, translation payloads, or a second public route.
  let reader=compiled.reader;
  let localization:null|{availableLocales:string[];displayedLocale:string|null;sourceLocale:string|null;mode:string}=null;
  if(reader.document.format==="page") {
    try {
      const built=buildSavedPageTranslationManifest(work);
      if(built.ok===true&&!built.deferred.length) {
        const {manifest}=built;
        const result=await supabaseAdmin.from("parari_page_translations")
          .select("page_id,locale,source_locale,grammar_version,source_revision,status,translated_values")
          .eq("page_id",work.id).eq("status","published");
        if(!result.error) {
          const valid:PageTranslationEdition[]=[];
          for(const row of result.data??[]) {
            const edition=decodePageTranslationRow(manifest,row);
            if(edition&&edition.status==="published"&&applyPageTranslation(reader,manifest,edition))valid.push(edition);
          }
          const requested=request.nextUrl.searchParams.get("contentLang")??manifest.sourceLocale;
          const selection=selectPageContentLocale(manifest,valid,requested);
          if(selection.edition)reader=applyPageTranslation(reader,manifest,selection.edition)??reader;
          if(selection.availableLocales.length>1)localization={
            availableLocales:UI_LOCALES.map(l=>l.code).filter(code=>selection.availableLocales.includes(code)),
            displayedLocale:selection.displayedLocale,sourceLocale:manifest.sourceLocale,mode:selection.mode,
          };
        }
      }
    }catch{ /* Translation failure must never prevent reading the original. */ }
  }
  return NextResponse.json({
    ok: true, reader, localization, missingPageIds: compiled.missingPageIds, book: {
      id: work.id, title: work.title, content: null, owner: work.owner,
      is_public: work.is_public, visibility: work.visibility,
      slug: work.slug, stable_slug: work.stable_slug,
      custom_slug: work.custom_slug, render_mode: work.render_mode,
      physical_pagination: work.physical_pagination, entry_mode: work.entry_mode,
      updated_at: work.updated_at, is_deleted: work.is_deleted
    }, hasPurchasedAccess
  }, { headers });
}
