import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/billing/supabaseAdmin";
import { subscriptionReaderDecision } from "@/lib/parari/workSubscriptions/accessServer";
import { compileAuthorizedWork } from "@/lib/parari/reader/compileAuthorizedWork";
import { buildSavedPageTranslationManifest } from "@/lib/parari/i18n/buildSavedPageTranslationManifest";
import { resolvePageTranslationSource } from "@/lib/parari/i18n/pageTranslationSource";
import { currentPageEdition, readPageTranslationFooter } from "@/lib/parari/i18n/pageTranslationSsot";
import { selectPageContentLocale, PAGE_TRANSLATION_GRAMMAR, isPageLocalizationEligible } from "@/lib/parari/i18n/pageContentLocale";
import { applyPageTranslation } from "@/lib/parari/i18n/pageTranslationFields";
import { UI_LOCALES, isUiLocale, normalizeUiLocale } from "@/lib/parari/i18n/locale";
import { resolveOpeningLanguage } from "@/lib/parari/i18n/pageViewerLanguage";
import type { PageTranslationEdition } from "@/lib/parari/i18n/pageContentLocale";

import { hasPanelAudience, type PanelAudience } from "@/lib/parari/ssot-v2/panelAudience";
import { createHash } from "node:crypto";
import { parseBlocks } from "@/lib/parari/ssot-v2/parseBlocks";
import { getMetaValue, parseMetaFields } from "@/components/parari/panels/shared/metaFields";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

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
    .select("id,title,content,owner,is_public,visibility,slug,stable_slug,custom_slug,render_mode,physical_pagination,entry_mode,updated_at,is_deleted,expires_at,created_at,revision,application_enabled");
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
  let subscriptionDecision: Awaited<ReturnType<typeof subscriptionReaderDecision>>;
  try { subscriptionDecision=await subscriptionReaderDecision(work,userId); }
  catch { return NextResponse.json({ok:false},{status:503,headers}); }
  if(subscriptionDecision==="denied"||subscriptionDecision==="locked") {
    return NextResponse.json({ok:false,...(subscriptionDecision==="locked"?{subscriptionRequired:true,workId:work.id}:{})},
      {status:subscriptionDecision==="locked"?403:404,headers});
  }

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
  // Test grants are revision-bound and only unlock the existing private PAGE reader.
  const newsletterTest = Boolean(userId && work.visibility === "private" && !activeSale && /^authoringSet:[ \t]*newsletter[ \t]*$/im.test(work.content??"") && (!isOwner || request.nextUrl.searchParams.get("newsletterTest")==="1") &&
    await (await import("@/lib/parari/newsletter/issueOperationsServer")).hasNewsletterTestGrant(work,userId));
  let authorized = ((publicWork || unlistedWithBearer) && !activeSale) || isOwner || newsletterTest || subscriptionDecision==="subscriber";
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
  const requestedAudience=request.nextUrl.searchParams.get("audiencePreview");
  const audiencePreview:PanelAudience|undefined=isOwner && (requestedAudience==="public"||requestedAudience==="subscriber"||requestedAudience==="paid")?requestedAudience:undefined;
  const compiled = await compileAuthorizedWork(work, userId, { includePersonalLecture: isOwner && !audiencePreview && !newsletterTest, audiencePreview, newsletterTest });
  if (compiled.error) {
    return NextResponse.json({ ok: false }, { status: 503, headers });
  }
  if (!compiled.reader) {
    return NextResponse.json({ ok: false, message: "この作品の表示形式を準備できませんでした。" }, { status: 422, headers });
  }
  // This runs only after all existing work access and purchase checks.
  // Never expose the SSOT envelope, draft translations, or a second public route.
  let reader=compiled.reader;
  let localization:null|{availableLocales:string[];displayedLocale:string|null;sourceLocale:string|null;mode:string}=null;
  if(reader.document.format==="page" && !hasPanelAudience(work.content??"")) {
    try {
      const footer=readPageTranslationFooter(work.content??"");
      if(footer){
        const index=footer.index;
        if(!footer.invalid&&index&&isPageLocalizationEligible(work.created_at)){
          const source=footer.source;
          const sha=(s:string)=>createHash("sha256").update(s,"utf8").digest("hex");
          if(index.sourceDigest===sha(source)){
            const blocks=parseBlocks(source);
            const first=blocks.find(b=>b.raw.trim());
            if(first?.kind==="panel"&&["PAGE","PAGEINFO"].includes(first.tag)&&
              blocks.filter(b=>b.kind==="panel"&&["PAGE","PAGEINFO"].includes(b.tag)).length===1&&
              !blocks.some(b=>b.kind==="panel"&&["BOOK","BOOKINFO","CHAPTER","CHAPTERINFO","WEB","WEBINFO","WEBPAGE","PAGE_REF","VIDEO_MIXER","LECTURE"].includes(b.tag))){
              const meta=parseMetaFields(first.raw);
              const sourceLocale=getMetaValue(meta,["sourceLocale"],"");
              if(isUiLocale(sourceLocale)&&getMetaValue(meta,["multilingual"],"")==="true"){
                const sourceRevision=sha(PAGE_TRANSLATION_GRAMMAR+"\0"+(index.sourceVersion===1?"":index.sourceVersion+"\0")+source);
                const candidates=index.editions.map((e,i)=>({e,i})).filter(({e})=>
                  e.status==="published"&&e.locale!==sourceLocale&&e.sourceVersion===index.sourceVersion&&
                  e.sourceRevision===sourceRevision&&e.grammarVersion===PAGE_TRANSLATION_GRAMMAR);
                const requested=resolveOpeningLanguage(sourceLocale,index.openingLanguage,normalizeUiLocale(request.nextUrl.searchParams.get("contentLang")),normalizeUiLocale(request.nextUrl.searchParams.get("visitorLang")));
                let displayed=sourceLocale;
                const selected=candidates.find(({e})=>e.locale===requested);
                let available=UI_LOCALES.map(l=>l.code).filter(l=>l===sourceLocale||candidates.some(({e})=>e.locale===l));
                if(selected){
                  const stored=footer.readEdition(selected.i);
                  const edition=stored?{version:1 as const,pageId:work.id,grammarVersion:PAGE_TRANSLATION_GRAMMAR,sourceRevision,locale:stored.locale,status:stored.status,values:stored.values}:null;
                  const built=buildSavedPageTranslationManifest(work,{resolved:{source,sourceRevision},reader});
                  const translated=edition&&built.ok===true&&!built.deferred.length?applyPageTranslation(reader,built.manifest,edition):null;
                  if(translated){reader=translated;displayed=requested;}
                  else available=available.filter(l=>l!==requested);
                }
                if(available.length>1)localization={availableLocales:available,displayedLocale:displayed,sourceLocale,mode:displayed!==sourceLocale?"translation":requested!==sourceLocale?"fallback":"original"};
              }
            }
          }
        }
      }else{
      const built=buildSavedPageTranslationManifest(work);
      if(built.ok===true&&!built.deferred.length) {
        const {manifest}=built;
        const {state}=resolvePageTranslationSource(work.content??"");
        {
          const valid:PageTranslationEdition[]=[];
          for(const stored of state.editions) {
            const edition=currentPageEdition(state,stored,manifest.pageId,manifest.grammarVersion,manifest.sourceRevision);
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
      }
    }catch{ /* Translation failure must never prevent reading the original. */ }
  }
  if(newsletterTest)reader={...reader,document:{...reader.document,book:{...reader.document.book,storageId:"newsletter-test:"+work.id,restoreLegacyProgress:false}}};
  return NextResponse.json({
    ok: true, reader, localization, newsletterTest, ...(isOwner&&!newsletterTest&&compiled.hasRestrictedPanels?{audiencePreviewAvailable:true}:{}), missingPageIds: compiled.missingPageIds, book: {
      id: work.id, title: work.title, content: null, owner: work.owner,
      is_public: work.is_public, visibility: work.visibility,
      slug: work.slug, stable_slug: work.stable_slug,
      custom_slug: work.custom_slug, render_mode: work.render_mode,
      physical_pagination: work.physical_pagination, entry_mode: work.entry_mode,
      updated_at: work.updated_at, is_deleted: work.is_deleted
    }, hasPurchasedAccess
  }, { headers });
}
