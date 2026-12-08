import { readCalendarStamp, type CalendarStamp } from "../page/calendarPage";
import { parseBlocks } from "../ssot-v2/parseBlocks";

export type CalendarOgData = { kind:"book"; title:string } | { kind:"page"; title:string; stamp:CalendarStamp };
export type OgVisibility = { visibility?:string|null; is_public?:boolean|null; is_deleted?:boolean|null; expires_at?:string|null };
export function isOgVisible(row:OgVisibility, now=Date.now()):boolean {
 if(row.is_deleted===true || (row.expires_at && !(Date.parse(row.expires_at)>now))) return false;
 return row.visibility==="public" || row.visibility==="unlisted" || (!row.visibility && row.is_public===true);
}
export function isOgUuid(value:string):boolean {
 return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}
export function isCalendarBook(content:string):boolean {
 return /^\s*\[(BOOK|BOOKINFO)(?=[:\s\]])/i.test(content);
}
function safeTitle(value:string):string {
 return Array.from(value.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g," ").replace(/\s+/g," ").trim()).slice(0,60).join("");
}
export function deriveCalendarOg(content:string, fallbackTitle:string|null|undefined, hasReferencedCalendar=false):CalendarOgData|null {
 if(isCalendarBook(content)) {
  const blocks=parseBlocks(content);
  const dated=hasReferencedCalendar || blocks.some(block=>block.kind==="panel" && /^(PAGE|PAGEINFO)$/.test(block.tag) && !!readCalendarStamp(block.raw));
  if(!dated) return null;
  const header=blocks.find(block=>block.kind==="panel" && /^(BOOK|BOOKINFO)$/.test(block.tag));
  const raw=header?.raw??"";
  const title=raw.match(/^title\s*:\s*(.+)$/im)?.[1] ?? raw.split("\n")[0]?.match(/^\s*\[[^\]]+\]\s*(.+)$/)?.[1] ?? fallbackTitle ?? "";
  return {kind:"book",title:safeTitle(title)||"CALENDAR BOOK"};
 }
 const stamp=readCalendarStamp(content);
 return stamp?{kind:"page",stamp,title:stamp.date+(stamp.time?" "+stamp.time:"")}:null;
}
export function calendarOgUrl(id:string, origin="https://www.parari.app"):string {
 return origin+"/api/og/calendar/"+encodeURIComponent(id);
}
