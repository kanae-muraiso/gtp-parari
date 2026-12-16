// 2026-12-16 JST — reader's own device opt-in, opt-out and rate-limited test.
import {randomUUID} from "node:crypto";
import {NextRequest,NextResponse} from "next/server";
import {supabaseAdmin as db} from "@/lib/billing/supabaseAdmin";
import {newsletterUuid} from "@/lib/parari/newsletter/subscribeSsot";
import {devicesTable,pushConfig,sendNewsletterPush,validatedSubscription,validPushEndpoint} from "@/lib/parari/newsletter/pushServer";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const json=(data:unknown,status=200)=>NextResponse.json(data,{status,headers:{"Cache-Control":"private, no-store",Vary:"Authorization"}});
async function actor(req:NextRequest){
 const token=req.headers.get("authorization")?.match(/^Bearer (.+)$/i)?.[1];
 if(!token)return null;
 const {data,error}=await db.auth.getUser(token);
 if(error||!data.user)return null;
 // Only use the session_id of the token already authenticated by Supabase.
 try{const sid=JSON.parse(Buffer.from(token.split(".")[1],"base64url").toString()).session_id;
   return typeof sid==="string"&&newsletterUuid.test(sid)?{user:data.user.id,session:sid}:null;
 }catch{return null;}
}
export async function GET(req:NextRequest){
 try{
   const user=await actor(req);if(!user)return json({ok:false},401);
   const config=pushConfig();
   return json({ok:true,available:!!config&&config.origin===req.nextUrl.origin,publicKey:config?.origin===req.nextUrl.origin?config.publicKey:null});
 }catch{return json({ok:false},503);}
}
export async function POST(req:NextRequest){
 try{
   const user=await actor(req);if(!user)return json({ok:false},401);
   const b=await req.json().catch(()=>null);
   if(!b||!["status","enable","disable","test"].includes(b.action))return json({ok:false},400);
   const config=pushConfig();
   const origin=req.nextUrl.origin;
   if(b.action!=="disable"&&(!config||origin!==config.origin))return json({ok:false},503);
   if(b.action==="enable"){
     const s=validatedSubscription(b.subscription);if(!s)return json({ok:false},400);
     const {data,error}=await db.rpc("parari_register_newsletter_push",{p_user:user.user,p_session:user.session,p_origin:origin,p_endpoint:s.endpoint,p_key:s.p256dh,p_auth:s.auth});
     if(error)throw error;
     return data?json({ok:true,enabled:true}):json({ok:false,code:"device-limit"},409);
   }
   if(!validPushEndpoint(b.endpoint))return json({ok:false},400);
   const owned=()=>db.from(devicesTable);
   if(b.action==="disable"){
     const {error}=await owned().delete().eq("user_id",user.user).eq("session_id",user.session).eq("origin",origin).eq("endpoint",b.endpoint);
     if(error)throw error;return json({ok:true,enabled:false});
   }
   if(b.action==="status"){
     const {data,error}=await owned().select("id").eq("user_id",user.user).eq("session_id",user.session).eq("origin",origin).eq("endpoint",b.endpoint).maybeSingle();
     if(error)throw error;return json({ok:true,enabled:!!data});
   }
   const testId=typeof b.testId==="string"&&newsletterUuid.test(b.testId)?b.testId:randomUUID();
   // Claim one test per minute per registered device. Never a broadcast or a
   // publication; no effects on existing issue analytics.
   const {data,error}=await owned().update({last_test_at:new Date().toISOString()}).eq("user_id",user.user).eq("session_id",user.session).eq("origin",origin).eq("endpoint",b.endpoint)
     .lt("last_test_at",new Date(Date.now()-60_000).toISOString()).select("id,endpoint,p256dh,auth").maybeSingle();
   if(error)throw error;if(!data)return json({ok:false,code:"retry"},429);
   let providerStatus:number|null=null;
   const result=await sendNewsletterPush(data,"test",config!,{id:testId,onResult:status=>{providerStatus=status;}});
   // Log only transport outcome, never subscription endpoint, keys or reader data.
   console.info("[newsletter-push-test]",JSON.stringify({result,providerStatus}));
   if(result==="expired"){await owned().delete().eq("id",data.id);return json({ok:false,code:"expired",providerStatus,testId},410);}
   return result==="sent"?json({ok:true,providerStatus,testId}):json({ok:false,code:"delivery",providerStatus,testId},503);
 }catch{return json({ok:false},503);}
}
