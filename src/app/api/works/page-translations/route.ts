// Owner-only translation management; save the canonical SSOT, never mutate its source.
import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/billing/supabaseAdmin";
import { buildSavedPageTranslationManifest } from "@/lib/parari/i18n/buildSavedPageTranslationManifest";
import { preparePageTranslationDraft, PAGE_TRANSLATION_MAX_BYTES } from "@/lib/parari/i18n/pageTranslationStorage";
import { resolvePageTranslationSource } from "@/lib/parari/i18n/pageTranslationSource";
import { joinPageTranslationSsot,storedPageEdition,currentPageEdition,putPageEdition,type PageTranslationState } from "@/lib/parari/i18n/pageTranslationSsot";
import { isUiLocale } from "@/lib/parari/i18n/locale";
import { compileReaderView } from "@/lib/parari/reader/compileReaderView";
import { isCompletePageEdition } from "@/lib/parari/i18n/pageContentLocale";
import {decodeBatchTranslation,BATCH_TRANSLATION_MAX_BYTES,pendingPagePublicationLocales,prepareBatchPublication} from "@/lib/parari/i18n/batchPageTranslation";
import { applyPageTranslation } from "@/lib/parari/i18n/pageTranslationFields";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = {"Cache-Control":"private, no-store"};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const reply=(body:object,status=200)=>NextResponse.json(body,{status,headers});
const fail=(code:string,status:number)=>reply({ok:false,code},status);

async function ownerPage(request:NextRequest) {
  const pageId=request.nextUrl.searchParams.get("pageId")??"";
  if(!uuid.test(pageId)) return {ok:false,response:fail("invalid_page",400)} as const;
  const token=request.headers.get("authorization")?.match(/^Bearer\s+(\S+)$/i)?.[1];
  if(!token) return {ok:false,response:fail("login_required",401)} as const;
  const {data:auth,error:authError}=await supabaseAdmin.auth.getUser(token);
  if(authError||!auth.user) return {ok:false,response:fail("login_required",401)} as const;
  const userId=auth.user.id;
  const {data:page,error}=await supabaseAdmin.from("parari_books")
    .select("id,owner,content,created_at,is_deleted,revision")
    .eq("id",pageId).eq("owner",userId).maybeSingle();
  if(error) return {ok:false,response:fail("unavailable",503)} as const;
  if(!page||page.is_deleted) return {ok:false,response:fail("not_found",404)} as const;
  const built=buildSavedPageTranslationManifest(page);
  if(built.ok===false) return {ok:false,response:fail(built.code,422)} as const;
  const resolved=resolvePageTranslationSource(page.content);
  return {ok:true,page,built,userId,resolved} as const;
}

// The existing revision guard makes each whole-SSOT write atomic. No second
// translation table is read or written. A concurrent original or translation
// save produces a conflict, never an overwrite.
async function persist(access:Extract<Awaited<ReturnType<typeof ownerPage>>,{ok:true}>,state:PageTranslationState) {
  let content:string;
  try {content=joinPageTranslationSsot(access.resolved.source,state);}
  catch {return {ok:false,response:fail("translation_state_too_large",422)} as const;}
  const result=await supabaseAdmin.from("parari_books")
    .update({content,updated_at:new Date().toISOString(),updated_by:access.userId})
    .eq("id",access.page.id).eq("owner",access.userId).eq("revision",access.page.revision)
    .select("revision").maybeSingle();
  if(result.error)return {ok:false,response:fail("storage_unavailable",503)} as const;
  if(!result.data)return {ok:false,response:fail("source_or_draft_changed",409)} as const;
  return {ok:true,revision:result.data.revision} as const;
}

// Bound the request before parsing; Content-Length alone is not reliable.
async function boundedJson(request:NextRequest):Promise<unknown> {
  if(!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")||!request.body) throw new Error("invalid_body");
  const limit=BATCH_TRANSLATION_MAX_BYTES;
  const reader=request.body.getReader();
  let size=0;
  const chunks:Uint8Array[]=[];
  try {
    while(true) {
      const {done,value}=await reader.read();
      if(done) break;
      size+=value.byteLength;
      if(size>limit) {await reader.cancel(); throw new Error("too_large");}
      chunks.push(value);
    }
  } finally {reader.releaseLock();}
  const bytes=new Uint8Array(size);
  let offset=0;
  for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
  return JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes));
}

export async function GET(request:NextRequest) {
  const access=await ownerPage(request);
  if(access.ok===false) return access.response;
  const {manifest,deferred}=access.built;
  const publishableLocales=deferred.length?[]:pendingPagePublicationLocales(manifest,access.resolved.state);
  const locale=request.nextUrl.searchParams.get("locale");
  if(locale===null) return reply({ok:true,manifest,deferred,sourceVersion:access.resolved.state.sourceVersion,workRevision:access.page.revision,publishableLocales,canSaveDraft:deferred.length===0&&manifest.fields.length>0});
  if(!isUiLocale(locale)||locale===manifest.sourceLocale) return fail("invalid_locale",400);
  const state=access.resolved.state;
  const data=storedPageEdition(state,locale,"draft");
  const draft=currentPageEdition(state,data,manifest.pageId,manifest.grammarVersion,manifest.sourceRevision);
  const storedPublished=storedPageEdition(state,locale,"published");
  const published=currentPageEdition(state,storedPublished,manifest.pageId,manifest.grammarVersion,manifest.sourceRevision);
  const currentPublished=Boolean(published && !deferred.length && isCompletePageEdition(manifest,published));
  const draftMatchesPublished=Boolean(currentPublished && draft && published &&
    isCompletePageEdition(manifest,draft) && manifest.fields.every(f=>draft.values[f.id]===published.values[f.id]));
  // Explicit owner-only preview: return the existing safe reader projection,
  // never raw SSOT. Public reading remains completely unchanged.
  if(request.nextUrl.searchParams.get("preview")==="1") {
    if(!draft || deferred.length) return fail("preview_unavailable",422);
    const reader=compileReaderView(access.page.content??"",access.page.id);
    const translated=reader?applyPageTranslation(reader,manifest,draft):null;
    if(!translated) return fail("preview_unavailable",422);
    return reply({ok:true,reader:translated,locale:draft.locale,sourceRevision:manifest.sourceRevision,rowVersion:data?.rowVersion??null});
  }
  return reply({ok:true,manifest,deferred,canSaveDraft:deferred.length===0&&manifest.fields.length>0,
    draft,workRevision:access.page.revision,publishableLocales,rowVersion:data?.rowVersion??null,stale:Boolean(data&&!draft),sourceVersion:state.sourceVersion,
    published:currentPublished,publicationStale:Boolean(storedPublished&&!currentPublished),draftMatchesPublished});
}

export async function POST(request:NextRequest) {
  const access=await ownerPage(request);
  if(access.ok===false) return access.response;
  const {manifest,deferred}=access.built;
  if(deferred.length || !manifest.fields.length) return fail("unsupported_fields",422);
  let body:unknown;
  try {body=await boundedJson(request);}
  catch(error){return fail(error instanceof Error&&error.message==="too_large"?"too_large":"invalid_body",error instanceof Error&&error.message==="too_large"?413:400);}
  if(!body||typeof body!=="object"||Array.isArray(body)) return fail("invalid_body",400);
  const input=body as Record<string,unknown>;
  if(input.action==="save_batch"){
    if(input.expectedWorkRevision!==access.page.revision)return fail("source_or_draft_changed",409);
    const editions=decodeBatchTranslation(manifest,input.batch);
    if(!editions)return fail("invalid_or_stale_edition",409);
    const reader=compileReaderView(access.resolved.source,access.page.id);
    if(!reader)return fail("unsupported_fields",422);
    let next=access.resolved.state;
    // Validate every language before writing anything. Existing published
    // editions remain unchanged; one work-revision CAS saves all nine drafts.
    for(const edition of editions){
      if(!preparePageTranslationDraft(manifest,edition)||!applyPageTranslation(reader,manifest,edition))
        return fail("unsupported_translation_syntax",422);
      const updated=putPageEdition(next,edition,storedPageEdition(next,edition.locale,"draft")?.rowVersion??null);
      if(!updated)return fail("draft_conflict",409);
      next=updated;
    }
    const saved=await persist(access,next);
    if(saved.ok===false)return saved.response;
    return reply({ok:true,savedLocales:editions.map(e=>e.locale),workRevision:saved.revision,publishableLocales:pendingPagePublicationLocales(manifest,next)});
  }
  if(input.action==="publish_batch"){
    if(input.expectedWorkRevision!==access.page.revision||input.sourceRevision!==manifest.sourceRevision)
      return fail("source_or_draft_changed",409);
    const reader=compileReaderView(access.resolved.source,access.page.id);
    if(!reader)return fail("unsupported_fields",422);
    const prepared=prepareBatchPublication(manifest,access.resolved.state,input.locales,
      edition=>Boolean(applyPageTranslation(reader,manifest,edition)));
    if(!prepared)return fail("invalid_or_stale_edition",409);
    const saved=await persist(access,prepared.state);
    if(saved.ok===false)return saved.response;
    return reply({ok:true,publishedLocales:prepared.locales,workRevision:saved.revision,
      publishableLocales:pendingPagePublicationLocales(manifest,prepared.state)});
  }
  if(input.action==="publish"){
    const locale=input.locale;
    const version=input.expectedRowVersion;
    if(!isUiLocale(locale)||locale===manifest.sourceLocale||typeof version!=="number"||!Number.isSafeInteger(version)||version<1||input.sourceRevision!==manifest.sourceRevision) return fail("invalid_or_stale_edition",409);
    const state=access.resolved.state;
    const data=storedPageEdition(state,locale,"draft");
    const draft=currentPageEdition(state,data,manifest.pageId,manifest.grammarVersion,manifest.sourceRevision);
    if(!draft||data?.rowVersion!==version)return fail("draft_conflict",409);
    const reader=compileReaderView(access.resolved.source,access.page.id);
    if(!reader||!applyPageTranslation(reader,manifest,draft))return fail("unsupported_translation_syntax",422);
    const published={...draft,status:"published" as const};
    const next=putPageEdition(state,published,storedPageEdition(state,locale,"published")?.rowVersion??null);
    if(!next)return fail("draft_conflict",409);
    const saved=await persist(access,next);
    if(saved.ok===false)return saved.response;
    return reply({ok:true,published:true,workRevision:saved.revision,publishableLocales:pendingPagePublicationLocales(manifest,next)});
  }
  if(input.action!==undefined && input.action!=="save") return fail("invalid_action",400);
  if(new TextEncoder().encode(JSON.stringify(input)).byteLength>PAGE_TRANSLATION_MAX_BYTES+65536)return fail("too_large",413);
  const rawVersion=input.expectedRowVersion;
  const expected=typeof rawVersion==="number" ? rawVersion : null;
  if(rawVersion!==null && (expected===null||!Number.isSafeInteger(expected)||expected<1||expected>=2147483647)) return fail("invalid_row_version",400);
  const row=preparePageTranslationDraft(manifest,input.edition);
  if(!row) return fail("invalid_or_stale_edition",409);
  // Validate through the exact same field traversal used for previews.
  const reader=compileReaderView(access.page.content??"",access.page.id);
  if(!reader||!applyPageTranslation(reader,manifest,input.edition)) return fail("unsupported_translation_syntax",422);
  const state=access.resolved.state;
  const edition={version:1 as const,pageId:manifest.pageId,grammarVersion:manifest.grammarVersion,
    sourceRevision:manifest.sourceRevision,locale:row.locale,status:"draft" as const,values:row.translated_values};
  const next=putPageEdition(state,edition,expected);
  if(!next)return fail("draft_conflict",409);
  const saved=await persist(access,next);
  if(saved.ok===false)return saved.response;
  return reply({ok:true,draft:edition,rowVersion:storedPageEdition(next,edition.locale,"draft")?.rowVersion,workRevision:saved.revision,publishableLocales:pendingPagePublicationLocales(manifest,next)});
}
