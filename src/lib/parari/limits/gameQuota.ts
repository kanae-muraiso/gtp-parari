import {parseArticlePanel} from "@/components/parari/panels/article/articleSsot";
import {parseSubscribePanel} from "@/lib/parari/newsletter/subscribeSsot";
import {parseBlocks} from "@/lib/parari/ssot-v2/parseBlocks";
import {parseBookPageRefs} from "@/lib/parari/book/pageRefs";
import {splitPageTranslationSsot} from "@/lib/parari/i18n/pageTranslationSsot";
import type {LimitWork} from "./workLimits";

// The one-panel FREE limit is account-wide and includes public and URL-only
// works. Private drafts are not counted unless included in a shared BOOK.
export const GAME_LIMIT_MESSAGE="FREEでは公開・限定公開のGAME PANELは合計1個までです。別の作品を非公開にするか、PLUSをご利用ください。";
export function mayAffectGameQuota(content:string|null|undefined):boolean{
 return /(?:^|\n)\s*\[(?:GAME|PAGE_REF)\b/i.test(content??"");
}
function gameCount(content:string,depth=0):number{
 if(depth>5)return 0;
 // Count nested GAME too, but not literal examples inside protected MARKDOWN.
 let count=0;
 for(const b of parseBlocks(content)){
  if(b.kind!=="panel")continue;
  if(b.tag==="GAME")count++;
  if(b.tag==="ARTICLE"||b.tag==="SUBSCRIBE"){
   const data=b.tag==="ARTICLE"?parseArticlePanel(b.raw):parseSubscribePanel(b.raw);
   if(data.valid)count+=gameCount(data.bodySsot,depth+1);
  }
  if(b.tag==="CAROUSEL")count+=(b.raw.match(/^\s*\[GAME(?:\s|:|\])/gim)??[]).length;
 }
 return count;
}
export function sharedGameCount(works:LimitWork[]):number{
 const rows=new Map(works.filter(w=>!w.is_deleted).map(w=>[w.id,w]));
 const visited=new Set<string>();
 let count=0;
 function visit(id:string){
  if(visited.has(id))return;
  const row=rows.get(id);if(!row)return;
  visited.add(id);
  const source=splitPageTranslationSsot(row.content??"").source;
  count+=gameCount(source);
  for(const ref of parseBookPageRefs(source))visit(ref.id);
 }
 for(const w of rows.values())if(w.visibility==="public"||w.visibility==="unlisted"||w.is_public===true)visit(w.id);
 return count;
}
export function exceedsGameQuota(works:LimitWork[],next:LimitWork):boolean{
 const before=sharedGameCount(works),after=sharedGameCount([...works.filter(w=>w.id!==next.id),next]);
 // Allow edits or removal of previously shared content after plan downgrade.
 return after>1&&after>before;
}
