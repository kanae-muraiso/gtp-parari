// 2026-12-16 JST — private worker; production Vercel Cron / development-only scheduler.
import {NextRequest,NextResponse} from "next/server";
import {equalSecret,pushConfig,runNewsletterPush} from "@/lib/parari/newsletter/pushServer";
export const runtime="nodejs";
export const maxDuration=60;
export const dynamic="force-dynamic";
const json=(b:unknown,status=200)=>NextResponse.json(b,{status,headers:{"Cache-Control":"no-store"}});
export async function GET(req:NextRequest){
 const secret=process.env.VERCEL_ENV==="preview"?process.env.NEWSLETTER_PUSH_PREVIEW_CRON_SECRET:process.env.CRON_SECRET;
 const token=req.headers.get("authorization")?.match(/^Bearer (.+)$/i)?.[1];
 if(!secret||!token||!equalSecret(secret,token))return json({ok:false},401);
 const config=pushConfig();
 if(!config)return json({ok:true,disabled:true});
 if(process.env.VERCEL_ENV==="preview"&&config.origin!=="https://preview.parari.app")return json({ok:false},503);
 try{return json({ok:true,...await runNewsletterPush(config)});}catch{return json({ok:false},503);}
}
