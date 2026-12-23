// src/app/api/instagram/connection/route.ts
// 2026-12-23 JST — PART: authenticated Instagram connection controls.
import {NextRequest,NextResponse} from "next/server";
import {supabaseAdmin} from "@/lib/billing/supabaseAdmin";
import {isPublicReelWork,reelEnabled} from "@/lib/parari/reels/sourcePolicy";
import {InstagramApiError,instagramAuthorizeUrl} from "@/lib/parari/instagram/api";
import {browserDigest,connectionConfig,IG_COOKIE,IG_STATE_SECONDS,stateForWork,statusProjection,uuid,IG_LOCALES} from "@/lib/parari/instagram/connectionPolicy";
import {instagramDeletionPending} from "@/lib/parari/instagram/deletionStore";
import {getConnection,startConnection,confirmConnection,purgeExpiredPending,disconnectConnection} from "@/lib/parari/instagram/connectionStore";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const headers={"Cache-Control":"private, no-store","Referrer-Policy":"no-referrer"};
const reply=(status:number,code:string)=>NextResponse.json({ok:false,code},{status,headers});
const ok=(data:object)=>NextResponse.json({ok:true,...data},{headers});
async function owner(request:NextRequest){
  const token=request.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
  if(!token)return null;
  const {data,error}=await supabaseAdmin.auth.getUser(token);
  return error||!data.user?null:data.user.id;
}
function clearCookie(response:NextResponse){response.cookies.set(IG_COOKIE,"",{httpOnly:true,secure:true,sameSite:"lax",path:"/",maxAge:0});return response;}
export async function GET(request:NextRequest){
  if(!reelEnabled())return reply(404,"disabled");
  try{
    const id=await owner(request);if(!id)return reply(401,"login");
    const setting=connectionConfig();
    if(!setting||request.nextUrl.origin!==setting.origin)return ok({status:statusProjection(null,null,false)});
    if(process.env.VERCEL_ENV==="preview"&&await instagramDeletionPending(id))return ok({status:{...statusProjection(null,null),deletionPending:true}});
    const row=await getConnection(id);
    // Expired staged tokens are never confirmable; clear them on the next use.
    // Use a compare-and-set, not an unconditional deletion of newer state.
    if(row)await purgeExpiredPending(row);
    return ok({status:statusProjection(row,browserDigest(request.cookies.get(IG_COOKIE)?.value))});
  }catch{return reply(503,"unavailable");}
}
export async function POST(request:NextRequest){
  if(!reelEnabled())return reply(404,"disabled");
  try{
    const id=await owner(request);if(!id)return reply(401,"login");
    const setting=connectionConfig();
    if(!setting)return reply(503,"unconfigured");
    if(request.nextUrl.origin!==setting.origin||request.headers.get("origin")!==setting.origin)return reply(403,"origin");
    if(process.env.VERCEL_ENV==="preview"&&await instagramDeletionPending(id))return reply(409,"deletionPending");
    const input=await request.json().catch(()=>null) as {action?:unknown;workId?:unknown;locale?:unknown}|null;
    const browserHash=browserDigest(request.cookies.get(IG_COOKIE)?.value);
    if(input?.action==="start"){
      if(typeof input.workId!=="string"||!uuid.test(input.workId)||typeof input.locale!=="string"||!(IG_LOCALES as readonly string[]).includes(input.locale))return reply(400,"invalid");
      const {data:work,error}=await supabaseAdmin.from("parari_books").select("id,owner,visibility,is_deleted,expires_at").eq("id",input.workId).eq("owner",id).maybeSingle();
      if(error)return reply(503,"unavailable");
      if(!work||!isPublicReelWork(work,id))return reply(404,"notPublic");
      const state=stateForWork(input.workId,input.locale);
      await startConnection(id,state.fields);
      const response=ok({url:instagramAuthorizeUrl(setting.config,state.state)});
      response.cookies.set(IG_COOKIE,state.browser,{httpOnly:true,secure:true,sameSite:"lax",path:"/",maxAge:IG_STATE_SECONDS});
      return response;
    }
    if(input?.action==="confirm"){
      if(!browserHash)return reply(409,"invalid");
      const row=await confirmConnection(id,browserHash,setting.config.configId);
      if(!row)return reply(409,"invalid");
      return clearCookie(ok({status:statusProjection(row,null)}));
    }
    if(input?.action==="disconnect"){
      await disconnectConnection(id);
      return clearCookie(ok({status:statusProjection(null,null)}));
    }
    return reply(400,"invalid");
  }catch(error){return reply(503,error instanceof InstagramApiError?error.kind:"unavailable");}
}
