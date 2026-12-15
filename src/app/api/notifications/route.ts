import {NextRequest,NextResponse} from "next/server";
import {supabaseAdmin} from "@/lib/billing/supabaseAdmin";
import {isContributionUuid} from "@/lib/parari/book/contributions";
export const runtime="nodejs";
const headers={"Cache-Control":"private, no-store"};
const json=(value:object,status=200)=>NextResponse.json(value,{status,headers});
const sources=["collaboration","writers","class","application","messages"] as const;
async function actor(request:NextRequest){
 const token=request.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];if(!token)return null;
 const {data,error}=await supabaseAdmin.auth.getUser(token);return error?null:data.user?.id??null;
}
export async function GET(request:NextRequest){
 try{
  const user=await actor(request);if(!user)return json({ok:false},401);
  const offset=Number(request.nextUrl.searchParams.get("offset")??0);if(!Number.isInteger(offset)||offset<0||offset>10000)return json({ok:false},400);
  const [{data,error},{data:notices}]=await Promise.all([supabaseAdmin.rpc("parari_notification_inbox",{p_actor:user,p_unread:request.nextUrl.searchParams.get("unread")==="1",p_offset:offset}),supabaseAdmin.rpc("newsletter_action",{p_actor:user,p_action:"notices",p_book:null,p_issue:null,p_data:{}})]);
  if(error||!data)return json({ok:false},503);
  if(request.nextUrl.searchParams.get("count")==="1")return json({ok:true,unread:(Number(data.unread)||0)+(Number(notices?.unread)||0)});
  const {data:preferences,error:prefError}=await supabaseAdmin.from("parari_notification_preferences").select("source,enabled").eq("user_id",user);
  if(prefError)return json({ok:false},503);
  return json({ok:true,unread:(Number(data.unread)||0)+(Number(notices?.unread)||0),letters:notices?.items||[],items:Array.isArray(data.items)?data.items:[],preferences:Object.fromEntries(sources.map(s=>[s,preferences?.find(p=>p.source===s)?.enabled!==false]))});
 }catch{return json({ok:false},503);}
}
export async function POST(request:NextRequest){
 try{
  const user=await actor(request);if(!user)return json({ok:false},401);
  const body=await request.json().catch(()=>null);
  if(body?.action==="dismissLetter"||body?.action==="readAll"){
   if(body.action==="dismissLetter"&&!isContributionUuid(body.id))return json({ok:false},400);
   const {error}=await supabaseAdmin.rpc("newsletter_action",{p_actor:user,p_action:"dismiss",p_book:null,p_issue:body.action==="readAll"?null:body.id,p_data:{}});
   if(body.action==="dismissLetter")return error?json({ok:false},503):json({ok:true});
  }
  if(body?.action==="read"||body?.action==="readAll"){
   if(body.action==="read"&&!isContributionUuid(body.id))return json({ok:false},400);
   const {error}=await supabaseAdmin.rpc("parari_notification_read",{p_actor:user,p_id:body.action==="readAll"?null:body.id});
   return error?json({ok:false},503):json({ok:true});
  }
  if(body?.action==="readMessages"){
   if(!isContributionUuid(body.threadId)||!Array.isArray(body.messageIds)||body.messageIds.length>1000||!body.messageIds.every(isContributionUuid))return json({ok:false},400);
   const {error}=await supabaseAdmin.rpc("parari_notification_read_messages",{p_actor:user,p_thread:body.threadId,p_messages:[...new Set(body.messageIds)]});
   return error?json({ok:false},503):json({ok:true});
  }
  if(body?.action==="preference"&&sources.includes(body.source)&&typeof body.enabled==="boolean"){
   const {error}=await supabaseAdmin.from("parari_notification_preferences").upsert({user_id:user,source:body.source,enabled:body.enabled},{onConflict:"user_id,source"});
   return error?json({ok:false},503):json({ok:true});
  }
  return json({ok:false},400);
 }catch{return json({ok:false},503);}
}
