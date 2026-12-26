import {NextRequest,NextResponse} from "next/server";
import {authorSubscribers,SUBSCRIBER_PAGE_SIZE} from "@/lib/parari/workSubscriptions/managementServer";
import {marketingSubscriberCsv} from "@/lib/parari/workSubscriptions/subscriberCsv";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export const maxDuration=120;
const headers={"Cache-Control":"private, no-store","Vary":"Authorization","X-Content-Type-Options":"nosniff"};
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers});
const token=(r:NextRequest)=>r.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1]??null;
export async function GET(r:NextRequest){
 const auth=token(r);
 if(!auth)return reply({ok:false,code:"unauthenticated"},401);
 try{
  const id=r.nextUrl.searchParams.get("workId")??"";
  const offset=Number(r.nextUrl.searchParams.get("offset")??"0");
  const forExport=r.nextUrl.searchParams.get("format")==="csv";
  if(!Number.isSafeInteger(offset)||offset<0||offset%SUBSCRIBER_PAGE_SIZE!==0||offset>1000000||(forExport&&offset!==0))return reply({ok:false,code:"invalid"},400);
  const result=await authorSubscribers(auth,id,offset,forExport);
  if(result.status!=="ok")return reply({ok:false,code:result.status},result.status==="unauthenticated"?401:result.status==="not_found"?404:result.status==="too_many"?422:409);
  if(forExport)return new NextResponse(marketingSubscriberCsv(result.rows),{status:200,headers:{...headers,"Content-Type":"text/csv; charset=utf-8","Content-Disposition":'attachment; filename="parari-marketing-'+result.work.id+'.csv"'}});
  return reply({ok:true,work:result.work,rows:result.rows,total:result.total,offset:result.offset});
 }catch{return reply({ok:false,code:"unavailable"},503);}
}
