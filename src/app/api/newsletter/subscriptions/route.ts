import {NextRequest,NextResponse} from "next/server";
import {supabaseAdmin} from "@/lib/billing/supabaseAdmin";
import {isStepbookBook} from "@/lib/parari/stepbook/policy";
import {courseWork,loadCourse,courseState,publiclyEnrollable} from "@/lib/parari/stepbook/server";
import {newsletterUuid} from "@/lib/parari/newsletter/subscribeSsot";
import {availableNewsletterBook,newsletterReaderAudience,newsletterPaidOffer,listAuthorNewsletterBooks,listReaderNewsletterBooks,subscriptionTable} from "@/lib/parari/newsletter/subscriptionsServer";
import {isNewsletterBook,newsletterAllowsFreeSubscription} from "@/lib/parari/newsletter/issues";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const headers={"Cache-Control":"private, no-store",Vary:"Authorization"};
const json=(value:unknown,status=200)=>NextResponse.json(value,{status,headers});
async function actor(request:NextRequest){
  const token=request.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
  if(!token)return null;
  const {data,error}=await supabaseAdmin.auth.getUser(token);
  return error?null:data.user;
}
export async function GET(request:NextRequest){
  try{
    const user=await actor(request);
    const bookId=request.nextUrl.searchParams.get("bookId");
    if(request.nextUrl.searchParams.get("author")==="1")return user?json({books:await listAuthorNewsletterBooks(user.id)}):json({ok:false},401);
    if(!bookId)return user?json({books:await listReaderNewsletterBooks(user.id)}):json({ok:false},401);
    if(!newsletterUuid.test(bookId))return json({available:false,subscribed:false},400);
    const book=await availableNewsletterBook(bookId);
    // Shared SUBSCRIBE CTA may target STEPBOOK, but enrollment remains a
    // distinct endpoint and cannot write the newsletter subscription ledger.
    if(!book){
      const candidate=await courseWork(bookId);
      if(candidate&&isStepbookBook(candidate.content??"")&&publiclyEnrollable(candidate)){
        const course=await loadCourse(candidate);
        if(course){const progress=await courseState(course,user?.id??null);return json({available:progress.canEnroll,subscribed:progress.enrolled,paid:false,free:true,paidProduct:null,stepbook:true,book:{id:candidate.id,title:candidate.title??"STEPBOOK"}});}
      }
    }
    const audience=book&&user?await newsletterReaderAudience(book,user.id):"public";
    const free=!!book&&newsletterAllowsFreeSubscription(book.content??""),paidProduct=book?await newsletterPaidOffer(book):null;
    return json({available:!!book&&(free||!!paidProduct),subscribed:audience!=="public",paid:audience==="paid",free,paidProduct,...(book&&isNewsletterBook(book.content??"")?{consentRequired:true}:{}),book:book?{id:book.id,title:book.title||"BOOK"}:null});
  }catch{return json({ok:false},503);}
}
export async function POST(request:NextRequest){
  try{
    const user=await actor(request);if(!user)return json({ok:false},401);
    const body=await request.json().catch(()=>null),id=body?.bookId;
    if(typeof id!=="string"||!newsletterUuid.test(id))return json({ok:false},400);
    const book=await availableNewsletterBook(id);
    if(!book||!newsletterAllowsFreeSubscription(book.content??""))return json({ok:false},404);
    // Genuine NEWSLETTER enrollment uses the STEP 3 atomic consent RPC.
    // A retry by an existing reader is idempotent; never infer sharing.
    // Legacy SUBSCRIBE-target BOOKs retain their existing pathway.
    if(isNewsletterBook(book.content??"")){
      if(await newsletterReaderAudience(book,user.id)!=="public")return json({ok:true,subscribed:true});
      return json({ok:false,code:"consent_required"},409);
    }
    // The reader is the authenticated actor, never supplied by the caller.
    const {data,error}=await supabaseAdmin.rpc("parari_join_newsletter",{p_book_id:book.id,p_user_id:user.id});
    if(error)throw error;
    if(data===false)return json({ok:false,code:"limit"},409);
    return json({ok:true,subscribed:true});
  }catch{return json({ok:false},503);}
}
export async function DELETE(request:NextRequest){
  try{
    const user=await actor(request);if(!user)return json({ok:false},401);
    const body=await request.json().catch(()=>null),id=body?.bookId;
    if(typeof id!=="string"||!newsletterUuid.test(id))return json({ok:false},400);
    // A paid purchase must be cancelled through the established Square management path.
    const {data:products,error:productError}=await supabaseAdmin.from("commerce_products").select("id").eq("work_id",id).eq("product_type","recurring").eq("billing_interval","monthly");
    if(productError)throw productError;
    if(products?.length){
      const {data:subscriptions,error:subscriptionError}=await supabaseAdmin.from("commerce_subscriptions").select("id").in("product_id",products.map(p=>p.id)).eq("buyer_user_id",user.id).in("status",["ACTIVE","PENDING","PAYMENT_FAILED"]).is("canceled_at",null).limit(1);
      if(subscriptionError)throw subscriptionError;
      if(subscriptions?.length)return json({ok:false,code:"paid",manageUrl:"/my/purchases"},409);
    }
    // Cancellation is always allowed for your own free row, even if the book is closed.
    const {error}=await supabaseAdmin.from(subscriptionTable).delete().eq("user_id",user.id).eq("book_id",id);
    if(error)throw error;
    return json({ok:true,subscribed:false});
  }catch{return json({ok:false},503);}
}
