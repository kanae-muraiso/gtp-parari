// src/app/api/instagram/oauth/callback/route.ts
// 2026-12-23 JST — PART: one-time OAuth callback and staged confirmation.
// A callback alone does not switch the user's active Instagram account.
import {NextRequest,NextResponse} from "next/server";
import {exchangeInstagramCode,instagramStateDigest} from "@/lib/parari/instagram/api";
import {browserDigest,callbackDestination,connectionConfig,IG_COOKIE,stageToken,type ConnectionRow} from "@/lib/parari/instagram/connectionPolicy";
import {abandonConnection,claimCallback,stageConnection} from "@/lib/parari/instagram/connectionStore";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const headers={"Cache-Control":"private, no-store","Referrer-Policy":"no-referrer"};
export async function GET(request:NextRequest){
  const setting=connectionConfig();
  if(!setting||request.nextUrl.origin!==setting.origin)return NextResponse.json({ok:false,code:"unconfigured"},{status:404,headers});
  let claimed:ConnectionRow|null=null;
  function redirect(result:"pending"|"cancelled"|"failed"|"invalid"){
    const response=NextResponse.redirect(callbackDestination(setting!.origin,claimed,result),303);
    for(const [k,v] of Object.entries(headers))response.headers.set(k,v);
    // Leave the short-lived nonce intact: a concurrent start may have replaced it.
    return response;
  }
  try{
    const state=request.nextUrl.searchParams.get("state")??"",browserHash=browserDigest(request.cookies.get(IG_COOKIE)?.value);
    if(!browserHash||!state)return redirect("invalid");
    claimed=await claimCallback(instagramStateDigest(state),browserHash);
    if(!claimed)return redirect("invalid");
    const code=request.nextUrl.searchParams.get("code")??"";
    if(request.nextUrl.searchParams.has("error")||!code){await abandonConnection(claimed);return redirect("cancelled");}
    const token=await exchangeInstagramCode(setting.config,code);
    if(!await stageConnection(claimed,stageToken(token,claimed.owner_user_id,setting.key)))return redirect("invalid");
    return redirect("pending");
  }catch{
    if(claimed)await abandonConnection(claimed).catch(()=>{});
    return redirect("failed");
  }
}
