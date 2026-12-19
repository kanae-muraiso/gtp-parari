import {supabase} from "@/lib/supabaseClient";
export async function stepbookRequest(query="",method="GET",body?:object){
 const {data:{session}}=await supabase.auth.getSession();
 const response=await fetch("/api/stepbook"+query,{method,cache:"no-store",headers:{...(session?{Authorization:"Bearer "+session.access_token}:{}),...(body?{"Content-Type":"application/json"}:{})},...(body?{body:JSON.stringify(body)}:{})});
 return {response,data:await response.json(),session};
}
