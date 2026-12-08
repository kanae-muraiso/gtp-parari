"use client";
import {useEffect,useState} from "react";
import {usePreferredUiLocale,setPreferredUiLocale} from "@/components/parari/settings/PreferredUiLocale";
import {normalizeUiLocale} from "@/lib/parari/i18n/locale";
import {supabase} from "@/lib/supabaseClient";
import {getEffectivePlan,getPlanEntitlements} from "@/lib/billing/plan";
import {activateStudioForCurrentUser} from "@/lib/parari/workspace/activateStudio";
import {rememberVideoHome} from "@/lib/parari/workspace/videoHome";
import {extensionSetup,isExtensionId,extensionStartHref,extensionUpgradeHref,extensionCreationHref} from "@/lib/parari/extensions/setup";
export default function ExtensionStartPage(){
 const {t,locale}=usePreferredUiLocale("ja"),[status,setStatus]=useState<"loading"|"error"|"payment">("loading"),[attempt,setAttempt]=useState(0);
 const [upgrade,setUpgrade]=useState("/extension");
 useEffect(()=>{let active=true;async function run(){
  const query=new URLSearchParams(window.location.search),id=query.get("extension"),lang=normalizeUiLocale(query.get("lang"))??locale;
  if(!isExtensionId(id)){window.location.replace("/extension");return;}
  setPreferredUiLocale(lang);setUpgrade(extensionUpgradeHref(id,lang));
  const go=(path:string)=>{if(active)window.location.replace(path);};
  try{
   const {data:{session}}=await supabase.auth.getSession();
   if(!session){go("/login?returnTo="+encodeURIComponent(extensionStartHref(id,lang)+(query.get("checkout")==="success"?"&checkout=success":""))+"&lang="+encodeURIComponent(lang));return;}
   const {data:{user},error}=await supabase.auth.getUser();if(error||!user||user.id!==session.user.id)throw Error("auth");
   if(query.get("checkout")==="success"){
    const sync=await fetch("/api/billing/sync",{method:"POST",headers:{Authorization:"Bearer "+session.access_token},cache:"no-store"});if(!sync.ok)throw Error("billing");
   }
   if(extensionSetup[id].paid||query.get("checkout")==="success"){
    const [billing,profile]=await Promise.all([supabase.from("user_billing").select("plan,billing_status").eq("user_id",user.id).maybeSingle(),supabase.from("profiles").select("is_monitor").eq("user_id",user.id).maybeSingle()]);
    if(billing.error||profile.error)throw Error("plan");
    const plan=getEffectivePlan(billing.data),paid=getPlanEntitlements(plan,profile.data?.is_monitor===true).canCollaborate;
    if(!paid){if(query.get("checkout")==="success"){if(active)setStatus("payment");return;}go(extensionUpgradeHref(id,lang));return;}
   }
   if(!active)return;
   if(query.get("checkout")==="success")sessionStorage.removeItem("parari-video-checkout-pending");
   const {error:saveError}=await supabase.auth.updateUser({data:{[extensionSetup[id].key]:true}});if(saveError)throw saveError;
   window.dispatchEvent(new Event("parari-extensions-changed"));
   // VIDEO uses its existing local-only workspace for users not enrolled in STUDIO.
   if(id==="video-mixer"){const local=await rememberVideoHome();if(local){go(extensionCreationHref(id,true));return;}}
   await activateStudioForCurrentUser();
   go(extensionCreationHref(id));
  }catch{if(active)setStatus("error");}
 }void run();return()=>{active=false;};},[attempt]);
 return <main className="mx-auto min-h-screen max-w-lg px-5 py-16"><h1 className="text-xl font-bold">PARARI EXTENSIONS</h1><p role="status" className="mt-5 text-sm text-neutral-600">{t(status==="loading"?"studio.preparing":status==="payment"?"pricing.pending":"extensions.saveFailed")}</p>{status!=="loading"&&<div className="mt-4 flex gap-3"><button type="button" onClick={()=>{setStatus("loading");setAttempt(v=>v+1);}} className="rounded-xl border px-4 py-2 text-sm font-bold">{t("pricing.retry")}</button><a href={upgrade} className="rounded-xl border px-4 py-2 text-sm">{t("pricing.billing")}</a></div>}</main>;
}
