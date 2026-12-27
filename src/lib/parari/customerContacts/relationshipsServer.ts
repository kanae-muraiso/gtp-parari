// 2026-12-27 JST — PART: author-scoped, read-only relationship projection.
// No new customer table, marketing grants, snapshots, or access rights.
import "server-only";
import {supabaseAdmin as db} from "@/lib/billing/supabaseAdmin";
import {subscriptionActor} from "@/lib/parari/workSubscriptions/offerServer";
import {WORK_ID} from "@/lib/parari/workSubscriptions/links";
import {availableNewsletterBook,newsletterReaderAudience,subscriptionTable} from "@/lib/parari/newsletter/subscriptionsServer";
import {isNewsletterBook} from "@/lib/parari/newsletter/issues";
import {newsletterContactPermissions,newsletterReceiptFields,type NewsletterReceipt} from "./newsletterConsentServer";
import {NEWSLETTER_EMAIL_SHARE_NOTICE_VERSION,verifiedEmailFingerprint,type VerifiedReader,type AuthorMarketingReceipt} from "./permissions";
import {CONTACT_RELATION_PAGE_SIZE as PAGE,RELATION_KINDS,type RelationKind,type RelationshipPage,type NewsletterContact,type ApplicationContact,type CommerceContact} from "./relationshipTypes";

function checkCount(count:number|null|undefined){if(typeof count!=="number")throw Error("count unavailable");return count}
type Candidate=NewsletterReceipt&{created_at:string};
type Product={id:string;name:string;owner_user_id:string;billing_interval:string};
const cut=(v:unknown)=>String(v??"").slice(0,300);
const batched=async<T,R>(items:T[],f:(item:T)=>Promise<R>)=>{
 const result:R[]=[];
 for(let i=0;i<items.length;i+=5)result.push(...await Promise.all(items.slice(i,i+5).map(f)));
 return result;
};
// Internal server adapters; caller must supply the authenticated author ID.
export async function ownedNewsletter(id:string,author:string){
 // Author authorization precedes any subscriber query or Auth lookup.
 const {data,error}=await db.from("parari_books").select("id,owner").eq("id",id).eq("owner",author).maybeSingle();
 if(error)throw error;
 if(!data||data.owner!==author)return null;
 const book=await availableNewsletterBook(id);
 return book&&book.owner===author&&isNewsletterBook(book.content??"")?book:null;
}
export async function ownedApplication(id:string,author:string){
 const {data,error}=await db.from("applications").select("id,owner_user_id,title,class_event_school_id")
   .eq("id",id).eq("owner_user_id",author).is("class_event_school_id",null).maybeSingle();
 if(error)throw error;
 // CLASS-specific attendance/admissions stay in their own authorized surface.
 return data&&data.owner_user_id===author&&data.class_event_school_id===null?{id:data.id,title:cut(data.title)}:null;
}
export async function ownedProduct(id:string,author:string,kind:"purchase"|"contract"):Promise<Product|null>{
 const {data,error}=await db.from("commerce_products").select("id,owner_user_id,name,billing_interval")
  .eq("id",id).eq("owner_user_id",author).eq("billing_interval",kind==="purchase"?"one_time":"monthly").maybeSingle();
 if(error)throw error;
 return data&&data.owner_user_id===author&&data.billing_interval===(kind==="purchase"?"one_time":"monthly")?data:null;
}
const candidates=(id:string,author:string,withCount=false)=>db.from(subscriptionTable)
 .select(newsletterReceiptFields+",created_at",withCount?{count:"exact"}:undefined)
 .eq("book_id",id).eq("share_author_id",author).eq("share_notice_version",NEWSLETTER_EMAIL_SHARE_NOTICE_VERSION)
 .not("share_consented_at","is",null).is("share_revoked_at",null);
async function scopedIdentity(id:string):Promise<VerifiedReader|null>{
 const {data,error}=await db.auth.admin.getUserById(id);
 if(error){if(error.status===404||error.code==="user_not_found")return null;throw error}
 return data.user?.id===id&&verifiedEmailFingerprint(data.user)?data.user:null;
}
async function newsletterPage(id:string,author:string,offset:number):Promise<RelationshipPage|null>{
 const book=await ownedNewsletter(id,author);if(!book)return null;
 const first=await candidates(id,author,true).order("created_at",{ascending:false}).order("user_id").range(offset,offset+PAGE-1);
 if(first.error)throw first.error;
 const total=checkCount(first.count);
 const initial=(first.data??[]) as unknown as Candidate[];
 const ids=initial.map(r=>r.user_id);
 // No legacy/no-consent subscriber IDs are looked up in Auth, even on the server.
 const identities=new Map((await batched(ids,async readerId=>[readerId,await scopedIdentity(readerId)] as const)).filter((x):x is readonly [string,VerifiedReader]=>!!x[1]));
 const currentBook=await ownedNewsletter(id,author);if(!currentBook)return null;
 const activeIds=[...identities.keys()];
 const audiences=new Map(await batched(activeIds,async readerId=>[readerId,await newsletterReaderAudience(currentBook,readerId)] as const));
 // Re-read consent receipts and author-wide marketing after the slower Auth/
 // paid entitlement checks. No CSV, no historical email, no user directory.
 const [current,permissions]=activeIds.length?await Promise.all([
  candidates(id,author).in("user_id",activeIds),
  db.from("parari_author_contact_permissions").select("author_id,reader_id,channel,purpose,state,notice_version,email_fingerprint")
   .eq("author_id",author).eq("channel","email").eq("purpose","marketing").in("reader_id",activeIds),
 ]):[{data:[],error:null},{data:[],error:null}];
 if(current.error||permissions.error)throw current.error??permissions.error;
 const receiptById=new Map(((current.data??[]) as unknown as Candidate[]).map(r=>[r.user_id,r]));
 const marketingById=new Map(((permissions.data??[]) as AuthorMarketingReceipt[]).map(r=>[r.reader_id,r]));
 const rows:NewsletterContact[]=[];
 for(const readerId of ids){
  const user=identities.get(readerId),receipt=receiptById.get(readerId),tier=audiences.get(readerId);
  if(!user||!receipt||!tier||tier==="public")continue;
  const allow=newsletterContactPermissions(author,user,true,receipt,marketingById.get(readerId)??null);
  if(!allow.share||!user.email)continue;
  rows.push({kind:"newsletter",readerId,email:user.email,registeredAt:receipt.created_at,tier:tier==="paid"?"paid":"free",marketing:allow.promote?"allowed":"not_allowed"});
 }
 // Discard projections immediately if the publication or its owner changed.
 const final=await ownedNewsletter(id,author);
 if(!final||final.content!==currentBook.content)return null;
 return {kind:"newsletter",source:{id,title:cut(final.title)},offset,pageSize:PAGE,candidateTotal:total,rows};
}
export async function applicationPage(id:string,author:string,offset:number):Promise<RelationshipPage|null>{
 const source=await ownedApplication(id,author);if(!source)return null;
 const q=await db.from("application_entries").select("id,user_id,status,payment_status,created_at",{count:"exact"})
  .eq("application_id",id).order("created_at",{ascending:false}).order("id").range(offset,offset+PAGE-1);
 if(q.error)throw q.error;
 // Guest records remain separate by entry ID. Do not infer identity from email.
 const rows:ApplicationContact[]=(q.data??[]).map(r=>({kind:"application",recordId:r.id,readerId:r.user_id??null,status:r.status,paymentStatus:r.payment_status,registeredAt:r.created_at,contactPurpose:"application_only"}));
 const final=await ownedApplication(id,author);if(!final)return null;
 return {kind:"application",source:final,offset,pageSize:PAGE,candidateTotal:checkCount(q.count),rows};
}
// Status is a transaction fact; a current entitlement is an independent fact.
// This does not grant access and never replaces the canonical reader checks.
export function entitlementIsCurrent(row:{status:string;starts_at:string;expires_at:string|null},now:number){
 return row.status==="active"&&Number.isFinite(Date.parse(row.starts_at))&&Date.parse(row.starts_at)<=now&&
  (row.expires_at===null||(Number.isFinite(Date.parse(row.expires_at))&&Date.parse(row.expires_at)>now));
}
type PurchaseRow={id:string;buyer_user_id:string;status:string;created_at:string;completed_at:string|null};
type ContractRow={id:string;buyer_user_id:string;status:string;created_at:string;last_payment_at:string;provider_subscription_id:string|null};
type Entitlement={user_id:string;source_purchase_id:string|null;source_subscription_id:string|null;status:string;starts_at:string;expires_at:string|null};
export async function commercePage(id:string,author:string,kind:"purchase"|"contract",offset:number):Promise<RelationshipPage|null>{
 const product=await ownedProduct(id,author,kind);if(!product)return null;
 // Incomplete/abandoned checkout attempts are not customers.
 const result=kind==="purchase"?await db.from("commerce_purchases").select("id,buyer_user_id,status,created_at,completed_at",{count:"exact"})
  .eq("product_id",id).eq("owner_user_id",author).in("status",["paid","refunded"]).order("created_at",{ascending:false}).order("id").range(offset,offset+PAGE-1):
  await db.from("commerce_subscriptions").select("id,buyer_user_id,status,created_at,last_payment_at,provider_subscription_id",{count:"exact"})
   .eq("product_id",id).eq("owner_user_id",author).not("last_payment_at","is",null).order("created_at",{ascending:false}).order("id").range(offset,offset+PAGE-1);
 if(result.error)throw result.error;
 const history=(result.data??[]) as (PurchaseRow|ContractRow)[];
 const sourceKeys=[...new Set(history.flatMap(r=>kind==="purchase"?[r.id]:"provider_subscription_id" in r&&r.provider_subscription_id?[r.provider_subscription_id]:[]))];
 const ent=sourceKeys.length?await db.from("commerce_entitlements").select("user_id,source_purchase_id,source_subscription_id,status,starts_at,expires_at")
  .eq("product_id",id).in(kind==="purchase"?"source_purchase_id":"source_subscription_id",sourceKeys).eq("status","active"):{data:[],error:null};
 if(ent.error)throw ent.error;
 const now=Date.now();
 const rows:CommerceContact[]=history.map(r=>{
  const key=kind==="purchase"?r.id:"provider_subscription_id" in r?r.provider_subscription_id:null;
  const active=!!key&&((ent.data??[]) as Entitlement[]).some(e=>e.user_id===r.buyer_user_id&&
    (kind==="purchase"?e.source_purchase_id:e.source_subscription_id)===key&&entitlementIsCurrent(e,now));
  return {kind,recordId:r.id,readerId:r.buyer_user_id,status:r.status,registeredAt:r.created_at,
   confirmedAt:"completed_at" in r?r.completed_at:r.last_payment_at,entitlementActive:active,contactPurpose:"transaction_only"};
 });
 const final=await ownedProduct(id,author,kind);if(!final)return null;
 return {kind,source:{id,title:cut(final.name)},offset,pageSize:PAGE,candidateTotal:checkCount(result.count),rows};
}
export async function authorRelationships(token:string|null,kind:RelationKind,id:string,offset:number):
 Promise<{status:"ok";page:RelationshipPage}|{status:"unauthenticated"|"unverified"|"not_found"|"invalid"}>{
 if(!RELATION_KINDS.includes(kind)||!WORK_ID.test(id)||!Number.isSafeInteger(offset)||offset<0||offset%PAGE||offset>1000000)return {status:"invalid"};
 const actor=await subscriptionActor(token);if(!actor)return {status:"unauthenticated"};
 if(!verifiedEmailFingerprint(actor))return {status:"unverified"};
 const page=kind==="newsletter"?await newsletterPage(id,actor.id,offset):kind==="application"?await applicationPage(id,actor.id,offset):await commercePage(id,actor.id,kind,offset);
 return page?{status:"ok",page}:{status:"not_found"};
}
