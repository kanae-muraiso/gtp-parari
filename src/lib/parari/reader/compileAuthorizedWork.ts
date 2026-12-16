// src/lib/parari/reader/compileAuthorizedWork.ts
// 2026-11-24 JST
// PART: Authorization-aware BOOK/PAGE_REF reader compilation
// Saved SSOT remains untouched, and source content never leaves the server.
import "server-only";
import { hasNewsletterIssueGrant, bookSubscriberGrant } from "@/lib/parari/newsletter/subscriptionsServer";
import { issueNewsletterBook } from "@/lib/parari/newsletter/subscribeSsot";
import { filterPanelAudience } from "./filterPanelAudience";
import { hasPanelAudience, type PanelAudience, type ReaderAudience } from "../ssot-v2/panelAudience";
import { pageTranslationSourceOnly } from "../i18n/pageTranslationSsot";
import { supabaseAdmin } from "@/lib/billing/supabaseAdmin";
import { protectedSaleWorkIds } from "@/lib/parari/sales/server";
import { hasEmbeddedBookPages, parseBookPageRefs, resolveBookPageRefs } from "@/lib/parari/book/pageRefs";
import { compileReaderView, type CompiledReaderView } from "./compileReaderView";
import { isContributionBook } from "@/lib/parari/book/contributions";
import { loadContributionSnapshot } from "@/lib/parari/book/contributionsServer";

type ReaderOptions = {
  pageSlug?: string | null;
  publicBasePath?: string;
  headerLogoUrl?: string | null;
  includePersonalLecture?: boolean;
  audiencePreview?: PanelAudience;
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

export async function compileAuthorizedWork(
  work: SourceWork,
  userId: string | null,
  options: ReaderOptions = {},
): Promise<AuthorizedReaderResult> {
  const original = pageTranslationSourceOnly(String(work.content ?? ""));
  // Free subscription is granted only by a server-verified BOOK relationship.
  // Login, account plans, unrelated memberships and caller-supplied roles never grant it.
  const owner = Boolean(userId && userId===work.owner);
  const audience: ReaderAudience = owner ? options.audiencePreview??"owner" : "public";
  let hasRestrictedPanels=hasPanelAudience(original);
  const directGrant = !owner && userId && work.visibility!=="membership" && hasRestrictedPanels && issueNewsletterBook(original)
    ? await hasNewsletterIssueGrant(work,userId) : false;
  const source=filterPanelAudience(original,directGrant?"subscriber":audience);
  if(isContributionBook(source)){
    if(!userId)return {reader:null,missingPageIds:[],error:true};
    // The RPC independently rechecks the private BOOK and actual collaborator grant.
    // Never accept a foreign PAGE_REF by itself, even for the host.
    const snapshot=await loadContributionSnapshot(work.id,userId);
    if(!snapshot||snapshot.owner!==work.owner)return {reader:null,missingPageIds:[],error:true};
    const entries=new Map(snapshot.entries.map(e=>[e.id,e]));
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
    return { reader: compileReaderView(source, work.id, { ...options, privateLectureOwnerId: options.includePersonalLecture && userId && userId === work.owner ? userId : undefined }), missingPageIds: [], error: false, hasRestrictedPanels };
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
    protectedIds = userId === work.owner ? new Set<string>() : await protectedSaleWorkIds(uniqueIds);
  } catch {
    return { reader: null, missingPageIds: [], error: true };
  }
  const pageContentById = new Map<string, string>();
  const bookGrant = !owner && userId && (pages??[]).some(page=>hasPanelAudience(page.content??"")&&issueNewsletterBook(pageTranslationSourceOnly(page.content??""))===work.id)
    ? await bookSubscriberGrant(work,userId) : false;
  for (const page of pages ?? []) {
    if (page.is_deleted === true || protectedIds.has(page.id) ||
        (page.expires_at && Date.parse(page.expires_at) <= Date.now())) continue;
    hasRestrictedPanels ||= hasPanelAudience(String(page.content??""));
    const pageSource=pageTranslationSourceOnly(String(page.content??""));
    const pageAudience=bookGrant&&page.visibility!=="membership"&&issueNewsletterBook(pageSource)===work.id?"subscriber":audience;
    pageContentById.set(page.id, ensurePageSsot(filterPanelAudience(pageSource,pageAudience), String(page.title ?? "")));
  }
  const missingPageIds = uniqueIds.filter(id => !pageContentById.has(id));
  const merged = resolveBookPageRefs(source, pageContentById);
  return { reader: compileReaderView(merged, work.id, options), missingPageIds, error: false, hasRestrictedPanels };
}

