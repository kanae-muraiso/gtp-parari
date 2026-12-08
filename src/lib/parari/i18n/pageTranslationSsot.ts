// Canonical PAGE translation state is an internal single-line PAGEINFO
// metadata field. It is not a panel or a second SSOT. No database dependency.
// The original PAGE text is restored byte-for-byte when the field is removed.
import { isUiLocale, type UiLocale } from "./locale";
import type { PageTranslationEdition } from "./pageContentLocale";

export const PAGE_TRANSLATION_META = "pageTranslationState";
export const PAGE_TRANSLATION_STATE_MAX_BYTES = 20 * 1024 * 1024;
export type StoredPageEdition = Readonly<{
  locale:UiLocale; status:"draft"|"published"; sourceVersion:number;
  sourceRevision:string; grammarVersion:string; rowVersion:number;
  values:Readonly<Record<string,string>>;
}>;
export type PageTranslationState = Readonly<{
  version:1; sourceVersion:number; sourceDigest:string;
  editions:readonly StoredPageEdition[];
}>;
type SplitResult={source:string; state:PageTranslationState|null; invalid:boolean};
const digest=/^[a-f0-9]{64}$/;
const fieldId=/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,191}$/;
const meta=/^pageTranslationState: (.*)$/;
const header=/^\s*\[(?:PAGE|PAGEINFO)(?:[:\s][^\]\r\n]*)?\](?:[^\r\n]*)$/i;
const positive=(n:unknown):n is number=>typeof n==="number"&&Number.isSafeInteger(n)&&n>0;
const record=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==="object"&&!Array.isArray(v)&&[Object.prototype,null].includes(Object.getPrototypeOf(v));
const bytes=(v:string)=>new TextEncoder().encode(v).byteLength;
function validEdition(e:unknown):e is StoredPageEdition {
  return record(e)&&isUiLocale(e.locale)&&(e.status==="draft"||e.status==="published")&&
    positive(e.sourceVersion)&&positive(e.rowVersion)&&typeof e.sourceRevision==="string"&&digest.test(e.sourceRevision)&&
    typeof e.grammarVersion==="string"&&/^[A-Za-z0-9_-]{1,64}$/.test(e.grammarVersion)&&record(e.values)&&
    Object.keys(e.values).length>0&&Object.entries(e.values).every(([id,value])=>fieldId.test(id)&&
      !["__proto__","constructor","prototype"].includes(id)&&typeof value==="string"&&!!value.trim())&&
    bytes(JSON.stringify(e.values))<=1048576;
}
export function isPageTranslationState(v:unknown):v is PageTranslationState {
  if(!record(v)||v.version!==1||!positive(v.sourceVersion)||typeof v.sourceDigest!=="string"||
    !digest.test(v.sourceDigest)||!Array.isArray(v.editions)||v.editions.length>18)return false;
  const keys=new Set<string>();
  for(const edition of v.editions){
    if(!validEdition(edition)||edition.sourceVersion>v.sourceVersion)return false;
    const key=edition.locale+":"+edition.status;
    if(keys.has(key))return false;
    keys.add(key);
  }
  return true;
}

// Only the reserved metadata line immediately following the first PAGE
// header is interpreted. A literal occurrence inside body text is untouched.
// Malformed metadata is stripped from rendering but never accepted for writes.
export function splitPageTranslationSsot(content:string):SplitResult {
  const firstEnd=content.indexOf("\n");
  if(firstEnd<0||!header.test(content.slice(0,firstEnd).replace(/\r$/,"")))return {source:content,state:null,invalid:false};
  const rest=content.slice(firstEnd+1);
  const secondEnd=rest.indexOf("\n");
  const line=(secondEnd<0?rest:rest.slice(0,secondEnd)).replace(/\r$/,"");
  if(!/^pageTranslationState\s*:/i.test(line))return {source:content,state:null,invalid:false};
  const source=content.slice(0,firstEnd+1)+(secondEnd<0?"":rest.slice(secondEnd+1));
  const match=line.match(meta);
  if(!match||bytes(match[1])>PAGE_TRANSLATION_STATE_MAX_BYTES)return {source,state:null,invalid:true};
  try{
    const parsed:unknown=JSON.parse(match[1]);
    return isPageTranslationState(parsed)?{source,state:parsed,invalid:false}:{source,state:null,invalid:true};
  }catch{return {source,state:null,invalid:true};}
}
export function joinPageTranslationSsot(source:string,state:PageTranslationState):string {
  const split=splitPageTranslationSsot(source);
  if(split.state||split.invalid||!isPageTranslationState(state))throw Error("invalid_translation_state");
  const firstEnd=source.indexOf("\n");
  if(firstEnd<0||!header.test(source.slice(0,firstEnd).replace(/\r$/,"")))throw Error("invalid_page_header");
  const json=JSON.stringify(state).replace(/\u2028/g,"\\u2028").replace(/\u2029/g,"\\u2029");
  if(bytes(json)>PAGE_TRANSLATION_STATE_MAX_BYTES)throw Error("translation_state_too_large");
  const newline=source[firstEnd-1]==="\r"?"\r\n":"\n";
  return source.slice(0,firstEnd+1)+PAGE_TRANSLATION_META+": "+json+newline+source.slice(firstEnd+1);
}

// Called with a server-computed digest of the source, excluding the envelope.
// Any saved original change advances the sequence; restoring old text cannot
// reactivate an old translation. Translation-only saves keep the sequence.
export function advancePageTranslationState(previous:PageTranslationState|null,sourceDigest:string):PageTranslationState {
  if(!digest.test(sourceDigest))throw Error("invalid_source_digest");
  if(!previous)return {version:1,sourceVersion:1,sourceDigest,editions:[]};
  if(previous.sourceDigest===sourceDigest)return previous;
  if(previous.sourceVersion>=Number.MAX_SAFE_INTEGER)throw Error("source_version_limit");
  return {...previous,sourceVersion:previous.sourceVersion+1,sourceDigest};
}
export function storedPageEdition(state:PageTranslationState,locale:UiLocale,status:StoredPageEdition["status"]):StoredPageEdition|null {
  return state.editions.find(e=>e.locale===locale&&e.status===status)??null;
}
export function currentPageEdition(state:PageTranslationState,edition:StoredPageEdition|null,pageId:string,grammarVersion:string,sourceRevision:string):PageTranslationEdition|null {
  if(!edition||edition.sourceVersion!==state.sourceVersion||edition.sourceRevision!==sourceRevision||
    edition.grammarVersion!==grammarVersion)return null;
  return {version:1,pageId,grammarVersion:grammarVersion as PageTranslationEdition["grammarVersion"],sourceRevision,
    locale:edition.locale,status:edition.status,values:edition.values};
}
export function putPageEdition(state:PageTranslationState,edition:PageTranslationEdition,expectedRowVersion:number|null):PageTranslationState|null {
  const current=storedPageEdition(state,edition.locale,edition.status);
  if((current?.rowVersion??null)!==expectedRowVersion)return null;
  const row:StoredPageEdition={locale:edition.locale,status:edition.status,sourceVersion:state.sourceVersion,
    sourceRevision:edition.sourceRevision,grammarVersion:edition.grammarVersion,rowVersion:(current?.rowVersion??0)+1,values:{...edition.values}};
  if(!validEdition(row))return null;
  return {...state,editions:[...state.editions.filter(e=>e.locale!==row.locale||e.status!==row.status),row]};
}
