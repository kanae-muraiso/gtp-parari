"use client";
// A user-editable startup/UI preference only. Never use it for API permissions,
// ownership, billing or RLS. Existing STUDIO users retain their workspace.
import {supabase} from "@/lib/supabaseClient";
import {notifyParariExperienceChanged} from "@/components/parari/hooks/useParariExperience";
export const VIDEO_HOME_KEY="parari_home_workspace";
export function videoHome(metadata:Record<string,unknown>|undefined|null){return metadata?.[VIDEO_HOME_KEY]==="video";}
export async function rememberVideoHome(){
  const {data:{user},error}=await supabase.auth.getUser();
  if(error||!user)return false;
  if(videoHome(user.user_metadata))return true;
  if(user.user_metadata?.[VIDEO_HOME_KEY]==="studio")return false;
  const {data,error:experienceError}=await supabase.rpc("get_my_parari_experience");
  if(experienceError)throw Error("Could not check your workspace preference.");
  const row=Array.isArray(data)?data[0]:data;
  if(row?.studio_enabled)return false;
  const {error:saveError}=await supabase.auth.updateUser({data:{[VIDEO_HOME_KEY]:"video"}});
  if(saveError)throw Error("Could not save your VIDEO startup preference.");
  notifyParariExperienceChanged();return true;
}
