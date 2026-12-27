// 2026-12-28 JST | PART: canonical customer MESSAGE adapter.
// No new customer/relationship state, no email lookup or grant. SQL rechecks
// the exact current source and all rights at the moment of message insertion.
import "server-only";
import {createHash} from "node:crypto";
import {supabaseAdmin as db} from "@/lib/billing/supabaseAdmin";
import {isOrdinarySubscriptionSource} from "@/lib/parari/workSubscriptions/server";
import {availableNewsletterBook} from "@/lib/parari/newsletter/subscriptionsServer";
import {isNewsletterBook} from "@/lib/parari/newsletter/issues";
import {isStepbookBook,isStepbookPage} from "@/lib/parari/stepbook/policy";
import {isWebLikeSsot} from "@/components/parari/viewer-v2/web/webSsot";
import {CUSTOMER_CONTEXTS,isCustomerContext,MESSAGE_UUID,type CustomerContext} from "./customerTypes";
export type CustomerSelection={kind:CustomerContext;id:string;readerId?:string|null};
type CustomerState={threadId:string|null;counterpartId:string;readerId:string;authorId:string;canSend:boolean;blockedByMe:boolean};
type Created={threadId:string;message:{id:string;body:string;created_at:string;is_mine:true}};
type MessageInput={body:string;requestId:string;expectedOther:string};
type ContextRow={context_type:CustomerContext;context_id:string;user_a_role:string|null;user_b_role:string|null};
const digest=(source:string|null)=>createHash("sha256").update(source??"","utf8").digest("hex");
const valid=(id:unknown):id is string=>typeof id==="string"&&MESSAGE_UUID.test(id);
export function parseCustomerSelection(kind:unknown,id:unknown,readerId:unknown):CustomerSelection|null{
 if(!isCustomerContext(kind)||!valid(id)||(readerId!==null&&readerId!==undefined&&readerId!==""&&!valid(readerId)))return null;
 return {kind,id,readerId:valid(readerId)?readerId:null};
}
async function sourceDigest(actor:string,sel:CustomerSelection){
 let workId=sel.id;
 if(sel.kind==="work_purchase"){
  const {data:p,error}=await db.from("commerce_purchases").select("id,product_id,owner_user_id,buyer_user_id").eq("id",sel.id).maybeSingle();
  if(error)throw error;
  if(!p||![p.owner_user_id,p.buyer_user_id].includes(actor))return null;
  const {data:product,error:pe}=await db.from("commerce_products").select("work_id,owner_user_id,product_type").eq("id",p.product_id).maybeSingle();
  if(pe)throw pe;
  if(!product?.work_id||product.owner_user_id!==p.owner_user_id||product.product_type!=="work")return null;
  workId=product.work_id;
 }
 const {data:w,error}=await db.from("parari_books").select("id,owner,content").eq("id",workId).maybeSingle();
 if(error)throw error;
 if(!w||sel.kind!=="work_purchase"&&actor!==w.owner&&(sel.readerId??actor)!==actor)return null;
 if(sel.kind==="work_subscription"&&!isOrdinarySubscriptionSource(w.content??""))return null;
 if(sel.kind==="newsletter_subscription"){
  const newsletter=await availableNewsletterBook(workId);
  if(!newsletter||newsletter.owner!==w.owner||newsletter.content!==w.content||!isNewsletterBook(w.content??""))return null;
 }
 if(sel.kind==="work_purchase"&&(isWebLikeSsot(w.content??"")||isNewsletterBook(w.content??"")||isStepbookBook(w.content??"")||isStepbookPage(w.content??"")))return null;
 return digest(w.content);
}
export async function customerMessage(actor:string,sel:CustomerSelection,threadId:string|null,input?:MessageInput):Promise<CustomerState|Created|null>{
 const dg=await sourceDigest(actor,sel);if(!dg)return null;
 const {data,error}=await db.rpc("parari_customer_message",{p_actor:actor,p_kind:sel.kind,p_source:sel.id,p_reader:sel.readerId??null,p_expected_other:input?.expectedOther??null,p_thread:threadId,p_digest:dg,p_body:input?.body??null,p_request:input?.requestId??null});
 if(error)throw error;
 return data??null;
}
export async function customerThreadContexts(thread:{id:string;user_a_id:string;user_b_id:string}){
 const {data,error}=await db.from("message_thread_contexts").select("context_type,context_id,user_a_role,user_b_role").eq("thread_id",thread.id).in("context_type",CUSTOMER_CONTEXTS).eq("status","active").order("context_type").order("context_id");
 if(error)throw error;
 return ((data??[]) as ContextRow[]).flatMap(r=>isCustomerContext(r.context_type)?[{kind:r.context_type,id:r.context_id,readerId:r.user_a_role==="customer_reader"?thread.user_a_id:r.user_b_role==="customer_reader"?thread.user_b_id:null}]:[]);
}
export async function customerThreadState(actor:string,thread:{id:string;user_a_id:string;user_b_id:string},input?:MessageInput){
 const contexts=await customerThreadContexts(thread);
 let state:CustomerState|null=null;
 for(const sel of contexts){
  const result=await customerMessage(actor,sel,thread.id,input);
  if(result&&"message" in result)return {tracked:true,result,state:null};
  if(result&&"canSend" in result){state=result;if(state.canSend)return {tracked:true,result:null,state};}
 }
 return {tracked:contexts.length>0,result:null,state};
}
export async function customerMessageSettings(actor:string,accepting:boolean|null=null,thread:string|null=null,blocked:boolean|null=null){
 const {data,error}=await db.rpc("parari_customer_message_settings",{p_actor:actor,p_accepting:accepting,p_thread:thread,p_blocked:blocked});
 if(error)throw error;
 return data as {accepting:boolean;blockedByMe:boolean}|null;
}
