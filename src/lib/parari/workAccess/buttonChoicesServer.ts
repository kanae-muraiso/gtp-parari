// 2026-12-29 JST — PART: owner-only private work picker, ready offers and setup links.
// Project the existing work/policy/product sources. No writes, public source, or new SSOT.
import "server-only";
import {supabaseAdmin} from "@/lib/billing/supabaseAdmin";
import {saleWorkIsAvailable,protectedSaleWorkIds} from "@/lib/parari/sales/server";
import {isSubscriptionWorkEligible,subscriptionActor} from "@/lib/parari/workSubscriptions/offerServer";
import {acceptsNewWorkSubscription,isPrivateSubscriptionWork} from "@/lib/parari/workSubscriptions/enrollmentPolicy";
import {isWebLikeSsot} from "@/components/parari/viewer-v2/web/webSsot";
import {isLocalToolPage} from "@/lib/parari/video/videoPage";
import {isStepbookBook,isStepbookPage} from "@/lib/parari/stepbook/policy";
import {newsletterAllowsPaidSubscription} from "@/lib/parari/newsletter/issues";
import {WORK_ID} from "@/lib/parari/workSubscriptions/links";
import {ACCESS_BUTTON_PAGE_SIZE,parseAccessButtonChoice,type AccessButtonChoice,type AccessButtonSetup} from "./buttonChoices";

// Setup only links to the authoritative sales form; its existing server
// validation (plan, eligibility, product, price, payment provider) still applies.
function canShowSaleSetup(source:string){
 return !isWebLikeSsot(source)&&!isLocalToolPage(source)&&!isStepbookBook(source)&&
  !isStepbookPage(source)&&!newsletterAllowsPaidSubscription(source);
}

export async function authorAccessButtonChoices(token:string|null,offset:number){
 const actor=await subscriptionActor(token);
 if(!actor)return null;
 // Start from private works, not products or policies: a work without any
 // registration/sale settings must still be discoverable by its owner.
 const {data:works,error}=await supabaseAdmin.from("parari_books")
  .select("id,owner,title,content,visibility,is_public,is_deleted,expires_at,application_enabled")
  .eq("owner",actor.id).eq("visibility","private").eq("is_public",false)
  .or("is_deleted.is.null,is_deleted.eq.false")
  .order("updated_at",{ascending:false}).order("id").range(offset,offset+ACCESS_BUTTON_PAGE_SIZE-1);
 if(error)throw error;
 const candidates=(works??[]).filter(w=>w.owner===actor.id&&WORK_ID.test(w.id)&&isPrivateSubscriptionWork(w)&&saleWorkIsAvailable(w));
 const ids=candidates.map(w=>w.id);
 const choices:AccessButtonChoice[]=[],setup:AccessButtonSetup[]=[];
 const more=(works??[]).length===ACCESS_BUTTON_PAGE_SIZE;
 if(!ids.length)return {choices,setup,more};
 const [{data:policies,error:policyError},{data:products,error:productError},protectedSales]=await Promise.all([
  supabaseAdmin.from("parari_work_subscription_policies").select("work_id,author_id,mode,enabled").in("work_id",ids),
  supabaseAdmin.from("commerce_products")
   .select("id,work_id,owner_user_id,product_type,billing_interval,active,listing_visibility")
   .eq("owner_user_id",actor.id).eq("product_type","work").eq("billing_interval","one_time")
   .eq("active",true).in("listing_visibility",["public","unlisted"]).in("work_id",ids),
  protectedSaleWorkIds(ids),
 ]);
 if(policyError||productError)throw policyError??productError;
 for(const work of candidates){
  const title=String(work.title??"").slice(0,300);
  const policy=policies?.find(p=>p.work_id===work.id);
  // A disabled subscriber-only policy still protects the manuscript.
  const protectedSubscription=policy?.mode==="subscriber_only";
  const protectedSale=protectedSales.has(work.id);
  // Do not offer a competing access mechanism or expose inconsistent targets.
  if((policy&&policy.author_id!==actor.id)||(protectedSubscription&&protectedSale))continue;
  const subscriptionEligible=isSubscriptionWorkEligible(work)&&!protectedSale;
  const sales=(products??[]).filter(p=>p.work_id===work.id&&p.owner_user_id===actor.id&&p.product_type==="work"&&
   p.billing_interval==="one_time"&&p.active===true&&["public","unlisted"].includes(p.listing_visibility??""));
  if(sales.length>1)continue;
  const choice=subscriptionEligible&&policy&&acceptsNewWorkSubscription(work,policy)
   ?parseAccessButtonChoice({kind:"subscription",workId:work.id,title})
   :!protectedSubscription&&sales.length===1
    ?parseAccessButtonChoice({kind:"purchase",workId:work.id,title,productId:sales[0].id}):null;
  if(choice){choices.push(choice);continue;}
  const subscription=subscriptionEligible&&!isLocalToolPage(work.content??"");
  const purchase=!protectedSubscription&&canShowSaleSetup(work.content??"");
  if(subscription||purchase)setup.push({workId:work.id,title,subscription,purchase});
 }
 return {choices,setup,more};
}
