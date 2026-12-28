// Server-side newsletter enrollment and reader grant. Never return the source.
import "server-only";
import {isStepbookBook} from "@/lib/parari/stepbook/policy";
import {courseWork,loadCourse,courseState,publiclyEnrollable} from "@/lib/parari/stepbook/server";
import {getSquareEnvironment,newsletterSquareCheckoutReady} from "@/lib/square/config";
import {shelfReadingSignals} from "./readingStatusServer";
import {supabaseAdmin} from "@/lib/billing/supabaseAdmin";
import {isReferenceBookSsot,parseBookPageRefs} from "@/lib/parari/book/pageRefs";
import {pageTranslationSourceOnly} from "@/lib/parari/i18n/pageTranslationSsot";
import {bookIncludesIssue,issueNewsletterBook,issueEnablesBook,newsletterUuid} from "./subscribeSsot";
import {protectedSaleWorkIds} from "@/lib/parari/sales/server";
import {isNewsletterBook,newsletterBookCoverImage,newsletterAllowsFreeSubscription,newsletterAllowsPaidSubscription,newsletterAllowsSubscription,newsletterSubscriptionVisibility} from "./issues";
import {safeParariUrl} from "@/lib/parari/security/safeParariUrl";

export const subscriptionTable="parari_newsletter_subscriptions";
const workFields="id,owner,title,content,visibility,is_deleted,expires_at";
type Work={id:string;owner:string;title:string|null;content:string|null;visibility:string|null;is_deleted:boolean|null;expires_at:string|null};
type ShelfCard={id:string;owner:string;title:string;cover_image:string|null;available:boolean;subscriptionTier?:"free"|"paid";monthlyBilling?:{amount:number;currency:string}};
function active(work:Work){return !work.is_deleted&&(!work.expires_at||Date.parse(work.expires_at)>Date.now());}
function subscribableBook(work:Work){return active(work)&&newsletterSubscriptionVisibility(work.content??"",work.visibility)&&isReferenceBookSsot(work.content??"");}
function validIssue(page:Work,bookId:string){return active(page)&&page.visibility!=="membership"&&issueEnablesBook(pageTranslationSourceOnly(page.content??""),bookId);}
const idsOf=(source:string)=>[...new Set(parseBookPageRefs(source).map(ref=>ref.id.toLowerCase()).filter(id=>newsletterUuid.test(id)))];
async function loadBook(bookId:string):Promise<Work|null>{
  if(!newsletterUuid.test(bookId))return null;
  const {data,error}=await supabaseAdmin.from("parari_books").select(workFields).eq("id",bookId).maybeSingle();
  if(error)throw error;
  if(!data||!subscribableBook(data)||!newsletterAllowsSubscription(data.content??""))return null;
  if((await protectedSaleWorkIds([data.id])).has(data.id))return null;
  return data;
}
// Author opts in by putting a public SUBSCRIBE panel on an issue that is
// actually in this owned BOOK. A random UUID or another author's PAGE cannot opt it in.
export async function availableNewsletterBook(bookId:string):Promise<Work|null>{
  const book=await loadBook(bookId);
  if(!book)return null;
  const ids=idsOf(book.content??"");
  if(!ids.length||ids.length>300)return null;
  const [{data,error},protectedIds]=await Promise.all([
    supabaseAdmin.from("parari_books").select(workFields).in("id",ids).eq("owner",book.owner),
    protectedSaleWorkIds(ids),
  ]);
  if(error)throw error;
  return (data??[]).some(page=>!protectedIds.has(page.id)&&validIssue(page,book.id))?book:null;
}
export async function isNewsletterSubscribed(userId:string,bookId:string):Promise<boolean>{
  const {data,error}=await supabaseAdmin.from(subscriptionTable).select("book_id").eq("book_id",bookId).eq("user_id",userId).maybeSingle();
  if(error)throw error;
  return !!data;
}
// Paid access comes exclusively from a verified, finite commerce entitlement.
export async function newsletterPaidGrant(book:Work,userId:string):Promise<boolean>{
  if(!newsletterAllowsPaidSubscription(book.content??""))return false;
  const {data,error}=await supabaseAdmin.rpc("parari_newsletter_paid_grant",{p_book:book.id,p_user:userId});
  if(error)throw error;
  return data===true;
}
export async function newsletterReaderAudience(book:Work,userId:string):Promise<"public"|"subscriber"|"paid">{
  if(await newsletterPaidGrant(book,userId))return "paid";
  return newsletterAllowsFreeSubscription(book.content??"")&&await isNewsletterSubscribed(userId,book.id)?"subscriber":"public";
}
export async function newsletterPaidOffer(book:Work){
  if(!newsletterAllowsPaidSubscription(book.content??"")||!newsletterSquareCheckoutReady())return null;
  // First production pilot: fail closed, restrict live checkout to the configured
  // seller's unlisted BOOK and exactly JPY 100/month until real billing is verified.
  // This is an operational gate, not a new SSOT field or an entitlement rule.
  const live=getSquareEnvironment()==="production";
  if(process.env.VERCEL_ENV==="production"&&!live)return null;
  if(live&&(!process.env.PARARI_NEWSLETTER_PAID_TEST_OWNER_ID||
    book.owner!==process.env.PARARI_NEWSLETTER_PAID_TEST_OWNER_ID||book.visibility!=="unlisted"))return null;
  const {data,error}=await supabaseAdmin.from("commerce_products").select("id,amount,currency")
    .eq("owner_user_id",book.owner).eq("work_id",book.id).eq("product_type","recurring")
    .eq("billing_interval","monthly").eq("active",true).not("square_plan_variation_id","is",null).limit(2);
  if(error)throw error;
  const offer=data?.length===1?data[0]:null;
  if(live&&(!offer||offer.currency!=="JPY"||Number(offer.amount)!==100))return null;
  return offer;
}
// Invoked only AFTER ordinary work access is authorized. Explicit same-owner
// containing BOOK relationship is required; login alone never grants access.
export async function newsletterIssueAudience(issue:{id:string;owner:string;content:string|null},userId:string,expectedBookId?:string):Promise<"public"|"subscriber"|"paid">{
  try{
    const bookId=issueNewsletterBook(pageTranslationSourceOnly(issue.content??""));
    if(!bookId||(expectedBookId&&bookId!==expectedBookId))return "public";
    const book=await loadBook(bookId);
    return book&&book.owner===issue.owner&&bookIncludesIssue(book.content??"",issue.id)?await newsletterReaderAudience(book,userId):"public";
  }catch{return "public";}
}
export async function newsletterBookAudience(book:{id:string;owner:string;content:string|null},userId:string):Promise<"public"|"subscriber"|"paid">{
  try{
    if(!isReferenceBookSsot(book.content??""))return "public";
    const available=await availableNewsletterBook(book.id);
    return available&&available.owner===book.owner?await newsletterReaderAudience(available,userId):"public";
  }catch{return "public";}
}
// Compatibility for existing callers that only need a subscriber boolean.
export async function hasNewsletterIssueGrant(issue:{id:string;owner:string;content:string|null},userId:string,expectedBookId?:string):Promise<boolean>{
  return (await newsletterIssueAudience(issue,userId,expectedBookId))!=="public";
}
export async function bookSubscriberGrant(book:{id:string;owner:string;content:string|null},userId:string):Promise<boolean>{
  return (await newsletterBookAudience(book,userId))!=="public";
}
export async function newsletterInvitationState(userId:string,bookId:string):Promise<"hide"|"upgrade"|"show">{
  const book=await loadBook(bookId);
  if(!book){
    const candidate=await courseWork(bookId);if(!candidate||!isStepbookBook(candidate.content??"")||!publiclyEnrollable(candidate))return "hide";
    const course=await loadCourse(candidate);if(!course)return "hide";
    const progress=await courseState(course,userId);return progress.canEnroll&&!progress.enrolled?"show":"hide";
  }
  const audience=await newsletterReaderAudience(book,userId);
  if(audience==="paid")return "hide";
  if(audience==="subscriber")return await newsletterPaidOffer(book)?"upgrade":"hide";
  return "show";
}
export async function listAuthorNewsletterBooks(userId:string){
  const result:{id:string;title:string;owner:string;cover_image:null;kind:"book"|"newsletter"|"stepbook";free:boolean;paid:boolean}[]=[];
  for(let offset=0;;offset+=200){
    const {data,error}=await supabaseAdmin.from("parari_books").select(workFields).eq("owner",userId).or("is_deleted.is.null,is_deleted.eq.false").order("id").range(offset,offset+199);
    if(error)throw error;
    for(const row of data??[]){
      const source=row.content??"";
      if(!active(row)||!isReferenceBookSsot(source))continue;
      // Authoring hints derived from the existing BOOK SSOT, not acceptance
      // or payment grants. Private drafts must remain selectable.
      const kind=isStepbookBook(source)?"stepbook":isNewsletterBook(source)?"newsletter":"book";
      result.push({id:row.id,title:row.title||"BOOK",owner:row.owner,cover_image:null,kind,free:newsletterAllowsFreeSubscription(source),paid:newsletterAllowsPaidSubscription(source)});
    }
    if((data??[]).length<200)break;
  }
  return result;
}
// 2026-12-18 JST — Optional display-only price from the reader's verified
// contract, not the current sale offer (which may have been changed/stopped).
// The existing paid-grant RPC alone determines access and the paid badge.
async function addShelfBilling(userId:string,cards:ShelfCard[]){
  if(!cards.length)return;
  const byBook=new Map(cards.map(card=>[card.id,card]));
  const {data:products,error:productError}=await supabaseAdmin.from("commerce_products")
    .select("id,work_id,owner_user_id").in("work_id",cards.map(card=>card.id))
    .eq("product_type","recurring").eq("billing_interval","monthly");
  if(productError)throw productError;
  const valid=(products??[]).filter(p=>byBook.get(p.work_id)?.owner===p.owner_user_id);
  if(!valid.length)return;
  const ids=valid.map(p=>p.id),now=new Date().toISOString();
  const [{data:grants,error:grantError},{data:contracts,error:contractError}]=await Promise.all([
    supabaseAdmin.from("commerce_entitlements").select("product_id,source_subscription_id")
      .eq("user_id",userId).in("product_id",ids).is("work_id",null).eq("status","active").lte("starts_at",now).gt("expires_at",now),
    supabaseAdmin.from("commerce_subscriptions").select("product_id,owner_user_id,provider_subscription_id,billing_amount,billing_currency,last_payment_at")
      .eq("buyer_user_id",userId).eq("provider","square").in("product_id",ids),
  ]);
  if(grantError||contractError)throw grantError??contractError;
  for(const card of cards){
    const productIds=new Set(valid.filter(p=>p.work_id===card.id).map(p=>p.id));
    const matching=(contracts??[]).filter(c=>productIds.has(c.product_id)&&c.owner_user_id===card.owner&&!!c.last_payment_at&&!!c.provider_subscription_id&&
      (grants??[]).some(g=>g.product_id===c.product_id&&g.source_subscription_id===c.provider_subscription_id));
    // Never guess a price when there is no unique matching paid contract.
    if(matching.length!==1)continue;
    const amount=Number(matching[0].billing_amount),currency=String(matching[0].billing_currency??"");
    if(Number.isFinite(amount)&&amount>0&&/^[A-Z]{3}$/.test(currency))card.monthlyBilling={amount,currency};
  }
}
export async function listReaderNewsletterBooks(userId:string){
  const rows:{book_id:string;created_at:string}[]=[];
  for(let offset=0;;offset+=200){
    const {data,error}=await supabaseAdmin.from(subscriptionTable).select("book_id,created_at").eq("user_id",userId).order("created_at",{ascending:false}).order("book_id").range(offset,offset+199);
    if(error)throw error;
    rows.push(...(data??[]));if((data??[]).length<200)break;
  }
  const cards=new Map<string,ShelfCard>();
  for(let i=0;i<rows.length;i+=100){
    const ids=rows.slice(i,i+100).map(x=>x.book_id);
    // Existing metadata-only public view keeps private/PANEL SSOT out of responses.
    const {data,error}=await supabaseAdmin.from("parari_public_work_cards").select("id,owner,title,cover_image").in("id",ids);
    if(error)throw error;
    for(const row of data??[])cards.set(row.id,{id:row.id,owner:row.owner,title:row.title||"BOOK",cover_image:safeParariUrl(row.cover_image??"","image")||null,available:true});
    // Recheck current BOOK policy even when the public metadata card has an
    // image. The same header can supply missing newsletter cover images.
    // No source is returned.
    // Only the authenticated reader's own subscription IDs are queried.
    // Unlisted works stay out of the public metadata view and discovery.
    const checkedIds=ids;
    if(checkedIds.length){
      const [{data:books,error:bookError},protectedIds]=await Promise.all([
        supabaseAdmin.from("parari_books").select(workFields).in("id",checkedIds).in("visibility",["public","unlisted"]),
        protectedSaleWorkIds(checkedIds),
      ]);
      if(bookError)throw bookError;
      for(const id of checkedIds)if(!(books??[]).some(book=>book.id===id))cards.delete(id);
      for(const book of books??[]){
        if(!subscribableBook(book)||protectedIds.has(book.id)||!newsletterAllowsSubscription(book.content??"")){cards.delete(book.id);continue;}
        const audience=await newsletterReaderAudience(book,userId);
        if(audience==="public"){cards.delete(book.id);continue;}
        const source=book.content??"";
        if(!isNewsletterBook(source))continue;
        const card=cards.get(book.id);
        const subscriptionTier=audience==="paid"?"paid":"free";
        if(book.visibility==="unlisted"){
          cards.set(book.id,{id:book.id,owner:book.owner,title:book.title||"BOOK",cover_image:newsletterBookCoverImage(source),available:true,subscriptionTier});
        }else if(card&&card.owner===book.owner){
          card.subscriptionTier=subscriptionTier;
          if(!card.cover_image)card.cover_image=newsletterBookCoverImage(source);
        }
      }
    }
  }
  const paidCards=[...cards.values()].filter(card=>card.subscriptionTier==="paid");
  // Price is optional, so a billing metadata outage must not hide the shelf.
  for(let i=0;i<paidCards.length;i+=100)await addShelfBilling(userId,paidCards.slice(i,i+100)).catch(()=>{});
  // Operational status is optional; a temporary service failure must not hide subscriptions.
  const signals=await shelfReadingSignals(userId,[...cards.keys()]).catch(()=>new Map());
  return rows.map(row=>({...cards.get(row.book_id)??{id:row.book_id,owner:"",title:"",cover_image:null,available:false},created_at:row.created_at,readingStatus:signals.get(row.book_id)}));
}
