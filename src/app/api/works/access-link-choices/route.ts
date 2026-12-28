// 2026-12-29 JST — PART: read-only authenticated BUTTON choice projection.
import {NextRequest,NextResponse} from "next/server";
import {authorAccessButtonChoices} from "@/lib/parari/workAccess/buttonChoicesServer";
import {ACCESS_BUTTON_PAGE_SIZE} from "@/lib/parari/workAccess/buttonChoices";

export const runtime="nodejs";
export const dynamic="force-dynamic";
const reply=(data:unknown,status=200)=>NextResponse.json(data,{status,headers:{"Cache-Control":"private, no-store",Vary:"Authorization"}});
export async function GET(r:NextRequest){
 try{
  const token=r.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1]??null;
  if(!token)return reply({ok:false},401);
  const offset=Number(r.nextUrl.searchParams.get("offset")??"0");
  if(!Number.isSafeInteger(offset)||offset<0||offset>10000||offset%ACCESS_BUTTON_PAGE_SIZE!==0)return reply({ok:false},400);
  const result=await authorAccessButtonChoices(token,offset);
  return result?reply({ok:true,...result}):reply({ok:false},401);
 }catch{return reply({ok:false},503);}
}
