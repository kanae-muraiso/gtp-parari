// src/app/api/works/reel-source/route.ts
// 2026-12-23 JST — PART: authenticated owner-only public Reel source projection.
// No mutations, no original SSOT in responses, no Instagram credentials or posting.
import {NextRequest,NextResponse} from "next/server";
import {supabaseAdmin} from "@/lib/billing/supabaseAdmin";
import {compileAuthorizedWork} from "@/lib/parari/reader/compileAuthorizedWork";
import {isPublicReelWork,reelEnabled,selectPublicReelSources} from "@/lib/parari/reels/sourcePolicy";

export const runtime="nodejs";
export const dynamic="force-dynamic";
const headers={"Cache-Control":"private, no-store"};
const reply=(status:number,code:string)=>NextResponse.json({ok:false,code},{status,headers});
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(request:NextRequest){
  if(!reelEnabled())return reply(404,"disabled");
  const token=request.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
  if(!token)return reply(401,"login");
  try{
    const {data:auth,error:authError}=await supabaseAdmin.auth.getUser(token);
    const user=auth?.user;
    if(authError||!user)return reply(401,"login");
    const body=await request.json().catch(()=>null) as {workId?:unknown}|null;
    if(typeof body?.workId!=="string"||!uuid.test(body.workId))return reply(400,"invalid");
    const {data:work,error}=await supabaseAdmin.from("parari_books")
      .select("id,owner,title,content,visibility,is_deleted,expires_at").eq("id",body.workId).eq("owner",user.id).maybeSingle();
    if(error)return reply(503,"unavailable");
    if(!work||!isPublicReelWork(work,user.id)||!work.content)return reply(404,"notPublic");
    const {data:sale,error:saleError}=await supabaseAdmin.from("commerce_products")
      .select("id").eq("work_id",work.id).eq("product_type","work").eq("active",true).limit(1).maybeSingle();
    if(saleError)return reply(503,"unavailable");
    if(sale)return reply(403,"paid");
    // Anonymous publication projection deliberately omits owner-only and paid
    // panels. This is not the editor's owner-preview projection. Do not expose
    // the reader object, raw PAGEs, suppressed panels, or skipped references.
    const compiled=await compileAuthorizedWork(work,null);
    if(compiled.error)return reply(503,"unavailable");
    if(!compiled.reader)return reply(422,"unsupported");
    const source=selectPublicReelSources(compiled.reader,work.title??compiled.reader.document.book.title,work.owner,process.env.NEXT_PUBLIC_SUPABASE_URL??"");
    if(!source)return reply(422,"unsupported");
    return NextResponse.json({ok:true,source},{headers});
  }catch{return reply(503,"unavailable");}
}
