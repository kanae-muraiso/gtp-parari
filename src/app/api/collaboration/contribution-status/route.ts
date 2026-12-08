import {NextRequest,NextResponse} from "next/server";
import {supabaseAdmin} from "@/lib/billing/supabaseAdmin";
import {isContributionUuid} from "@/lib/parari/book/contributions";
const json=(v:object,status=200)=>NextResponse.json(v,{status,headers:{"Cache-Control":"private, no-store"}});
export async function GET(request:NextRequest){
 try{
  const token=request.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1],pageId=request.nextUrl.searchParams.get("pageId");
  if(!token||!isContributionUuid(pageId))return json({ok:false},400);
  const {data:{user},error}=await supabaseAdmin.auth.getUser(token);if(error||!user)return json({ok:false},401);
  const {data,error:lookupError}=await supabaseAdmin.from("parari_book_contributions").select("book_id,delivered_at").eq("page_id",pageId).eq("author_id",user.id).maybeSingle();
  if(lookupError)return json({ok:false},503);
  if(!data)return json({ok:true,contribution:null});
  const {data:book,error:bookError}=await supabaseAdmin.from("parari_books").select("owner,visibility,is_deleted,expires_at").eq("id",data.book_id).maybeSingle();
  if(bookError||!book||book.is_deleted||book.visibility!=="private"||(book.expires_at&&Date.parse(book.expires_at)<=Date.now()))return json({ok:true,contribution:null});
  if(book.owner!==user.id){
   const {data:member,error:memberError}=await supabaseAdmin.from("parari_work_collaborators").select("role").eq("work_id",data.book_id).eq("user_id",user.id).maybeSingle();
   if(memberError||member?.role!=="editor")return json({ok:true,contribution:null});
  }
  return json({ok:true,contribution:{bookId:data.book_id,deliveredAt:data.delivered_at}});
 }catch{return json({ok:false},503);}
}
