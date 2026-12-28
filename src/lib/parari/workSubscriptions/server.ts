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
import { acceptsNewWorkSubscription,isLegacyPublicSubscription } from "./enrollmentPolicy";

import {
  WORK_EMAIL_SHARE_NOTICE_VERSION, verifiedEmailFingerprint, relationshipEmailPermissions,
  type VerifiedReader, type RelationshipShareReceipt, type AuthorMarketingReceipt,
} from "@/lib/parari/customerContacts/permissions";
export {verifiedEmailFingerprint};
export const WORK_SUBSCRIPTION_NOTICE_VERSION = WORK_EMAIL_SHARE_NOTICE_VERSION;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const digest = (value:string) => createHash("sha256").update(value,"utf8").digest("hex");

// Keep the established ordinary-work adapter and API; the shared predicate
// does not alter the subscriber's reading grant or any stored receipt.
export function workSubscriptionEmailPermissions(
  currentOwner:string,user:VerifiedReader,subscription:RelationshipShareReceipt|null,marketing:AuthorMarketingReceipt|null,
) {
  return relationshipEmailPermissions(currentOwner,user,subscription?.state==="active",subscription,WORK_SUBSCRIPTION_NOTICE_VERSION,marketing);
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
  expectedEmail?:string; // new clients bind the confirmation to the displayed verified address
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
  if (input.expectedEmail!==undefined && input.expectedEmail!==user.email) return "invalid_confirmation";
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
  const acceptsNew=acceptsNewWorkSubscription(work,policy);
  const legacy=isLegacyPublicSubscription(work,policy);
  if(!acceptsNew&&!legacy)return "unavailable";
  if(legacy){
    const {data:prior,error}=await supabaseAdmin.from("parari_work_free_subscriptions")
      .select("author_id,state").eq("work_id",work.id).eq("reader_id",user.id).maybeSingle();
    if(error)throw error;
    if(prior?.state!=="active"||prior.author_id!==work.owner)return "unavailable";
  }
  if ((await protectedSaleWorkIds([work.id])).has(work.id)) return "unavailable";
  const {data,error:registerError}=await supabaseAdmin.rpc(legacy?"parari_reconfirm_legacy_work_subscription":"parari_register_work_subscription",{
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
