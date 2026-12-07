"use client";
import {useEffect,useState,useRef} from "react";
import {supabase} from "@/lib/supabaseClient";
import {useUiLanguage} from "@/components/parari/settings/UiLanguage";

export default function VideoMonitorAccess({userId}:{userId:string}){
 const {t}=useUiLanguage();
 const [enabled,setEnabled]=useState<boolean|null>(null);
 const [busy,setBusy]=useState(true),[message,setMessage]=useState("");
 const live=useRef(false),lock=useRef(false);
 async function call(next?:boolean){
   if(!supabase)throw Error("Connection unavailable.");
   const {data:{session}}=await supabase.auth.getSession();
   if(!session)throw Error("Sign in again.");
   const headers={Authorization:"Bearer "+session.access_token,"Content-Type":"application/json"};
   const response=await fetch("/api/operations/video-monitor"+(next===undefined?"?userId="+encodeURIComponent(userId):""),{method:next===undefined?"GET":"POST",headers,cache:"no-store",...(next===undefined?{}:{body:JSON.stringify({userId,enabled:next})})});
   const data=await response.json();
   if(!response.ok||data.ok!==true||typeof data.enabled!=="boolean")throw Error(data.error||"Could not verify access.");
   return data.enabled as boolean;
 }
 useEffect(()=>{
   live.current=true;let cancelled=false;
   void call().then(value=>{if(!cancelled)setEnabled(value)}).catch(()=>{if(!cancelled)setMessage(t("権限を確認できませんでした。","Could not check access."))}).finally(()=>{if(!cancelled)setBusy(false)});
   return()=>{cancelled=true;live.current=false};
 },[userId]);
 async function change(next:boolean){
   if(lock.current||busy||enabled===null||next===enabled)return;
   if(!window.confirm(next?t("この会員にVIDEO MIXER専用モニター権限を付与しますか？","Grant VIDEO MIXER monitor access to this account?"):t("VIDEO MIXER専用モニター権限を解除しますか？作品や素材は削除されません。","Revoke VIDEO MIXER monitor access? Works and media will be retained.")))return;
   lock.current=true;setBusy(true);setMessage("");
   try{const value=await call(next);if(live.current){setEnabled(value);setMessage(t("権限を変更しました。","Access updated."));}}
   catch(e){if(live.current){setEnabled(null);setMessage(t("権限を変更または確認できませんでした。再検索してください。","Could not confirm the change. Search again.")+" "+(e instanceof Error?e.message:""));}}
   finally{lock.current=false;if(live.current)setBusy(false);}
 }
 return <section className="mt-6 space-y-3 rounded-2xl border border-neutral-200 bg-neutral-50 p-4">
   <h2 className="text-sm font-bold">{t("商品別モニター","Product monitor access")}</h2>
   <div className="flex flex-wrap items-center justify-between gap-3"><div><div className="text-sm font-semibold">VIDEO MIXER</div><p className="mt-1 text-xs text-neutral-600">{t("動画作品数の制限のみ解除します。通常の会員プラン、WRITERS・CLASS・全体モニター権限は変わりません。","Removes only the VIDEO MIXER work limit. The account plan, WRITERS, CLASS and global monitor access remain unchanged.")}</p></div>
   <div className="flex gap-2">
    <button type="button" disabled={busy||enabled===null||enabled===false} onClick={()=>void change(false)} aria-pressed={enabled===false} className={"rounded-full border px-3 py-2 text-xs font-bold disabled:opacity-60 "+(enabled===false?"bg-neutral-900 text-white":"bg-white")}>{t("なし","Off")}</button>
    <button type="button" disabled={busy||enabled===null||enabled===true} onClick={()=>void change(true)} aria-pressed={enabled===true} className={"rounded-full border px-3 py-2 text-xs font-bold disabled:opacity-60 "+(enabled===true?"bg-neutral-900 text-white":"bg-white")}>{t("モニター","Monitor")}</button>
   </div></div>
   <p className="text-xs text-neutral-600">{busy?t("確認中…","Checking…"):enabled===null?t("状態を確認できません","Unknown status"):enabled?t("付与済み・期限なし","Enabled · no expiry"):t("未付与","Not granted")}</p>
   {message&&<p role="status" className="text-xs text-neutral-700">{message}</p>}
 </section>;
}
