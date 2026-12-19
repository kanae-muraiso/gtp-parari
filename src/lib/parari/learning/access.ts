import "server-only";
import {supabaseAdmin as db} from "@/lib/billing/supabaseAdmin";

// No extra query for ordinary public/unlisted works or pre-existing grants.
// Never authorize a membership or sale through CLASS.
export async function learningCanRead(work:{id:string;visibility?:string|null},userId:string|null):Promise<boolean>{
 if(!userId||work.visibility!=="private")return false;
 try{const {data,error}=await db.rpc("parari_learning_can_read",{p_work:work.id,p_user:userId});
 // Fail closed; a missing extension migration must not disrupt existing readers.
 return !error&&data===true;}catch{return false;}
}
