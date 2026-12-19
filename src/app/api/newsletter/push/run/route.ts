// 2026-12-16 JST — private worker; production Vercel Cron / development-only scheduler.
import {createHmac} from "node:crypto";
import {NextRequest,NextResponse} from "next/server";
import {equalSecret,pushConfig,runNewsletterPush} from "@/lib/parari/newsletter/pushServer";
export const runtime="nodejs";
export const maxDuration=60;
export const dynamic="force-dynamic";
const json=(b:unknown,status=200)=>NextResponse.json(b,{status,headers:{"Cache-Control":"no-store"}});
export async function GET(req:NextRequest){
 if(process.env.VERCEL_ENV==="preview"){
   // pg_net may expose in-flight request headers to DB roles. Never place
   // the long-lived secret in those headers; send a short-lived signature.
   const secret=process.env.NEWSLETTER_PUSH_PREVIEW_CRON_SECRET;
   const timestamp=req.headers.get("x-parari-push-timestamp"),signature=req.headers.get("x-parari-push-signature");
   if(!secret||!timestamp||!signature||!/^\d{10}$/.test(timestamp)||Math.abs(Date.now()/1000-Number(timestamp))>90||
     !equalSecret(createHmac("sha256",secret).update("newsletter-push:"+timestamp).digest("hex"),signature))return json({ok:false},401);
 }else{
   const secret=process.env.CRON_SECRET,token=req.headers.get("authorization")?.match(/^Bearer (.+)$/i)?.[1];
   if(!secret||!token||!equalSecret(secret,token))return json({ok:false},401);
 }
 const config=pushConfig();
 if(!config)return json({ok:true,disabled:true});
 if(process.env.VERCEL_ENV==="preview"&&config.origin!=="https://preview.parari.app")return json({ok:false},503);
 try{const result=await runNewsletterPush(config);try{await (await import("@/lib/parari/stepbook/push")).runStepbookPush(config);}catch{/* STEPBOOK must not interrupt NEWSLETTER. */}return json({ok:true,...result});}catch{return json({ok:false},503);}
}
