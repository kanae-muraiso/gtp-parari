// 2026-12-26 JST | PART: Ordinary PAGE/BOOK free subscription, STEP 1.
// New server-only foundation; no public route or reader access grant yet.
import "server-only";
import { createHash } from "node:crypto";
import { supabaseAdmin } from "@/lib/billing/supabaseAdmin";
import { readPanelSet } from "@/lib/parari/authoring/panelSets";
import { isBookSsot, isReferenceBookSsot } from "@/lib/parari/book/pageRefs";
import { isContributionBook } from "@/lib/parari/book/contributions";
import { pageTranslationSourceOnly } from "@/lib/parari/i18n/pageTranslationSsot";
import { isNewsletterBook } from "@/lib/parari/newsletter/issues";
import { issueNewsletterBook } from "@/lib/parari/newsletter/subscribeSsot";
import { parseOriginBookId } from "@/lib/parari/page/lineage";
import { protectedSaleWorkIds } from "@/lib/parari/sales/server";
import { parseBlocks } from "@/lib/parari/ssot-v2/parseBlocks";
import { isStepbookBook, isStepbookPage } from "@/lib/parari/stepbook/policy";
import { readDiaryMode } from "@/lib/parari/templates/diaryTemplates";

export const WORK_SUBSCRIPTION_NOTICE_VERSION = "work-subscription-v1";
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const digest = (value:string) => createHash("sha256").update(value,"utf8").digest("hex");

type ReaderIdentity = {id:string; email?:string; email_confirmed_at?:string; is_anonymous?:boolean};
// Auth remains the only email source. The reader UUID also binds the digest to
// this account; the confirmation timestamp binds it to its verified email state.
// Never send the fingerprint to a browser or treat it as an email directory.
export function verifiedEmailFingerprint(user:ReaderIdentity):string|null {
  if (user.is_anonymous || !user.email || !user.email_confirmed_at) return null;
  return digest(JSON.stringify([user.id,user.email,user.email_confirmed_at]));
}

// Shared predicate for later server-side author projections. It deliberately
// returns no email and grants no reading rights. The owner is always resolved
// from the current work, not from the consent recipient snapshot.
type ShareReceipt = {author_id:string;reader_id:string;state:string;email_fingerprint:string};
type MarketingReceipt = ShareReceipt & {channel:string;purpose:string};
export function workSubscriptionEmailPermissions(
  currentOwner:string,user:ReaderIdentity,subscription:ShareReceipt|null,marketing:MarketingReceipt|null,
) {
  const fingerprint=verifiedEmailFingerprint(user);
  const share=!!fingerprint && subscription?.state==="active" && subscription.author_id===currentOwner
    && subscription.reader_id===user.id && subscription.email_fingerprint===fingerprint;
  const promote=share && marketing?.state==="granted" && marketing.author_id===currentOwner
    && marketing.reader_id===user.id && marketing.channel==="email" && marketing.purpose==="marketing"
    && marketing.email_fingerprint===fingerprint;
  return {share:!!share,promote:!!promote};
}

// Do not create an SSOT classifier or storage format. Use the current helpers.
// Reference books, derived pages and special modes are intentionally deferred.
export function isOrdinarySubscriptionSource(raw:string):boolean {
  const source=pageTranslationSourceOnly(raw);
  if (!source.trim() || isReferenceBookSsot(source) || isNewsletterBook(source)
    || isStepbookBook(source) || isStepbookPage(source) || isContributionBook(source)
    || readDiaryMode(source) || readPanelSet(source)==="newsletter"
    || issueNewsletterBook(source) || parseOriginBookId(source)) return false;
  const blocks=parseBlocks(source).filter(block=>block.raw.trim());
  const header=blocks[0];
  if (header?.kind!=="panel" || !["BOOK","BOOKINFO","PAGE","PAGEINFO"].includes(header.tag)) return false;
  if (blocks.some(block=>block.kind==="panel" && ["SUBSCRIBE","PAGE_REF","BOOK_CHAPTER","WEB","WEBINFO","WEBPAGE"].includes(block.tag))) return false;
  return isBookSsot(source) || (["PAGE","PAGEINFO"].includes(header.tag)
    && !blocks.slice(1).some(block=>block.kind==="panel" && ["BOOK","BOOKINFO","PAGE","PAGEINFO"].includes(block.tag)));
}

async function actor(token:string) {
  if (!token) return null;
  const {data,error}=await supabaseAdmin.auth.getUser(token);
  return error || data.user?.is_anonymous ? null : data.user;
}
type RegisterInput = {
  workId:string;
  expectedAuthorId:string; // author identified in the reader's displayed confirmation
  noticeVersion:string;
  shareEmail:boolean;
  marketingOptIn:boolean;
};
type RegisterResult = "registered"|"unauthenticated"|"unverified_email"|"invalid_confirmation"|"unavailable";

export async function registerWorkSubscription(token:string,input:RegisterInput):Promise<RegisterResult> {
  if (!input || typeof input.workId!=="string" || typeof input.expectedAuthorId!=="string"
    || !uuid.test(input.workId) || !uuid.test(input.expectedAuthorId)
    || input.shareEmail!==true || typeof input.marketingOptIn!=="boolean"
    || input.noticeVersion!==WORK_SUBSCRIPTION_NOTICE_VERSION) return "invalid_confirmation";
  const user=await actor(token);
  if (!user) return "unauthenticated";
  const fingerprint=verifiedEmailFingerprint(user);
  if (!fingerprint) return "unverified_email";
  const {data:work,error}=await supabaseAdmin.from("parari_books")
    .select("id,owner,content,visibility,is_public,is_deleted,expires_at,application_enabled")
    .eq("id",input.workId).maybeSingle();
  if (error) throw error;
  if (!work || work.owner!==input.expectedAuthorId || work.owner===user.id
    || work.is_deleted || work.application_enabled || (work.expires_at && Date.parse(work.expires_at)<=Date.now())
    || !["public","unlisted","private"].includes(work.visibility??"")
    || !isOrdinarySubscriptionSource(work.content??"")) return "unavailable";
  const {data:policy,error:policyError}=await supabaseAdmin.from("parari_work_subscription_policies")
    .select("author_id,mode,enabled").eq("work_id",work.id).maybeSingle();
  if (policyError) throw policyError;
  if (!policy?.enabled || policy.author_id!==work.owner) return "unavailable";
  if (policy.mode==="public_opt_in" ? !["public","unlisted"].includes(work.visibility??"")
    : policy.mode==="subscriber_only" ? work.visibility!=="private" || work.is_public!==false : true) return "unavailable";
  if ((await protectedSaleWorkIds([work.id])).has(work.id)) return "unavailable";
  const {data,error:registerError}=await supabaseAdmin.rpc("parari_register_work_subscription",{
    p_work_id:work.id,p_reader_id:user.id,p_expected_author_id:work.owner,
    p_source_digest:digest(work.content??""),p_email_fingerprint:fingerprint,
    p_notice_version:input.noticeVersion,p_marketing_opt_in:input.marketingOptIn,
  });
  if (registerError) throw registerError;
  return data===true?"registered":"unavailable";
}

// Cancellation and withdrawal remain available if a reader changes email;
// neither operation requires a new email-sharing consent.
export async function cancelWorkSubscription(token:string,workId:string):Promise<boolean> {
  if (typeof workId!=="string" || !uuid.test(workId)) return false;
  const user=await actor(token);
  if (!user) return false;
  const {data,error}=await supabaseAdmin.rpc("parari_cancel_work_subscription",{p_work_id:workId,p_reader_id:user.id});
  if (error) throw error;
  return data===true;
}
export async function revokeWorkMarketing(token:string,authorId:string):Promise<boolean> {
  if (typeof authorId!=="string" || !uuid.test(authorId)) return false;
  const user=await actor(token);
  if (!user) return false;
  const {data,error}=await supabaseAdmin.rpc("parari_revoke_work_marketing",{p_author_id:authorId,p_reader_id:user.id});
  if (error) throw error;
  return data===true;
}
