"use client";
import {useEffect,useState} from "react";
import {supabase} from "@/lib/supabaseClient";
import {useUiLanguage} from "./UiLanguage";
const KEY="parari_extension_lecture";
const CALENDAR_KEY="parari_extension_calendar_page";
const EVENT="parari-extensions-changed";
// Authoring preference only; never use this for permissions or billing.
function useExtensionPreference(key:string){
 const [enabled,setEnabled]=useState(false),[loading,setLoading]=useState(true);
 useEffect(()=>{
  let live=true,seq=0;
  async function reload(){const ticket=++seq;const {data:{session}}=await supabase.auth.getSession();if(live&&ticket===seq){setEnabled(session?.user.user_metadata?.[key]===true);setLoading(false);}}
  void reload();
  const {data:{subscription}}=supabase.auth.onAuthStateChange((_event,session)=>{seq++;if(live){setEnabled(session?.user.user_metadata?.[key]===true);setLoading(false);}});
  window.addEventListener(EVENT,reload);
  return()=>{live=false;subscription.unsubscribe();window.removeEventListener(EVENT,reload);};
 },[key]);
 return {enabled,loading};
}
export function useLectureExtension(){return useExtensionPreference(KEY);}
export function useCalendarPageExtension(){return useExtensionPreference(CALENDAR_KEY);}
export function LectureExtensionOption(){
 const {enabled,loading}=useLectureExtension(),{t}=useUiLanguage();
 const calendar=useCalendarPageExtension();
 const [busy,setBusy]=useState(false),[error,setError]=useState("");
 async function change(value:boolean,key=KEY){
  setBusy(true);setError("");
  try{const {error}=await supabase.auth.updateUser({data:{[key]:value}});if(error)throw error;window.dispatchEvent(new Event(EVENT));}
  catch{setError(t("設定を保存できませんでした。","Could not save the preference."));}finally{setBusy(false);}
 }
 return <section className="rounded-2xl border p-4"><h3 className="font-bold">PARARI EXTENSIONS</h3><p className="my-2 text-xs text-neutral-600">{t("必要なパネルだけを挿入メニューに追加します。解除しても既存作品は消えません。","Choose optional panels for the insert menu. Disabling keeps existing works.")}</p><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={enabled} disabled={loading||busy} onChange={e=>void change(e.target.checked)}/>LECTURE</label><label className="mt-2 flex items-center gap-2 text-sm"><input type="checkbox" checked={calendar.enabled} disabled={calendar.loading||busy} onChange={e=>void change(e.target.checked,CALENDAR_KEY)}/>CALENDAR PANEL</label>{error&&<p role="alert" className="text-xs text-red-700">{error}</p>}</section>;
}
