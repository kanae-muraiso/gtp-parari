// 2026-12-29 JST — PART: unified subscription/purchase BUTTON authoring.
// Retain the existing callback and ordinary URL/label SSOT serialization.
"use client";
import {useEffect,useState} from "react";
import type {UiLocale} from "@/lib/parari/i18n/locale";
import {registrationHref} from "@/lib/parari/workSubscriptions/links";
import {workSubscriptionCopy} from "@/lib/parari/workSubscriptions/copy";
import {ACCESS_BUTTON_PAGE_SIZE,accessButtonHref,parseAccessButtonChoice,type AccessButtonChoice} from "@/lib/parari/workAccess/buttonChoices";
import {accessButtonCopy} from "@/lib/parari/workAccess/buttonCopy";
import {useSubscriptionSession} from "@/components/parari/workSubscriptions/useSubscriptionSession";

export function RegistrationLinkControls({locale,onChoose}:{locale:UiLocale;onChoose:(url:string,label:string)=>void}){
 const copy=workSubscriptionCopy(locale),access=accessButtonCopy[locale];
 const {token,isCurrent}=useSubscriptionSession();
 const [open,setOpen]=useState(false),[offset,setOffset]=useState(0);
 const [view,setView]=useState<{token:string;offset:number;rows:AccessButtonChoice[];more:boolean}|null>(null);
 const [status,setStatus]=useState<"loading"|"ready"|"error">("loading");
 useEffect(()=>{
  if(!open||token===undefined)return;
  setView(null);setStatus("loading");
  if(!token){setStatus("error");return;}
  let active=true;const controller=new AbortController();
  void (async()=>{
   try{
    const response=await fetch("/api/works/access-link-choices?offset="+offset,{headers:{Authorization:"Bearer "+token},cache:"no-store",signal:controller.signal});
    const data=await response.json();
    if(!active||!isCurrent(token))return;
    if(!response.ok||!data?.ok||!Array.isArray(data.choices))throw Error();
    const rows=data.choices.map(parseAccessButtonChoice).filter((row:AccessButtonChoice|null):row is AccessButtonChoice=>row!==null);
    setView({token,offset,rows,more:data.more===true});setStatus("ready");
   }catch{if(active&&isCurrent(token))setStatus("error");}
  })();
  return()=>{active=false;controller.abort();};
 },[open,token,offset]);
 const current=view&&view.token===token&&view.offset===offset?view:null;
 const select=(choice:AccessButtonChoice,continueReading=false)=>{
  if(!current||!token||!isCurrent(token)||!current.rows.includes(choice))return;
  const href=accessButtonHref(choice,continueReading);
  if(!href)return;
  onChoose(href,choice.kind==="purchase"?access.purchase:continueReading?copy.continue:copy.subscribe);
  setOpen(false);setView(null);
 };
 const style="rounded-md border border-neutral-300 px-2 py-1.5 text-xs font-medium hover:bg-neutral-50";
 return <section className="space-y-2 border-t border-neutral-200 pt-2" aria-label={copy.link}>
  <div className="flex flex-wrap gap-1.5">
   <button type="button" className={style} onClick={()=>{const url=registrationHref("register");if(url)onChoose(url,copy.register);setOpen(false);setView(null);}}>{copy.register}</button>
   <button type="button" className={style} aria-expanded={open} onClick={()=>{setOffset(0);setView(null);setStatus("loading");setOpen(v=>!v);}}>{access.choose}</button>
  </div>
  {open&&<div className="space-y-2 rounded border p-2 text-xs">
   <p>{copy.choose}</p>
   {token===undefined||status==="loading"||(!current&&status==="ready")?<p role="status">{copy.loading}</p>:status==="error"?<p role="alert">{copy.failed}</p>:!current?.rows.length?<p>{access.none}</p>:current.rows.map(row=><div key={row.workId} className="rounded border border-neutral-200 p-2">
    <button type="button" className="block w-full rounded p-1 text-left hover:bg-neutral-50" onClick={()=>select(row)}>{row.title||copy.work} · {row.kind==="purchase"?access.forSale:copy.privateMode}</button>
    {row.kind==="subscription"&&<button type="button" className="ml-1 py-1 text-neutral-600 underline" onClick={()=>select(row,true)}>{copy.continue}</button>}
   </div>)}
   <div className="flex flex-wrap gap-2">
    {offset>0&&<button type="button" className={style} disabled={status==="loading"} onClick={()=>setOffset(Math.max(0,offset-ACCESS_BUTTON_PAGE_SIZE))}>{copy.previous}</button>}
    {current?.more&&<button type="button" className={style} onClick={()=>setOffset(offset+ACCESS_BUTTON_PAGE_SIZE)}>{copy.next}</button>}
    <a href="/my/works" target="_blank" rel="noreferrer" className="underline">{copy.settings}</a>
    <a href="/my/sales" target="_blank" rel="noreferrer" className="underline">{access.salesSettings}</a>
   </div>
  </div>}
 </section>;
}
