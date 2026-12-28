// 2026-12-29 JST — PART: read-only projection of existing reader grants.
// No access is granted here. /p still independently authorizes all content.
import "server-only";
import {supabaseAdmin} from "@/lib/billing/supabaseAdmin";
import {subscriptionActor} from "@/lib/parari/workSubscriptions/offerServer";
import {subscriptionReaderDecision} from "@/lib/parari/workSubscriptions/accessServer";
import {workSubscriptionPolicy,protectedSubscriptionWorkIds} from "@/lib/parari/workSubscriptions/policyStore";
import {canReadPurchasedWork,saleWorkIsAvailable} from "@/lib/parari/sales/server";
import {acceptsNewWorkSubscription} from "@/lib/parari/workSubscriptions/enrollmentPolicy";
import {WORK_ID} from "@/lib/parari/workSubscriptions/links";
import type {AccessButtonTarget} from "./buttonReadLink";

export async function accessButtonReadWork(target:AccessButtonTarget,token:string){
 const actor=await subscriptionActor(token);
 if(!actor)return {authenticated:false,workId:null};
 let id=target.id,productOwner:string|null=null;
 if(target.kind==="purchase"){
  const {data:p,error}=await supabaseAdmin.from("commerce_products")
   .select("work_id,owner_user_id,product_type,billing_interval").eq("id",id).maybeSingle();
  if(error)throw error;
  if(p?.product_type!=="work"||p.billing_interval!=="one_time"||!p.work_id||!WORK_ID.test(p.work_id))return {authenticated:true,workId:null};
  id=p.work_id;productOwner=p.owner_user_id;
 }
 const {data:work,error}=await supabaseAdmin.from("parari_books").select("id,owner,title,content,is_deleted,visibility,is_public,expires_at,application_enabled").eq("id",id).maybeSingle();
 if(error)throw error;
 if(!work||!saleWorkIsAvailable(work))return {authenticated:true,workId:null};
 let read=false;
 if(target.kind==="subscription"){
  // Legacy public opt-ins retain their original join/manage behavior.
  const policy=await workSubscriptionPolicy(id);
  if(policy&&policy.author_id===work.owner&&acceptsNewWorkSubscription(work,policy)){
   const decision=await subscriptionReaderDecision(work,actor.id);
   read=decision==="subscriber"||decision==="owner";
  }
 }else if(productOwner===work.owner&&!(await protectedSubscriptionWorkIds([id])).has(id)){
  // Keep stopped listings readable for existing purchasers, but never infer
  // ownership from a payment return URL, an order, or a visible listing.
  read=await canReadPurchasedWork(work,token);
 }
 return {authenticated:true,workId:read?work.id:null};
}
