// Calendar PAGE is a structural PAGEINFO variant, not the event CALENDAR panel.
// Keep the ordinary [PAGE] boundary so old readers, exports and page references survive.
import type { BookOutlineEntry } from "../book/pageRefs";

export type CalendarStamp = { date: string; time: string };

function validDate(date: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const parsed = new Date(date + "T00:00:00Z");
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0,10) === date;
}
function validTime(time: string): boolean {
  return time === "" || /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time);
}
function headerEnd(lines: string[]): number {
  if (!/^\s*\[(?:PAGE|PAGEINFO)(?=[:\s\]])[^\]]*\]/i.test(lines[0] ?? "")) return 0;
  let i = 1;
  for (; i < lines.length; i++) {
    if (!lines[i].trim()) continue;
    if (!/^\s*[A-Za-z][A-Za-z0-9_-]*\s*:/.test(lines[i])) break;
  }
  return i;
}
export function readCalendarStamp(source: string): CalendarStamp | null {
  const lines = source.replace(/\r\n/g,"\n").trimStart().split("\n");
  const header = lines.slice(1,headerEnd(lines));
  const read = (key: string) => header.find(line => new RegExp("^\\s*"+key+"\\s*:","i").test(line))?.split(":").slice(1).join(":").trim() ?? "";
  const date = read("calendarDate"), time = read("calendarTime");
  return validDate(date) && validTime(time) ? { date, time } : null;
}
export function calendarTitle(stamp: CalendarStamp): string {
  return stamp.date + (stamp.time ? " " + stamp.time : "");
}
export function localCalendarStamp(now = new Date()): CalendarStamp {
  const pad = (n: number) => String(n).padStart(2,"0");
  return {date: String(now.getFullYear()).padStart(4,"0")+"-"+pad(now.getMonth()+1)+"-"+pad(now.getDate()),time:pad(now.getHours())+":"+pad(now.getMinutes())};
}
export function writeCalendarStamp(source: string, stamp: CalendarStamp): string {
  if (!validDate(stamp.date) || !validTime(stamp.time)) throw new Error("Invalid calendar date or time");
  const lines = source.replace(/\r\n/g,"\n").trimStart().split("\n");
  const end = headerEnd(lines);
  if (!end) throw new Error("Calendar PAGE requires a PAGE header");
  const title = calendarTitle(stamp);
  const header = lines.slice(1,end).filter(line=>!/^\s*(?:calendarDate|calendarTime|title)\s*:/i.test(line));
  return [lines[0].replace(/^(\s*\[[^\]]+\]).*$/, "$1 "+title), "title: "+title, "calendarDate: "+stamp.date, "calendarTime: "+stamp.time, ...header, ...lines.slice(end)].join("\n");
}
export function sortCalendarOutline(outline: readonly BookOutlineEntry[], stamps: ReadonlyMap<string, CalendarStamp>, descending = false): BookOutlineEntry[] {
  // Only date-bearing PAGE slots move. Ordinary pages, chapters and unresolved refs remain in place.
  const dated = outline.filter(entry=>entry.kind==="page" && stamps.has(entry.id)).map((entry,index)=>({entry,index,stamp:stamps.get(entry.id)!}));
  dated.sort((a,b)=> (descending?-1:1)*calendarTitle(a.stamp).localeCompare(calendarTitle(b.stamp)) || a.index-b.index);
  let index=0;
  return outline.map(entry=>entry.kind==="page" && stamps.has(entry.id)?dated[index++].entry:entry);
}
