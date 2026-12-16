// Server-side PAGE manifest generation. The caller must first authorize
// the saved work. No caller-supplied SSOT, timestamp or language is trusted.
import "server-only";
import { resolvePageTranslationSource } from "./pageTranslationSource";
import { hasPanelAudience } from "../ssot-v2/panelAudience";
import { parseBlocks } from "../ssot-v2/parseBlocks";
import { compileReaderView, type CompiledReaderView } from "../reader/compileReaderView";
import { getMetaValue, parseMetaFields } from "@/components/parari/panels/shared/metaFields";
import { isUiLocale } from "./locale";
import { isPageLocalizationEnabled, isPageTranslationManifest, PAGE_TRANSLATION_GRAMMAR, type PageTranslationManifest } from "./pageContentLocale";
import { collectPageTranslationFields, type DeferredPageField } from "./pageTranslationFields";

export type SavedLocalizationPage = {
  id:string; content:string|null; created_at:string|null; is_deleted:boolean|null;
};
export type PageManifestResult =
  | { ok:true; manifest:PageTranslationManifest; deferred:readonly DeferredPageField[] }
  | { ok:false; code:"disabled"|"unsupported"|"source_language_required"|"empty" };

export function buildSavedPageTranslationManifest(page:SavedLocalizationPage,options?:{resolved:{source:string;sourceRevision:string};reader:CompiledReaderView}):PageManifestResult {
  if(page.is_deleted || !page.content || !page.created_at) return {ok:false,code:"disabled"};
  let resolved:{source:string;sourceRevision:string};
  try { resolved=options?.resolved??resolvePageTranslationSource(page.content); } catch { return {ok:false,code:"unsupported"}; }
  if(hasPanelAudience(resolved.source))return {ok:false,code:"unsupported"};
  const blocks=parseBlocks(resolved.source);
  const pageHeaders=blocks.filter(b=>b.kind==="panel" && (b.tag==="PAGE"||b.tag==="PAGEINFO"));
  if(pageHeaders.length!==1 || blocks.find(b=>b.raw.trim())!==pageHeaders[0]) return {ok:false,code:"unsupported"};
  if(blocks.some(b=>b.kind==="panel" && ["BOOK","BOOKINFO","CHAPTER","CHAPTERINFO","WEB","WEBINFO","WEBPAGE","PAGE_REF","VIDEO_MIXER","LECTURE"].includes(b.tag))) return {ok:false,code:"unsupported"};
  const meta=parseMetaFields(pageHeaders[0].raw);
  if(!isPageLocalizationEnabled(page.created_at,getMetaValue(meta,["multilingual"],"")==="true")) return {ok:false,code:"disabled"};
  const sourceLocale=getMetaValue(meta,["sourceLocale"],"");
  if(!isUiLocale(sourceLocale)) return {ok:false,code:"source_language_required"};
  const reader=options?.reader??compileReaderView(resolved.source,page.id);
  const extracted=reader ? collectPageTranslationFields(reader) : null;
  if(!extracted) return {ok:false,code:"unsupported"};
  if(!extracted.fields.length && !extracted.deferred.length) return {ok:false,code:"empty"};
  const manifest:PageTranslationManifest={
    version:1,pageId:page.id,createdAt:page.created_at,multilingual:true,
    grammarVersion:PAGE_TRANSLATION_GRAMMAR,
    sourceRevision:resolved.sourceRevision,
    sourceLocale,fields:extracted.fields,
  };
  if(!isPageTranslationManifest(manifest)) return {ok:false,code:"unsupported"};
  return {ok:true,manifest,deferred:extracted.deferred};
}
