import {NextRequest,NextResponse} from "next/server";
import {supabaseAdmin} from "@/lib/billing/supabaseAdmin";
import {getEffectivePlan,getPlanEntitlements} from "@/lib/billing/plan";
import {getUserBillingByUserId} from "@/lib/billing/supabaseBilling";
import {isReferenceBookSsot,parseBookOutline} from "@/lib/parari/book/pageRefs";
import {isContributionBook,isContributionUuid,validContributionStamp} from "@/lib/parari/book/contributions";
import {loadContributionSnapshot} from "@/lib/parari/book/contributionsServer";

export const runtime="nodejs";
const headers={"Cache-Control":"private, no-store"};
const json=(body:object,status=200)=>NextResponse.json(body,{status,headers});
async function actor(request:NextRequest){
 const token=request.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
 if(!token)return null;
 const {data,error}=await supabaseAdmin.auth.getUser(token);
 return error?null:data.user?.id??null;
}
async function loadBook(id:string,userId:string){
 const {protectedSubscriptionWorkIds}=await import("@/lib/parari/workSubscriptions/policyStore");
 if((await protectedSubscriptionWorkIds([id])).has(id))return null;
 const {data,error}=await supabaseAdmin.from("parari_books").select("id,owner,title,content,visibility,is_public,is_deleted,expires_at").eq("id",id).maybeSingle();
 if(error||!data||data.is_deleted===true||data.visibility!=="private"||data.is_public!==false||(data.expires_at&&!(Date.parse(data.expires_at)>Date.now())))return null;
 if(data.owner!==userId){
  const {data:grant,error:grantError}=await supabaseAdmin.from("parari_work_collaborators").select("role").eq("work_id",id).eq("user_id",userId).maybeSingle();
  if(grantError||grant?.role!=="editor")return null;
 }
 return data;
}
async function limits(owner:string){
 const [billing,profile]=await Promise.all([getUserBillingByUserId(owner),supabaseAdmin.from("profiles").select("is_monitor").eq("user_id",owner).maybeSingle()]);
 if(profile.error)throw Error("Plan check failed");
 return getPlanEntitlements(getEffectivePlan(billing),profile.data?.is_monitor===true);
}
function failed(error:{message?:string;code?:string}|null){
 const code=String(error?.message??"").match(/CONTRIBUTION_[A-Z_]+/)?.[0]??"CONTRIBUTION_UNAVAILABLE";
 return json({ok:false,code},code==="CONTRIBUTION_NOT_FOUND"?404:code==="CONTRIBUTION_UNAVAILABLE"?503:409);
}
export async function GET(request:NextRequest){
 try{
  const id=request.nextUrl.searchParams.get("bookId");
  if(!isContributionUuid(id))return json({ok:false},400);
  const user=await actor(request);if(!user)return json({ok:false},401);
  const book=await loadBook(id,user);if(!book)return json({ok:false},404);
  if(!isContributionBook(book.content)){
   if(book.owner!==user)return json({ok:false},404);
   const plan=await limits(book.owner);
   const {error}=await supabaseAdmin.from("parari_contribution_books").select("book_id").eq("book_id",id).limit(1);
   return json({ok:true,active:false,title:book.title,canActivate:!error&&plan.canCollaborate&&isReferenceBookSsot(book.content??"")&&parseBookOutline(book.content??"").length===0,available:!error});
  }
  const snapshot=await loadContributionSnapshot(id,user);if(!snapshot)return json({ok:false},403);
  return json({ok:true,active:true,title:snapshot.title,isOwner:snapshot.owner===user,entries:snapshot.entries.map(e=>({id:e.id,title:e.title,authorName:e.authorName,stamp:e.stamp,deliveredAt:e.deliveredAt??null,canEdit:e.authorId===user}))});
 }catch{return json({ok:false,code:"CONTRIBUTION_UNAVAILABLE"},503);}
}
export async function POST(request:NextRequest){
 try{
  const user=await actor(request);if(!user)return json({ok:false},401);
  const body=await request.json().catch(()=>null),id=body?.bookId;
  if(!isContributionUuid(id))return json({ok:false},400);
  const book=await loadBook(id,user);if(!book)return json({ok:false},404);
  const plan=await limits(book.owner);
  if(!plan.canCollaborate)return json({ok:false,code:"CONTRIBUTION_PLUS_REQUIRED"},403);
  if(body?.action==="activate"){
   if(book.owner!==user)return json({ok:false},403);
   if(!isReferenceBookSsot(book.content??"")||(!isContributionBook(book.content)&&parseBookOutline(book.content??"").length!==0))return json({ok:false,code:"CONTRIBUTION_EMPTY_BOOK_REQUIRED"},409);
   const {data,error}=await supabaseAdmin.rpc("parari_activate_contribution_book",{p_book:id,p_actor:user});
   return error?failed(error):json({ok:true,active:data?.active===true});
  }
  if(body?.action==="deliver"){
   if(!isContributionBook(book.content)||!isContributionUuid(body.pageId))return json({ok:false},400);
   const {data,error}=await supabaseAdmin.rpc("parari_deliver_contribution",{p_book:id,p_page:body.pageId,p_actor:user});
   return error?failed(error):json({ok:true,deliveredAt:data?.deliveredAt,reused:data?.reused===true});
  }
  if(body?.action!=="append"||!isContributionBook(book.content)||!isContributionUuid(body.requestId)||!validContributionStamp(body.date,body.time))return json({ok:false,code:"CONTRIBUTION_INVALID"},400);
  const authorPlan=await limits(user);
  const {data,error}=await supabaseAdmin.rpc("parari_append_contribution",{p_book:id,p_actor:user,p_request:body.requestId,p_date:body.date,p_time:body.time,p_page_cap:Math.min(plan.pageLimitPerWork??300,300),p_writer_cap:authorPlan.workLimit??2147483647});
  if(error)return failed(error);
  if(!isContributionUuid(data?.pageId))return json({ok:false},503);
  return json({ok:true,pageId:data.pageId,reused:data.reused===true});
 }catch{return json({ok:false,code:"CONTRIBUTION_UNAVAILABLE"},503);}
}
