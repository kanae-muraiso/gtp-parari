// src/lib/parari/instagram/api.ts
// 2026-12-23 JST — PART: Instagram Unified Login server-side API contract.
// No DB, SSOT, client-held tokens, routes, or actual publication side effects on import.
import "server-only";
import {createHash,randomBytes,createCipheriv,createDecipheriv} from "node:crypto";

export const INSTAGRAM_SCOPES=["instagram_basic","instagram_content_publish"] as const;
export type InstagramConfig={appId:string;configId:string;appSecret:string;apiVersion:string;redirectUri:string;storageOrigin:string};
export type InstagramAccount={userId:string;username:string;accountType:string};
export type InstagramToken={accessToken:string;issuedAt:string;expiresAt:string;grantedScopes:string[];clientBusinessId:string;configId:string;account:InstagramAccount};
type Json=Record<string,unknown>;
export type InstagramFailure="configuration"|"invalidInput"|"permission"|"tokenExpired"|"rateLimit"|"providerRejected"|"providerUnavailable"|"invalidResponse";
export class InstagramApiError extends Error{
  readonly kind:InstagramFailure;
  constructor(kind:InstagramFailure){super("Instagram: "+kind);this.name="InstagramApiError";this.kind=kind;}
}
const fail=(kind:InstagramFailure):never=>{throw new InstagramApiError(kind);};
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const version=/^v[1-9][0-9]\.0$/;
const idRE=/^[0-9]{1,32}$/;
const stateRE=/^[A-Za-z0-9_-]{43}$/;
const scopeSet=(value:unknown):string[]=>Array.isArray(value)?value.filter((s):s is string=>typeof s==="string"):typeof value==="string"?value.split(/[\s,]+/).filter(Boolean):[];
export function hasPublishingScopes(scopes:readonly string[]):boolean{return INSTAGRAM_SCOPES.every(s=>scopes.includes(s));}
function asObject(value:unknown):Json{if(!value||typeof value!=="object"||Array.isArray(value))return fail("invalidResponse");return value as Json;}
function exactId(value:unknown):string{
  const s=typeof value==="string"?value:typeof value==="number"&&Number.isSafeInteger(value)?String(value):"";
  if(!idRE.test(s))return fail("invalidResponse");
  return s;
}
function tokenValue(value:unknown):string{
  if(typeof value!=="string"||value.length<8||value.length>4096||/[^\x21-\x7e]/.test(value))return fail("invalidResponse");
  return value;
}
export function readInstagramConfig(env:NodeJS.ProcessEnv=process.env):InstagramConfig|null{
  if(env.PARARI_INSTAGRAM_CONNECT_ENABLED!=="1")return null;
  const appId=env.PARARI_INSTAGRAM_APP_ID??"",configId=env.PARARI_INSTAGRAM_CONFIG_ID??"",appSecret=env.PARARI_INSTAGRAM_APP_SECRET??"",apiVersion=env.PARARI_INSTAGRAM_API_VERSION??"";
  if(!idRE.test(appId)||!idRE.test(configId)||!appSecret||appSecret.length>512||!version.test(apiVersion))return null;
  try{
    const redirect=new URL(env.PARARI_INSTAGRAM_REDIRECT_URI??""),storage=new URL(env.NEXT_PUBLIC_SUPABASE_URL??"");
    if(redirect.protocol!=="https:"||redirect.username||redirect.password||redirect.port||redirect.search||redirect.hash||redirect.pathname!=="/api/instagram/oauth/callback")return null;
    if(storage.protocol!=="https:"||storage.username||storage.password||storage.pathname!=="/"||storage.search||storage.hash)return null;
    return {appId,configId,appSecret,apiVersion,redirectUri:redirect.href,storageOrigin:storage.origin};
  }catch{return null;}
}
// Random OAuth state, stored as a digest by the future single-use state table.
export function newInstagramState(){const state=randomBytes(32).toString("base64url");return {state,digest:instagramStateDigest(state)};}
export function instagramStateDigest(state:string):string{
  if(!stateRE.test(state))return fail("invalidInput");
  return createHash("sha256").update(state).digest("hex");
}
export function instagramAuthorizeUrl(config:InstagramConfig,state:string):string{
  instagramStateDigest(state);
  const url=new URL("https://www.facebook.com/dialog/oauth");
  url.search=new URLSearchParams({client_id:config.appId,config_id:config.configId,display:"popup",override_default_response_type:"true",redirect_uri:config.redirectUri,response_type:"code",state,prompt:"login"}).toString();
  return url.href;
}
// Use a dedicated 32-byte key. Bind the ciphertext to the exact PARARI owner and
// IG account via GCM associated data so copied rows cannot be decrypted elsewhere.
function encryptionKey(encoded:string){const key=Buffer.from(encoded,"base64url");if(key.length!==32||key.toString("base64url")!==encoded)return fail("configuration");return key;}
function aad(owner:string,igUserId:string){if(!uuid.test(owner)||!idRE.test(igUserId))return fail("invalidInput");return Buffer.from("parari-instagram-token-v1:"+owner+":"+igUserId);}
export function encryptInstagramToken(accessToken:string,owner:string,igUserId:string,key:string):string{
  const iv=randomBytes(12),cipher=createCipheriv("aes-256-gcm",encryptionKey(key),iv);
  cipher.setAAD(aad(owner,igUserId));
  const encrypted=Buffer.concat([cipher.update(tokenValue(accessToken),"utf8"),cipher.final()]);
  return ["v1",iv.toString("base64url"),cipher.getAuthTag().toString("base64url"),encrypted.toString("base64url")].join(".");
}
export function decryptInstagramToken(value:string,owner:string,igUserId:string,key:string):string{
  try{
    const pieces=value.split(".");
    if(pieces.length!==4||pieces[0]!=="v1"||pieces.slice(1).some(p=>!/^[A-Za-z0-9_-]+$/.test(p)))return fail("invalidInput");
    const [iv,tag,data]=pieces.slice(1).map(p=>Buffer.from(p,"base64url"));
    if(iv.length!==12||tag.length!==16||data.length<8||data.length>4096)return fail("invalidInput");
    const decipher=createDecipheriv("aes-256-gcm",encryptionKey(key),iv);
    decipher.setAAD(aad(owner,igUserId));decipher.setAuthTag(tag);
    return tokenValue(Buffer.concat([decipher.update(data),decipher.final()]).toString("utf8"));
  }catch{return fail("invalidInput");}
}
// A single attempt, bounded timeout, fixed API hosts, no redirect following,
// no raw provider response or request URL in thrown errors. Never retry publish automatically.
async function requestJson(fetcher:typeof fetch,url:URL,init:RequestInit={}):Promise<Json>{
  let res:Response;
  try{res=await fetcher(url,{...init,redirect:"error",cache:"no-store",signal:AbortSignal.timeout(15000)});}
  catch{return fail("providerUnavailable");}
  if(res.status===429)return fail("rateLimit");
  if(res.status>=500)return fail("providerUnavailable");
  let data:Json;
  try{data=asObject(await res.json());}catch{return fail("invalidResponse");}
  if(!res.ok||data.error){
    const err=data.error&&typeof data.error==="object"?data.error as Json:{};
    if(res.status===401||err.code===190)return fail("tokenExpired");
    if(res.status===403||err.code===10||err.code===200)return fail("permission");
    if(err.code===4||err.code===17||err.code===32||err.code===613)return fail("rateLimit");
    return fail("providerRejected");
  }
  return data;
}
const form=(data:Record<string,string>)=>({method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams(data)});
function graph(config:InstagramConfig,path:string):URL{
  if(!version.test(config.apiVersion)||!/^\/(?:me(?:\/assigned_instagram_accounts)?|debug_token|oauth\/access_token|[0-9]{1,32}(?:\/(?:media|media_publish))?)$/.test(path))return fail("invalidInput");
  return new URL("https://graph.facebook.com/"+config.apiVersion+path);
}
const bearer=(accessToken:string)=>({Authorization:"Bearer "+tokenValue(accessToken)});
function expiration(value:unknown,dataAccess:unknown,now:number):string{
  if(typeof value!=="number"||!Number.isSafeInteger(value)||value*1000<=now||value*1000>now+65*86400000)return fail("invalidResponse");
  if(dataAccess!==undefined&&dataAccess!==0&&(typeof dataAccess!=="number"||!Number.isSafeInteger(dataAccess)||dataAccess*1000<=now))return fail("invalidResponse");
  const expiry=typeof dataAccess==="number"&&dataAccess>0?Math.min(value,dataAccess):value;
  return new Date(expiry*1000).toISOString();
}
export async function getInstagramAccount(config:InstagramConfig,accessToken:string,fetcher:typeof fetch=fetch):Promise<InstagramAccount>{
  const url=graph(config,"/me/assigned_instagram_accounts");url.searchParams.set("fields","id,username");
  const result=await requestJson(fetcher,url,{headers:bearer(accessToken)});
  // Never pick a destination silently from multiple authorized accounts.
  if(!Array.isArray(result.data))return fail("invalidResponse");
  if(result.data.length!==1||((result.paging as Json|undefined)?.next))return fail("permission");
  const entry=asObject(result.data[0]),userId=exactId(entry.id);
  if(typeof entry.username!=="string"||!/^[A-Za-z0-9_.]{1,30}$/.test(entry.username))return fail("invalidResponse");
  // Unified Login only supplies professional accounts; the endpoint does not
  // distinguish Business vs Creator. Do not invent an account subtype.
  return {userId,username:entry.username,accountType:"PROFESSIONAL"};
}
export async function exchangeInstagramCode(config:InstagramConfig,code:string,fetcher:typeof fetch=fetch,now=Date.now()):Promise<InstagramToken>{
  if(!code||code.length>4096||/[^\x21-\x7e]/.test(code))return fail("invalidInput");
  const url=graph(config,"/oauth/access_token");
  url.search=new URLSearchParams({client_id:config.appId,client_secret:config.appSecret,code,redirect_uri:config.redirectUri}).toString();
  const result=await requestJson(fetcher,url);
  const accessToken=tokenValue(result.access_token);
  const debug=graph(config,"/debug_token");debug.searchParams.set("input_token",accessToken);
  const info=asObject((await requestJson(fetcher,debug,{headers:bearer(config.appId+"|"+config.appSecret)})).data);
  if(info.is_valid!==true||exactId(info.app_id)!==config.appId)return fail("permission");
  const grantedScopes=scopeSet(info.scopes);
  if(!hasPublishingScopes(grantedScopes)||grantedScopes.some(s=>!([...INSTAGRAM_SCOPES,"public_profile"] as readonly string[]).includes(s)))return fail("permission");
  const expiresAt=expiration(info.expires_at,info.data_access_expires_at,now);
  const me=graph(config,"/me");me.searchParams.set("fields","client_business_id");
  const clientBusinessId=exactId((await requestJson(fetcher,me,{headers:bearer(accessToken)})).client_business_id);
  const account=await getInstagramAccount(config,accessToken,fetcher);
  return {accessToken,issuedAt:new Date(now).toISOString(),expiresAt,grantedScopes:[...INSTAGRAM_SCOPES],clientBusinessId,configId:config.configId,account};
}
// Unified Login SUAT refresh needs wider business_management permissions.
// Instead users explicitly reconnect before expiry; do not request those rights.
// Only a signed, temporary MP4 belonging to the authorized job can be sent
// to Meta. The bucket is not created by this change. No user-specified URLs.
export const REEL_TEMP_BUCKET="parari-reel-temporary";
export function validateInstagramVideoUrl(config:InstagramConfig,src:string,owner:string,jobId:string):string{
  if(!uuid.test(owner)||!uuid.test(jobId)||/[\u0000-\u001f\u007f\\]/.test(src))return fail("invalidInput");
  try{
    const url=new URL(src);
    const path="/storage/v1/object/sign/"+REEL_TEMP_BUCKET+"/"+owner+"/"+jobId+".mp4";
    if(url.protocol!=="https:"||url.origin!==config.storageOrigin||url.pathname!==path||url.username||url.password||url.hash||!url.searchParams.get("token")||url.searchParams.getAll("token").length!==1||[...url.searchParams.keys()].some(k=>k!=="token"))return fail("invalidInput");
    return url.href;
  }catch{return fail("invalidInput");}
}
export type InstagramContainerStatus="IN_PROGRESS"|"FINISHED"|"ERROR"|"EXPIRED"|"PUBLISHED";
export async function createInstagramReelContainer(config:InstagramConfig,input:{owner:string;jobId:string;accountId:string;accessToken:string;videoUrl:string;caption:string;shareToFeed:boolean},fetcher:typeof fetch=fetch):Promise<string>{
  if(!idRE.test(input.accountId)||typeof input.caption!=="string"||Array.from(input.caption).length>2200||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(input.caption))return fail("invalidInput");
  const videoUrl=validateInstagramVideoUrl(config,input.videoUrl,input.owner,input.jobId);
  const body=form({media_type:"REELS",video_url:videoUrl,caption:input.caption,share_to_feed:String(input.shareToFeed)});
  const data=await requestJson(fetcher,graph(config,"/"+input.accountId+"/media"),{...body,headers:{...body.headers,...bearer(input.accessToken)}});
  return exactId(data.id);
}
export async function getInstagramContainerStatus(config:InstagramConfig,containerId:string,accessToken:string,fetcher:typeof fetch=fetch):Promise<InstagramContainerStatus>{
  if(!idRE.test(containerId))return fail("invalidInput");
  const url=graph(config,"/"+containerId);url.searchParams.set("fields","status_code");
  const data=await requestJson(fetcher,url,{headers:bearer(accessToken)});
  const status=data.status_code;
  if(status==="IN_PROGRESS"||status==="FINISHED"||status==="ERROR"||status==="EXPIRED"||status==="PUBLISHED")return status;
  return fail("invalidResponse");
}
// The future persisted job runner MUST claim the job atomically and check
// FINISHED before invoking this operation. A timeout is ambiguous; reconcile,
// never automatically issue another publish request.
export async function publishInstagramReel(config:InstagramConfig,accountId:string,containerId:string,accessToken:string,fetcher:typeof fetch=fetch):Promise<string>{
  if(!idRE.test(accountId)||!idRE.test(containerId))return fail("invalidInput");
  const body=form({creation_id:containerId});
  const result=await requestJson(fetcher,graph(config,"/"+accountId+"/media_publish"),{...body,headers:{...body.headers,...bearer(accessToken)}});
  return exactId(result.id);
}
export async function getInstagramReelPermalink(config:InstagramConfig,mediaId:string,accessToken:string,fetcher:typeof fetch=fetch):Promise<string|null>{
  if(!idRE.test(mediaId))return fail("invalidInput");
  const url=graph(config,"/"+mediaId);url.searchParams.set("fields","permalink");
  const result=await requestJson(fetcher,url,{headers:bearer(accessToken)});
  try{const link=new URL(String(result.permalink??""));return link.protocol==="https:"&&(link.hostname==="www.instagram.com"||link.hostname==="instagram.com")&&!link.username&&!link.password&&!link.port&&!link.search&&!link.hash&&/^\/(?:reel|p)\/[A-Za-z0-9_-]+\/?$/.test(link.pathname)?link.href:null;}catch{return null;}
}
