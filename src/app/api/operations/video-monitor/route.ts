import {NextRequest,NextResponse} from "next/server";
import {createClient} from "@supabase/supabase-js";
import {supabaseAdmin} from "@/lib/billing/supabaseAdmin";
import {VIDEO_MIXER_MONITOR_KEY,isVideoMixerMonitor} from "@/lib/billing/productMonitor";

export const runtime="nodejs";
export const dynamic="force-dynamic";
const response=(body:Record<string,unknown>,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"no-store"}});
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function handle(request:NextRequest,write:boolean){
 try{
  const token=request.headers.get("authorization")?.match(/^Bearer\s+([^\s]+)$/i)?.[1];
  if(!token)return response({ok:false,error:"Sign in required."},401);
  const {data:{user:actor},error:authError}=await supabaseAdmin.auth.getUser(token);
  if(authError||!actor)return response({ok:false,error:"Sign in required."},401);
  // Run the existing operations access RPC as the authenticated actor, never as service_role.
  const scoped=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,{
   global:{headers:{Authorization:"Bearer "+token}},auth:{persistSession:false,autoRefreshToken:false}
  });
  const {data:access,error:accessError}=await scoped.rpc("get_my_operations_access");
  const row=Array.isArray(access)?access[0]:access;
  if(accessError||row?.is_superuser!==true)return response({ok:false,error:"SUPERUSER access required."},403);
  const body=write?await request.json().catch(()=>null):null;
  const id=write?body?.userId:request.nextUrl.searchParams.get("userId");
  if(typeof id!=="string"||!UUID.test(id)||(write&&typeof body?.enabled!=="boolean"))return response({ok:false,error:"Invalid request."},400);
  const {data:target,error:targetError}=await supabaseAdmin.auth.admin.getUserById(id);
  if(targetError||!target.user)return response({ok:false,error:"Account not found."},404);
  if(!write)return response({ok:true,enabled:isVideoMixerMonitor(target.user.app_metadata)});
  const {data:updated,error:updateError}=await supabaseAdmin.auth.admin.updateUserById(id,{app_metadata:{[VIDEO_MIXER_MONITOR_KEY]:body.enabled}});
  if(updateError||!updated.user||isVideoMixerMonitor(updated.user.app_metadata)!==body.enabled)return response({ok:false,error:"Could not update monitor access."},500);
  console.info("[operations/video-monitor]",{actor:actor.id,target:id,enabled:body.enabled});
  return response({ok:true,enabled:isVideoMixerMonitor(updated.user.app_metadata)});
 }catch(error){
  console.error("[operations/video-monitor] request failed",error instanceof Error?error.name:"unknown");
  return response({ok:false,error:"Could not manage monitor access."},500);
 }
}
export async function GET(request:NextRequest){return handle(request,false);}
export async function POST(request:NextRequest){return handle(request,true);}
