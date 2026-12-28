import {NextRequest,NextResponse} from "next/server";
import {authorSubscriptionChoices,authorSubscriptionSettings,updateAuthorSubscriptionSettings} from "@/lib/parari/workSubscriptions/offerServer";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const reply=(data:unknown,status=200)=>NextResponse.json(data,{status,headers:{"Cache-Control":"private, no-store"}});
const token=(r:NextRequest)=>r.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1]??null;
export async function GET(r:NextRequest){
 try{
  if(r.nextUrl.searchParams.get("choices")==="1"){
   const offset=Number(r.nextUrl.searchParams.get("offset")??"0");
   if(!Number.isSafeInteger(offset)||offset<0||offset>10000)return reply({ok:false},400);
   const result=await authorSubscriptionChoices(token(r),offset);
   return result?reply({ok:true,...result}):reply({ok:false},401);
  }
  const result=await authorSubscriptionSettings(r.nextUrl.searchParams.get("workId")??"",token(r));
  if(result.status!=="ok")return reply({ok:false},result.status==="unauthenticated"?401:404);
  const {id,title,visibility,mode,enabled,eligible,privateWork}=result.settings;
  return reply({ok:true,settings:{id,title,visibility,mode,enabled,eligible,privateWork}});
 }catch{return reply({ok:false},503);}
}
export async function POST(r:NextRequest){
 try{
  const body=await r.json().catch(()=>null);
  if(!body||typeof body.workId!=="string")return reply({ok:false,code:"invalid"},400);
  const result=await updateAuthorSubscriptionSettings(body.workId,token(r),body);
  return reply({ok:result==="saved",code:result},result==="saved"?200:result==="unauthenticated"?401:result==="not_found"?404:result==="invalid"?400:409);
 }catch{return reply({ok:false,code:"unavailable"},503);}
}
