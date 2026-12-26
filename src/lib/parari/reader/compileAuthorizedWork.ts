// src/lib/parari/reader/compileAuthorizedWork.ts
// 2026-11-24 JST
// PART: Authorization-aware BOOK/PAGE_REF reader compilation
// Saved SSOT remains untouched, and source content never leaves the server.
import "server-only";
import {isStepbookBook,isStepbookPage} from "@/lib/parari/stepbook/policy";
import {courseWork,loadCourse,courseState,stepReaderSource} from "@/lib/parari/stepbook/server";
import {isNewsletterBook,newsletterAllowsSubscription,newsletterSubscriptionVisibility,readNewsletterReaderPolicy} from "@/lib/parari/newsletter/issues";
import {readerReceipts} from "@/lib/parari/newsletter/readingStatusServer";
import {issueStatus} from "@/lib/parari/newsletter/readingStatus";
import { newsletterIssueAudience, newsletterBookAudience, newsletterInvitationState } from "@/lib/parari/newsletter/subscriptionsServer";
import { issueNewsletterBook, parseSubscribePanel, resolveSubscribeBook, serializeSubscribePanel } from "@/lib/parari/newsletter/subscribeSsot";
import { filterPanelAudience } from "./filterPanelAudience";
import { hasPanelAudience, type PanelAudience, type ReaderAudience } from "../ssot-v2/panelAudience";
import { pageTranslationSourceOnly } from "../i18n/pageTranslationSsot";
import { supabaseAdmin } from "@/lib/billing/supabaseAdmin";
import { subscriptionReaderDecision } from "@/lib/parari/workSubscriptions/accessServer";
import { protectedSubscriptionWorkIds } from "@/lib/parari/workSubscriptions/policyStore";
import { protectedSaleWorkIds } from "@/lib/parari/sales/server";
import { hasEmbeddedBookPages, isReferenceBookSsot, parseBookPageRefs, resolveBookPageRefs } from "@/lib/parari/book/pageRefs";
import { parseBlocks } from "../ssot-v2/parseBlocks";
import { signPhotoDiaryReader } from "@/lib/parari/photoDiary/server";
import { compileReaderView, type CompiledReaderView } from "./compileReaderView";
import { isContributionBook } from "@/lib/parari/book/contributions";
import { loadContributionSnapshot } from "@/lib/parari/book/contributionsServer";

type ReaderOptions = {
  pageSlug?: string | null;
  publicBasePath?: string;
  headerLogoUrl?: string | null;
  includePersonalLecture?: boolean;
  audiencePreview?: PanelAudience;
  newsletterTest?: boolean;
  collectTest?:(test:import("@/lib/parari/test/ssot").TestData,sheetId:string)=>void;
};
type SourceWork = { id: string; owner: string; content: string | null; visibility?: string|null };
export type AuthorizedReaderResult = {
  reader: CompiledReaderView | null;
  missingPageIds: string[];
  error: boolean;
  hasRestrictedPanels?: boolean;
};

function ensurePageSsot(content: string, title: string): string {
  const normalized = pageTranslationSourceOnly(String(content ?? "")).trim();
  // Attribute-bearing PAGE headers are valid, including pstyle.
  // Reuse the established header detector instead of injecting a duplicate.
  if (hasEmbeddedBookPages(normalized)) return normalized;
  return ["[PAGE]", "title: " + (title.replace(/\r?\n/g, " ").trim() || "無題のPAGE"), "", normalized].join("\n");
}

async function compileAuthorizedWorkInternal(
  work: SourceWork,
  userId: string | null,
  options: ReaderOptions = {},
): Promise<AuthorizedReaderResult> {
  const original = pageTranslationSourceOnly(String(work.content ?? ""));
  // Use the original reference BOOK, before PAGE_REFs are expanded. This is
  // only a reader display preference; it must not grant access or change SSOT.
  const newsletterBook = isNewsletterBook(original);
  function applyNewsletterReadingMode(reader: CompiledReaderView | null) {
    if (newsletterBook && reader?.document.format === "book") {
      reader.document.book.newsletterMode = true;
      reader.document.book.defaultReadingMode = "paged";
      reader.document.book.physicalPagination = false;
    }
    return reader;
  }
  // Free subscription is granted only by a server-verified BOOK relationship.
  // Login, account plans, unrelated memberships and caller-supplied roles never grant it.
  const owner = Boolean(userId && userId===work.owner);
  const audience: ReaderAudience = options.newsletterTest ? "subscriber" : owner ? options.audiencePreview??"owner" : "public";
  let hasRestrictedPanels=hasPanelAudience(original);
  const directGrant = !options.newsletterTest && !owner && userId && work.visibility!=="membership" && hasRestrictedPanels && issueNewsletterBook(original)
    ? await newsletterIssueAudience(work,userId) : "public";
  const source=filterPanelAudience(original,directGrant!=="public"?directGrant:audience);
  const currentBookId=isReferenceBookSsot(original)?work.id:null;
  const states = new Map<string,Promise<"hide"|"upgrade"|"show">>();
  async function hideSubscribed(source:string,bookId:string|null):Promise<string> {
    if(!/^[ \t]*\[SUBSCRIBE(?=[:\s\]])/im.test(source))return source;
    const edits:{start:number;end:number;replacement?:string}[]=[];
    for (const block of parseBlocks(source)) {
      if(block.kind!=="panel"||block.tag!=="SUBSCRIBE")continue;
      if(options.newsletterTest){edits.push(block);continue;}
      const target=resolveSubscribeBook(parseSubscribePanel(block.raw),bookId);
      if(!target){edits.push(block);continue;}
      if(!userId)continue;
      // The owner-only audience preview simulates subscription to this BOOK.
      if(owner&&options.audiencePreview){
        if(target===bookId&&options.audiencePreview!=="public")edits.push(block);
        continue;
      }
      if(!states.has(target))states.set(target,newsletterInvitationState(userId,target).catch(()=>"hide" as const));
      const state=await states.get(target);
      if(state==="hide")edits.push(block);
      // Free subscribers see the upgrade action, never the non-subscriber
      // promotional manuscript or nested TEXT. The saved SSOT is untouched.
      else if(state==="upgrade"){
        const safe=serializeSubscribePanel({...parseSubscribePanel(block.raw),description:"",bodySsot:""});
        edits.push({...block,replacement:block.raw.split(/\r?\n/,1)[0]+safe.slice(safe.indexOf("\n"))+"\n\n"});
      }
    }
    for(const e of edits.reverse())source=source.slice(0,e.start)+(e.replacement??"")+source.slice(e.end);
    return source;
  }
  // STEPBOOK is the same BOOK/PAGE_REF reader with an authorization-aware
  // projection. Never resolve a locked PAGE into a client-side hidden sheet.
  if(isStepbookPage(original)&&userId!==work.owner)return {reader:null,missingPageIds:[],error:true};
  if(isStepbookBook(original)){
    try{
      const row=await courseWork(work.id);
      if(!row||row.owner!==work.owner||pageTranslationSourceOnly(row.content??"")!==original)return {reader:null,missingPageIds:[],error:true};
      const course=await loadCourse(row);if(!course)return {reader:null,missingPageIds:[],error:true};
      const state=await courseState(course,options.audiencePreview?null:userId);
      const contents=new Map<string,string>(),ordered:typeof state.steps=[];
      for(const step of state.steps){
        if(!step.unlocked)continue;
        const page=course.pages.find(p=>p.id===step.pageId)!;
        const projected=stepReaderSource(page,step,state.owner);
        if(!projected){step.unlocked=false;step.complete=false;delete step.revision;continue;}
        contents.set(page.id,ensurePageSsot(await hideSubscribed(projected.body,work.id),page.title??"STEP "+step.number));
        step.quiz=projected.quiz;ordered.push(step);
      }
      const reader=compileReaderView(resolveBookPageRefs(original,contents),work.id,options);
      if(!reader||ordered.length!==reader.document.book.pageSheets.length)return {reader:null,missingPageIds:[],error:true};
      ordered.forEach((step,i)=>step.sheetId=reader.document.book.pageSheets[i].id);
      reader.stepbook=state;
      reader.document.book.physicalPagination=false;
      return {reader,missingPageIds:[],error:false};
    }catch{return {reader:null,missingPageIds:[],error:true};}
  }

  if(isContributionBook(source)){
    if(!userId)return {reader:null,missingPageIds:[],error:true};
    // The RPC independently rechecks the private BOOK and actual collaborator grant.
    // Never accept a foreign PAGE_REF by itself, even for the host.
    const snapshot=await loadContributionSnapshot(work.id,userId);
    if(!snapshot||snapshot.owner!==work.owner)return {reader:null,missingPageIds:[],error:true};
    const protectedEntries=userId===work.owner?new Set<string>():await protectedSubscriptionWorkIds(snapshot.entries.map(e=>e.id));
    const entries=new Map(snapshot.entries.filter(e=>!protectedEntries.has(e.id)).map(e=>[e.id,e]));
    const refs=parseBookPageRefs(snapshot.source);
    const ordered=refs.flatMap(ref=>{const entry=entries.get(ref.id);return entry?[entry]:[];});
    const contents=new Map(ordered.map(entry=>[entry.id,filterPanelAudience(pageTranslationSourceOnly(entry.content),"public")]));
    const merged=resolveBookPageRefs(filterPanelAudience(snapshot.source,audience),contents);
    const reader=compileReaderView(merged,work.id,{...options,privateLectureOwnerId:undefined});
    if(!reader)return {reader:null,missingPageIds:[],error:true};
    // The safe projection may not contain raw SSOT or unverified names.
    if(ordered.length && reader.document.book.pageSheets.length!==ordered.length)return {reader:null,missingPageIds:[],error:true};
    const names=new Map(reader.document.book.pageSheets.map((sheet,i)=>[sheet.id,ordered[i]?.authorName]));
    for(const sheet of [...reader.document.book.sheets,...reader.document.book.pageSheets])if(names.get(sheet.id))sheet.contributionAuthor=names.get(sheet.id);
    return {reader,missingPageIds:refs.filter(ref=>!entries.has(ref.id)).map(ref=>ref.id),error:false};
  }
  const refs = parseBookPageRefs(source);
  if (!refs.length) {
    return { reader: applyNewsletterReadingMode(compileReaderView(await hideSubscribed(source,currentBookId), work.id, { ...options, privateLectureOwnerId: options.includePersonalLecture && userId && userId === work.owner ? userId : undefined })), missingPageIds: [], error: false, hasRestrictedPanels };
  }
  const uniqueIds = [...new Set(refs.map(ref => ref.id))];
  if (uniqueIds.length > 300) return { reader: null, missingPageIds: uniqueIds, error: true };

  const {data: pages, error} = await supabaseAdmin
    .from("parari_books")
    .select("id,owner,title,content,visibility,is_public,is_deleted,expires_at")
    .in("id", uniqueIds).eq("owner", work.owner);
  if (error) return { reader: null, missingPageIds: [], error: true };

  // A paid PAGE remains protected even if its parent BOOK is available.
  let protectedIds: Set<string>;
  try {
    protectedIds = userId === work.owner ? new Set<string>() : new Set([
      ...await protectedSaleWorkIds(uniqueIds), ...await protectedSubscriptionWorkIds(uniqueIds),
    ]);
  } catch {
    return { reader: null, missingPageIds: [], error: true };
  }
  const pageContentById = new Map<string, string>();
  const bookGrant = !owner && userId && currentBookId && (pages??[]).some(page=>hasPanelAudience(page.content??""))
    ? await newsletterBookAudience(work,userId) : "public";
  for (const page of pages ?? []) {
    if (page.is_deleted === true || protectedIds.has(page.id) ||
        (page.expires_at && Date.parse(page.expires_at) <= Date.now())) continue;
    hasRestrictedPanels ||= hasPanelAudience(String(page.content??""));
    const pageSource=pageTranslationSourceOnly(String(page.content??""));
    if(isStepbookPage(pageSource)&&!owner)continue;
    const pageAudience=bookGrant!=="public"&&page.visibility!=="membership"?bookGrant:audience;
    pageContentById.set(page.id, ensurePageSsot(await hideSubscribed(filterPanelAudience(pageSource,pageAudience),currentBookId), String(page.title ?? "")));
  }
  const missingPageIds = uniqueIds.filter(id => !pageContentById.has(id));
  const merged = resolveBookPageRefs(source, pageContentById);
  const reader=applyNewsletterReadingMode(compileReaderView(merged, work.id, options));
  // Bind real PAGE_REF IDs to projected sheets only after saved SSOT authorization.
  // Never infer issue identity from generated page numbers or titles.
  if(reader&&userId&&!options.newsletterTest&&!options.audiencePreview&&newsletterSubscriptionVisibility(original,work.visibility)&&newsletterBook&&newsletterAllowsSubscription(original)){
    try{
      if(await newsletterBookAudience(work,userId)!=="public"){
        const ordered=refs.filter(ref=>pageContentById.has(ref.id));
        if(ordered.length===reader.document.book.pageSheets.length){
          const receipts=await readerReceipts(work.id,userId);
          const confirmation=readNewsletterReaderPolicy(original).readConfirmation;
          reader.newsletterReading=Object.fromEntries(reader.document.book.pageSheets.flatMap((sheet,index)=>{
            const ref=ordered[index],page=pages?.find(row=>row.id===ref.id);
            return page&&page.visibility!=="membership"?[[sheet.id,{issueId:ref.id,status:issueStatus(ref.id,ordered.find(ref=>pages?.some(page=>page.id===ref.id&&page.visibility!=="membership"))?.id,receipts.get(ref.id),confirmation),confirmation}]]:[];
          }));
        }
      }
    }catch{/* reading activity must not impede the existing reader */}
  }
  return { reader, missingPageIds, error: false, hasRestrictedPanels };
}


// Only the already-authorized, audience-filtered rendering projection is signed.
export async function compileAuthorizedWork(work:SourceWork,userId:string|null,options:ReaderOptions={}):Promise<AuthorizedReaderResult>{
  // Defense in depth for every caller, including legacy and future reader routes.
  // The ordinary work authorization stays with the existing caller.
  try {
    const decision=await subscriptionReaderDecision(work,userId);
    if(decision==="locked"||decision==="denied")return {reader:null,missingPageIds:[],error:true};
  }catch{return {reader:null,missingPageIds:[],error:true};}
  const result=await compileAuthorizedWorkInternal(work,userId,options);
  if(result.reader)await signPhotoDiaryReader(result.reader,work.owner);
  return result;
}
