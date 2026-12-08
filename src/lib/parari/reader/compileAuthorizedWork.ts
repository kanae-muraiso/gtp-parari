// src/lib/parari/reader/compileAuthorizedWork.ts
// 2026-11-24 JST
// PART: Authorization-aware BOOK/PAGE_REF reader compilation
// Saved SSOT remains untouched, and source content never leaves the server.
import "server-only";
import { splitPageTranslationSsot } from "../i18n/pageTranslationSsot";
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
};
type SourceWork = { id: string; owner: string; content: string | null };
export type AuthorizedReaderResult = {
  reader: CompiledReaderView | null;
  missingPageIds: string[];
  error: boolean;
};

function ensurePageSsot(content: string, title: string): string {
  const normalized = splitPageTranslationSsot(String(content ?? "")).source.trim();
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
  const source = splitPageTranslationSsot(String(work.content ?? "")).source;
  if(isContributionBook(source)){
    if(!userId)return {reader:null,missingPageIds:[],error:true};
    // The RPC independently rechecks the private BOOK and actual collaborator grant.
    // Never accept a foreign PAGE_REF by itself, even for the host.
    const snapshot=await loadContributionSnapshot(work.id,userId);
    if(!snapshot||snapshot.owner!==work.owner)return {reader:null,missingPageIds:[],error:true};
    const entries=new Map(snapshot.entries.map(e=>[e.id,e]));
    const refs=parseBookPageRefs(snapshot.source);
    const ordered=refs.flatMap(ref=>{const entry=entries.get(ref.id);return entry?[entry]:[];});
    const contents=new Map(ordered.map(entry=>[entry.id,splitPageTranslationSsot(entry.content).source]));
    const merged=resolveBookPageRefs(snapshot.source,contents);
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
    return { reader: compileReaderView(source, work.id, { ...options, privateLectureOwnerId: options.includePersonalLecture && userId && userId === work.owner ? userId : undefined }), missingPageIds: [], error: false };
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
  for (const page of pages ?? []) {
    if (page.is_deleted === true || protectedIds.has(page.id) ||
        (page.expires_at && Date.parse(page.expires_at) <= Date.now())) continue;
    pageContentById.set(page.id, ensurePageSsot(String(page.content ?? ""), String(page.title ?? "")));
  }
  const missingPageIds = uniqueIds.filter(id => !pageContentById.has(id));
  const merged = resolveBookPageRefs(source, pageContentById);
  return { reader: compileReaderView(merged, work.id, options), missingPageIds, error: false };
}

