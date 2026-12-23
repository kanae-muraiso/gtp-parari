import "server-only";
import {supabaseAdmin} from "@/lib/billing/supabaseAdmin";
import {REEL_JOB_TABLE,REEL_BUCKET,ACTIVE_REEL_STATES,jobPath,type ReelJob,type ReelStatus} from "./reelJobPolicy";
const table=()=>supabaseAdmin.from(REEL_JOB_TABLE);
const storage=()=>supabaseAdmin.storage.from(REEL_BUCKET);
export const nowIso=()=>new Date().toISOString();
const check=(error:unknown)=>{if(error)throw Error("job_db");};
export async function loadJob(owner:string,id:string):Promise<ReelJob|null>{const {data,error}=await table().select("*").eq("owner_user_id",owner).eq("id",id).maybeSingle();check(error);return data as ReelJob|null;}
export async function latestJob(owner:string,work:string):Promise<ReelJob|null>{const {data,error}=await table().select("*").eq("owner_user_id",owner).eq("work_id",work).order("confirmed_at",{ascending:false}).limit(1).maybeSingle();check(error);return data as ReelJob|null;}
export async function activeJob(owner:string):Promise<ReelJob|null>{const {data,error}=await table().select("*").eq("owner_user_id",owner).in("status",[...ACTIVE_REEL_STATES]).limit(1).maybeSingle();check(error);return data as ReelJob|null;}
export async function findIntent(owner:string,key:string):Promise<ReelJob|null>{const {data,error}=await table().select("*").eq("owner_user_id",owner).eq("idempotency_key",key).limit(1).maybeSingle();check(error);return data as ReelJob|null;}
export async function createJob(fields:Record<string,unknown>):Promise<ReelJob|null>{const {data,error}=await table().insert(fields).select("*").single();if(error?.code==="23505")return null;check(error);return data as ReelJob;}
export async function countRecent(owner:string){const {count,error}=await table().select("id",{count:"exact",head:true}).eq("owner_user_id",owner).gt("confirmed_at",new Date(Date.now()-86400000).toISOString());check(error);return count??0;}
// Compare both the prior status and timestamp; concurrent invocations cannot
// acquire the same external side effect. No force overwrite of later states.
export async function transition(row:ReelJob,status:ReelStatus,fields:Record<string,unknown>={}):Promise<ReelJob|null>{
  const {data,error}=await table().update({...fields,status,updated_at:nowIso()}).eq("id",row.id).eq("owner_user_id",row.owner_user_id).eq("status",row.status).eq("updated_at",row.updated_at).select("*").maybeSingle();check(error);return data as ReelJob|null;
}
export async function signedUpload(job:ReelJob){const path=jobPath(job.owner_user_id,job.id);const {data,error}=await storage().createSignedUploadUrl(path,{upsert:false});if(error||!data?.token)throw Error("upload_prepare");return {path,token:data.token};}
export async function readVideo(job:ReelJob){const {data,error}=await storage().download(jobPath(job.owner_user_id,job.id));if(error||!data||data.size!==job.video_bytes)throw Error("video_invalid");return new Uint8Array(await data.arrayBuffer());}
export async function signVideo(job:ReelJob){const {data,error}=await storage().createSignedUrl(jobPath(job.owner_user_id,job.id),600);if(error||!data?.signedUrl)throw Error("video_sign");return data.signedUrl;}
export async function removeVideo(job:ReelJob){
  const {error}=await storage().remove([jobPath(job.owner_user_id,job.id)]);if(error)return false;
  const {error:dbError}=await table().update({media_removed_at:nowIso()}).eq("id",job.id).eq("owner_user_id",job.owner_user_id);return !dbError;
}
