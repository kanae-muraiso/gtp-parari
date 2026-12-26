import {NextRequest,NextResponse} from "next/server";
import {subscriptionOffer} from "@/lib/parari/workSubscriptions/offerServer";
import {registerWorkSubscription,cancelWorkSubscription} from "@/lib/parari/workSubscriptions/server";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const headers={"Cache-Control":"private, no-store"};
const reply=(data:unknown,status=200)=>NextResponse.json(data,{status,headers});
const token=(r:NextRequest)=>r.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1]??null;
export async function GET(r:NextRequest){
 try{
  const offer=await subscriptionOffer(r.nextUrl.searchParams.get("workId")??"",token(r));
  return offer?reply({ok:true,offer}):reply({ok:false},404);
 }catch{return reply({ok:false},503);}
}
export async function POST(r:NextRequest){
 const auth=token(r);
 if(!auth)return reply({ok:false,code:"unauthenticated"},401);
 try{
  const body=await r.json().catch(()=>null);
  if(!body||typeof body!=="object")return reply({ok:false,code:"invalid_confirmation"},400);
  if(body.action==="cancel"){
   const ok=body.confirmed===true&&await cancelWorkSubscription(auth,body.workId);
   return reply({ok,code:ok?"cancelled":"unavailable"},ok?200:409);
  }
  if(body.action!=="register")return reply({ok:false,code:"invalid_confirmation"},400);
  const result=await registerWorkSubscription(auth,body);
  return reply({ok:result==="registered",code:result},result==="registered"?200:result==="unauthenticated"?401:result==="invalid_confirmation"?400:409);
 }catch{return reply({ok:false,code:"unavailable"},503);}
}
