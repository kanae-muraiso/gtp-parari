import {NextRequest,NextResponse} from "next/server";
import {readerPreferences,SUBSCRIBER_PAGE_SIZE} from "@/lib/parari/workSubscriptions/managementServer";
import {readerNewsletterPreferences} from "@/lib/parari/customerContacts/readerNewsletterPreferences";
import {subscriptionActor} from "@/lib/parari/workSubscriptions/offerServer";
import {cancelWorkSubscription,revokeWorkMarketing} from "@/lib/parari/workSubscriptions/server";
import {readerCombinedPreferences} from "@/lib/parari/workSubscriptions/readerCombinedPreferences";
import {grantReaderMarketing} from "@/lib/parari/workSubscriptions/readerMarketingGrant";
import {WORK_ID} from "@/lib/parari/workSubscriptions/links";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const headers={"Cache-Control":"private, no-store","Vary":"Authorization","X-Content-Type-Options":"nosniff"};
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers});
const token=(r:NextRequest)=>r.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1]??null;
export async function GET(r:NextRequest){
 const auth=token(r);
 if(!auth)return reply({ok:false,code:"unauthenticated"},401);
 try{
  const scope=r.nextUrl.searchParams.get("scope")??"works";
  const offset=Number(r.nextUrl.searchParams.get("offset")??"0");
  if((scope!=="works"&&scope!=="marketing"&&scope!=="newsletter"&&scope!=="combined")||!Number.isSafeInteger(offset)||offset<0||offset%SUBSCRIBER_PAGE_SIZE!==0||offset>1000000)return reply({ok:false,code:"invalid"},400);
  const result=scope==="combined"?await readerCombinedPreferences(auth,offset):scope==="newsletter"?await readerNewsletterPreferences(auth,offset):await readerPreferences(auth,scope,offset);
  return result?reply({ok:true,...result}):reply({ok:false,code:"unauthenticated"},401);
 }catch{return reply({ok:false,code:"unavailable"},503);}
}
export async function POST(r:NextRequest){
 const auth=token(r);
 if(!auth)return reply({ok:false,code:"unauthenticated"},401);
 try{
  const body=await r.json().catch(()=>null);
  if(!body||body.confirmed!==true)return reply({ok:false,code:"invalid"},400);
  const actor=await subscriptionActor(auth);
  if(!actor)return reply({ok:false,code:"unauthenticated"},401);
  const ok=body.action==="grant_marketing"&&(body.kind==="work"||body.kind==="newsletter")&&typeof body.workId==="string"&&WORK_ID.test(body.workId)&&typeof body.authorId==="string"&&WORK_ID.test(body.authorId)?await grantReaderMarketing(auth,body.kind,body.workId,body.authorId):
    body.action==="revoke_marketing"&&typeof body.authorId==="string"&&WORK_ID.test(body.authorId)?await revokeWorkMarketing(auth,body.authorId):
    body.action==="cancel_work"&&typeof body.workId==="string"&&WORK_ID.test(body.workId)?await cancelWorkSubscription(auth,body.workId):null;
  return ok===null?reply({ok:false,code:"invalid"},400):ok?reply({ok:true}):reply({ok:false,code:"unavailable"},409);
 }catch{return reply({ok:false,code:"unavailable"},503);}
}
