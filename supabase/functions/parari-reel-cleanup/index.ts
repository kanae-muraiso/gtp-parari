// Only deployed to the approved dev Supabase project. No Instagram calls,
// no external publication, no bucket other than the temporary Reel bucket.
import {createClient} from "npm:@supabase/supabase-js@2.89.0";
import {sweepInstagramDeletions} from "./deletionSweep.ts";
const bucket="parari-reel-temporary",table="parari_instagram_reel_jobs";
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const terminals=["published","failed","cancelled","expired","uncertain"];
const active=["awaiting_upload","uploaded","creating","processing","ready","publishing"];
Deno.serve(async(req:Request)=>{
  if(req.method!=="POST")return new Response(null,{status:405});
  const secret=req.headers.get("x-parari-cleanup-secret")??"";
  if(!/^[a-f0-9]{64}$/.test(secret))return new Response(null,{status:401});
  const db=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data:auth,error:authError}=await db.from("parari_reel_cleanup_auth").select("secret_sha256").eq("id",1).maybeSingle();
  const hash=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(secret))),b=>b.toString(16).padStart(2,"0")).join("");
  if(authError||!auth||typeof auth.secret_sha256!=="string"||auth.secret_sha256.length!==hash.length)return new Response(null,{status:401});
  let mismatch=0;for(let i=0;i<hash.length;i++)mismatch|=hash.charCodeAt(i)^auth.secret_sha256.charCodeAt(i);if(mismatch!==0)return new Response(null,{status:401});
  const now=new Date(),iso=now.toISOString();let removed=0,failed=0;
  try{
    // Finish explicit deletion requests before the ordinary job sweeps. Lease
    // protects a newly reconnected user from an older overlapping invocation.
    const deletion=await sweepInstagramDeletions(db,now);
    removed+=deletion.removed;failed+=deletion.failed;
    const {error:pendingError}=await db.from("parari_instagram_connections").update({
      oauth_state_hash:null,oauth_browser_hash:null,oauth_expires_at:null,oauth_claimed_at:null,oauth_work_id:null,oauth_locale:null,
      pending_client_business_id:null,pending_config_id:null,pending_ig_user_id:null,pending_username:null,pending_account_type:null,pending_granted_scopes:null,pending_token_ciphertext:null,pending_issued_at:null,pending_expires_at:null,updated_at:iso
    }).lte("oauth_expires_at",iso);
    const {error:expiredError}=await db.from("parari_instagram_connections").update({
      generation:null,client_business_id:null,config_id:null,ig_user_id:null,username:null,account_type:null,granted_scopes:null,token_ciphertext:null,issued_at:null,expires_at:null,updated_at:iso
    }).lte("expires_at",iso);
    if(pendingError||expiredError)failed++;
    // A stopped browser must not leave a job active indefinitely. Never retry
    // a publication whose result may have been lost.
    const {error:e1}=await db.from(table).update({status:"uncertain",error_code:"publishUnknown",updated_at:iso}).eq("status","publishing").lt("expires_at",iso);
    const {error:e2}=await db.from(table).update({status:"expired",error_code:"expired",updated_at:iso}).in("status",active.filter(s=>s!=="publishing")).lt("expires_at",iso);
    if(e1||e2)throw Error("expire");
    // Retry any cleanup failures, including abandoned uploads. Re-sweep recent
    // terminal jobs for 4 hours: a signed upload URL lasts two hours, so an
    // old upload may arrive after the first successful removal.
    const {data:rows,error}=await db.from(table).select("id,owner_user_id,status,media_removed_at").in("status",terminals).or("media_removed_at.is.null,confirmed_at.gt."+new Date(now.getTime()-4*3600000).toISOString()).order("confirmed_at",{ascending:true}).limit(250);
    if(error)throw Error("select");
    for(const j of rows??[]){if(!uuid.test(j.owner_user_id)||!uuid.test(j.id)){failed++;continue;}
      const {error:removeError}=await db.storage.from(bucket).remove([j.owner_user_id+"/"+j.id+".mp4"]);
      if(removeError){failed++;continue;}
      const {error:markError}=await db.from(table).update({media_removed_at:iso}).eq("id",j.id).eq("owner_user_id",j.owner_user_id).in("status",terminals);
      if(markError)failed++;else removed++;
    }
    // Storage-object orphan protection: an account could be deleted while a
    // signed upload is in flight. Sweep only UUID-named files in this bucket,
    // after 4h; never touch other buckets or recent live uploads.
    const cutoff=now.getTime()-4*3600000;
    for(let p=0;p<20;p++){
      const {data:owners,error:listError}=await db.storage.from(bucket).list("",{limit:100,offset:p*100,sortBy:{column:"name",order:"asc"}});
      if(listError){failed++;break;}
      for(const dir of owners??[]){if(!uuid.test(dir.name)||dir.id)continue;
        const {data:files,error:fileError}=await db.storage.from(bucket).list(dir.name,{limit:100,sortBy:{column:"created_at",order:"asc"}});
        if(fileError){failed++;continue;}
        const paths=(files??[]).filter(f=>f.id&&f.name.endsWith(".mp4")&&uuid.test(f.name.slice(0,-4))&&Date.parse(f.created_at??"")<cutoff).map(f=>dir.name+"/"+f.name);
        if(paths.length){const {error}=await db.storage.from(bucket).remove(paths);if(error)failed++;else removed+=paths.length;}
      }
      if((owners??[]).length<100)break;
    }
    return Response.json({ok:failed===0,removed,failed,deletionsCompleted:deletion.completed},{status:failed?503:200});
  }catch{return Response.json({ok:false},{status:503});}
});
