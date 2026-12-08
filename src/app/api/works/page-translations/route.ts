// Owner-only translation management; publication never mutates SSOT.
import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/billing/supabaseAdmin";
import { buildSavedPageTranslationManifest } from "@/lib/parari/i18n/buildSavedPageTranslationManifest";
import { decodePageTranslationRow, preparePageTranslationDraft, PAGE_TRANSLATION_MAX_BYTES } from "@/lib/parari/i18n/pageTranslationStorage";
import { isUiLocale } from "@/lib/parari/i18n/locale";
import { compileReaderView } from "@/lib/parari/reader/compileReaderView";
import { applyPageTranslation } from "@/lib/parari/i18n/pageTranslationFields";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = {"Cache-Control":"private, no-store"};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const rowFields="page_id,locale,source_locale,grammar_version,source_revision,status,translated_values,row_version";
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
  return {ok:true,page,built,userId} as const;
}

async function readDraft(pageId:string,locale:string) {
  return supabaseAdmin.from("parari_page_translations").select(rowFields)
    .eq("page_id",pageId).eq("locale",locale).eq("status","draft").maybeSingle();
}

// Bound the request before parsing; Content-Length alone is not reliable.
async function boundedJson(request:NextRequest):Promise<unknown> {
  if(!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")||!request.body) throw new Error("invalid_body");
  const limit=PAGE_TRANSLATION_MAX_BYTES+65536;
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
  const locale=request.nextUrl.searchParams.get("locale");
  if(locale!==null && (!isUiLocale(locale)||locale===manifest.sourceLocale)) return fail("invalid_locale",400);
  if(locale===null) return reply({ok:true,manifest,deferred,canSaveDraft:deferred.length===0&&manifest.fields.length>0});
  const {data,error}=await readDraft(access.page.id,locale);
  if(error) return fail("storage_unavailable",503);
  const draft=data?decodePageTranslationRow(manifest,data):null;
  const publishedResult=await supabaseAdmin.from("parari_page_translations").select(rowFields)
    .eq("page_id",access.page.id).eq("locale",locale).eq("status","published").maybeSingle();
  if(publishedResult.error) return fail("storage_unavailable",503);
  const published=publishedResult.data?decodePageTranslationRow(manifest,publishedResult.data):null;
  // Explicit owner-only preview: return the existing safe reader projection,
  // never raw SSOT. Public reading remains completely unchanged.
  if(request.nextUrl.searchParams.get("preview")==="1") {
    if(!draft || deferred.length) return fail("preview_unavailable",422);
    const reader=compileReaderView(access.page.content??"",access.page.id);
    const translated=reader?applyPageTranslation(reader,manifest,draft):null;
    if(!translated) return fail("preview_unavailable",422);
    return reply({ok:true,reader:translated,locale:draft.locale,sourceRevision:manifest.sourceRevision,rowVersion:data?.row_version??null});
  }
  return reply({ok:true,manifest,deferred,canSaveDraft:deferred.length===0&&manifest.fields.length>0,
    draft,rowVersion:data?.row_version??null,stale:Boolean(data&&!draft),published:Boolean(published)});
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
  if(input.action==="publish"){
    const locale=input.locale;
    const version=input.expectedRowVersion;
    if(!isUiLocale(locale)||locale===manifest.sourceLocale||typeof version!=="number"||!Number.isSafeInteger(version)||version<1||input.sourceRevision!==manifest.sourceRevision) return fail("invalid_or_stale_edition",409);
    const {data,error}=await readDraft(access.page.id,locale);
    if(error)return fail("storage_unavailable",503);
    const draft=data?decodePageTranslationRow(manifest,data):null;
    if(!draft||data.row_version!==version)return fail("draft_conflict",409);
    const reader=compileReaderView(access.page.content??"",access.page.id);
    if(!reader||!applyPageTranslation(reader,manifest,draft))return fail("unsupported_translation_syntax",422);
    const result=await supabaseAdmin.rpc("publish_page_translation",{
      p_page_id:access.page.id,p_owner:access.userId,p_content:access.page.content,p_revision:access.page.revision,
      p_locale:locale,p_source_revision:manifest.sourceRevision,p_grammar_version:manifest.grammarVersion,
      p_draft_version:version,p_values:draft.values
    });
    if(result.error)return fail("storage_unavailable",503);
    if(result.data!==true)return fail("source_or_draft_changed",409);
    return reply({ok:true,published:true});
  }
  if(input.action!==undefined && input.action!=="save") return fail("invalid_action",400);
  const rawVersion=input.expectedRowVersion;
  const expected=typeof rawVersion==="number" ? rawVersion : null;
  if(rawVersion!==null && (expected===null||!Number.isSafeInteger(expected)||expected<1||expected>=2147483647)) return fail("invalid_row_version",400);
  const row=preparePageTranslationDraft(manifest,input.edition);
  if(!row) return fail("invalid_or_stale_edition",409);
  // Validate through the exact same field traversal used for previews.
  const reader=compileReaderView(access.page.content??"",access.page.id);
  if(!reader||!applyPageTranslation(reader,manifest,input.edition)) return fail("unsupported_translation_syntax",422);
  // Recheck owner and saved source immediately before writing. A concurrent
  // source change after this read may leave a stale draft, never a public
  // edition: all future reads are revision-bound. Publication will require
  // a separate transaction locking the PAGE row.
  const current=await ownerPage(request);
  if(current.ok===false) return current.response;
  if(current.built.manifest.sourceRevision!==manifest.sourceRevision) return fail("source_changed",409);
  const updated_at=new Date().toISOString();
  const result=expected===null
    ? await supabaseAdmin.from("parari_page_translations").insert({...row,row_version:1,updated_at}).select(rowFields).single()
    : await supabaseAdmin.from("parari_page_translations").update({...row,row_version:expected+1,updated_at})
      .eq("page_id",row.page_id).eq("locale",row.locale).eq("status","draft").eq("row_version",expected).select(rowFields).maybeSingle();
  if(result.error) return fail(result.error.code==="23505"?"draft_conflict":"storage_unavailable",result.error.code==="23505"?409:503);
  if(!result.data) return fail("draft_conflict",409);
  const draft=decodePageTranslationRow(manifest,result.data);
  if(!draft) return fail("storage_unavailable",503);
  return reply({ok:true,draft,rowVersion:result.data.row_version});
}
