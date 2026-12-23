// Preview only: owner-confirmed generated Reel → private temporary MP4 → Meta.
// Never changes PAGE/BOOK SSOT. All credentials and read URLs stay server side.
import {NextRequest,NextResponse} from "next/server";
import {createHash,randomUUID} from "node:crypto";
import {supabaseAdmin} from "@/lib/billing/supabaseAdmin";
import {compileAuthorizedWork} from "@/lib/parari/reader/compileAuthorizedWork";
import {isPublicReelWork,selectPublicReelSources} from "@/lib/parari/reels/sourcePolicy";
import {connectionConfig} from "@/lib/parari/instagram/connectionPolicy";
import {getConnection} from "@/lib/parari/instagram/connectionStore";
import {createInstagramReelContainer,decryptInstagramToken,getInstagramAccount,getInstagramContainerStatus,getInstagramReelPermalink,hasPublishingScopes,InstagramApiError,publishInstagramReel} from "@/lib/parari/instagram/api";
import {isTerminal,parseReelIntent,projectReelJob,reelUuid,sameReelIntent,validGeneratedMp4,type ReelJob,type ReelStatus} from "@/lib/parari/instagram/reelJobPolicy";
import {activeJob,countRecent,createJob,findIntent,latestJob,loadJob,readVideo,removeVideo,signVideo,signedUpload,transition} from "@/lib/parari/instagram/reelJobStore";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export const maxDuration=60;
const headers={"Cache-Control":"private, no-store","Referrer-Policy":"no-referrer"};
const json=(body:object,status=200)=>NextResponse.json(body,{status,headers});
const err=(status:number,code:string)=>json({ok:false,code},status);
const success=(job:ReelJob|null,extra:object={})=>json({ok:true,job:job?projectReelJob(job):null,...extra});
const setting=()=>process.env.VERCEL_ENV==="preview"&&process.env.PARARI_INSTAGRAM_PUBLISH_ENABLED==="1"?connectionConfig():null;
type Setting=NonNullable<ReturnType<typeof setting>>;
async function owner(req:NextRequest){const token=req.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];if(!token)return null;const {data,error}=await supabaseAdmin.auth.getUser(token);return error?null:data.user?.id??null;}
class JobError extends Error{constructor(readonly code:string){super(code);}}
const errorCode=(e:unknown)=>e instanceof InstagramApiError?e.kind:e instanceof JobError?e.code:"unavailable";
async function ensurePublic(owner:string,workId:string,requirePhoto=false){
  const {data:work,error}=await supabaseAdmin.from("parari_books").select("id,owner,title,content,visibility,is_deleted,expires_at").eq("id",workId).eq("owner",owner).maybeSingle();
  if(error)throw new JobError("unavailable");if(!work||!isPublicReelWork(work,owner)||!work.content)throw new JobError("notPublic");
  const {data:sale,error:saleError}=await supabaseAdmin.from("commerce_products").select("id").eq("work_id",workId).eq("product_type","work").eq("active",true).limit(1).maybeSingle();
  if(saleError)throw new JobError("unavailable");if(sale)throw new JobError("paid");
  if(requirePhoto){const compiled=await compileAuthorizedWork(work,null);if(compiled.error)throw new JobError("unavailable");const source=compiled.reader&&selectPublicReelSources(compiled.reader,work.title??"",owner,process.env.NEXT_PUBLIC_SUPABASE_URL??"");if(!source||!source.photos.length)throw new JobError("noPhotos");}
}
async function destination(owner:string,s:Setting,job?:ReelJob,username?:string){
  const row=await getConnection(owner);
  if(!row?.generation||!row.ig_user_id||!row.username||!row.token_ciphertext||!row.expires_at||Date.parse(row.expires_at)<=Date.now()||row.config_id!==s.config.configId||!hasPublishingScopes(row.granted_scopes??[]))throw new JobError("tokenExpired");
  if((job&&(job.account_generation!==row.generation||job.ig_user_id!==row.ig_user_id||job.destination_username!==row.username))||(username&&username!==row.username))throw new JobError("accountChanged");
  return {generation:row.generation,id:row.ig_user_id,username:row.username,token:decryptInstagramToken(row.token_ciphertext,owner,row.ig_user_id,s.key)};
}
async function terminal(row:ReelJob,state:ReelStatus,code:string|null=null){
  const next=await transition(row,state,{error_code:code});if(next)await removeVideo(next).catch(()=>false);return await loadJob(row.owner_user_id,row.id);
}
async function advance(row:ReelJob,s:Setting){
  const age=Date.now()-Date.parse(row.updated_at);
  if(isTerminal(row.status)){if(!row.media_removed_at)await removeVideo(row).catch(()=>false);return await loadJob(row.owner_user_id,row.id);}
  if(row.status==="publishing"){
    // A crashed/ambiguous publish is NEVER replayed. Reconcile container status
    // when possible, but without a returned media id do not invent a permalink.
    if(age>90000)return terminal(row,"uncertain","publishUnknown");return row;
  }
  if(row.status==="creating"){
    if(age>90000)return terminal(row,"failed","createInterrupted");return row;
  }
  if(Date.parse(row.expires_at)<=Date.now())return terminal(row,"expired","expired");
  // The uploaded status is retained for compatible future workers; this
  // increment uses the awaiting_upload → creating atomic claim directly.
  if(row.status==="awaiting_upload"||row.status==="uploaded"){
    const claim=await transition(row,"creating");if(!claim)return loadJob(row.owner_user_id,row.id);
    try{
      await ensurePublic(row.owner_user_id,row.work_id,true);
      const account=await destination(row.owner_user_id,s,row);
      const bytes=await readVideo(claim);
      if(createHash("sha256").update(bytes).digest("hex")!==row.video_sha256||!validGeneratedMp4(bytes))throw new JobError("videoInvalid");
      const external=await getInstagramAccount(s.config,account.token);if(external.userId!==account.id||external.username!==account.username)throw new JobError("accountChanged");
      const url=await signVideo(claim);
      const container=await createInstagramReelContainer(s.config,{owner:row.owner_user_id,jobId:row.id,accountId:account.id,accessToken:account.token,videoUrl:url,caption:row.caption,shareToFeed:row.share_to_feed});
      await transition(claim,"processing",{container_id:container,error_code:null});return await loadJob(row.owner_user_id,row.id);
    }catch(e){return terminal(claim,"failed",errorCode(e));}
  }
  if(row.status==="processing"){
    if(age<15000)return row;
    const claim=await transition(row,"processing");if(!claim)return loadJob(row.owner_user_id,row.id);
    try{
      await ensurePublic(row.owner_user_id,row.work_id);
      const a=await destination(row.owner_user_id,s,row);
      const result=await getInstagramContainerStatus(s.config,row.container_id!,a.token);
      if(result==="FINISHED")await transition(claim,"ready",{error_code:null});
      else if(result==="ERROR"||result==="EXPIRED")return terminal(claim,"failed","metaProcessingFailed");
      else if(result==="PUBLISHED")return terminal(claim,"uncertain","publishUnknown");
      return await loadJob(row.owner_user_id,row.id);
    }catch(e){const code=errorCode(e);if(code==="providerUnavailable"||code==="rateLimit"||code==="invalidResponse"||code==="unavailable")return await loadJob(row.owner_user_id,row.id);return terminal(claim,"failed",code);}
  }
  if(row.status==="ready"){
    // Stop on any intervening change in visibility, sale, account, or token.
    // Only the explicit confirmed intent may advance this job to publication.
    const claim=await transition(row,"publishing");if(!claim)return loadJob(row.owner_user_id,row.id);
    let mediaId:string;
    try{
      await ensurePublic(row.owner_user_id,row.work_id);
      const a=await destination(row.owner_user_id,s,row);
      const status=await getInstagramContainerStatus(s.config,row.container_id!,a.token);
      if(status==="PUBLISHED")return terminal(claim,"uncertain","publishUnknown");
      if(status!=="FINISHED")return terminal(claim,"failed","metaProcessingFailed");
      await ensurePublic(row.owner_user_id,row.work_id);
      const latest=await destination(row.owner_user_id,s,row);
      // From this point on, even a missing response is potentially a post.
      try{mediaId=await publishInstagramReel(s.config,latest.id,row.container_id!,latest.token);}
      catch(e){console.warn("[instagram-reel] publish result unknown",errorCode(e));return terminal(claim,"uncertain","publishUnknown");}
      // Persist the returned id before any optional permalink request.
      const published=await transition(claim,"published",{media_id:mediaId,error_code:null});
      if(!published)return loadJob(row.owner_user_id,row.id);
      try{const permalink=await getInstagramReelPermalink(s.config,mediaId,latest.token);if(permalink)await transition(published,"published",{permalink});}catch{/* confirmed publication is not downgraded */}
      await removeVideo(published).catch(()=>false);return await loadJob(row.owner_user_id,row.id);
    }catch(e){
      // Exceptions after possible invocation must preserve ambiguous state.
      const current=await loadJob(row.owner_user_id,row.id);if(current?.status==="published")return current;
      return terminal(claim,"uncertain",errorCode(e));
    }
  }
  return row;
}
export async function GET(req:NextRequest){try{
  const s=setting();if(!s||req.nextUrl.origin!==s.origin)return err(404,"disabled");const id=await owner(req);if(!id)return err(401,"login");
  const work=req.nextUrl.searchParams.get("workId")??"";if(!reelUuid.test(work))return err(400,"invalid");
  const row=await latestJob(id,work);return success(row);
}catch{return err(503,"unavailable");}}
export async function POST(req:NextRequest){try{
  const s=setting();if(!s||req.nextUrl.origin!==s.origin)return err(404,"disabled");if(req.headers.get("origin")!==s.origin)return err(403,"origin");
  const id=await owner(req);if(!id)return err(401,"login");const body=await req.json().catch(()=>null) as Record<string,unknown>|null;
  if(body?.action==="create"){
    const i=parseReelIntent(body);if(!i)return err(400,"invalid");await ensurePublic(id,i.workId,true);const a=await destination(id,s,undefined,i.username);
    let j=await findIntent(id,i.idempotencyKey);if(j&&(!sameReelIntent(j,i)||j.account_generation!==a.generation))return err(409,"accountChanged");
    if(!j){if(await activeJob(id))return err(409,"activeJob");if(await countRecent(id)>=20)return err(429,"rateLimit");
      j=await createJob({id:randomUUID(),owner_user_id:id,work_id:i.workId,account_generation:a.generation,ig_user_id:a.id,destination_username:a.username,idempotency_key:i.idempotencyKey,video_sha256:i.sha256,video_bytes:i.bytes,caption:i.caption,share_to_feed:i.shareToFeed});
      if(!j)return err(409,"activeJob");}
    if(j.status!=="awaiting_upload")return success(j);
    if(Date.parse(j.expires_at)<=Date.now()||Date.now()-Date.parse(j.confirmed_at)>600000)return success(await terminal(j,"expired","expired"));
    try{return success(j,{upload:await signedUpload(j)});}catch{return success(j);}
  }
  if(typeof body?.jobId!=="string"||!reelUuid.test(body.jobId))return err(400,"invalid");const row=await loadJob(id,body.jobId);if(!row)return err(404,"missing");
  if(body.action==="advance")return success(await advance(row,s));
  if(body.action==="cancel"){
    if(["awaiting_upload","uploaded","processing","ready"].includes(row.status))return success(await terminal(row,"cancelled","cancelled"));
    return success(row);
  }
  return err(400,"invalid");
}catch(e){const code=errorCode(e);console.warn("[instagram-reel] request failed",code);return err(code==="notPublic"||code==="paid"||code==="noPhotos"?403:code==="accountChanged"||code==="tokenExpired"?409:503,code);}}
