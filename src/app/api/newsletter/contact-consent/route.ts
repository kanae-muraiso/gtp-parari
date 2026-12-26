// STEP 3: explicit reader consent foundation. Existing subscription routes
// and reader grants are unchanged until STEP 4 connects the UI.
import {NextRequest,NextResponse} from "next/server";
import {newsletterConsentOffer,updateNewsletterConsent} from "@/lib/parari/customerContacts/newsletterConsentServer";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const headers={"Cache-Control":"private, no-store",Vary:"Authorization"};
const json=(body:unknown,status=200)=>NextResponse.json(body,{status,headers});
const bearer=(r:NextRequest)=>r.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1]??null;
export async function GET(request:NextRequest){
  try{
    const result=await newsletterConsentOffer(bearer(request),request.nextUrl.searchParams.get("bookId")??"");
    return result.status==="ok"?json({ok:true,offer:result.offer}):json({ok:false},result.status==="unauthenticated"?401:400);
  }catch{return json({ok:false},503);}
}
export async function POST(request:NextRequest){
  try{
    if(!bearer(request))return json({ok:false},401);
    const result=await updateNewsletterConsent(bearer(request),await request.json().catch(()=>null));
    if(result==="saved"||result==="revoked")return json({ok:true,result});
    return json({ok:false,code:result},result==="unauthenticated"?401:result==="invalid"?400:result==="unverified"?403:409);
  }catch{return json({ok:false},503);}
}
