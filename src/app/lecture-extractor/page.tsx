import { redirect } from "next/navigation";
// Preserve legacy sign-in/checkout links without creating a second application.
export default async function LegacyLecturePage({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
 const query=await searchParams, params=new URLSearchParams();
 for(const [key,value] of Object.entries(query)){
  if(typeof value==="string")params.append(key,value);
  else if(Array.isArray(value))for(const item of value)params.append(key,item);
 }
 const suffix=params.toString();
 redirect("/lecture"+(suffix?"?"+suffix:""));
}
