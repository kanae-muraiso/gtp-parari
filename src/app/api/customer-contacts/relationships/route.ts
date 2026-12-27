// 2026-12-27 JST — PART: read-only, owner-scoped feature relationship endpoint.
import {NextRequest,NextResponse} from "next/server";
import {authorRelationships} from "@/lib/parari/customerContacts/relationshipsServer";
import {RELATION_KINDS,type RelationKind} from "@/lib/parari/customerContacts/relationshipTypes";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export const maxDuration=120;
const headers={"Cache-Control":"private, no-store","Vary":"Authorization","X-Content-Type-Options":"nosniff"};
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers});
export async function GET(r:NextRequest){
 const auth=r.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1]??null;
 if(!auth)return reply({ok:false,code:"unauthenticated"},401);
 try{
  const kind=r.nextUrl.searchParams.get("kind") as RelationKind;
  if(!RELATION_KINDS.includes(kind)||r.nextUrl.searchParams.has("format"))return reply({ok:false,code:"invalid"},400);
  const result=await authorRelationships(auth,kind,r.nextUrl.searchParams.get("sourceId")??"",Number(r.nextUrl.searchParams.get("offset")??"0"));
  if(result.status==="ok")return reply({ok:true,...result.page});
  return reply({ok:false,code:result.status},result.status==="invalid"?400:result.status==="unauthenticated"?401:result.status==="unverified"?403:404);
 }catch{return reply({ok:false,code:"unavailable"},503);}
}
