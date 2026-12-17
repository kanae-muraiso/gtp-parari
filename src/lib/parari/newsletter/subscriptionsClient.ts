import {supabase} from "@/lib/supabaseClient";
export type NewsletterCard={id:string;title:string;cover_image:string|null;owner:string;created_at?:string;available?:boolean;readingStatus?:import("./readingStatus").IssueReadStatus;subscriptionTier?:"free"|"paid";monthlyBilling?:{amount:number;currency:string}};
const endpoint="/api/newsletter/subscriptions";
export async function newsletterRequest(query="",method="GET",body?:object){
  const {data:{session}}=await supabase.auth.getSession();
  const response=await fetch(endpoint+query,{method,cache:"no-store",headers:{...(session?{Authorization:"Bearer "+session.access_token}:{}),...(body?{"Content-Type":"application/json"}:{})},...(body?{body:JSON.stringify(body)}:{})});
  return {response,data:await response.json(),session};
}
