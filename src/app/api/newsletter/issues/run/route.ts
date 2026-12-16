// 2026-12-16 JST — trusted scheduled worker, no content or credentials in responses.
import {NextRequest,NextResponse} from "next/server";
import {dueOperations,runScheduled,validId} from "@/lib/parari/newsletter/issueOperationsServer";
export const runtime="nodejs";
export const maxDuration=60;
const response=(value:unknown,status=200)=>NextResponse.json(value,{status,headers:{"Cache-Control":"no-store"}});
async function run(bookId?:string,token?:string){
  try{
    const rows=await dueOperations(bookId,token);
    let published=0,failed=0;
    for(const row of rows){try{if(await runScheduled(row))published++;}catch{failed++;}}
    return response({ok:failed===0,processed:rows.length,published,failed},failed?503:200);
  }catch{return response({ok:false},503);}
}
export async function GET(req:NextRequest){
  if(!process.env.CRON_SECRET||req.headers.get("authorization")!==`Bearer ${process.env.CRON_SECRET}`)return response({ok:false},401);
  return run();
}
// Preview deployments do not receive Vercel Cron. Development DB's pg_cron
// calls this with the random, revision-bound per-reservation token.
export async function POST(req:NextRequest){
  if(process.env.VERCEL_ENV!=="preview")return response({ok:false},404);
  const token=req.headers.get("authorization")?.match(/^Bearer (.+)$/i)?.[1];
  const b=await req.json().catch(()=>null);
  if(!validId(token)||!validId(b?.bookId))return response({ok:false},401);
  return run(b.bookId,token);
}
