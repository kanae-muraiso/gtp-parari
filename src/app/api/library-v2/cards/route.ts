// 2027-01-01 JST | PART: Private LIBRARY card projection for existing records.
import {NextRequest,NextResponse} from "next/server";
import {createClient} from "@supabase/supabase-js";
import {authorizedLibraryWorks,libraryCardLimit,libraryUuid,projectLibraryCard,recordedLibraryWorkIds,authorizedSubscribedLibraryWorks} from "@/lib/parari/library/authorizedCards";

export const runtime="nodejs";
export const dynamic="force-dynamic";
const headers={"Cache-Control":"private, no-store",Vary:"Authorization"};
export async function POST(request:NextRequest){
  try{
    const token=request.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
    if(!token)return NextResponse.json({ok:false},{status:401,headers});
    const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if(!url||!key)throw new Error("Missing Supabase configuration");
    const auth=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
    const {data:{user},error}=await auth.auth.getUser(token);
    if(error||!user)return NextResponse.json({ok:false},{status:401,headers});
    const body=await request.json().catch(()=>null);
    if(!Array.isArray(body?.workIds)||body.workIds.length>libraryCardLimit||
      (body.scope!==undefined&&body.scope!=="subscriptions")||
      body.workIds.some((id:unknown)=>typeof id!=="string"||!libraryUuid.test(id)))
      return NextResponse.json({ok:false},{status:400,headers});
    const ids=[...new Set<string>(body.workIds.map((id:string)=>id.toLowerCase()))];
    const db=createClient(url,key,{accessToken:async()=>token,auth:{persistSession:false,autoRefreshToken:false}});
    const works=body.scope==="subscriptions"?await authorizedSubscribedLibraryWorks(db,user.id,ids):
      await authorizedLibraryWorks(db,user.id,await recordedLibraryWorkIds(db,user.id,ids));
    return NextResponse.json({ok:true,cards:works.map(work=>projectLibraryCard(work,user.id))},{headers});
  }catch{
    console.error("[library-v2/cards] lookup failed");
    return NextResponse.json({ok:false},{status:503,headers});
  }
}
