// 2026-12-26 JST | STEP 2: one policy lookup shared by all reader projections.
import "server-only";
import {supabaseAdmin} from "@/lib/billing/supabaseAdmin";

export async function workSubscriptionPolicy(workId:string) {
  const {data,error}=await supabaseAdmin.from("parari_work_subscription_policies")
    .select("work_id,author_id,mode,enabled").eq("work_id",workId).maybeSingle();
  if(error) throw error;
  return data;
}

// Disabled subscriber_only is still protected, never a public fallback.
// Do not turn an unavailable policy store into an empty protection set.
export async function protectedSubscriptionWorkIds(ids:string[]):Promise<Set<string>> {
  const unique=[...new Set(ids)];
  const protectedIds=new Set<string>();
  for(let offset=0;offset<unique.length;offset+=100){
    const {data,error}=await supabaseAdmin.from("parari_work_subscription_policies")
      .select("work_id").in("work_id",unique.slice(offset,offset+100)).eq("mode","subscriber_only");
    if(error)throw error;
    for(const row of data??[])protectedIds.add(row.work_id);
  }
  return protectedIds;
}

// Public author slug routes still resolve to the canonical authenticated /p
// reader. No private title, source, preview, or metadata is returned.
export async function protectedSubscriptionHrefForAuthor(username:string,identifier:string):Promise<string|null>{
  if(!/^[a-zA-Z0-9_-]{1,128}$/.test(identifier))return null;
  const {data:profile,error:profileError}=await supabaseAdmin.from("profiles").select("user_id").eq("username",username).maybeSingle();
  if(profileError||!profile)return null;
  const {data,error}=await supabaseAdmin.from("parari_books").select("id,owner,visibility,is_public,is_deleted,expires_at")
    .eq("owner",profile.user_id).or(["slug","stable_slug","custom_slug"].map(k=>k+".eq."+identifier).join(",")).limit(2);
  if(error||data?.length!==1)return null;
  const row=data[0];
  if(row.is_deleted||(row.expires_at&&Date.parse(row.expires_at)<=Date.now())||row.visibility!=="private"||row.is_public!==false)return null;
  const policy=await workSubscriptionPolicy(row.id);
  return policy?.mode==="subscriber_only"&&policy.enabled&&policy.author_id===row.owner?"/p/"+encodeURIComponent(row.id):null;
}
