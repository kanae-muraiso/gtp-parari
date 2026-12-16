// 2026-12-16 JST — authenticated issue opening/explicit confirmation.
import {NextRequest,NextResponse} from "next/server";
import {supabaseAdmin} from "@/lib/billing/supabaseAdmin";
import {newsletterUuid} from "@/lib/parari/newsletter/subscribeSsot";
import {recordNewsletterRead} from "@/lib/parari/newsletter/readingStatusServer";
export const runtime="nodejs";
const json=(data:unknown,status=200)=>NextResponse.json(data,{status,headers:{"Cache-Control":"private, no-store",Vary:"Authorization"}});
export async function POST(request:NextRequest){
 try{
   const token=request.headers.get("authorization")?.match(/^Bearer (.+)$/i)?.[1];
   if(!token)return json({ok:false},401);
   const {data,error}=await supabaseAdmin.auth.getUser(token);
   if(error||!data.user)return json({ok:false},401);
   const b=await request.json().catch(()=>null);
   if(typeof b?.bookId!=="string"||!newsletterUuid.test(b.bookId)||typeof b?.issueId!=="string"||!newsletterUuid.test(b.issueId)||!["open","confirm"].includes(b?.action))return json({ok:false},400);
   return await recordNewsletterRead(data.user.id,b.bookId,b.issueId,b.action)?json({ok:true}):json({ok:false},404);
 }catch{return json({ok:false},503);}
}
