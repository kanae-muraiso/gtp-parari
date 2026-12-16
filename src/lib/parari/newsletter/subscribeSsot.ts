// A SUBSCRIBE panel stores presentation and one reference to an existing BOOK.
import { parseBlocks } from "@/lib/parari/ssot-v2/parseBlocks";
import { readPanelAudience } from "@/lib/parari/ssot-v2/panelAudience";
import { isReferenceBookSsot, parseBookPageRefs } from "@/lib/parari/book/pageRefs";
import { stripPanelVisualStyleFromRaw } from "@/lib/parari/ssot-v2/panelStyle";

export type SubscribePanelData = { bookId: string | null; description: string };
export const newsletterUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const singleLine = (s:string) => s.replace(/[\r\n]+/g," ").trim().slice(0,400);
export function parseSubscribePanel(raw:string):SubscribePanelData {
  const clean=stripPanelVisualStyleFromRaw(raw);
  const fields=clean.replace(/\r\n/g,"\n").split("\n").slice(1);
  const ids=fields.flatMap(line=>/^bookId:\s*(.*)$/i.exec(line)?.[1]??[]);
  const id=ids.length===1?ids[0].trim():"";
  const description=fields.find(line=>/^description:/i.test(line))?.replace(/^description:\s*/i,"")??"";
  return {bookId:newsletterUuid.test(id)?id.toLowerCase():null,description:singleLine(description)};
}
export function serializeSubscribePanel(data:SubscribePanelData):string {
  return "[SUBSCRIBE]\nbookId: "+(data.bookId&&newsletterUuid.test(data.bookId)?data.bookId.toLowerCase():"")+"\ndescription: "+singleLine(data.description);
}
// An issue may explicitly bind to ONE newsletter. Public, top-level only:
// a reader cannot register for a hidden newsletter or escalate via a child panel.
export function issueNewsletterBook(source:string):string|null {
  const blocks=parseBlocks(source).filter(b=>b.raw.trim());
  if(blocks[0]?.kind!=="panel"||!["PAGE","PAGEINFO"].includes(blocks[0].tag))return null;
  if(blocks.some((b,i)=>i>0&&b.kind==="panel"&&["PAGE","PAGEINFO","BOOK","BOOKINFO","WEB","WEBINFO","WEBPAGE","PAGE_REF","CHAPTER","CHAPTERINFO"].includes(b.tag)))return null;
  const panels=blocks.filter(b=>b.kind==="panel"&&b.tag==="SUBSCRIBE");
  const ids=new Set(panels.flatMap(b=>b.kind==="panel"&&readPanelAudience(b.attrs)==="public"&&parseSubscribePanel(b.raw).bookId?[parseSubscribePanel(b.raw).bookId!]:[]));
  return ids.size===1?Array.from(ids)[0]:null;
}
export function bookIncludesIssue(bookSource:string,issueId:string):boolean {
  return isReferenceBookSsot(bookSource)&&parseBookPageRefs(bookSource).some(ref=>ref.id===issueId);
}
