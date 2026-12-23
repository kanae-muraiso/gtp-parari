// Instagram deletion-only Storage sweep; exported for synthetic tests.
// No provider traffic, and never list/delete any other storage bucket.
const table="parari_instagram_deletions",bucket="parari-reel-temporary";
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
// Supabase client is supplied by the authenticated Edge Function.
export async function sweepInstagramDeletions(db:any,now=new Date(),makeLease=()=>crypto.randomUUID()){
  const iso=now.toISOString();
  const {data:rows,error}=await db.from(table).select("owner_user_id").or("lease_until.is.null,lease_until.lt."+iso).order("last_checked_at",{ascending:true,nullsFirst:true}).limit(20);
  if(error)throw Error("deletion_select");
  let completed=0,removed=0,failed=0;
  for(const row of rows??[]){
    const owner=row.owner_user_id;
    if(typeof owner!=="string"||!uuid.test(owner)){failed++;continue;}
    const lease=makeLease();
    const {data:claim,error:claimError}=await db.from(table)
      .update({last_checked_at:iso,lease_id:lease,lease_until:new Date(now.getTime()+15*60*1000).toISOString()})
      .eq("owner_user_id",owner).or("lease_until.is.null,lease_until.lt."+iso)
      .select("finish_after").maybeSingle();
    if(claimError){failed++;continue;}
    if(!claim)continue;
    // A 15-minute lease exceeds the worker wall-clock limit. Do not release
    // until all Storage actions finish; a new connection cannot start while
    // the marker exists. Never delete paths outside owner/UUID.mp4.
    let done=false;
    try{
      const storage=db.storage.from(bucket);
      for(let batch=0;batch<3;batch++){
        const {data:files,error:listError}=await storage.list(owner,{limit:100,offset:0,sortBy:{column:"name",order:"asc"}});
        if(listError||!Array.isArray(files))throw Error("deletion_list");
        if(files.length===0){
          if(Date.parse(claim.finish_after)<=now.getTime()){
            const {data:cleared,error:clearError}=await db.from(table).delete().eq("owner_user_id",owner).eq("lease_id",lease).select("owner_user_id").maybeSingle();
            if(clearError||!cleared)throw Error("deletion_finish");
            done=true;completed++;
          }
          break;
        }
        if(files.some(f=>!f.id||typeof f.name!=="string"||!f.name.endsWith(".mp4")||!uuid.test(f.name.slice(0,-4))))throw Error("deletion_unexpected_path");
        const {error:removeError}=await storage.remove(files.map(f=>owner+"/"+f.name));
        if(removeError)throw Error("deletion_remove");
        removed+=files.length;
      }
    }catch{failed++;}
    finally{
      if(!done){
        const {error:releaseError}=await db.from(table).update({lease_id:null,lease_until:null}).eq("owner_user_id",owner).eq("lease_id",lease);
        if(releaseError)failed++;
      }
    }
  }
  return {completed,removed,failed};
}
