// 2026-12-28 JST | PART: private customer MESSAGE settings (not email consent).
import {NextRequest,NextResponse} from "next/server";
import {subscriptionActor} from "@/lib/parari/workSubscriptions/offerServer";
import {customerMessageSettings} from "@/lib/parari/messages/customerServer";
import {MESSAGE_UUID} from "@/lib/parari/messages/customerTypes";
const headers={"Cache-Control":"private, no-store","Vary":"Authorization","X-Content-Type-Options":"nosniff"};
const reply=(data:unknown,status=200)=>NextResponse.json(data,{status,headers});
const actor=(r:NextRequest)=>subscriptionActor(r.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1]??null);
export async function GET(r:NextRequest){
 try{const user=await actor(r);if(!user)return reply({ok:false},401);
 const thread=r.nextUrl.searchParams.get("threadId");if(thread&&!MESSAGE_UUID.test(thread))return reply({ok:false},400);
 const s=await customerMessageSettings(user.id,null,thread);return s?reply({ok:true,...s}):reply({ok:false},404);
 }catch{return reply({ok:false},503);}
}
export async function POST(r:NextRequest){
 try{const user=await actor(r);if(!user)return reply({ok:false},401);
 const b=await r.json().catch(()=>null);
 if(!b||typeof b!=="object")return reply({ok:false},400);
 let s;
 if(Object.keys(b).length===1&&typeof b.accepting==="boolean")s=await customerMessageSettings(user.id,b.accepting);
 else if(Object.keys(b).length===2&&typeof b.threadId==="string"&&MESSAGE_UUID.test(b.threadId)&&typeof b.blocked==="boolean")s=await customerMessageSettings(user.id,null,b.threadId,b.blocked);
 else return reply({ok:false},400);
 return s?reply({ok:true,...s}):reply({ok:false},404);
 }catch{return reply({ok:false},503);}
}
