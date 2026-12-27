// STEP 4: derived owner/reader projections. Auth is the sole email source.
// No user directory, copied emails, additional consent state or SSOT mutation.
import "server-only";
import {supabaseAdmin} from "@/lib/billing/supabaseAdmin";
import {AUTHOR_EMAIL_MARKETING_NOTICE_VERSION} from "@/lib/parari/customerContacts/permissions";
import {subscriptionActor} from "./offerServer";
import {verifiedEmailFingerprint,workSubscriptionEmailPermissions,WORK_SUBSCRIPTION_NOTICE_VERSION} from "./server";
import {workSubscriptionPolicy} from "./policyStore";
import {WORK_ID} from "./links";
import {SUBSCRIBER_PAGE_SIZE,MAX_SUBSCRIBER_EXPORT} from "./managementConfig";
export {SUBSCRIBER_PAGE_SIZE,MAX_SUBSCRIBER_EXPORT} from "./managementConfig";
type Receipt={work_id:string;reader_id:string;author_id:string;state:string;registered_at:string;share_notice_version:string;email_fingerprint:string};
type Marketing={reader_id:string;author_id:string;state:string;channel:string;purpose:string;notice_version:string;email_fingerprint:string;changed_at:string};
type Identity={id:string;email?:string;email_confirmed_at?:string;is_anonymous?:boolean};
export type SubscriberRow={registeredAt:string;email:string|null;marketing:"allowed"|"not_allowed"|"recheck";marketingConsentedAt:string|null};
const receiptFields="work_id,reader_id,author_id,state,registered_at,share_notice_version,email_fingerprint";
const marketingFields="reader_id,author_id,state,channel,purpose,notice_version,email_fingerprint,changed_at";
const chunked=<T>(items:T[],size:number)=>Array.from({length:Math.ceil(items.length/size)},(_,i)=>items.slice(i*size,(i+1)*size));
export async function ownerWork(id:string,authorId:string){
 if(!WORK_ID.test(id))return null;
 const {data,error}=await supabaseAdmin.from("parari_books").select("id,owner,title,is_deleted").eq("id",id).eq("owner",authorId).maybeSingle();
 if(error)throw error;
 if(!data||data.is_deleted||data.owner!==authorId)return null;
 const policy=await workSubscriptionPolicy(id);
 return policy?.author_id===authorId?{id,title:String(data.title??"").slice(0,300),enabled:policy.enabled===true}:null;
}
async function receiptsById(workId:string,authorId:string,ids:string[]){
 const result:Receipt[]=[];
 for(const group of chunked(ids,100)){
  const {data,error}=await supabaseAdmin.from("parari_work_free_subscriptions").select(receiptFields)
    .eq("work_id",workId).eq("author_id",authorId).eq("state","active").in("reader_id",group);
  if(error)throw error;
  result.push(...(data??[]));
 }
 return result;
}
async function marketingById(authorId:string,ids:string[]){
 const result:Marketing[]=[];
 for(const group of chunked(ids,100)){
  const {data,error}=await supabaseAdmin.from("parari_author_contact_permissions").select(marketingFields)
    .eq("author_id",authorId).eq("channel","email").eq("purpose","marketing").in("reader_id",group);
  if(error)throw error;
  result.push(...(data??[]));
 }
 return new Map(result.map(r=>[r.reader_id,r]));
}
async function scopedIdentities(ids:string[]){
 const result=new Map<string,Identity>();
 for(const group of chunked(ids,8)){
  await Promise.all(group.map(async id=>{
   const {data,error}=await supabaseAdmin.auth.admin.getUserById(id);
   if(error){
    if(error.status===404||error.code==="user_not_found")return;
    // Do not silently export a partial directory when Auth is unavailable.
    throw error;
   }
   if(data.user?.id===id)result.set(id,data.user);
  }));
 }
 return result;
}
// Always pass the current owner and verified identity through the existing
// single permission predicate. An outdated receipt must reveal no email.
export function subscriberProjection(ownerId:string,row:Receipt,user:Identity|undefined,marketing:Marketing|undefined):SubscriberRow{
 const current=!!user&&row.share_notice_version===WORK_SUBSCRIPTION_NOTICE_VERSION;
 const permissions=current?workSubscriptionEmailPermissions(ownerId,user!,row,marketing?.notice_version===AUTHOR_EMAIL_MARKETING_NOTICE_VERSION?marketing:null):{share:false,promote:false};
 return {registeredAt:row.registered_at,email:permissions.share?user!.email??null:null,
  marketing:permissions.share?(permissions.promote?"allowed":"not_allowed"):"recheck",
  marketingConsentedAt:permissions.promote?marketing!.changed_at:null};
}
export type AuthorSubscribersResult=
 |{status:"unauthenticated"|"not_found"|"too_many"|"retry"}
 |{status:"ok";work:{id:string;title:string;enabled:boolean};rows:SubscriberRow[];total:number;offset:number};
export async function authorSubscribers(token:string|null,id:string,offset:number,forExport=false):Promise<AuthorSubscribersResult>{
 const actor=await subscriptionActor(token);
 if(!actor)return {status:"unauthenticated"};
 const work=await ownerWork(id,actor.id);
 if(!work)return {status:"not_found"};
 const limit=forExport?MAX_SUBSCRIBER_EXPORT:SUBSCRIBER_PAGE_SIZE;
 const {data,error,count}=await supabaseAdmin.from("parari_work_free_subscriptions").select(receiptFields,{count:"exact"})
   .eq("work_id",id).eq("author_id",actor.id).eq("state","active").order("registered_at",{ascending:false}).order("reader_id",{ascending:true}).range(offset,offset+limit-1);
 if(error||count===null||count===undefined)throw error??Error("count missing");
 if(forExport&&count>MAX_SUBSCRIBER_EXPORT)return {status:"too_many"};
 const initial=(data??[]) as Receipt[];
 if(forExport&&initial.length!==count)return {status:"retry"};
 const candidates=forExport?await marketingById(actor.id,initial.map(r=>r.reader_id)):null;
 const ids=initial.map(r=>r.reader_id).filter(readerId=>!candidates||candidates.get(readerId)?.state==="granted");
 const identities=await scopedIdentities(ids);
 // Recheck both receipts after Auth lookups, immediately before returning
 // details. Cancellation/withdrawal during a slow export fails closed.
 const current=await receiptsById(id,actor.id,ids);
 if(!await ownerWork(id,actor.id))return {status:"not_found"};
 const marketing=await marketingById(actor.id,current.map(r=>r.reader_id));
 const byId=new Map(current.map(r=>[r.reader_id,r]));
 const rows=ids.flatMap(readerId=>{
  const row=byId.get(readerId);if(!row)return [];
  const projected=subscriberProjection(actor.id,row,identities.get(readerId),marketing.get(readerId));
  return forExport&&projected.marketing!=="allowed"?[]:[projected];
 });
 // Owner must still own the work after the final receipt read.
 if(!await ownerWork(id,actor.id))return {status:"not_found"};
 return {status:"ok",work,rows,total:count,offset};
}
async function authorNames(ids:string[]){
 if(!ids.length)return new Map<string,string>();
 const {data,error}=await supabaseAdmin.from("profiles").select("user_id,display_name,username").in("user_id",Array.from(new Set(ids)));
 if(error)throw error;
 return new Map<string,string>((data??[]).map(row=>[row.user_id,(String(row.display_name??"").trim()||String(row.username??"").trim()).slice(0,200)]));
}
export type ReaderWorkPreference={workId:string;authorId:string;title:string|null;authorName:string|null;registeredAt:string;shareValid:boolean};
export type ReaderMarketingPreference={authorId:string;authorName:string|null;changedAt:string;valid:boolean};
export async function readerPreferences(token:string|null,scope:"works"|"marketing",offset:number){
 const actor=await subscriptionActor(token);
 if(!actor)return null;
 const fingerprint=verifiedEmailFingerprint(actor);
 if(scope==="works"){
  const {data,error,count}=await supabaseAdmin.from("parari_work_free_subscriptions").select("work_id,author_id,registered_at,share_notice_version,email_fingerprint",{count:"exact"})
    .eq("reader_id",actor.id).eq("state","active").order("registered_at",{ascending:false}).order("work_id").range(offset,offset+SUBSCRIBER_PAGE_SIZE-1);
  if(error||count===null||count===undefined)throw error??Error("count missing");
  const receipts=data??[];
  const names=await authorNames(receipts.map(row=>row.author_id));
  const {data:works,error:workError}=receipts.length?await supabaseAdmin.from("parari_books").select("id,owner,title,is_deleted").in("id",receipts.map(row=>row.work_id)):{data:[],error:null};
  if(workError)throw workError;
  const rows:ReaderWorkPreference[]=receipts.map(row=>{
   const work=works?.find(w=>w.id===row.work_id&&w.owner===row.author_id&&!w.is_deleted);
   return {workId:row.work_id,authorId:row.author_id,title:work?String(work.title??"").slice(0,300):null,
    authorName:names.get(row.author_id)||null,registeredAt:row.registered_at,
    shareValid:!!work&&!!fingerprint&&row.email_fingerprint===fingerprint&&row.share_notice_version===WORK_SUBSCRIPTION_NOTICE_VERSION};
  });
  return {scope,rows,total:count,offset};
 }
 // Include grants even when the last work was cancelled or removed; a reader
 // must always be able to withdraw author-wide marketing permission.
 const {data,error,count}=await supabaseAdmin.from("parari_author_contact_permissions").select("author_id,changed_at,notice_version,email_fingerprint",{count:"exact"})
   .eq("reader_id",actor.id).eq("channel","email").eq("purpose","marketing").eq("state","granted").order("changed_at",{ascending:false}).order("author_id").range(offset,offset+SUBSCRIBER_PAGE_SIZE-1);
 if(error||count===null||count===undefined)throw error??Error("count missing");
 const names=await authorNames((data??[]).map(row=>row.author_id));
 const rows:ReaderMarketingPreference[]=(data??[]).map(row=>({authorId:row.author_id,authorName:names.get(row.author_id)||null,changedAt:row.changed_at,valid:!!fingerprint&&row.email_fingerprint===fingerprint&&row.notice_version===AUTHOR_EMAIL_MARKETING_NOTICE_VERSION}));
 return {scope,rows,total:count,offset};
}
