// 2026-12-29 JST — PART: authenticated owner-only, read-only access button targets.
import "server-only";
import {supabaseAdmin} from "@/lib/billing/supabaseAdmin";
import {saleWorkIsAvailable} from "@/lib/parari/sales/server";
import {protectedSubscriptionWorkIds} from "@/lib/parari/workSubscriptions/policyStore";
import {authorSubscriptionChoicesForOwner,subscriptionActor} from "@/lib/parari/workSubscriptions/offerServer";
import {ACCESS_BUTTON_PAGE_SIZE,parseAccessButtonChoice,type AccessButtonChoice} from "./buttonChoices";

async function authorSaleChoices(ownerId:string,offset:number){
 // Same active one-time work listing used by the current /buy route.
 // The database already enforces one active product per work and interval.
 const {data:products,error}=await supabaseAdmin.from("commerce_products")
  .select("id,work_id,owner_user_id,product_type,billing_interval,active,listing_visibility")
  .eq("owner_user_id",ownerId).eq("product_type","work").eq("billing_interval","one_time")
  .eq("active",true).in("listing_visibility",["public","unlisted"])
  .order("work_id").order("id").range(offset,offset+ACCESS_BUTTON_PAGE_SIZE-1);
 if(error)throw error;
 if(!products?.length)return {choices:[],more:false};
 const candidates=products.filter(p=>p.owner_user_id===ownerId&&p.product_type==="work"&&p.billing_interval==="one_time"&&p.active===true&&["public","unlisted"].includes(p.listing_visibility??"")&&p.work_id);
 const ids=[...new Set(candidates.flatMap(p=>p.work_id?[p.work_id]:[]))];
 if(!ids.length)return {choices:[],more:products.length===ACCESS_BUTTON_PAGE_SIZE};
 const [{data:works,error:workError},protectedIds]=await Promise.all([
  supabaseAdmin.from("parari_books").select("id,owner,title,visibility,is_public,is_deleted,expires_at").eq("owner",ownerId).in("id",ids),
  protectedSubscriptionWorkIds(ids),
 ]);
 if(workError)throw workError;
 const choices=candidates.flatMap(p=>{
  const work=works?.find(w=>w.id===p.work_id&&w.owner===ownerId);
  if(!work||!saleWorkIsAvailable(work)||work.visibility!=="private"||work.is_public!==false||protectedIds.has(work.id))return [];
  const choice=parseAccessButtonChoice({kind:"purchase",workId:work.id,title:String(work.title??"").slice(0,300),productId:p.id});
  return choice?[choice]:[];
 });
 return {choices,more:products.length===ACCESS_BUTTON_PAGE_SIZE};
}

export async function authorAccessButtonChoices(token:string|null,offset:number){
 const actor=await subscriptionActor(token);
 if(!actor)return null;
 // Paginate each authoritative candidate source independently at the same
 // offset. A page mixes at most 25 subscriptions + 25 paid works.
 const [subscriptions,sales]=await Promise.all([authorSubscriptionChoicesForOwner(actor.id,offset),authorSaleChoices(actor.id,offset)]);
 const choices:AccessButtonChoice[]=[
  ...subscriptions.choices.flatMap(row=>{
   if(row.mode!=="subscriber_only")return [];
   const choice=parseAccessButtonChoice({kind:"subscription",workId:row.id,title:row.title});
   return choice?[choice]:[];
  }),...sales.choices,
 ];
 // Never pick an arbitrary mode if stale or inconsistent settings return
 // competing targets. Current database guards normally make this impossible.
 const counts=new Map<string,number>();
 for(const choice of choices)counts.set(choice.workId,(counts.get(choice.workId)??0)+1);
 return {choices:choices.filter(c=>counts.get(c.workId)===1).sort((a,b)=>a.title.localeCompare(b.title)||a.workId.localeCompare(b.workId)),more:subscriptions.more||sales.more};
}
