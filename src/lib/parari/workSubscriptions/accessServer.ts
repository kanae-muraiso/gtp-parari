// 2026-12-26 JST | STEP 2: authorization, not a new content format.
import "server-only";
import {createHash} from "node:crypto";
import {supabaseAdmin} from "@/lib/billing/supabaseAdmin";
import {workSubscriptionPolicy} from "./policyStore";
import {isOrdinarySubscriptionSource} from "./server";

type Work={id:string;owner:string;content:string|null;visibility?:string|null;is_public?:boolean|null;is_deleted?:boolean|null;expires_at?:string|null;application_enabled?:boolean|null};
export type SubscriptionReaderDecision="ordinary"|"owner"|"subscriber"|"locked"|"denied";

// The reader ID is supplied only by an authenticated server caller. The RPC
// fences the actual current work, sale/visibility state, owner and digest.
export async function subscriptionReaderDecision(work:Work,userId:string|null):Promise<SubscriptionReaderDecision>{
  const policy=await workSubscriptionPolicy(work.id);
  if(policy?.mode!=="subscriber_only")return "ordinary";
  if(userId&&userId===work.owner)return "owner";
  if(!policy.enabled||policy.author_id!==work.owner||work.visibility!=="private"
    ||work.is_public===true||work.is_deleted||work.application_enabled
    ||(work.expires_at&&Date.parse(work.expires_at)<=Date.now())
    ||!isOrdinarySubscriptionSource(work.content??""))return "denied";
  if(!userId)return "locked";
  const {data,error}=await supabaseAdmin.rpc("parari_work_subscription_reader_grant",{
    p_work_id:work.id,p_reader_id:userId,p_expected_author_id:work.owner,
    p_source_digest:createHash("sha256").update(work.content??"","utf8").digest("hex"),
  });
  if(error)throw error;
  return data===true?"subscriber":"locked";
}
