import "server-only";
import {createHash} from "node:crypto";
import {validAuthorMarketingGrant} from "@/lib/parari/customerContacts/permissions";
import {supabaseAdmin} from "@/lib/billing/supabaseAdmin";
import {protectedSaleWorkIds} from "@/lib/parari/sales/server";
import {isOrdinarySubscriptionSource,verifiedEmailFingerprint,workSubscriptionEmailPermissions,WORK_SUBSCRIPTION_NOTICE_VERSION} from "./server";
import {workSubscriptionPolicy} from "./policyStore";
import {WORK_ID} from "./links";
import {acceptsNewWorkSubscription,isLegacyPublicSubscription,isPrivateSubscriptionWork} from "./enrollmentPolicy";
const sourceDigest=(source:string|null)=>createHash("sha256").update(source??"","utf8").digest("hex");
export type OfferMode="public_opt_in"|"subscriber_only";
export async function subscriptionActor(token:string|null){
 if(!token)return null;
 const {data,error}=await supabaseAdmin.auth.getUser(token);
 return !error&&data.user&&!data.user.is_anonymous?data.user:null;
}
async function loadWork(id:string){
 if(!WORK_ID.test(id))return null;
 const {data,error}=await supabaseAdmin.from("parari_books")
  .select("id,owner,title,content,visibility,is_public,is_deleted,expires_at,application_enabled").eq("id",id).maybeSingle();
 if(error)throw error;
 return data;
}
export function isSubscriptionWorkEligible(work:Pick<NonNullable<Awaited<ReturnType<typeof loadWork>>>,"is_deleted"|"application_enabled"|"expires_at"|"content">){
 return !work.is_deleted&&!work.application_enabled&&(!work.expires_at||Date.parse(work.expires_at)>Date.now())&&isOrdinarySubscriptionSource(work.content??"");
}
async function displayName(authorId:string){
 const {data,error}=await supabaseAdmin.from("profiles").select("display_name,username").eq("user_id",authorId).maybeSingle();
 if(error)throw error;
 return (String(data?.display_name??"").trim()||String(data?.username??"").trim()).slice(0,200);
}
export async function subscriptionOffer(id:string,token:string|null){
 const work=await loadWork(id);
 if(!work||!isSubscriptionWorkEligible(work))return null;
 const policy=await workSubscriptionPolicy(id);
 if(!policy?.enabled||policy.author_id!==work.owner)return null;
 const acceptsNew=acceptsNewWorkSubscription(work,policy),legacy=isLegacyPublicSubscription(work,policy);
 if(!acceptsNew&&!legacy)return null;
 if((await protectedSaleWorkIds([id])).has(id))return null;
 const actor=await subscriptionActor(token);
 const own=actor?.id===work.owner;
 const verified=actor?verifiedEmailFingerprint(actor):null;
 let active=false,shared=false,marketingGranted=false;
 if(actor&&!own){
  const {data,error}=await supabaseAdmin.from("parari_work_free_subscriptions")
   .select("author_id,reader_id,state,email_fingerprint,share_notice_version").eq("work_id",id).eq("reader_id",actor.id).maybeSingle();
  if(error)throw error;
  active=data?.state==="active"&&data.author_id===work.owner;
  if(legacy&&!active)return null;
  shared=workSubscriptionEmailPermissions(work.owner,actor,data,null).share;
  const {data:marketing,error:marketingError}=await supabaseAdmin.from("parari_author_contact_permissions")
   .select("author_id,reader_id,state,channel,purpose,notice_version,email_fingerprint")
   .eq("author_id",work.owner).eq("reader_id",actor.id).eq("channel","email").eq("purpose","marketing").maybeSingle();
  if(marketingError)throw marketingError;
  marketingGranted=validAuthorMarketingGrant(work.owner,actor,marketing);
 }
 if(legacy&&!active)return null;
 const authorName=await displayName(work.owner);
 if(!authorName)return null; // Do not solicit consent without identifying the recipient.
 return {workId:id,title:String(work.title??"").slice(0,300),authorId:work.owner,authorName,mode:policy.mode,acceptsNew,noticeVersion:WORK_SUBSCRIPTION_NOTICE_VERSION,
  authenticated:!!actor,own,active,alreadySubscribed:active&&shared,marketingGranted,email:verified?actor?.email??null:null};
}
export async function authorSubscriptionSettings(id:string,token:string|null){
 const actor=await subscriptionActor(token);
 if(!actor)return {status:"unauthenticated"} as const;
 const work=await loadWork(id);
 if(!work||work.owner!==actor.id)return {status:"not_found"} as const;
 const policy=await workSubscriptionPolicy(id);
 const usable=isSubscriptionWorkEligible(work)&&!(await protectedSaleWorkIds([id])).has(id)&&!!(await displayName(actor.id));
 return {status:"ok",settings:{id,title:String(work.title??"").slice(0,300),visibility:work.visibility,
   mode:policy?.mode??null,enabled:policy?.enabled===true,eligible:usable,privateWork:isPrivateSubscriptionWork(work),
   // Server only; not returned in HTTP response.
   digest:sourceDigest(work.content),actorId:actor.id,policyAuthor:policy?.author_id??null}} as const;
}
export async function updateAuthorSubscriptionSettings(id:string,token:string|null,input:unknown){
 const v=input as {mode?:unknown;enabled?:unknown;confirmed?:unknown;expectedMode?:unknown;expectedEnabled?:unknown};
 if(!v||v.confirmed!==true||typeof v.enabled!=="boolean"||!["public_opt_in","subscriber_only"].includes(String(v.mode))
 ||!(v.expectedMode===null||v.expectedMode==="public_opt_in"||v.expectedMode==="subscriber_only")||typeof v.expectedEnabled!=="boolean")return "invalid";
 const current=await authorSubscriptionSettings(id,token);
 if(current.status!=="ok")return current.status;
 const s=current.settings;
 if(s.mode!==v.expectedMode||s.enabled!==v.expectedEnabled)return "conflict";
 if(s.policyAuthor&&s.policyAuthor!==s.actorId)return "conflict";
 if(v.enabled&&(v.mode!=="subscriber_only"||!s.eligible||!s.privateWork))return "conflict";
 // Legacy mode may only be submitted for disabling an existing legacy policy.
 if(!v.enabled&&v.mode==="public_opt_in"&&s.mode!=="public_opt_in")return "conflict";
 if(s.mode==="subscriber_only"&&v.mode!=="subscriber_only")return "conflict";
 const {data,error}=await supabaseAdmin.rpc("parari_set_work_subscription_policy",{
  p_work_id:id,p_author_id:s.actorId,p_source_digest:s.digest,p_mode:v.mode,p_enabled:v.enabled,
  p_expected_mode:v.expectedMode,p_expected_enabled:v.expectedEnabled,
 });
 if(error){if(error.code==="23514"||error.code==="40001")return "conflict";throw error;}
 return data===true?"saved":"conflict";
}
export async function authorSubscriptionChoices(token:string|null,offset:number){
 const actor=await subscriptionActor(token);
 if(!actor)return null;
 return authorSubscriptionChoicesForOwner(actor.id,offset);
}

// Server-only projection reused by the combined picker after authenticating the author.
export async function authorSubscriptionChoicesForOwner(ownerId:string,offset:number){
 const {data:policies,error}=await supabaseAdmin.from("parari_work_subscription_policies").select("work_id,mode")
  .eq("author_id",ownerId).eq("enabled",true).eq("mode","subscriber_only").order("work_id").range(offset,offset+24);
 if(error)throw error;
 if(!policies?.length)return {choices:[],more:false};
 const {data:works,error:workError}=await supabaseAdmin.from("parari_books").select("id,owner,title,content,visibility,is_public,is_deleted,expires_at,application_enabled")
  .eq("owner",ownerId).in("id",policies.map(p=>p.work_id));
 if(workError)throw workError;
 const sales=await protectedSaleWorkIds(policies.map(p=>p.work_id));
 const choices=policies.flatMap(p=>{
  const work=works?.find(w=>w.id===p.work_id);
  return work&&isSubscriptionWorkEligible(work)&&acceptsNewWorkSubscription(work,{mode:p.mode,enabled:true})&&!sales.has(work.id)?[{id:work.id,title:String(work.title??"").slice(0,300),mode:p.mode}]:[];
 });
 return {choices,more:policies.length===25};
}
