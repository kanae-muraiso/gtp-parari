// src/lib/parari/instagram/connectionStore.ts
// 2026-12-23 JST — PART: service-role-only Instagram connection state.
// Single owner row + conditional mutations; no work content, no public DB access.
import "server-only";
import {supabaseAdmin} from "@/lib/billing/supabaseAdmin";
import {IG_CONNECTION_TABLE,clearPending,iso,confirmedFields,hasPending,type ConnectionRow} from "./connectionPolicy";
const db=()=>supabaseAdmin.from(IG_CONNECTION_TABLE);
const check=(error:unknown)=>{if(error)throw Error("connection_db");};

export async function getConnection(owner:string):Promise<ConnectionRow|null>{
  const {data,error}=await db().select("*").eq("owner_user_id",owner).maybeSingle();check(error);return data as ConnectionRow|null;
}
export async function startConnection(owner:string,fields:Record<string,unknown>):Promise<void>{
  // Insert an empty row on first use; merge only explicit state columns on restart.
  // PostgREST merges supplied columns, preserving the previous confirmed account.
  const {error}=await db().upsert({owner_user_id:owner,...fields},{onConflict:"owner_user_id",defaultToNull:false});check(error);
}
export async function claimCallback(stateHash:string,browserHash:string,now=iso()):Promise<ConnectionRow|null>{
  const {data,error}=await db().update({oauth_claimed_at:now,updated_at:now})
    .eq("oauth_state_hash",stateHash).eq("oauth_browser_hash",browserHash).is("oauth_claimed_at",null).gt("oauth_expires_at",now).select("*").maybeSingle();
  check(error);return data as ConnectionRow|null;
}
function pendingUpdate(row:ConnectionRow,changes:Record<string,unknown>){
  return db().update(changes).eq("owner_user_id",row.owner_user_id).eq("oauth_state_hash",row.oauth_state_hash!).eq("oauth_browser_hash",row.oauth_browser_hash!);
}
export async function stageConnection(row:ConnectionRow,fields:Record<string,unknown>):Promise<boolean>{
  const {data,error}=await pendingUpdate(row,fields).eq("oauth_claimed_at",row.oauth_claimed_at!).gt("oauth_expires_at",iso()).select("owner_user_id").maybeSingle();
  check(error);return !!data;
}
export async function abandonConnection(row:ConnectionRow):Promise<void>{
  const {error}=await pendingUpdate(row,{...clearPending,updated_at:iso()});check(error);
}
export async function confirmConnection(owner:string,browserHash:string,configId:string):Promise<ConnectionRow|null>{
  const row=await getConnection(owner);
  if(!hasPending(row,browserHash)||row.pending_config_id!==configId)return null;
  const {data,error}=await pendingUpdate(row,confirmedFields(row)).eq("oauth_claimed_at",row.oauth_claimed_at!).eq("pending_config_id",configId).gt("oauth_expires_at",iso()).gt("pending_expires_at",iso()).select("*").maybeSingle();
  check(error);return data as ConnectionRow|null;
}
export async function purgeExpiredPending(row:ConnectionRow):Promise<void>{
  if(row.oauth_state_hash&&row.oauth_browser_hash&&row.oauth_expires_at&&Date.parse(row.oauth_expires_at)<=Date.now()){
    // Compare on the old state digest so an overlapping newer login isn't cleared.
    await abandonConnection(row);
  }
}
export async function disconnectConnection(owner:string):Promise<void>{
  const {error}=await db().delete().eq("owner_user_id",owner);check(error);
}
