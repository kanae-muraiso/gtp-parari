// src/lib/parari/instagram/connectionPolicy.ts
// 2026-12-23 JST — PART: owner-bound OAuth state and safe response projection.
import "server-only";
import {randomUUID} from "node:crypto";
import {encryptInstagramToken,instagramStateDigest,newInstagramState,readInstagramConfig,type InstagramToken} from "./api";
export const IG_CONNECTION_TABLE="parari_instagram_connections";
export const IG_COOKIE="__Host-parari-ig-oauth";
export const IG_STATE_SECONDS=600;
export const IG_LOCALES=["ja","en","ko","zh-CN","zh-TW","es","pt-BR","de","fr","it"] as const;
export const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
export const iso=(now=Date.now())=>new Date(now).toISOString();
export const clearPending={
  oauth_state_hash:null,oauth_browser_hash:null,oauth_expires_at:null,oauth_claimed_at:null,oauth_work_id:null,oauth_locale:null,
  pending_client_business_id:null,pending_config_id:null,pending_ig_user_id:null,pending_username:null,pending_account_type:null,pending_granted_scopes:null,pending_token_ciphertext:null,pending_issued_at:null,pending_expires_at:null,
};
type Active={
  generation:string|null;client_business_id:string|null;config_id:string|null;ig_user_id:string|null;username:string|null;account_type:string|null;granted_scopes:string[]|null;
  token_ciphertext:string|null;issued_at:string|null;expires_at:string|null;
};
type Pending={
  pending_client_business_id:string|null;pending_config_id:string|null;pending_ig_user_id:string|null;pending_username:string|null;pending_account_type:string|null;pending_granted_scopes:string[]|null;
  pending_token_ciphertext:string|null;pending_issued_at:string|null;pending_expires_at:string|null;
};
export type ConnectionRow=Active&Pending&{owner_user_id:string;oauth_state_hash:string|null;oauth_browser_hash:string|null;oauth_expires_at:string|null;oauth_claimed_at:string|null;oauth_work_id:string|null;oauth_locale:string|null;updated_at:string};
export type ConnectionStatus={
  configured:boolean;deletionPending?:boolean;connected:{username:string;accountType:string;expiresAt:string;expired:boolean;canRefresh:boolean}|null;pending:{username:string;accountType:string}|null;
};
export function connectionConfig(env:NodeJS.ProcessEnv=process.env){
  // Preview rollout is opt-in at both levels; no default-on production behavior.
  if(env.NEXT_PUBLIC_PARARI_REELS_ENABLED!=="1")return null;
  const config=readInstagramConfig(env),key=env.PARARI_INSTAGRAM_TOKEN_ENCRYPTION_KEY??"";
  if(!config||!/^[A-Za-z0-9_-]{43}$/.test(key)||Buffer.from(key,"base64url").length!==32||Buffer.from(key,"base64url").toString("base64url")!==key)return null;
  return {config,key,origin:new URL(config.redirectUri).origin};
}
export function stateForWork(workId:string,locale:string,now=Date.now()){
  if(!uuid.test(workId)||!(IG_LOCALES as readonly string[]).includes(locale))throw Error("invalid");
  const {state,digest}=newInstagramState(),browser=newInstagramState();
  return {state,browser:browser.state,fields:{...clearPending,oauth_state_hash:digest,oauth_browser_hash:browser.digest,oauth_expires_at:iso(now+IG_STATE_SECONDS*1000),oauth_work_id:workId,oauth_locale:locale,updated_at:iso(now)}};
}
export function browserDigest(value:string|undefined):string|null{try{return value?instagramStateDigest(value):null;}catch{return null;}}
export function hasPending(row:ConnectionRow|null,browserHash:string|null,now=Date.now()):row is ConnectionRow{
  return !!(row&&browserHash&&row.oauth_browser_hash===browserHash&&row.oauth_state_hash&&row.oauth_claimed_at&&row.oauth_expires_at&&Date.parse(row.oauth_expires_at)>now&&row.pending_client_business_id&&row.pending_config_id&&row.pending_ig_user_id&&row.pending_username&&row.pending_account_type&&row.pending_token_ciphertext&&row.pending_issued_at&&row.pending_expires_at&&Date.parse(row.pending_expires_at)>now&&row.pending_granted_scopes);
}
export function statusProjection(row:ConnectionRow|null,browserHash:string|null,configured=true,now=Date.now()):ConnectionStatus{
  let connected:ConnectionStatus["connected"]=null,pending:ConnectionStatus["pending"]=null;
  if(row?.generation&&row.client_business_id&&row.config_id&&row.ig_user_id&&row.username&&row.account_type&&row.issued_at&&row.expires_at){
    const expired=Date.parse(row.expires_at)<=now;
    connected={username:row.username,accountType:row.account_type,expiresAt:row.expires_at,expired,canRefresh:false};
  }
  if(hasPending(row,browserHash,now))pending={username:row.pending_username!,accountType:row.pending_account_type!};
  return {configured,connected,pending};
}
export function stageToken(token:InstagramToken,owner:string,key:string,now=Date.now()){
  return {pending_client_business_id:token.clientBusinessId,pending_config_id:token.configId,pending_ig_user_id:token.account.userId,pending_username:token.account.username,pending_account_type:token.account.accountType,pending_granted_scopes:token.grantedScopes,
    pending_token_ciphertext:encryptInstagramToken(token.accessToken,owner,token.account.userId,key),pending_issued_at:token.issuedAt,pending_expires_at:token.expiresAt,updated_at:iso(now)};
}
export function confirmedFields(row:ConnectionRow,now=Date.now()){
  return {...clearPending,generation:randomUUID(),client_business_id:row.pending_client_business_id,config_id:row.pending_config_id,ig_user_id:row.pending_ig_user_id,username:row.pending_username,account_type:row.pending_account_type,granted_scopes:row.pending_granted_scopes,
    token_ciphertext:row.pending_token_ciphertext,issued_at:row.pending_issued_at,expires_at:row.pending_expires_at,updated_at:iso(now)};
}
export function callbackDestination(origin:string,row:{oauth_work_id:string|null;oauth_locale:string|null}|null,result:"pending"|"cancelled"|"failed"|"invalid"){
  const workId=row?.oauth_work_id;
  const url=new URL(workId&&uuid.test(workId)?"/my/reel-create":"/my/works",origin);
  if(workId&&uuid.test(workId))url.searchParams.set("workId",workId);
  if(row?.oauth_locale&&(IG_LOCALES as readonly string[]).includes(row.oauth_locale))url.searchParams.set("lang",row.oauth_locale);
  url.searchParams.set("instagram",result);
  return url;
}
