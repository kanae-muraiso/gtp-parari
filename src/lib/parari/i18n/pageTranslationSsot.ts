// Canonical PAGE translation state is a reserved trailing index and edition records.
// Legacy inline envelopes are read during migration; all new writes use the footer.
// The original PAGE text is restored byte-for-byte when the field is removed.
import { isUiLocale, type UiLocale } from "./locale";
import type { PageTranslationEdition } from "./pageContentLocale";
import {isPageOpeningLanguage,type PageOpeningLanguage} from "./pageViewerLanguage";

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
  openingLanguage?:PageOpeningLanguage;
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
  if(!record(v)||(v.openingLanguage!==undefined&&!isPageOpeningLanguage(v.openingLanguage))||v.version!==1||!positive(v.sourceVersion)||typeof v.sourceDigest!=="string"||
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

const footerMarker="\npageTranslationData:\n";
const reservedLine=/(?:^|\n)[ \t]*pageTranslation(?:Data|State)[ \t]*:/i;
type EditionIndex=Omit<StoredPageEdition,"values">;
type FooterIndex={version:2;sourceVersion:number;sourceDigest:string;editions:EditionIndex[];openingLanguage?:PageOpeningLanguage};
type FooterView={source:string;invalid:boolean;index:FooterIndex|null;readEdition:(index:number)=>StoredPageEdition|null};
const invalidFooter=(source:string):FooterView=>({source,invalid:true,index:null,readEdition:()=>null});
function validIndex(v:unknown):v is FooterIndex {
  if(!record(v)||(v.openingLanguage!==undefined&&!isPageOpeningLanguage(v.openingLanguage))||v.version!==2||!positive(v.sourceVersion)||typeof v.sourceDigest!=="string"||
    !digest.test(v.sourceDigest)||!Array.isArray(v.editions)||v.editions.length>18)return false;
  const keys=new Set<string>();
  for(const e of v.editions){
    if(!record(e)||!isUiLocale(e.locale)||!(e.status==="draft"||e.status==="published")||
      !positive(e.sourceVersion)||e.sourceVersion>v.sourceVersion||!positive(e.rowVersion)||
      typeof e.sourceRevision!=="string"||!digest.test(e.sourceRevision)||
      typeof e.grammarVersion!=="string"||!/^[A-Za-z0-9_-]{1,64}$/.test(e.grammarVersion)||
      Object.keys(e).length!==6)return false;
    const key=e.locale+":"+e.status;if(keys.has(key))return false;keys.add(key);
  }
  return true;
}
// Only parse the compact index. The edition records are independently
// encoded JSON lines, so original reads need not decode any of them.
export function readPageTranslationFooter(content:string):FooterView|null {
  const start=content.indexOf(footerMarker);
  if(start<0)return null;
  const source=content.slice(0,start);
  const first=source.indexOf("\n");
  if(first<0||!header.test(source.slice(0,first).replace(/\r$/,""))||reservedLine.test(source))
    return invalidFooter(stripLegacyEnvelope(source));
  const indexStart=start+footerMarker.length;
  const indexEnd=content.indexOf("\n",indexStart);
  const line=content.slice(indexStart,indexEnd<0?content.length:indexEnd);
  if(content.length-start>PAGE_TRANSLATION_STATE_MAX_BYTES+65536||line.length>16384)return invalidFooter(source);
  try {
    const match=line.match(meta);if(!match)return invalidFooter(source);
    const index:unknown=JSON.parse(match[1]);if(!validIndex(index))return invalidFooter(source);
    const bounds:[number,number][]=[];
    let pos=indexEnd<0?content.length:indexEnd+1;
    for(let i=0;i<index.editions.length;i++){
      const next=content.indexOf("\n",pos);
      const stop=next<0?content.length:next;
      if(stop<=pos||stop-pos>1048576||((i===index.editions.length-1)!==(next<0)))return invalidFooter(source);
      bounds.push([pos,stop]);pos=stop+1;
    }
    if(index.editions.length===0&&indexEnd>=0)return invalidFooter(source);
    return {source,index,invalid:false,readEdition(i){
      const bound=bounds[i];if(!bound)return null;
      try {
        const edition={...index.editions[i],values:JSON.parse(content.slice(...bound))};
        return validEdition(edition)?edition:null;
      }catch{return null;}
    }};
  }catch{return invalidFooter(source);}
}
function legacyParts(content:string):{source:string;line:string|null} {
  const firstEnd=content.indexOf("\n");
  if(firstEnd<0||!header.test(content.slice(0,firstEnd).replace(/\r$/,"")))return {source:content,line:null};
  const secondEnd=content.indexOf("\n",firstEnd+1);
  const line=content.slice(firstEnd+1,secondEnd<0?content.length:secondEnd).replace(/\r$/,"");
  if(!/^pageTranslationState\s*:/i.test(line))return {source:content,line:null};
  return {source:content.slice(0,firstEnd+1)+(secondEnd<0?"":content.slice(secondEnd+1)),line};
}
function stripLegacyEnvelope(content:string):string{return legacyParts(content).source;}
// Renderer path: strip reserved storage data without parsing or validating
// translation values. Malformed footer contents are never sent to the reader.
export function pageTranslationSourceOnly(content:string):string {
  const start=content.indexOf(footerMarker);
  return stripLegacyEnvelope(start<0?content:content.slice(0,start));
}
export function splitPageTranslationSsot(content:string):SplitResult {
  const footer=readPageTranslationFooter(content);
  if(footer){
    if(footer.invalid||!footer.index)return {source:footer.source,state:null,invalid:true};
    const editions:StoredPageEdition[]=[];
    for(let i=0;i<footer.index.editions.length;i++){
      const e=footer.readEdition(i);if(!e)return {source:footer.source,state:null,invalid:true};
      editions.push(e);
    }
    return {source:footer.source,state:{version:1,sourceVersion:footer.index.sourceVersion,sourceDigest:footer.index.sourceDigest,editions,...(footer.index.openingLanguage!==undefined?{openingLanguage:footer.index.openingLanguage}:{})},invalid:false};
  }
  const {source,line}=legacyParts(content);
  if(!line)return {source,state:null,invalid:false};
  const match=line.match(meta);
  if(!match||bytes(match[1])>PAGE_TRANSLATION_STATE_MAX_BYTES)return {source,state:null,invalid:true};
  try {
    const parsed:unknown=JSON.parse(match[1]);
    return isPageTranslationState(parsed)?{source,state:parsed,invalid:false}:{source,state:null,invalid:true};
  }catch{return {source,state:null,invalid:true};}
}
const safeJson=(value:unknown)=>JSON.stringify(value).replace(/\u2028/g,"\\u2028").replace(/\u2029/g,"\\u2029");
export function joinPageTranslationSsot(source:string,state:PageTranslationState):string {
  if(reservedLine.test(source)||!isPageTranslationState(state))throw Error("invalid_translation_state");
  const firstEnd=source.indexOf("\n");
  if(firstEnd<0||!header.test(source.slice(0,firstEnd).replace(/\r$/,"")))throw Error("invalid_page_header");
  const index:FooterIndex={version:2,sourceVersion:state.sourceVersion,sourceDigest:state.sourceDigest,editions:state.editions.map(({values,...e})=>e),...(state.openingLanguage!==undefined?{openingLanguage:state.openingLanguage}:{})};
  const data=footerMarker+PAGE_TRANSLATION_META+": "+safeJson(index)+state.editions.map(e=>"\n"+safeJson(e.values)).join("");
  if(bytes(data)>PAGE_TRANSLATION_STATE_MAX_BYTES)throw Error("translation_state_too_large");
  return source+data;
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
