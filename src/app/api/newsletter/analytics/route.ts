// 2026-12-16 JST — PART: Authenticated, read-only author dashboard endpoint.
import {NextRequest,NextResponse} from "next/server";
import {supabaseAdmin} from "@/lib/billing/supabaseAdmin";
import {validId,IssueOperationError} from "@/lib/parari/newsletter/issueOperationsServer";
import {loadNewsletterAnalytics} from "@/lib/parari/newsletter/analyticsServer";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const json=(value:unknown,status=200)=>NextResponse.json(value,{status,headers:{"Cache-Control":"private, no-store",Vary:"Authorization"}});
export async function GET(req:NextRequest){
  try{
    const token=req.headers.get("authorization")?.match(/^Bearer (.+)$/i)?.[1];
    if(!token)return json({ok:false},401);
    const {data,error}=await supabaseAdmin.auth.getUser(token);
    if(error||!data.user)return json({ok:false},401);
    const bookId=req.nextUrl.searchParams.get("bookId"),raw=req.nextUrl.searchParams.get("page")??"0";
    if(!validId(bookId)||!/^\d{1,5}$/.test(raw))return json({ok:false},400);
    return json(await loadNewsletterAnalytics(bookId,data.user.id,Number(raw)));
  }catch(e){return json({ok:false},e instanceof IssueOperationError?404:503);}
}
