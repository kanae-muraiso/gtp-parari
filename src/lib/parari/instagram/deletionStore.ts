// src/lib/parari/instagram/deletionStore.ts
// 2026-12-23 JST — PART: server-only Instagram integration deletion status.
// Never reads or modifies work SSOT. Exposes only state, not Meta identifiers.
import "server-only";
import {supabaseAdmin} from "@/lib/billing/supabaseAdmin";
export const IG_DELETION_TABLE="parari_instagram_deletions";
export type DeletionStatus="pending"|"available"|"empty";
export async function instagramDeletionPending(owner:string){
  const {data,error}=await supabaseAdmin.from(IG_DELETION_TABLE).select("owner_user_id").eq("owner_user_id",owner).maybeSingle();
  if(error)throw Error("deletion_db");
  return !!data;
}
export async function instagramDeletionStatus(owner:string):Promise<DeletionStatus>{
  if(await instagramDeletionPending(owner))return "pending";
  const results=await Promise.all(["parari_instagram_connections","parari_instagram_reel_jobs","parari_instagram_reel_render_limits"].map(table=>
    supabaseAdmin.from(table).select("owner_user_id",{head:true,count:"exact"}).eq("owner_user_id",owner)));
  if(results.some(r=>r.error))throw Error("deletion_db");
  // Check again if another request began while the counts were in progress.
  if(await instagramDeletionPending(owner))return "pending";
  return results.some(r=>(r.count??0)>0)?"available":"empty";
}
export async function beginInstagramDeletion(owner:string):Promise<"queued"|"pending"|"busy">{
  const {data,error}=await supabaseAdmin.rpc("parari_begin_instagram_deletion",{p_owner:owner});
  if(error||!(data==="queued"||data==="pending"||data==="busy"))throw Error("deletion_db");
  return data;
}
