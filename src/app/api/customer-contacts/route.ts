// src/app/api/customer-contacts/route.ts
// 2026-12-27 JST — PART: authenticated private CONTACT listing and fresh CSV.
import {NextRequest,NextResponse} from "next/server";
import {authorContacts,type ContactResult} from "@/lib/parari/customerContacts/contactsServer";
import {CONTACT_FILTERS,CONTACT_PAGE_SIZE,CONTACT_SCAN_LIMIT,type ContactFilter} from "@/lib/parari/customerContacts/contactsTypes";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export const maxDuration=120;
const headers={"Cache-Control":"private, no-store",Vary:"Authorization","X-Content-Type-Options":"nosniff"};
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers});
const bearer=(r:NextRequest)=>r.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1]??null;
function response(result:ContactResult){
 if(result.status!=="ok")return reply({ok:false,code:result.status},result.status==="unauthenticated"?401:result.status==="unverified"?403:result.status==="too_many"?422:409);
 if("csv" in result)return new NextResponse(result.csv,{headers:{...headers,"Content-Type":"text/csv; charset=utf-8","Content-Disposition":'attachment; filename="parari-marketing-contacts.csv"'}});
 return reply({ok:true,...result.list});
}
export async function POST(r:NextRequest){
 const token=bearer(r);if(!token)return reply({ok:false,code:"unauthenticated"},401);
 try{
  const body=await r.json().catch(()=>null);
  if(!body||typeof body!=="object"||Object.keys(body).some(k=>!["offset","filter","query"].includes(k)))return reply({ok:false,code:"invalid"},400);
  const offset=body.offset??0,filter=body.filter??"all",query=body.query??"";
  if(!Number.isSafeInteger(offset)||offset<0||offset%CONTACT_PAGE_SIZE!==0||offset>CONTACT_SCAN_LIMIT||!CONTACT_FILTERS.includes(filter as ContactFilter)||typeof query!=="string"||query.length>200)return reply({ok:false,code:"invalid"},400);
  return response(await authorContacts(token,{format:"list",offset,filter,query}));
 }catch{return reply({ok:false,code:"unavailable"},503);}
}
export async function GET(r:NextRequest){
 const token=bearer(r);if(!token)return reply({ok:false,code:"unauthenticated"},401);
 if(r.nextUrl.searchParams.get("format")!=="csv"||[...r.nextUrl.searchParams.keys()].some(k=>k!=="format"))return reply({ok:false,code:"invalid"},400);
 try{return response(await authorContacts(token,{format:"csv",offset:0,filter:"all",query:""}));}catch{return reply({ok:false,code:"unavailable"},503);}
}
