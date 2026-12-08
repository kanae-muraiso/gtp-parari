"use client";
import {useEffect,useState} from "react";
import {supabase} from "@/lib/supabaseClient";
import {activateStudioForCurrentUser} from "@/lib/parari/workspace/activateStudio";
import useParariExperience from "@/components/parari/hooks/useParariExperience";
import {usePreferredUiLocale} from "@/components/parari/settings/PreferredUiLocale";
import {legacyUiLanguage,localizedHref} from "@/lib/parari/i18n/locale";
import PublicLocaleSelect from "@/components/parari/settings/PublicLocaleSelect";
import {LectureExtensionOption} from "@/components/parari/settings/LectureExtensionOption";
import VideoHeader from "@/components/parari/panels/videoMixer/VideoHeader";
import PlusBillingIntervalPanel from "@/components/parari/billing/PlusBillingIntervalPanel";
import {loadVideoAccess} from "@/lib/billing/loadVideoAccess";
export default function VideoSettingsPage(){
 const {t,locale}=usePreferredUiLocale("ja"),language=legacyUiLanguage(locale),{studioEnabled,loading}=useParariExperience();
 const [email,setEmail]=useState(""),[membership,setMembership]=useState(""),[auth,setAuth]=useState<"loading"|"guest"|"ready">("loading"),[busy,setBusy]=useState(false),[message,setMessage]=useState("");
 const btn="inline-flex rounded-full border border-neutral-300 bg-white px-4 py-2 text-sm font-semibold disabled:opacity-50";
 useEffect(()=>{let live=true;void(async()=>{try{const {data:{user},error}=await supabase.auth.getUser();if(!live)return;if(error||!user){setAuth("guest");return;}setEmail(user.email??"");setAuth("ready");const [p,b]=await Promise.all([supabase.from("profiles").select("is_monitor").eq("user_id",user.id).maybeSingle(),supabase.from("user_billing").select("plan,billing_status").eq("user_id",user.id).maybeSingle()]);if(live){if(p.error||b.error)setMessage(t("local.verifyFailed"));else {const access=await loadVideoAccess();if(live)setMembership(access.kind==="free"?"FREE · VIDEO MIXER "+access.count+" / "+access.limit:access.kind==="video_monitor"?"VIDEO MIXER Monitor":access.kind==="monitor"?"Monitor":"Paid / PLUS");}}}catch{if(live)setAuth("guest");}})();return()=>{live=false};},[]);
 async function portal(){
   if(busy)return;setBusy(true);setMessage("");
   try{const {data:{session}}=await supabase.auth.getSession();if(!session)throw Error(t("local.signAgain"));
     const response=await fetch("/api/billing/portal",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+session.access_token},body:JSON.stringify({source:"video-mixer",language})});const data=await response.json();if(!response.ok||!data.url)throw Error(data.error||t("local.portalFailed"));const url=new URL(data.url);if(url.protocol!=="https:"||url.hostname!=="billing.stripe.com")throw Error("Invalid billing URL");location.assign(url.href);
   }catch(e){setMessage(e instanceof Error?e.message:String(e));}finally{setBusy(false);}
 }
 async function openStudio(){
   if(busy||loading)return;
   if(!studioEnabled&&!window.confirm(t("local.enableConfirm")))return;
   setBusy(true);try{if(!studioEnabled)await activateStudioForCurrentUser();location.assign("/my/works");}catch(e){setMessage(e instanceof Error?e.message:String(e));setBusy(false);}
 }
 return <main lang={locale} className="min-h-screen bg-neutral-50 p-4"><div className="mx-auto max-w-[768px] space-y-4"><VideoHeader title={t("common.settings")} settings/>
 <section className="rounded-3xl border border-neutral-200 bg-white p-5"><h2 className="font-bold">{t("common.language")}</h2><div className="mt-3"><PublicLocaleSelect locale={locale} inPlace/></div></section>
 {auth==="loading"?<p>{t("local.checking")}</p>:auth==="guest"?<a className={btn} href={localizedHref("/login?returnTo=%2Fmy%2Fvideo-mixer%2Fsettings",locale)}>{t("local.signIn")}</a>:<>
 <LectureExtensionOption />
 <section className="space-y-3 rounded-3xl border border-neutral-200 bg-white p-5"><h2 className="font-bold">{t("local.account")}</h2><p className="break-all text-sm">{email}</p><a className={btn} href="/my/profile?returnTo=%2Fmy%2Fvideo-mixer%2Fsettings">{t("local.basic")}</a></section>
 <section className="space-y-3 rounded-3xl border border-neutral-200 bg-white p-5"><h2 className="font-bold">{t("local.billing")}</h2><p className="text-sm">{membership||"—"}</p><div className="flex flex-wrap gap-2"><a className={btn} href={localizedHref("/video-mixer",locale)}>{t("local.viewPlan")}</a><button className={btn} type="button" disabled={busy} onClick={()=>void portal()}>{t("local.manage")}</button></div></section>
 {locale!=="ja"&&locale!=="en"&&<p className="text-xs text-neutral-500">{t("local.legacyNotice")}</p>}<div lang={language}><PlusBillingIntervalPanel/></div>
 <section className="space-y-3 rounded-3xl border border-neutral-200 bg-white p-5"><h2 className="font-bold">{t("local.storage")}</h2><a className={btn} href="/my/video-mixer?offline=1">{t("local.offline")}</a></section>
 <details className="rounded-3xl border border-neutral-200 bg-white p-5"><summary className="cursor-pointer font-semibold">{t("local.full")}</summary><p className="my-3 text-sm text-neutral-600">{t("local.fullBody")}</p><button className={btn} disabled={busy||loading} onClick={()=>void openStudio()} type="button">{studioEnabled?t("local.openStudio"):t("local.enableStudio")}</button></details>
 </>}{message&&<p role="status" className="break-words text-sm text-neutral-700">{message}</p>}
 <footer className="text-center text-xs text-neutral-500"><a href={"/privacy?lang="+language} className="underline">{t("common.privacy")}</a> · <a href={"/tokusho?lang="+language} className="underline">{t("common.salesTerms")}</a></footer></div></main>;
}
