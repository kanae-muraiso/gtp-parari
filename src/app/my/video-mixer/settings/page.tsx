"use client";
import {useEffect,useState} from "react";
import {supabase} from "@/lib/supabaseClient";
import {activateStudioForCurrentUser} from "@/lib/parari/workspace/activateStudio";
import useParariExperience from "@/components/parari/hooks/useParariExperience";
import {UiLanguageSwitch,useUiLanguage} from "@/components/parari/settings/UiLanguage";
import VideoHeader from "@/components/parari/panels/videoMixer/VideoHeader";
import PlusBillingIntervalPanel from "@/components/parari/billing/PlusBillingIntervalPanel";
import {loadVideoAccess} from "@/lib/billing/loadVideoAccess";
export default function VideoSettingsPage(){
 const {t,language}=useUiLanguage(),{studioEnabled,loading}=useParariExperience();
 const [email,setEmail]=useState(""),[membership,setMembership]=useState(""),[auth,setAuth]=useState<"loading"|"guest"|"ready">("loading"),[busy,setBusy]=useState(false),[message,setMessage]=useState("");
 const btn="inline-flex rounded-full border border-neutral-300 bg-white px-4 py-2 text-sm font-semibold disabled:opacity-50";
 useEffect(()=>{let live=true;void(async()=>{try{const {data:{user},error}=await supabase.auth.getUser();if(!live)return;if(error||!user){setAuth("guest");return;}setEmail(user.email??"");setAuth("ready");const [p,b]=await Promise.all([supabase.from("profiles").select("is_monitor").eq("user_id",user.id).maybeSingle(),supabase.from("user_billing").select("plan,billing_status").eq("user_id",user.id).maybeSingle()]);if(live){if(p.error||b.error)setMessage("Could not verify membership.");else {const access=await loadVideoAccess();if(live)setMembership(access.kind==="free"?"FREE · VIDEO MIXER "+access.count+" / "+access.limit:access.kind==="video_monitor"?"VIDEO MIXER Monitor":access.kind==="monitor"?"Monitor":"Paid / PLUS");}}}catch{if(live)setAuth("guest");}})();return()=>{live=false};},[]);
 async function portal(){
   if(busy)return;setBusy(true);setMessage("");
   try{const {data:{session}}=await supabase.auth.getSession();if(!session)throw Error(t("再ログインしてください。","Sign in again."));
     const response=await fetch("/api/billing/portal",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+session.access_token},body:JSON.stringify({source:"video-mixer",language})});const data=await response.json();if(!response.ok||!data.url)throw Error(data.error||"Could not open billing.");const url=new URL(data.url);if(url.protocol!=="https:"||url.hostname!=="billing.stripe.com")throw Error("Invalid billing URL");location.assign(url.href);
   }catch(e){setMessage(e instanceof Error?e.message:String(e));}finally{setBusy(false);}
 }
 async function openStudio(){
   if(busy||loading)return;
   if(!studioEnabled&&!window.confirm(t("STUDIOを無料で有効にしますか？同じ会員・作品で通常のPARARI環境を利用できます。","Enable the free STUDIO workspace? Your account and existing works will be shared.")))return;
   setBusy(true);try{if(!studioEnabled)await activateStudioForCurrentUser();location.assign("/my/works");}catch(e){setMessage(e instanceof Error?e.message:String(e));setBusy(false);}
 }
 return <main className="min-h-screen bg-neutral-50 p-4"><div className="mx-auto max-w-[768px] space-y-4"><VideoHeader title={t("設定","Settings")} settings/>
 <section className="rounded-3xl border border-neutral-200 bg-white p-5"><h2 className="font-bold">{t("表示言語","Interface language")}</h2><div className="mt-3"><UiLanguageSwitch/></div></section>
 {auth==="loading"?<p>{t("確認中…","Checking account…")}</p>:auth==="guest"?<a className={btn} href="/login?returnTo=%2Fmy%2Fvideo-mixer%2Fsettings">{t("ログイン","Sign in")}</a>:<>
 <section className="space-y-3 rounded-3xl border border-neutral-200 bg-white p-5"><h2 className="font-bold">{t("アカウント","Account")}</h2><p className="break-all text-sm">{email}</p><a className={btn} href="/my/profile?returnTo=%2Fmy%2Fvideo-mixer%2Fsettings">{t("基本設定","Basic settings")}</a></section>
 <section className="space-y-3 rounded-3xl border border-neutral-200 bg-white p-5"><h2 className="font-bold">{t("プラン・お支払い","Membership & billing")}</h2><p className="text-sm">{membership||"—"}</p><div className="flex flex-wrap gap-2"><a className={btn} href={"/video-mixer?lang="+language}>{t("プランを確認","View membership")}</a><button className={btn} type="button" disabled={busy} onClick={()=>void portal()}>{t("請求管理・解約","Manage billing / cancel")}</button></div></section>
 <PlusBillingIntervalPanel/>
 <section className="space-y-3 rounded-3xl border border-neutral-200 bg-white p-5"><h2 className="font-bold">{t("端末内ストレージ","Personal Storage")}</h2><a className={btn} href="/my/video-mixer?offline=1">{t("ストレージ・オフライン利用","Storage & offline access")}</a></section>
 <details className="rounded-3xl border border-neutral-200 bg-white p-5"><summary className="cursor-pointer font-semibold">{t("通常のPARARI環境を利用する","Use the full PARARI workspace")}</summary><p className="my-3 text-sm text-neutral-600">{t("文章・出版・教室運営なども利用できます。端末内保存ツールだけを使う場合は必要ありません。","Optional: use writing, publishing and class management. Not required for local tools.")}</p><button className={btn} disabled={busy||loading} onClick={()=>void openStudio()} type="button">{studioEnabled?t("STUDIOを開く","Open STUDIO"):t("STUDIOを始める","Enable STUDIO")}</button></details>
 </>}{message&&<p role="status" className="break-words text-sm text-neutral-700">{message}</p>}
 <footer className="text-center text-xs text-neutral-500"><a href={"/privacy?lang="+language} className="underline">{t("プライバシー","Privacy")}</a> · <a href={"/tokusho?lang="+language} className="underline">{t("販売条件","Sales terms")}</a></footer></div></main>;
}
