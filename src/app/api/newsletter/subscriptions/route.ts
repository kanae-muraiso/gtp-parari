import {NextRequest,NextResponse} from "next/server";
import {supabaseAdmin} from "@/lib/billing/supabaseAdmin";
import {newsletterUuid} from "@/lib/parari/newsletter/subscribeSsot";
import {availableNewsletterBook,isNewsletterSubscribed,listAuthorNewsletterBooks,listReaderNewsletterBooks,subscriptionTable} from "@/lib/parari/newsletter/subscriptionsServer";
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
    const [book,subscribed]=await Promise.all([availableNewsletterBook(bookId),user?isNewsletterSubscribed(user.id,bookId):Promise.resolve(false)]);
    return json({available:!!book,subscribed,book:book?{id:book.id,title:book.title||"BOOK"}:null});
  }catch{return json({ok:false},503);}
}
export async function POST(request:NextRequest){
  try{
    const user=await actor(request);if(!user)return json({ok:false},401);
    const body=await request.json().catch(()=>null),id=body?.bookId;
    if(typeof id!=="string"||!newsletterUuid.test(id))return json({ok:false},400);
    const book=await availableNewsletterBook(id);
    if(!book)return json({ok:false},404);
    // The reader is the verified actor, never supplied by the caller.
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
    // Cancellation is always allowed for your own row, even if the book is closed.
    const {error}=await supabaseAdmin.from(subscriptionTable).delete().eq("user_id",user.id).eq("book_id",id);
    if(error)throw error;
    return json({ok:true,subscribed:false});
  }catch{return json({ok:false},503);}
}
