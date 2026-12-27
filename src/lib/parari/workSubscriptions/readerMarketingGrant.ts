// src/lib/parari/workSubscriptions/readerMarketingGrant.ts
// 2026-12-28 JST — PART: explicit independent author marketing opt-in.
import "server-only";
import {createHash} from "node:crypto";
import {supabaseAdmin} from "@/lib/billing/supabaseAdmin";
import {newsletterConsentOffer} from "@/lib/parari/customerContacts/newsletterConsentServer";
import {AUTHOR_EMAIL_MARKETING_NOTICE_VERSION,verifiedEmailFingerprint} from "@/lib/parari/customerContacts/permissions";
import {subscriptionActor,subscriptionOffer} from "./offerServer";
import {isOrdinarySubscriptionSource} from "./server";
import {WORK_ID} from "./links";

export async function grantReaderMarketing(token:string,kind:"work"|"newsletter",workId:string,expectedAuthorId:string){
 if(!WORK_ID.test(workId)||!WORK_ID.test(expectedAuthorId))return false;
 const actor=await subscriptionActor(token);
 const fingerprint=actor&&verifiedEmailFingerprint(actor);
 if(!actor||!fingerprint||actor.id===expectedAuthorId)return false;
 // Only a current, positively confirmed relationship can enable marketing.
 // A stale or missing receipt is re-confirmed through the existing join page.
 if(kind==="work"){
  const offer=await subscriptionOffer(workId,token);
  if(!offer||offer.authorId!==expectedAuthorId||!offer.active||!offer.alreadySubscribed||offer.email!==actor.email)return false;
 }else{
  const result=await newsletterConsentOffer(token,workId);
  if(result.status!=="ok"||!result.offer.available||!("authorId" in result.offer)||result.offer.authorId!==expectedAuthorId
    ||!result.offer.subscribed||!result.offer.share||!result.offer.canGrant||result.offer.email!==actor.email)return false;
 }
 const {data:work,error}=await supabaseAdmin.from("parari_books").select("id,owner,content").eq("id",workId).maybeSingle();
 if(error)throw error;
 if(!work||work.owner!==expectedAuthorId||(kind==="work"&&!isOrdinarySubscriptionSource(work.content??"")))return false;
 // This RPC locks/rechecks the relationship without re-registering or changing
 // sharing receipts; audit and permission changes are atomic.
 const {data,error:rpcError}=await supabaseAdmin.rpc("parari_grant_subscription_marketing",{
  p_kind:kind,p_work_id:workId,p_reader_id:actor.id,p_expected_author_id:expectedAuthorId,
  p_source_digest:createHash("sha256").update(work.content??"","utf8").digest("hex"),
  p_email_fingerprint:fingerprint,p_notice_version:AUTHOR_EMAIL_MARKETING_NOTICE_VERSION,
 });
 if(rpcError)throw rpcError;
 return data===true;
}
