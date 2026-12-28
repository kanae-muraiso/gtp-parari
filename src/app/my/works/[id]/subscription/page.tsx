"use client";
import {useEffect,useState} from "react";
import {useParams} from "next/navigation";
import {supabase} from "@/lib/supabaseClient";
import {usePreferredUiLocale,getPreferredUiLocale} from "@/components/parari/settings/PreferredUiLocale";
import {workSubscriberCopy} from "@/lib/parari/workSubscriptions/managementCopy";
import {workSubscriptionCopy} from "@/lib/parari/workSubscriptions/copy";
import {registrationHref,registrationLoginHref,WORK_ID} from "@/lib/parari/workSubscriptions/links";
type Mode="public_opt_in"|"subscriber_only";
type Settings={id:string;title:string;visibility:string|null;mode:Mode|null;enabled:boolean;eligible:boolean;privateWork:boolean};
export default function SubscriptionSettingsPage(){
 const {id}=useParams<{id:string}>();
 return <SettingsForm key={id} id={id}/>;
}
function SettingsForm({id}:{id:string}){
 const {locale}=usePreferredUiLocale("ja");
 const copy=workSubscriptionCopy(locale);
 const [settings,setSettings]=useState<Settings|null>(null);
 const [selected,setSelected]=useState<"subscriber_only"|"off"|"legacy">("off");
 const [confirmed,setConfirmed]=useState(false),[busy,setBusy]=useState(false),[loading,setLoading]=useState(true),[message,setMessage]=useState("");
 const [refresh,setRefresh]=useState(0);
 const login=()=>window.location.assign(registrationLoginHref(window.location.pathname+window.location.search,getPreferredUiLocale()));
 useEffect(()=>{
  let active=true;setLoading(true);setConfirmed(false);
  if(!WORK_ID.test(id)){setLoading(false);return;}
  void (async()=>{
   const session=(await supabase?.auth.getSession())?.data.session;
   if(!active)return;
   if(!session){login();return;}
   const response=await fetch("/api/works/subscription-policy?workId="+id,{headers:{Authorization:"Bearer "+session.access_token},cache:"no-store"}).catch(()=>null);
   const data=await response?.json().catch(()=>null);
   if(!active)return;
   if(response?.status===401){login();return;}
   if(response?.ok&&data?.settings){setSettings(data.settings);setSelected(data.settings.enabled?(data.settings.mode==="public_opt_in"?"legacy":"subscriber_only"):"off");}
   else setSettings(null);
   setLoading(false);
  })();
  return()=>{active=false;};
 },[id,refresh]);
 const invalid=selected==="legacy"||(selected==="subscriber_only"&&(!settings?.eligible||!settings.privateWork));
 async function save(){
  if(!settings||busy||!confirmed||invalid)return;
  setBusy(true);setMessage("");
  try{
   const session=(await supabase?.auth.getSession())?.data.session;
   if(!session){login();return;}
   const mode=selected==="off"?settings.mode??"subscriber_only":selected;
   const r=await fetch("/api/works/subscription-policy",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+session.access_token},body:JSON.stringify({workId:id,mode,enabled:selected!=="off",expectedMode:settings.mode,expectedEnabled:settings.enabled,confirmed:true})});
   if(r.status===401){login();return;}
   if(!r.ok)throw Error("settings conflict");
   setMessage("✓ "+copy.save);setRefresh(v=>v+1);
  }catch{setMessage(copy.failed);}finally{setBusy(false);}
 }
 const disabled=busy||loading||!confirmed||invalid;
 return <main lang={locale} className="mx-auto max-w-xl space-y-4 px-5 py-8">
  <a href="/my/works" className="text-sm underline">{copy.back}</a>
  <h1 className="text-xl font-semibold">{copy.settings}</h1>
  {loading?<p role="status">{copy.loading}</p>:!settings?<p role="alert">{copy.unavailable}</p>:<>
   <h2 className="font-semibold break-words">{settings.title||copy.work}</h2>
   {settings.mode&&<a href={"/my/works/"+id+"/subscription/subscribers?lang="+locale} className="block rounded-xl border px-4 py-3 text-sm font-semibold underline">{workSubscriberCopy(locale).subscribers}</a>}
   <fieldset className="space-y-3 rounded-xl border p-4">
    {settings.enabled&&settings.mode==="public_opt_in"&&<p role="status" className="text-sm text-amber-800">{copy.legacyMode}</p>}
    {(["off","subscriber_only"] as const).map(mode=><label key={mode} className="flex gap-2 text-sm"><input type="radio" name="subscription-mode" checked={selected===mode} onChange={()=>{setSelected(mode);setConfirmed(false);}}/><span>{mode==="off"?copy.off:copy.privateMode}</span></label>)}
    {selected==="subscriber_only"&&!settings.privateWork&&<p className="text-sm text-amber-800">{copy.privateFirst}</p>}
    {(settings.mode==="subscriber_only"||selected==="subscriber_only")&&<p className="text-sm text-neutral-600">{copy.protectedStop}</p>}
    {!settings.eligible&&selected==="subscriber_only"&&<p className="text-sm text-amber-800">{copy.unavailable}</p>}
    <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)} className="mt-1"/><span>{copy.confirmSetting}</span></label>
    <button type="button" onClick={()=>void save()} disabled={disabled} className="rounded-lg bg-neutral-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-40">{busy?copy.loading:copy.save}</button>
   </fieldset>
   {settings.enabled&&settings.mode==="subscriber_only"&&settings.privateWork&&settings.eligible&&<section className="space-y-2 rounded-xl border p-4"><h2 className="text-sm font-semibold">{copy.link}</h2>
    {(["register","subscribe","continue"] as const).map(action=><label key={action} className="block text-xs text-neutral-700">{copy[action]}<input readOnly value={typeof window==="undefined"?(registrationHref(action,id)??""):window.location.origin+(registrationHref(action,id)??"")} onFocus={e=>e.target.select()} className="mt-1 block w-full rounded border px-2 py-2 text-xs"/></label>)}
   </section>}
  </>}
  {message&&<p role="status" className="text-sm">{message}</p>}
 </main>;
}
