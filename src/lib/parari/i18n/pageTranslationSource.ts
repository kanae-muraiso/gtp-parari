// Server-owned source history for the canonical PAGE translation envelope.
import "server-only";
import { createHash } from "node:crypto";
import { PAGE_TRANSLATION_GRAMMAR,isPageLocalizationEligible } from "./pageContentLocale";
import { advancePageTranslationState,joinPageTranslationSsot,splitPageTranslationSsot } from "./pageTranslationSsot";
import {isPageOpeningLanguage} from "./pageViewerLanguage";
import { parseBlocks } from "../ssot-v2/parseBlocks";
import { getMetaValue,parseMetaFields } from "@/components/parari/panels/shared/metaFields";

const sha=(value:string)=>createHash("sha256").update(value,"utf8").digest("hex");
export function resolvePageTranslationSource(content:string) {
  const split=splitPageTranslationSsot(content);
  if(split.invalid) throw Error("invalid_translation_state");
  const state=advancePageTranslationState(split.state,sha(split.source));
  // Version 1 retains the existing manifest digest for importing test drafts.
  // Later versions include a monotonic sequence so A -> B -> A stays stale.
  const sourceRevision=sha(PAGE_TRANSLATION_GRAMMAR+"\0"+(state.sourceVersion===1?"":state.sourceVersion+"\0")+split.source);
  return {...split,state,sourceRevision};
}

// Source updates must take the translation envelope exclusively from the
// authorized stored SSOT, never from a client editor's raw input.
export function reconcilePageTranslationSource(previous:string,next:string,createdAt:unknown,openingLanguage?:unknown):string {
  const saved=splitPageTranslationSsot(previous);
  const incoming=splitPageTranslationSsot(next);
  if(openingLanguage!==undefined&&!isPageOpeningLanguage(openingLanguage))throw Error("invalid_opening_language");
  if(saved.invalid||incoming.invalid)throw Error("invalid_translation_state");
  if(!isPageLocalizationEligible(createdAt)&&openingLanguage!==undefined)throw Error("invalid_opening_language_scope");
  if(!saved.state&&!isPageLocalizationEligible(createdAt)){if(openingLanguage!==undefined)throw Error("invalid_opening_language_scope");return next;}
  const blocks=parseBlocks(incoming.source);
  const first=blocks.find(b=>b.raw.trim());
  const standalone=first?.kind==="panel"&&["PAGE","PAGEINFO"].includes(first.tag)&&
    blocks.filter(b=>b.kind==="panel"&&["PAGE","PAGEINFO"].includes(b.tag)).length===1&&
    !blocks.some(b=>b.kind==="panel"&&["BOOK","BOOKINFO","WEB","WEBINFO","WEBPAGE","CHAPTER","CHAPTERINFO","PAGE_REF","VIDEO_MIXER","LECTURE"].includes(b.tag));
  if(!standalone){
    if(saved.state||incoming.state||openingLanguage!==undefined)throw Error("localized_page_structure_change");
    return next;
  }
  const enabled=getMetaValue(parseMetaFields(first.raw),["multilingual"],"")==="true";
  if(!saved.state&&!enabled&&openingLanguage===undefined)return incoming.source;
  // If an earlier writer has changed source outside this save pipeline, first
  // record that observed change, then advance again for the incoming source.
  const previousState=resolvePageTranslationSource(previous).state;
  const state=advancePageTranslationState(previousState,sha(incoming.source));
  return joinPageTranslationSsot(incoming.source,isPageOpeningLanguage(openingLanguage)?{...state,openingLanguage}:state);
}
