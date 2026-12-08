import { readCalendarStamp } from "../page/calendarPage";

export function isContributionBook(source:string|null|undefined):boolean {
 const lines=String(source??"").trimStart().split(/\r?\n/);
 if(!/^\[(BOOK|BOOKINFO)\]/i.test(lines[0]??""))return false;
 for(const line of lines.slice(1)){
  if(/^\s*\[/.test(line))break;
  if(/^\s*collaborationMode\s*:\s*contributions\s*$/i.test(line))return true;
 }
 return false;
}
export function isContributionUuid(value:unknown):value is string {
 return typeof value==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}
export function isValidContributionPage(source:string):boolean {
 const lines=source.trimStart().split(/\r?\n/);
 return !!readCalendarStamp(source)&&/^\[(PAGE|PAGEINFO)(?=[:\s\]])/i.test(lines[0]??"")
 && !lines.slice(1).some(line=>/^\s*\[(PAGE|PAGEINFO|BOOK|BOOKINFO|CHAPTER|CHAPTERINFO|WEB|WEBINFO|WEBPAGE|PAGE_REF|BOOK_CHAPTER)(?=[:\s\]])/i.test(line));
}
export function validContributionStamp(date:unknown,time:unknown):date is string {
 if(typeof date!=="string"||typeof time!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(date)||!(/^([01]\d|2[0-3]):[0-5]\d$/.test(time)||time===""))return false;
 const d=new Date(date+"T00:00:00Z");
 return Number.isFinite(d.valueOf())&&d.toISOString().slice(0,10)===date;
}
