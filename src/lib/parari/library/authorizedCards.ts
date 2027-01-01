// 2027-01-01 JST | PART: LIBRARY card authorization and display projection.
// No source SSOT or new stored copy leaves this module.
import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabaseAdmin } from "@/lib/billing/supabaseAdmin";
import { protectedSubscriptionWorkIds } from "@/lib/parari/workSubscriptions/policyStore";
import { subscriptionReaderDecision } from "@/lib/parari/workSubscriptions/accessServer";
import { pageTranslationSourceOnly } from "@/lib/parari/i18n/pageTranslationSsot";
import { filterPanelAudience } from "@/lib/parari/reader/filterPanelAudience";
import { normalizeOgImageUrl } from "@/lib/parari/metadata/publicWorkMetadata";
import { parseParari } from "@/lib/parariParse";
import { isStepbookPage } from "@/lib/parari/stepbook/policy";

export const libraryUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export const libraryCardLimit = 100;
type Work = {
  id:string; owner:string; title:string|null; content:string|null;
  visibility:string|null; is_public:boolean|null; is_deleted:boolean|null;
  expires_at:string|null; application_enabled:boolean|null;
};
export type LibraryCard = {id:string;owner:string;title:string|null;cover_image:string|null};

function rows<T>(result:{data:T[]|null;error:unknown}):T[] {
  if(result.error)throw new Error("Library authorization lookup failed");
  return result.data??[];
}

// The caller-scoped client enforces the existing private shelf RLS. A submitted
// work ID alone does not permit listing it; at least one own record must exist.
export async function recordedLibraryWorkIds(db:SupabaseClient,userId:string,ids:string[]):Promise<string[]> {
  if(!ids.length)return [];
  const [activity,stars,reading,personal]=await Promise.all([
    db.from("user_bookshelf").select("book_id").eq("user_id",userId).in("type",["shelf","read_later","viewed"]).in("book_id",ids),
    db.from("parari_work_stars").select("work_id").eq("user_id",userId).in("work_id",ids),
    db.from("parari_reading_states").select("work_id").eq("user_id",userId).in("work_id",ids),
    // The inner join independently binds the shelf owner, in addition to RLS.
    db.from("user_shelf_items").select("book_id,user_shelves!inner(user_id)").eq("user_shelves.user_id",userId).in("book_id",ids),
  ]);
  const recorded=new Set([...rows(activity).map(r=>r.book_id),...rows(stars).map(r=>r.work_id),...rows(reading).map(r=>r.work_id),...rows(personal).map(r=>r.book_id)]);
  return ids.filter(id=>recorded.has(id));
}

// Subscription-only cards must also be available before the first reading.
// Receipts are private service-side records: bind to the authenticated reader
// and exact requested IDs, then enforce current whole-work access below.
export async function authorizedSubscribedLibraryWorks(db:SupabaseClient,userId:string,ids:string[]):Promise<Work[]> {
  if(!ids.length)return [];
  const result=await supabaseAdmin.from("parari_work_free_subscriptions")
    .select("work_id,author_id").eq("reader_id",userId).eq("state","active").in("work_id",ids);
  const recorded=new Map(rows(result).map(r=>[r.work_id,r.author_id]));
  const authorized=await authorizedLibraryWorks(db,userId,ids.filter(id=>recorded.has(id)));
  return authorized.filter(work=>recorded.get(work.id)===work.owner);
}

// Same whole-work boundaries as the reader: owners, exact public/unlisted IDs
// unless actively for sale, subscriber-only through the canonical digest/RPC
// grant, editors and live entitlements. Existing RLS-only membership access
// remains usable; a self-written shelf record is never a private-work grant.
export async function authorizedLibraryWorks(db:SupabaseClient,userId:string,ids:string[]):Promise<Work[]> {
  if(!ids.length)return [];
  if(ids.length>libraryCardLimit||ids.some(id=>!libraryUuid.test(id)))throw new Error("Invalid library work IDs");
  const now=new Date().toISOString();
  const [source,protectedIds,sales,editors,entitlements,scoped]=await Promise.all([
    supabaseAdmin.from("parari_books").select("id,owner,title,content,visibility,is_public,is_deleted,expires_at,application_enabled").in("id",ids),
    protectedSubscriptionWorkIds(ids),
    supabaseAdmin.from("commerce_products").select("work_id").eq("product_type","work").eq("active",true).in("work_id",ids),
    supabaseAdmin.from("parari_work_collaborators").select("work_id").eq("user_id",userId).eq("role","editor").in("work_id",ids),
    supabaseAdmin.from("commerce_entitlements").select("work_id").eq("user_id",userId).eq("status","active").in("work_id",ids).lte("starts_at",now).or(`expires_at.is.null,expires_at.gt.${now}`).or("remaining_uses.is.null,remaining_uses.gt.0"),
    db.from("parari_books").select("id").in("id",ids),
  ]);
  const saleIds=new Set(rows(sales).map(r=>r.work_id));
  const editorIds=new Set(rows(editors).map(r=>r.work_id));
  const entitlementIds=new Set(rows(entitlements).map(r=>r.work_id));
  const scopedIds=new Set(rows(scoped).map(r=>r.id));
  const permitted=await Promise.all((rows(source) as Work[]).map(async work=>{
    if(work.is_deleted || (work.expires_at && !(Date.parse(work.expires_at)>Date.parse(now))))return null;
    if(work.owner===userId)return work;
    if(protectedIds.has(work.id)){
      return await subscriptionReaderDecision(work,userId)==="subscriber"?work:null;
    }
    // A STEPBOOK child remains private even if someone has its UUID.
    if(isStepbookPage(pageTranslationSourceOnly(work.content??"")))return null;
    if(editorIds.has(work.id)||entitlementIds.has(work.id))return work;
    if(saleIds.has(work.id))return null;
    if(work.visibility==="public"||work.visibility==="unlisted")return work;
    return scopedIds.has(work.id)?work:null;
  }));
  return permitted.filter((work):work is Work=>work!==null);
}

export function projectLibraryCard(work:Work,userId:string):LibraryCard {
  const source=pageTranslationSourceOnly(work.content??"");
  // Use only the public audience projection even for a paid/subscribed reader.
  // Do not select an image from a protected paywall/test/STEPBOOK body.
  const safe=work.owner===userId?source:filterPanelAudience(source);
  let cover="";
  try {
    if(work.owner===userId||!/(?:^|\n)\s*\[(?:PAYWALL|TEST|SUBSCRIBE)(?=[:\s\]])/i.test(safe)){
      const parsed=parseParari(safe);
      cover=normalizeOgImageUrl(parsed.bookCoverImage||parsed.pages?.[0]?.imageUrl||"");
    }
    // PAGE mainImage and BOOK coverImage are explicit header fields; preserve
    // the existing public-card precedence without scanning restricted bodies.
    for(const line of safe.trimStart().split(/\r?\n/).slice(1)){
      if(!/^\s*[A-Za-z][A-Za-z0-9_-]*\s*:/.test(line))break;
      const match=line.match(/^\s*(?:coverImage|mainImage)\s*:\s*(.+)$/i);
      if(match){const explicit=normalizeOgImageUrl(match[1]);if(explicit){cover=explicit;break;}}
    }
  } catch{/* optional cover; never return raw source */}
  return {id:work.id,owner:work.owner,title:work.title,cover_image:cover||null};
}
