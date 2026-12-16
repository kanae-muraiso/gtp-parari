// 2026-12-16 JST — SUBSCRIBE uses the existing closed ARTICLE-style container.
// Missing bookId means the currently viewed BOOK; legacy unclosed panels still read.
import { parseBlocks } from "@/lib/parari/ssot-v2/parseBlocks";
import { readPanelAudience } from "@/lib/parari/ssot-v2/panelAudience";
import { isReferenceBookSsot, parseBookPageRefs } from "@/lib/parari/book/pageRefs";
import { stripPanelVisualStyleFromRaw } from "@/lib/parari/ssot-v2/panelStyle";
import { isSupportedArticleBody } from "@/components/parari/panels/article/articleSsot";

export type SubscribePanelData = { bookId: string | null; description: string; buttonLabel: string; bodySsot: string; valid: boolean; closed: boolean };
export const newsletterUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const singleLine = (s:string) => s.replace(/[\r\n]+/g," ").trim().slice(0,400);
export function isSupportedSubscribeBody(source:string) {
  return !/^[ \t]*\[\/?SUBSCRIBE(?:\s|:|\])/im.test(source) && isSupportedArticleBody(source);
}
export function parseSubscribePanel(raw:string):SubscribePanelData {
  const clean=stripPanelVisualStyleFromRaw(raw);
  const lines=clean.replace(/\r\n/g,"\n").trimEnd().split("\n");
  const closed=/^\s*\[\/SUBSCRIBE\]\s*$/i.test(lines.at(-1)??"");
  const fields=lines.slice(1,closed?-1:undefined);
  let cursor=0;
  const meta:Record<string,string>={};
  let duplicate=false;
  while(cursor<fields.length) {
    const matched=/^(bookId|description|buttonLabel):[ \t]*(.*)$/i.exec(fields[cursor]);
    if(!matched)break;
    const name=matched[1].toLowerCase();
    if(name in meta)duplicate=true;
    meta[name]=matched[2].trim();
    cursor++;
  }
  const id=meta.bookid??"";
  const bodySsot=closed?fields.slice(cursor).join("\n").trim():"";
  return {bookId:newsletterUuid.test(id)?id.toLowerCase():null,description:singleLine(meta.description??""),buttonLabel:singleLine(meta.buttonlabel??""),bodySsot,
    valid:!duplicate&&(!id||newsletterUuid.test(id))&& (closed?isSupportedSubscribeBody(bodySsot):fields.slice(cursor).every(line=>!line.trim())),closed};
}
export function serializeSubscribePanel(data:SubscribePanelData):string {
  const header=["[SUBSCRIBE]",...(data.bookId&&newsletterUuid.test(data.bookId)?["bookId: "+data.bookId.toLowerCase()]:[]),"buttonLabel: "+singleLine(data.buttonLabel)];
  if(data.description)header.push("description: "+singleLine(data.description));
  return [header.join("\n"),data.bodySsot.trim(),"[/SUBSCRIBE]"].filter(Boolean).join("\n\n");
}
export function createSubscribePanel(buttonLabel:string):string {
  return serializeSubscribePanel({bookId:null,description:"",buttonLabel,bodySsot:"[T]\n\u200B",valid:true,closed:true});
}
export function resolveSubscribeBook(data:SubscribePanelData,currentBookId?:string|null):string|null {
  if(!data.valid)return null;
  return data.bookId??(currentBookId&&newsletterUuid.test(currentBookId)?currentBookId.toLowerCase():null);
}
// Only a public, valid, top-level invitation can enable the containing BOOK.
// Explicit links to another newsletter cannot opt the current BOOK in.
export function issueEnablesBook(source:string,bookId:string):boolean {
  const blocks=parseBlocks(source).filter(b=>b.raw.trim());
  if(blocks[0]?.kind!=="panel"||!["PAGE","PAGEINFO"].includes(blocks[0].tag))return false;
  if(blocks.some((b,i)=>i>0&&b.kind==="panel"&&["PAGE","PAGEINFO","BOOK","BOOKINFO","WEB","WEBINFO","WEBPAGE","PAGE_REF","CHAPTER","CHAPTERINFO"].includes(b.tag)))return false;
  return blocks.some(b=>b.kind==="panel"&&b.tag==="SUBSCRIBE"&&readPanelAudience(b.attrs)==="public"&&resolveSubscribeBook(parseSubscribePanel(b.raw),bookId)===bookId);
}
// Compatibility for existing explicit invitations in directly opened issue PAGEs:
// no implicit grant for a standalone PAGE or for ambiguous/multiple targets.
export function issueNewsletterBook(source:string):string|null {
  const blocks=parseBlocks(source).filter(b=>b.raw.trim());
  const ids=new Set(blocks.flatMap(b=>b.kind==="panel"&&b.tag==="SUBSCRIBE"&&readPanelAudience(b.attrs)==="public"?[resolveSubscribeBook(parseSubscribePanel(b.raw))].filter((v):v is string=>!!v):[]));
  const id=ids.size===1?Array.from(ids)[0]:null;
  return id&&issueEnablesBook(source,id)?id:null;
}
export function bookIncludesIssue(bookSource:string,issueId:string):boolean {
  return isReferenceBookSsot(bookSource)&&parseBookPageRefs(bookSource).some(ref=>ref.id===issueId);
}
