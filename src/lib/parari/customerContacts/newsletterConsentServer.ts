import "server-only";
import {createHash} from "node:crypto";
import {supabaseAdmin} from "@/lib/billing/supabaseAdmin";
import {availableNewsletterBook,newsletterReaderAudience,subscriptionTable} from "@/lib/parari/newsletter/subscriptionsServer";
import {isNewsletterBook,newsletterAllowsFreeSubscription} from "@/lib/parari/newsletter/issues";
import {newsletterUuid} from "@/lib/parari/newsletter/subscribeSsot";
import {subscriptionActor} from "@/lib/parari/workSubscriptions/offerServer";
import {AUTHOR_EMAIL_MARKETING_NOTICE_VERSION,NEWSLETTER_EMAIL_SHARE_NOTICE_VERSION,verifiedEmailFingerprint,
  validAuthorMarketingGrant,relationshipEmailPermissions,type VerifiedReader,type AuthorMarketingReceipt} from "./permissions";

export type NewsletterReceipt = {
  user_id:string;share_author_id:string|null;share_notice_version:string|null;
  share_email_fingerprint:string|null;share_consented_at:string|null;share_revoked_at:string|null;
};
export const newsletterReceiptFields="user_id,share_author_id,share_notice_version,share_email_fingerprint,share_consented_at,share_revoked_at";

// This adapter requires a live newsletter relationship as well as the exact
// reader-consented recipient. Never infer consent from a paid contract/email.
export function newsletterContactPermissions(currentOwner:string,user:VerifiedReader,activeRelationship:boolean,receipt:NewsletterReceipt|null,marketing:AuthorMarketingReceipt|null) {
  return relationshipEmailPermissions(currentOwner,user,activeRelationship,receipt?.share_author_id&&receipt.share_notice_version&&receipt.share_email_fingerprint&&receipt.share_consented_at?{
    author_id:receipt.share_author_id,reader_id:receipt.user_id,state:receipt.share_revoked_at?"revoked":"active",
    email_fingerprint:receipt.share_email_fingerprint,share_notice_version:receipt.share_notice_version,
  }:null,NEWSLETTER_EMAIL_SHARE_NOTICE_VERSION,marketing);
}

async function ownReceipt(bookId:string,readerId:string):Promise<NewsletterReceipt|null>{
  const {data,error}=await supabaseAdmin.from(subscriptionTable).select(newsletterReceiptFields).eq("book_id",bookId).eq("user_id",readerId).maybeSingle();
  if(error)throw error;
  return data;
}
async function ownerName(authorId:string){
  const {data,error}=await supabaseAdmin.from("profiles").select("display_name,username").eq("user_id",authorId).maybeSingle();
  if(error)throw error;
  return (String(data?.display_name??"").trim()||String(data?.username??"").trim()).slice(0,200);
}
async function currentNewsletter(bookId:string){
  const book=await availableNewsletterBook(bookId);
  return book&&isNewsletterBook(book.content??"")?book:null;
}
async function marketingReceipt(owner:string,reader:string):Promise<AuthorMarketingReceipt|null>{
  const {data,error}=await supabaseAdmin.from("parari_author_contact_permissions")
    .select("author_id,reader_id,state,channel,purpose,notice_version,email_fingerprint")
    .eq("author_id",owner).eq("reader_id",reader).eq("channel","email").eq("purpose","marketing").maybeSingle();
  if(error)throw error;
  return data;
}

// Returns only the authenticated reader's own current email and permissions.
// Author-side projection is separate and has its own owner scope.
export async function newsletterConsentOffer(token:string|null,bookId:string){
  if(!newsletterUuid.test(bookId))return {status:"invalid"} as const;
  const user=await subscriptionActor(token);if(!user)return {status:"unauthenticated"} as const;
  const [book,receipt]=await Promise.all([currentNewsletter(bookId),ownReceipt(bookId,user.id)]);
  const canRevoke=!!receipt?.share_consented_at&&!receipt.share_revoked_at;
  if(!book||book.owner===user.id){
    return {status:"ok",offer:{available:false,subscribed:false,paid:false,canRevoke,share:false,marketingGranted:false,canJoin:false,canGrant:false}} as const;
  }
  const [authorName,audience,marketing]=await Promise.all([ownerName(book.owner),newsletterReaderAudience(book,user.id),marketingReceipt(book.owner,user.id)]);
  const verified=!!verifiedEmailFingerprint(user);
  const active=!!receipt&&audience!=="public";
  const permissions=newsletterContactPermissions(book.owner,user,active,receipt,marketing);
  return {status:"ok",offer:{
    available:!!authorName,bookId:book.id,title:String(book.title??"").slice(0,300),
    authorId:book.owner,authorName,email:verified?user.email??null:null,
    shareNoticeVersion:NEWSLETTER_EMAIL_SHARE_NOTICE_VERSION,marketingNoticeVersion:AUTHOR_EMAIL_MARKETING_NOTICE_VERSION,
    subscribed:active,paid:audience==="paid",share:permissions.share,promote:permissions.promote,marketingGranted:validAuthorMarketingGrant(book.owner,user,marketing),
    canJoin:!!authorName&&verified&&newsletterAllowsFreeSubscription(book.content??""),canGrant:!!authorName&&verified&&active,canRevoke,
  }} as const;
}

type Input={action?:unknown;bookId?:unknown;confirmed?:unknown;expectedAuthorId?:unknown;shareEmail?:unknown;
  shareNoticeVersion?:unknown;marketingOptIn?:unknown;marketingNoticeVersion?:unknown;expectedEmail?:unknown};
export async function updateNewsletterConsent(token:string|null,input:unknown):Promise<string>{
  const v=input as Input|null;
  if(!v||typeof v.bookId!=="string"||!newsletterUuid.test(v.bookId)||v.confirmed!==true
     ||(v.action!=="join"&&v.action!=="grant"&&v.action!=="revoke"))return "invalid";
  const user=await subscriptionActor(token);if(!user)return "unauthenticated";
  const params={p_action:v.action,p_book_id:v.bookId,p_reader_id:user.id,p_expected_author_id:null as string|null,
    p_source_digest:null as string|null,p_email_fingerprint:null as string|null,p_share_notice_version:null as string|null,
    p_marketing_opt_in:false,p_marketing_notice_version:null as string|null};
  if(v.action!=="revoke"){
    if(typeof v.expectedAuthorId!=="string"||!newsletterUuid.test(v.expectedAuthorId)||v.shareEmail!==true
      ||v.shareNoticeVersion!==NEWSLETTER_EMAIL_SHARE_NOTICE_VERSION||typeof v.marketingOptIn!=="boolean"
      ||(v.marketingOptIn&&v.marketingNoticeVersion!==AUTHOR_EMAIL_MARKETING_NOTICE_VERSION))return "invalid";
    const fp=verifiedEmailFingerprint(user);if(!fp)return "unverified";
    // Consent applies only to the email actually displayed at confirmation.
    if(typeof v.expectedEmail!=="string"||v.expectedEmail!==user.email)return "unavailable";
    const book=await currentNewsletter(v.bookId);
    if(!book||book.owner!==v.expectedAuthorId||book.owner===user.id||!(await ownerName(book.owner)))return "unavailable";
    if(v.action==="join"&&!newsletterAllowsFreeSubscription(book.content??""))return "unavailable";
    if(v.action==="grant"&&await newsletterReaderAudience(book,user.id)==="public")return "unavailable";
    Object.assign(params,{p_expected_author_id:book.owner,p_source_digest:createHash("sha256").update(book.content??"","utf8").digest("hex"),
      p_email_fingerprint:fp,p_share_notice_version:NEWSLETTER_EMAIL_SHARE_NOTICE_VERSION,p_marketing_opt_in:v.marketingOptIn,
      p_marketing_notice_version:v.marketingOptIn?AUTHOR_EMAIL_MARKETING_NOTICE_VERSION:null});
  }
  const {data,error}=await supabaseAdmin.rpc("parari_newsletter_contact_consent",params);
  if(error)throw error;
  return ["saved","revoked","invalid","unavailable","limit"].includes(data)?data:"unavailable";
}
