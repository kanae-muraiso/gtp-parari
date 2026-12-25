"use client";
import {useEffect} from "react";
import {supabase} from "@/lib/supabaseClient";
import {getPreferredUiLocale,usePreferredUiLocale} from "@/components/parari/settings/PreferredUiLocale";
import {registrationLoginHref,safeRegistrationOrigin} from "@/lib/parari/workSubscriptions/links";
import {workSubscriptionCopy} from "@/lib/parari/workSubscriptions/copy";
import {localizedHref} from "@/lib/parari/i18n/locale";
export default function ParariRegistration(){
 const {locale}=usePreferredUiLocale("ja");
 useEffect(()=>{
  let active=true;
  const origin=safeRegistrationOrigin(new URLSearchParams(window.location.search).get("returnTo"));
  const destination=localizedHref(origin,getPreferredUiLocale());
  void (async()=>{
   const session=(await supabase?.auth.getSession())?.data.session;
   if(active)window.location.replace(session?.user&&!session.user.is_anonymous?destination:registrationLoginHref(destination,getPreferredUiLocale()));
  })();
  return()=>{active=false;};
 },[]);
 return <main className="mx-auto max-w-lg px-5 py-12"><h1 className="text-xl font-semibold">{workSubscriptionCopy(locale).register}</h1><p role="status" className="mt-3 text-sm">{workSubscriptionCopy(locale).loading}</p></main>;
}
