// Server-only canonical policy. No permission in this module grants access to a work.
import "server-only";
import {createHash} from "node:crypto";

// Existing notice already explicitly covers news/promotions from this author.
// Keep stored version and fingerprint format unchanged for prior grants.
export const AUTHOR_EMAIL_MARKETING_NOTICE_VERSION = "work-subscription-v1";
export const WORK_EMAIL_SHARE_NOTICE_VERSION = "work-subscription-v1";
export const NEWSLETTER_EMAIL_SHARE_NOTICE_VERSION = "newsletter-email-share-v1";

export type VerifiedReader = {id:string;email?:string|null;email_confirmed_at?:string|null;is_anonymous?:boolean};
export type RelationshipShareReceipt = {
  author_id:string;reader_id:string;state:string;email_fingerprint:string;
  share_notice_version:string;
};
export type AuthorMarketingReceipt = {
  author_id:string;reader_id:string;state:string;email_fingerprint:string;
  channel:string;purpose:string;notice_version:string;
};

// Auth is the only current email source. Keep prior digest encoding exactly.
export function verifiedEmailFingerprint(user:VerifiedReader):string|null {
  if(user.is_anonymous||!user.email||!user.email_confirmed_at)return null;
  return createHash("sha256").update(JSON.stringify([user.id,user.email,user.email_confirmed_at]),"utf8").digest("hex");
}

export function validAuthorMarketingGrant(currentOwner:string,user:VerifiedReader,marketing:AuthorMarketingReceipt|null):boolean {
  const fp=verifiedEmailFingerprint(user);
  return !!fp&&currentOwner!==user.id&&marketing?.state==="granted"
    &&marketing.author_id===currentOwner&&marketing.reader_id===user.id
    &&marketing.channel==="email"&&marketing.purpose==="marketing"
    &&marketing.notice_version===AUTHOR_EMAIL_MARKETING_NOTICE_VERSION
    &&marketing.email_fingerprint===fp;
}

// The caller must derive activeRelationship and currentOwner from the actual
// relationship's canonical store, never from a browser or receipt alone.
export function relationshipEmailPermissions(
  currentOwner:string,user:VerifiedReader,activeRelationship:boolean,
  receipt:RelationshipShareReceipt|null,expectedShareVersion:string,marketing:AuthorMarketingReceipt|null,
):{share:boolean;promote:boolean}{
  const fp=verifiedEmailFingerprint(user);
  const share=!!fp&&activeRelationship&&currentOwner!==user.id&&receipt?.state==="active"
    &&receipt.author_id===currentOwner&&receipt.reader_id===user.id
    &&receipt.email_fingerprint===fp&&receipt.share_notice_version===expectedShareVersion;
  return {share:!!share,promote:!!share&&validAuthorMarketingGrant(currentOwner,user,marketing)};
}
