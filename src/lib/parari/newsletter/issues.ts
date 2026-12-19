// 2026-12-16 JST — PART: Newsletter issue lifecycle on ordinary PAGE/BOOK SSOT.
// PAGE_REF is the published list. Private draft PAGEs use existing originBookId
// and authoringSet fields, never a second manuscript or public draft reference.
import {isStepbookBook} from "@/lib/parari/stepbook/policy";
import { isReferenceBookSsot, parseBookOutline, replaceBookOutline } from "@/lib/parari/book/pageRefs";
import { parseBlocks } from "@/lib/parari/ssot-v2/parseBlocks";
import { readPanelAudience } from "@/lib/parari/ssot-v2/panelAudience";
import { parseCoverPanel, serializeCoverPanel, createCoverPanel } from "@/components/parari/panels/cover/coverSsot";
import { withDerivedPageOrigin } from "@/lib/parari/page/lineage";
import { pageTranslationSourceOnly } from "@/lib/parari/i18n/pageTranslationSsot";
import { safeParariUrl } from "@/lib/parari/security/safeParariUrl";
import { readDiaryMode } from "@/lib/parari/templates/diaryTemplates";
import { isContributionBook } from "@/lib/parari/book/contributions";

// Only read/write known metadata in the first header, not content fields.
function headerLines(source: string) {
  const lines = source.replace(/\r\n/g, "\n").trimStart().split("\n");
  let end = 1;
  while (end < lines.length && /^[ \t]*[A-Za-z][A-Za-z0-9_-]*[ \t]*:/.test(lines[end])) end++;
  return { lines, end };
}
function field(source: string, name: string): string {
  const { lines, end } = headerLines(source);
  return lines.slice(1, end).find(line => line.split(":", 1)[0].trim().toLowerCase() === name.toLowerCase())?.split(":").slice(1).join(":").trim() ?? "";
}
function writeFields(source: string, fields: Record<string, string | null>): string {
  const { lines, end } = headerLines(source);
  const keys = Object.keys(fields).map(k => k.toLowerCase());
  return [lines[0], ...lines.slice(1, end).filter(line => !keys.includes(line.split(":", 1)[0].trim().toLowerCase())), ...Object.entries(fields).flatMap(([k,v]) => v === null ? [] : [`${k}: ${v.replace(/[\r\n]+/g," ")}`]), ...lines.slice(end)].join("\n");
}
// STEP 3: restore the original BOOK/PAGE publication policy in the existing SSOT header.
// Dates are JST minute values, independent of the browser/server timezone and PAGE visibility.
export const NEWSLETTER_PUBLISH_DAYS = ["sunday","monday","tuesday","wednesday","thursday","friday","saturday"] as const;
export type NewsletterPublishDay = typeof NEWSLETTER_PUBLISH_DAYS[number];
export type NewsletterFrequency = "manual" | "weekly";
export type NewsletterPublishMode = "inherit" | "manual" | "scheduled";
const JST_OFFSET = 9 * 3600_000;
const validTime = (value:string) => /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);

export function newsletterJstMinute(value: number): string {
  return new Date(value + JST_OFFSET).toISOString().slice(0,16);
}
export function parseNewsletterJstMinute(value:string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  const time = Date.parse(value + ":00+09:00");
  return Number.isFinite(time) && newsletterJstMinute(time) === value ? time : null;
}
export function readNewsletterBookSchedule(source:string) {
  const frequency=field(source,"frequency");
  const day=field(source,"publishDay"),time=field(source,"publishTime"),timezone=field(source,"timezone");
  return {
    frequency: (frequency==="weekly"?"weekly":"manual") as NewsletterFrequency,
    day: (NEWSLETTER_PUBLISH_DAYS.includes(day as NewsletterPublishDay)?day:"sunday") as NewsletterPublishDay,
    time: validTime(time)?time:"08:00",
    valid: (!frequency||frequency==="manual"||frequency==="weekly") && (!timezone||timezone==="Asia/Tokyo") &&
      (frequency!=="weekly" || NEWSLETTER_PUBLISH_DAYS.includes(day as NewsletterPublishDay) && validTime(time)),
  };
}
export function writeNewsletterBookSchedule(source:string, frequency:NewsletterFrequency, day:NewsletterPublishDay, time:string):string {
  if (!isNewsletterBook(source) || !["manual","weekly"].includes(frequency) || !NEWSLETTER_PUBLISH_DAYS.includes(day) || !validTime(time)) throw new Error("発行周期・曜日・時刻を確認してください。");
  return writeFields(source,{frequency,publishDay:frequency==="weekly"?day:null,publishTime:frequency==="weekly"?time:null,timezone:"Asia/Tokyo"});
}
export function nextNewsletterWeeklyDue(source:string, now = Date.now()):string {
  const schedule=readNewsletterBookSchedule(source);
  if (!schedule.valid || schedule.frequency!=="weekly") return "";
  const jst=new Date(now+JST_OFFSET);
  const day=NEWSLETTER_PUBLISH_DAYS.indexOf(schedule.day);
  const [hour,minute]=schedule.time.split(":").map(Number);
  jst.setUTCDate(jst.getUTCDate()+(day-jst.getUTCDay()+7)%7);
  jst.setUTCHours(hour,minute,0,0);
  if (jst.getTime()-JST_OFFSET<=now) jst.setUTCDate(jst.getUTCDate()+7);
  return newsletterJstMinute(jst.getTime()-JST_OFFSET);
}
export function readNewsletterIssueSchedule(source:string) {
  const rawMode=field(source,"publishMode"),at=field(source,"publishAt"),timezone=field(source,"timezone");
  const {lines,end}=headerLines(source);
  const keys=lines.slice(1,end).map(line=>line.split(":",1)[0].trim().toLowerCase());
  const unique=["publishmode","publishat","timezone"].every(key=>keys.filter(k=>k===key).length<=1);
  // Legacy rows with no scheduling policy may finish an already approved reservation.
  const legacy=unique&&!keys.includes("publishmode")&&!keys.includes("publishat");
  const mode:NewsletterPublishMode=rawMode==="manual"||rawMode==="scheduled"?rawMode:"inherit";
  const dueJst=/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::00)?\+09:00$/.test(at)?at.slice(0,16):"";
  const due=dueJst?parseNewsletterJstMinute(dueJst):null;
  const valid=unique&&(legacy||["inherit","manual","scheduled"].includes(rawMode)&&timezone==="Asia/Tokyo"&&
    (mode==="scheduled"?due!==null:!at));
  return {mode,dueJst:due===null?"":dueJst,due,legacy,valid};
}
export function writeNewsletterIssueSchedule(source:string,mode:NewsletterPublishMode,dueJst=""):string {
  if (!/^\s*\[(PAGE|PAGEINFO)(?=[:\s\]])/i.test(source)||!["inherit","manual","scheduled"].includes(mode)||
    (mode==="scheduled"&&parseNewsletterJstMinute(dueJst)===null)) throw new Error("発行方法と日本時間の日時を確認してください。");
  return writeFields(source,{publishMode:mode,publishAt:mode==="scheduled"?dueJst+":00+09:00":null,timezone:"Asia/Tokyo"});
}
// STEP 4: the original BOOK policy, read only from the contiguous SSOT header.
// Missing fields on existing newsletters retain their previous behavior. An
// explicit unsupported or ambiguous access policy must not grant free access.
export const NEWSLETTER_READER_OPTIONS = {
  newsletterMode:["general"],
  subscription:["free","paid","both"],
  subscriptionAccess:["everyone"],
  archiveAccess:["all"],
  notification:["all","publication","none"],
  readConfirmation:["open","button"],
  reminder:["manual","automatic","none"],
} as const;
export type NewsletterReaderField=keyof typeof NEWSLETTER_READER_OPTIONS;
const newsletterReaderDefaults:Record<NewsletterReaderField,string>={
  newsletterMode:"general",subscription:"free",subscriptionAccess:"everyone",archiveAccess:"all",
  notification:"all",readConfirmation:"button",reminder:"automatic",
};
export function readNewsletterReaderPolicy(source:string) {
  const {lines,end}=headerLines(source);
  const values=Object.fromEntries(Object.keys(NEWSLETTER_READER_OPTIONS).map(key=>{
    const matches=lines.slice(1,end).filter(line=>line.split(":",1)[0].trim().toLowerCase()===key.toLowerCase());
    const value=matches.length===0?newsletterReaderDefaults[key as NewsletterReaderField]:matches.length===1?matches[0].slice(matches[0].indexOf(":")+1).trim():null;
    return [key,key==="newsletterMode"&&value===""?"general":value];
  })) as Record<NewsletterReaderField,string|null>;
  const supported=(key:NewsletterReaderField)=> (NEWSLETTER_READER_OPTIONS[key] as readonly string[]).includes(values[key]??"");
  const accessSupported=(["newsletterMode","subscription","subscriptionAccess","archiveAccess"] as const).every(supported);
  const freeAccess=accessSupported&&(values.subscription==="free"||values.subscription==="both");
  const paidAccess=accessSupported&&(values.subscription==="paid"||values.subscription==="both");
  return {values,freeAccess,paidAccess,readConfirmation:values.readConfirmation==="open"?"open" as const:"button" as const,
    notification:supported("notification")?values.notification:"none",
    automaticReminder:supported("notification")&&supported("readConfirmation")&&values.notification==="all"&&values.reminder==="automatic"};
}
export function newsletterAllowsFreeSubscription(source:string):boolean {
  // Preserve the ordinary reference BOOK/SUBSCRIBE route. These policies only
  // apply when the existing BOOK mode identifies NEWSLETTER.
  return !isStepbookBook(source)&&(!isNewsletterBook(source)||readNewsletterReaderPolicy(source).freeAccess);
}
export function newsletterAllowsPaidSubscription(source:string):boolean {
  return isNewsletterBook(source)&&readNewsletterReaderPolicy(source).paidAccess;
}
export function newsletterAllowsSubscription(source:string):boolean {
  return newsletterAllowsFreeSubscription(source)||newsletterAllowsPaidSubscription(source);
}
export function writeNewsletterReaderPolicy(source:string,key:NewsletterReaderField,value:string):string {
  if(!isNewsletterBook(source)||!(NEWSLETTER_READER_OPTIONS[key] as readonly string[]).includes(value))throw new Error("NEWSLETTERの設定を確認してください。");
  return writeFields(source,{[key]:value});
}
// BOOK purpose is a header field, not a panel set. PAGE authoringSet remains
// the existing issue-draft / HTML email marker. Reject ambiguous or unrelated
// BOOK modes, including the structural single/multi values in old BOOKs.
function newsletterBookMode(source: string): "ordinary" | "newsletter" | "ineligible" {
  if (!isReferenceBookSsot(source) || !/^\s*\[(BOOK|BOOKINFO)(?=[:\s\]])[^\]\r\n]*\]/i.test(source)
      || readDiaryMode(source) || isContributionBook(source)
      || parseBookOutline(source).some(entry => entry.kind !== "page")) return "ineligible";
  const { lines, end } = headerLines(source);
  const modes = lines.slice(1).filter(line => /^[ \t]*mode[ \t]*:/i.test(line));
  // A purpose must belong to the contiguous BOOK header, never a later region.
  if (lines.slice(1).some(line => /^[ \t]*(?:diaryMode[ \t]*:|collaborationMode[ \t]*:[ \t]*contributions[ \t]*$|authoringSet[ \t]*:[ \t]*kindle[ \t]*$)/i.test(line))
      || lines.slice(end).some(line => /^[ \t]*mode[ \t]*:/i.test(line))) return "ineligible";
  if (!modes.length) return "ordinary";
  return modes.length === 1 && field(source, "mode").toLowerCase() === "newsletter" ? "newsletter" : "ineligible";
}
export function canEnableNewsletterBook(source: string): boolean {
  return newsletterBookMode(source) !== "ineligible";
}
export function isNewsletterBook(source: string): boolean {
  return newsletterBookMode(source) === "newsletter";
}
// Unlisted NEWSLETTERs are link-accessible, not discoverable. Ordinary BOOK
// enrollment keeps its existing public-only behavior; all other scopes fail closed.
export function newsletterSubscriptionVisibility(source:string,visibility?:string|null):boolean {
  return visibility==="public" || visibility==="unlisted" && isNewsletterBook(source);
}
// STEP 2: BOOK presentation flags belong to the existing BOOK settings.
// Only the new-book template sets defaults; conversion/save/publication preserve them.
export function newsletterBookHeader(source: string, image?: string): string {
  if (!canEnableNewsletterBook(source)) throw new Error("NEWSLETTERには章扉のない通常のBOOKを使用してください。");
  return writeFields(source, {mode:"newsletter",...(field(source,"authoringSet").toLowerCase()==="newsletter"?{authoringSet:null}:{}),...(image === undefined ? {} : {coverImage:image})});
}
// The original BOOK design defaults to updating the cover from the latest issue.
export function newsletterUsesLatestCover(source: string): boolean {
  return !["false", "no", "0", "off"].includes(field(source, "latestCover").toLowerCase());
}
export function disableNewsletterBook(source: string): string {
  // Do not erase single/multi, diary or unknown purposes.
  return isNewsletterBook(source) ? writeFields(source, {mode:null}) : source;
}
export type IssuePage = { id: string; content: string | null; visibility?: string | null };
export function isNewsletterDraft(page: IssuePage, bookId: string, publishedIds: ReadonlySet<string>): boolean {
  const source = pageTranslationSourceOnly(page.content ?? "");
  return page.visibility === "private" && !publishedIds.has(page.id) && /^\s*\[(PAGE|PAGEINFO)(?=[:\s\]])/i.test(source) && field(source,"originBookId") === bookId && field(source,"authoringSet") === "newsletter";
}
function isSingleIssuePage(source:string):boolean {
  const blocks=parseBlocks(source).filter(b=>b.raw.trim());
  return blocks[0]?.kind==="panel" && ["PAGE","PAGEINFO"].includes(blocks[0].tag) && !blocks.slice(1).some(b=> b.kind==="panel" && ["BOOK","BOOKINFO","PAGE","PAGEINFO","CHAPTER","CHAPTERINFO","WEB","WEBINFO","WEBPAGE","PAGE_REF","BOOK_CHAPTER"].includes(b.tag));
}
function coverBlock(source: string) {
  const covers = parseBlocks(source).filter(b => b.kind === "panel" && b.tag === "COVER");
  if (covers.length !== 1 || covers[0].kind !== "panel" || readPanelAudience(covers[0].attrs) !== "public") return null;
  const block = covers[0];
  const data = parseCoverPanel(block.raw);
  return data.valid ? {block,data} : null;
}
function issueNumber(source: string): number {
  const value = coverBlock(pageTranslationSourceOnly(source))?.data.issue ?? "";
  const match = /^(?:第\s*|No\.?\s*|#\s*)?(\d+)(?:\s*号)?$/i.exec(value.trim());
  const n = Number(match?.[1]);
  return Number.isSafeInteger(n) && n > 0 ? n : 0;
}
export function nextNewsletterIssueNumber(published: readonly IssuePage[]): number {
  return Math.max(published.length, ...published.map(page => issueNumber(page.content ?? ""))) + 1;
}
export function newsletterIssueLabel(number: number): string { return `第${number}号`; }
function rewriteCover(source: string, number: number, date: string, publisher?: string): string {
  const cover=coverBlock(source);
  if (!cover) throw new Error("一般公開のCOVER PANELを1つ設定してください。");
  const {block,data}=cover;
  // Preserve existing panel attributes (pstyle etc.), typography and content.
  const serialized=serializeCoverPanel({...data,issue:newsletterIssueLabel(number),date,...(publisher ? {publisher} : {})});
  return source.slice(0, block.start) + block.raw.split(/\r?\n/,1)[0] + serialized.slice(serialized.indexOf("\n")) + source.slice(block.start + block.raw.trimEnd().length);
}
export function makeNewsletterDraft(source: string, bookId: string, number: number, sourceId?: string, bookSource?: string): string {
  let next = pageTranslationSourceOnly(source);
  if (!/^\s*\[(PAGE|PAGEINFO)(?=[:\s\]])/i.test(next)) throw new Error("通常のPAGEを選んでください。");
  if (sourceId) next = withDerivedPageOrigin(next,sourceId) ?? next;
  const parsed = parseBlocks(next);
  if (!isSingleIssuePage(next)) throw new Error("1つのPAGEを選んでください。");
  const sourceTitle=field(next,"title")||headerLines(next).lines[0].replace(/^\[[^\]]+\]\s*/,"").trim();
  const title=sourceId&&sourceTitle&&!/^第\d+号$/.test(sourceTitle)?sourceTitle:newsletterIssueLabel(number);
  next = writeFields(next,{title,visibility:"private",originBookId:bookId,authoringSet:"newsletter"});
  // A copied issue never inherits its old reservation; only the BOOK policy.
  next = writeNewsletterIssueSchedule(next,"inherit");
  // Inline PAGE title is also used by legacy readers.
  next=next.replace(/^(\[[^\]\r\n]+\])[^\r\n]*/, (_,tag)=>tag+" "+title);
  if (!parsed.some(b => b.kind==="panel" && b.tag==="COVER")) {
    const {lines,end}=headerLines(next);
    next=[...lines.slice(0,end),"",createCoverPanel(),"",...lines.slice(end)].join("\n");
  }
  // Only new drafts inherit the BOOK publisher; stamping a published issue never rewrites it.
  return rewriteCover(next,number,"",bookSource && isNewsletterBook(bookSource) ? field(bookSource,"publisher") : undefined);
}
export function stampNewsletterIssue(source:string,number:number,date:string):string {
  // Existing translation records are reconciled by the normal PAGE update API.
  const original=pageTranslationSourceOnly(source);
  const label=newsletterIssueLabel(number);
  const renamed=/^第\d+号$/.test(field(original,"title"))
    ? writeFields(original,{title:label}).replace(/^(\s*\[[^\]\r\n]+\])[^\r\n]*/,"$1 "+label)
    : original;
  return rewriteCover(renamed,number,date);
}
// Only the explicit BOOK header can supply the subscription card image.
export function newsletterBookCoverImage(source:string):string|null {
  // Keep the metadata view's existing fail-closed audience guard.
  if (/^[\t ]*\[[A-Za-z][^\]\r\n]*[\t ]audience[\t ]*=/im.test(source)) return null;
  return isNewsletterBook(source) ? safeParariUrl(field(source,"coverImage"),"image") : null;
}
export function publishedNewsletterBook(bookSource:string,page:IssuePage):string {
  if(!isNewsletterBook(bookSource)) throw new Error("NEWSLETTER設定を保存してください。");
  const outline=parseBookOutline(bookSource);
  if(outline.some(entry=>entry.id===page.id)) throw new Error("この号はすでに発行済みです。");
  const source=pageTranslationSourceOnly(page.content??"");
  if(!isSingleIssuePage(source))throw new Error("発行する号は1つの通常PAGEにしてください。");
  const cover=coverBlock(source);
  if(!cover || !cover.data.date || !issueNumber(page.content??"")) throw new Error("発行日・号数と一般公開のCOVERを確認してください。");
  const safeImage=safeParariUrl(cover.data.coverImage,"image")??"";
  // The existing public metadata format expects an absolute image URL.
  // Bundled gallery images are saved in COVER as root-relative paths.
  const image=safeImage.startsWith("/") ? new URL(safeImage,"https://www.parari.app").href : safeImage;
  return replaceBookOutline(newsletterBookHeader(bookSource,newsletterUsesLatestCover(bookSource) ? image : undefined),[{kind:"page",id:page.id},...outline]);
}
