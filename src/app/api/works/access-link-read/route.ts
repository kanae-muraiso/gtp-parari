// 2026-12-29 JST — PART: private reader button status; ID only, no metadata.
import {NextRequest,NextResponse} from "next/server";
import {WORK_ID} from "@/lib/parari/workSubscriptions/links";
import {accessButtonReadWork} from "@/lib/parari/workAccess/buttonReadServer";
const headers={"Cache-Control":"private, no-store",Vary:"Authorization"};
export async function GET(request:NextRequest){
 const token=request.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1]?.trim();
 if(!token)return NextResponse.json({ok:false},{status:401,headers});
 const kind=request.nextUrl.searchParams.get("kind"),id=request.nextUrl.searchParams.get("id");
 if((kind!=="subscription"&&kind!=="purchase")||!id||!WORK_ID.test(id))return NextResponse.json({ok:false},{status:400,headers});
 try{
  const result=await accessButtonReadWork({kind,id},token);
  return result.authenticated?NextResponse.json({ok:true,workId:result.workId},{headers}):NextResponse.json({ok:false},{status:401,headers});
 }catch{return NextResponse.json({ok:false},{status:503,headers});}
}
