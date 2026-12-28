"use client";
import {useEffect,useState} from "react";
import {supabase} from "@/lib/supabaseClient";
import type {UiLocale} from "@/lib/parari/i18n/locale";
import {registrationHref,type WorkRegistrationAction} from "@/lib/parari/workSubscriptions/links";
import {workSubscriptionCopy} from "@/lib/parari/workSubscriptions/copy";
export function RegistrationLinkControls({locale,onChoose}:{locale:UiLocale;onChoose:(url:string,label:string)=>void}){
 const copy=workSubscriptionCopy(locale);
 const [action,setAction]=useState<WorkRegistrationAction|null>(null);
 const [offset,setOffset]=useState(0);
 const [rows,setRows]=useState<{id:string;title:string;mode:string}[]>([]);
 const [status,setStatus]=useState<"loading"|"ready"|"error">("ready");
 const [more,setMore]=useState(false);
 useEffect(()=>{
  if(!action)return;
  let active=true;setStatus("loading");
  void (async()=>{
   const session=(await supabase?.auth.getSession())?.data.session;
   const response=session?await fetch("/api/works/subscription-policy?choices=1&offset="+offset,{headers:{Authorization:"Bearer "+session.access_token},cache:"no-store"}).catch(()=>null):null;
   const data=await response?.json().catch(()=>null);
   if(!active)return;
   if(!response?.ok||!data?.ok){setStatus("error");setRows([]);setMore(false);return;}
   setRows(Array.isArray(data.choices)?data.choices.filter((row:{mode?:string})=>row?.mode==="subscriber_only"):[]);setMore(data.more===true);setStatus("ready");
  })();
  return()=>{active=false;};
 },[action,offset]);
 const style="rounded-md border border-neutral-300 px-2 py-1.5 text-xs font-medium hover:bg-neutral-50";
 return <section className="space-y-2 border-t border-neutral-200 pt-2" aria-label={copy.link}>
  <div className="flex flex-wrap gap-1.5">
   <button type="button" className={style} onClick={()=>{const url=registrationHref("register");if(url)onChoose(url,copy.register);setAction(null);}}>{copy.register}</button>
   {(["subscribe","continue"] as const).map(value=><button type="button" key={value} className={style} aria-pressed={action===value} onClick={()=>{setOffset(0);setAction(action===value?null:value);}}>{copy[value]}</button>)}
  </div>
  {action&&<div className="space-y-2 rounded border p-2 text-xs">
   <p>{copy.choose}</p>
   {status==="loading"?<p role="status">{copy.loading}</p>:status==="error"?<p role="alert">{copy.failed}</p>:rows.length===0?<p>{copy.none}</p>:rows.map(row=><button type="button" key={row.id} className="block w-full rounded p-2 text-left hover:bg-neutral-50" onClick={()=>{const url=registrationHref(action,row.id);if(url){onChoose(url,copy[action]);setAction(null);}}}>{row.title||copy.work} · {copy.privateMode}</button>)}
   <div className="flex flex-wrap gap-2">
    {offset>0&&<button type="button" className={style} onClick={()=>setOffset(Math.max(0,offset-25))}>{copy.previous}</button>}
    {more&&<button type="button" className={style} onClick={()=>setOffset(offset+25)}>{copy.next}</button>}
    <a href="/my/works" target="_blank" rel="noreferrer" className="underline">{copy.settings}</a>
   </div>
  </div>}
 </section>;
}
