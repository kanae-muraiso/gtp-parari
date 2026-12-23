// src/app/api/instagram/data-deletion/route.ts
// 2026-12-23 JST — PART: preview-only, authenticated self-service deletion.
// No Meta call; no PAGE/BOOK, account, billing or Instagram post deletion.
import {NextRequest,NextResponse} from "next/server";
import {supabaseAdmin} from "@/lib/billing/supabaseAdmin";
import {beginInstagramDeletion,instagramDeletionStatus} from "@/lib/parari/instagram/deletionStore";
import {IG_COOKIE} from "@/lib/parari/instagram/connectionPolicy";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const headers={"Cache-Control":"private, no-store","Referrer-Policy":"no-referrer"};
const reply=(status:number,body:object)=>NextResponse.json(body,{status,headers});
function previewOrigin(){
  // Independent of Meta credentials: users can delete even with expired tokens
  // or a temporarily disabled provider configuration.
  if(process.env.VERCEL_ENV!=="preview"||process.env.NEXT_PUBLIC_PARARI_REELS_ENABLED!=="1")return null;
  try{
    const url=new URL(process.env.PARARI_INSTAGRAM_REDIRECT_URI??"");
    return url.protocol==="https:"&&url.pathname==="/api/instagram/oauth/callback"&&!url.username&&!url.password&&!url.search&&!url.hash?url.origin:null;
  }catch{return null;}
}
async function owner(req:NextRequest){
  const token=req.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
  if(!token)return null;
  const {data,error}=await supabaseAdmin.auth.getUser(token);
  return error||!data.user?null:data.user.id;
}
export async function GET(req:NextRequest){
  try{
    const origin=previewOrigin();if(!origin||req.nextUrl.origin!==origin)return reply(404,{ok:false,code:"disabled"});
    const id=await owner(req);if(!id)return reply(401,{ok:false,code:"login"});
    return reply(200,{ok:true,status:await instagramDeletionStatus(id)});
  }catch{return reply(503,{ok:false,code:"unavailable"});}
}
export async function POST(req:NextRequest){
  try{
    const origin=previewOrigin();if(!origin||req.nextUrl.origin!==origin)return reply(404,{ok:false,code:"disabled"});
    if(req.headers.get("origin")!==origin)return reply(403,{ok:false,code:"origin"});
    const id=await owner(req);if(!id)return reply(401,{ok:false,code:"login"});
    const input=await req.json().catch(()=>null);
    if(!input||input.action!=="deleteInstagramData"||input.confirmed!==true||Object.keys(input).length!==2)return reply(400,{ok:false,code:"confirm"});
    const status=await beginInstagramDeletion(id);
    if(status==="busy")return reply(409,{ok:false,code:"busy"});
    const response=reply(202,{ok:true,status:"pending"});
    response.cookies.set(IG_COOKIE,"",{httpOnly:true,secure:true,sameSite:"lax",path:"/",maxAge:0});
    return response;
  }catch{return reply(503,{ok:false,code:"unavailable"});}
}
