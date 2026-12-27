// src/app/my/contacts/page.tsx
// 2026-12-27 JST — PART: STUDIO read-only CONTACT dashboard.
"use client";
import {useEffect,useRef,useState} from "react";
import {customerMessageCopy} from "@/lib/parari/messages/customerCopy";
import {usePreferredUiLocale} from "@/components/parari/settings/PreferredUiLocale";
import {useSubscriptionSession} from "@/components/parari/workSubscriptions/useSubscriptionSession";
import MyAreaHeader from "@/components/parari/navigation/MyAreaHeader";
import ManagementTabs from "@/components/parari/navigation/ManagementTabs";
import {contactsCopy} from "@/lib/parari/customerContacts/contactsCopy";
import {workSubscriberCopy} from "@/lib/parari/workSubscriptions/managementCopy";
import {localizedHref} from "@/lib/parari/i18n/locale";
import {registrationLoginHref} from "@/lib/parari/workSubscriptions/links";
import {CONTACT_FILTERS,CONTACT_KINDS,CONTACT_PAGE_SIZE as PAGE,type ContactFilter,type ContactFact,type ContactList} from "@/lib/parari/customerContacts/contactsTypes";
const button="rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm font-medium disabled:opacity-40";
function sourceHref(f:ContactFact){
 if(f.kind==="work")return "/my/works/"+f.sourceId+"/subscription/subscribers";
 if(f.kind==="newsletter")return "/my/newsletter-contacts/"+f.sourceId;
 if(f.kind==="application")return "/my/manage?tab=application";
 return "/my/sales";
}
export default function ContactsPage(){
 const {locale}=usePreferredUiLocale("ja"),c=contactsCopy(locale),common=workSubscriberCopy(locale),{token,isCurrent}=useSubscriptionSession();
 const [filter,setFilter]=useState<ContactFilter>("all"),[draft,setDraft]=useState(""),[query,setQuery]=useState(""),[offset,setOffset]=useState(0),[refresh,setRefresh]=useState(0);
 const [view,setView]=useState<{token:string;request:string;data:ContactList}|null>(null),[error,setError]=useState<{token:string;request:string;code:string}|null>(null);
 
 const request=JSON.stringify([filter,query,offset,refresh]);
 const data=view&&view.token===token&&view.request===request?view.data:null;
 const failure=error&&error.token===token&&error.request===request?error.code:null;
 const login=()=>window.location.assign(registrationLoginHref("/my/contacts",locale));
 useEffect(()=>{
  setView(null);setError(null);
  if(!token)return;
  const controller=new AbortController();let live=true;
  void (async()=>{
   try{
    const res=await fetch("/api/customer-contacts",{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},cache:"no-store",body:JSON.stringify({offset,filter,query}),signal:controller.signal});
    const result=await res.json();
    if(!live||!isCurrent(token))return;
    if(res.status===401){login();return;}
    if(!res.ok||!result.ok){setError({token,request,code:result.code??"unavailable"});return;}
    if(offset>0&&result.total<=offset){setOffset(Math.floor(Math.max(0,result.total-1)/PAGE)*PAGE);return;}
    setView({token,request,data:result});
   }catch{if(live&&isCurrent(token))setError({token,request,code:"unavailable"});}
  })();
  return()=>{live=false;controller.abort();};
 },[token,request]);
 const date=(v:string)=>{try{return new Intl.DateTimeFormat(locale,{dateStyle:"medium"}).format(new Date(v));}catch{return v;}};
 const label=(v:ContactFilter)=>v==="marketing"?c.eligible:v==="guest"?c.guests:c[v];
 return <main lang={locale} className="min-h-screen bg-neutral-100"><div className="mx-auto max-w-5xl space-y-5 px-4 py-6 sm:px-6">
  <MyAreaHeader title={c.title} area="studio" navigation={<ManagementTabs active="contacts" embedded/>}/>
  <section className="space-y-4 rounded-2xl bg-white p-5 ring-1 ring-neutral-200">
   <h1 className="text-xl font-semibold">{c.title}</h1><p className="text-sm leading-6 text-neutral-600">{c.note}</p>
   {token===null?<button type="button" className={button} onClick={login}>{common.signIn}</button>:<>
    <div className="flex flex-wrap items-end gap-2">
     <form className="flex min-w-0 flex-1 flex-wrap gap-2" onSubmit={e=>{e.preventDefault();setOffset(0);setQuery(draft.trim());setRefresh(v=>v+1);}}>
      <input value={draft} onChange={e=>setDraft(e.target.value)} maxLength={200} placeholder={c.search} aria-label={c.search} className="min-w-40 flex-1 rounded-lg border px-3 py-2 text-sm"/>
      <button className={button} type="submit">{c.find}</button>
     </form>
     <select aria-label={c.title} value={filter} className="rounded-lg border px-3 py-2 text-sm" onChange={e=>{setFilter(e.target.value as ContactFilter);setOffset(0);}}>{CONTACT_FILTERS.map(k=><option key={k} value={k}>{label(k)}</option>)}</select>
     <button type="button" className={button} onClick={()=>setRefresh(x=>x+1)}>{common.refresh}</button>
    </div>
    {failure?<p role="alert" className="rounded-lg border p-3 text-sm">{failure==="too_many"?c.limit:common.unavailable}</p>:!data?<p role="status">{common.loading}</p>:<>
     <div className="grid gap-2 sm:grid-cols-3">{[[c.registered,data.summary.registeredCustomers],[c.guests,data.summary.guestRecords],[c.eligible,data.summary.marketingCustomers]].map(([title,n])=><div key={title} className="rounded-lg border bg-neutral-50 p-3"><p className="text-xs text-neutral-600">{title}</p><p className="text-2xl font-semibold tabular-nums">{Number(n).toLocaleString(locale)}</p></div>)}</div>
     <div className="flex flex-wrap gap-2">{CONTACT_KINDS.map(k=><button type="button" key={k} aria-pressed={filter===k} className={button+(filter===k?" ring-2 ring-neutral-500":"")} onClick={()=>{setFilter(filter===k?"all":k);setOffset(0);}}>{c[k]} · {data.summary.byKind[k].toLocaleString(locale)}</button>)}</div>
     {data.rows.length===0?<p className="rounded-lg border p-3 text-sm">{common.empty}</p>:<ul className="divide-y rounded-xl border">{data.rows.map(r=><li key={r.key} className="p-4">
      <div className="flex flex-wrap items-center justify-between gap-2"><div className="min-w-0">
       <p className="break-all font-semibold">{r.email??(r.guest?c.guests:c.noEmail)+" · "+r.key.slice(0,8)}</p>
       <p className="text-xs text-neutral-600">{c.last}: {date(r.latestAt)}</p>
      </div><span className={"rounded-full px-2 py-1 text-xs "+(r.marketing?"bg-emerald-100 text-emerald-900":"bg-neutral-100 text-neutral-700")}>{common.marketing}: {r.marketing?common.allowed:common.notAllowed}</span></div>
      <div className="mt-2 flex flex-wrap gap-1">{[...new Set(r.relations.map(f=>f.kind))].map(k=><span key={k} className="rounded bg-neutral-100 px-2 py-1 text-xs">{c[k]}</span>)}</div>
      <details className="mt-3 text-sm"><summary className="cursor-pointer font-medium">{c.history} ({r.relations.length})</summary><ul className="mt-2 space-y-2">{r.relations.map((f,i)=><li key={f.kind+f.sourceId+i} className="rounded-lg border p-3"><p className="break-words font-medium">{c[f.kind]} · {f.title}</p><p className="text-xs text-neutral-600">{date(f.registeredAt)} · {f.kind==="work"?common.active:f.kind==="newsletter"?(f.status==="paid"?c.paid:c.free):f.status}{f.paymentStatus?" · "+f.paymentStatus:""}{f.entitlementActive!==undefined?" · "+(f.entitlementActive?c.active:c.inactive):""}{f.recordRef?" · #"+f.recordRef:""}</p>{f.confirmedAt&&<p className="text-xs text-neutral-500">{date(f.confirmedAt)}</p>}<a className="text-xs underline" href={localizedHref(sourceHref(f),locale)}>{c.source}</a>{f.messageHref&&<a className="ml-3 rounded-lg border px-2 py-1 text-xs" href={localizedHref(f.messageHref,locale)}>{customerMessageCopy(locale).message}</a>}</li>)}</ul></details>
     </li>)}</ul>}
     <nav className="flex items-center justify-between gap-2 text-sm"><button className={button} disabled={!offset} onClick={()=>setOffset(Math.max(0,offset-PAGE))}>{common.previous}</button><span>{data.total?offset+1:0}–{Math.min(offset+PAGE,data.total)} / {data.total}</span><button className={button} disabled={offset+PAGE>=data.total} onClick={()=>setOffset(offset+PAGE)}>{common.next}</button></nav>
     <div className="space-y-2 border-t pt-4">
      <p className="text-sm text-neutral-600">{common.exportHint} {c.exportAll}</p>
      {token&&<ContactCsvExport key={JSON.stringify([token,request])} token={token} isCurrent={isCurrent} available={data.summary.marketingCustomers>0} login={login} c={c} common={common}/>}
      <p className="text-xs text-neutral-600">{common.unsubscribeLink} <a className="underline" href={localizedHref("/my/work-subscriptions?scope=marketing",locale)}>{common.preferences}</a></p>
     </div>
    </>}
   </>}
  </section>
 </div></main>;
}

// Keep CSV preparation separate from browser saving. The CSV is a short-lived
// projection of the server's current consent decision, never a second record.
const CSV_FILENAME="parari-marketing-contacts.csv";
const CSV_TTL_MS=60_000;
function ContactCsvExport({token,isCurrent,available,login,c,common}:{
 token:string;isCurrent:(token:string)=>boolean;available:boolean;login:()=>void;
 c:ReturnType<typeof contactsCopy>;common:ReturnType<typeof workSubscriberCopy>;
}){
 const [step,setStep]=useState<"idle"|"confirm"|"loading"|"ready">("idle");
 const [ready,setReady]=useState<{url:string;expiresAt:number}|null>(null),[notice,setNotice]=useState("");
 const controller=useRef<AbortController|null>(null),objectUrl=useRef<string|null>(null),expiry=useRef<ReturnType<typeof setTimeout>|null>(null);
 function release(){
  controller.current?.abort();controller.current=null;
  if(expiry.current!==null){clearTimeout(expiry.current);expiry.current=null;}
  if(objectUrl.current){URL.revokeObjectURL(objectUrl.current);objectUrl.current=null;}
 }
 useEffect(()=>()=>release(),[]);
 function reset(message=""){release();setReady(null);setStep("idle");setNotice(message);}
 async function prepare(){
  if(step!=="confirm"||!isCurrent(token)||controller.current)return;
  const pending=new AbortController();controller.current=pending;setStep("loading");setNotice("");
  const current=()=>controller.current===pending&&!pending.signal.aborted&&isCurrent(token);
  try{
   const res=await fetch("/api/customer-contacts?format=csv",{headers:{Authorization:"Bearer "+token},cache:"no-store",signal:pending.signal});
   if(!current())return;
   if(res.status===401){reset();login();return;}
   if(!res.ok){const e=await res.json().catch(()=>null);if(current())reset(e?.code==="too_many"?c.limit:common.unavailable);return;}
   if(!res.headers.get("content-type")?.startsWith("text/csv"))throw Error();
   const blob=await res.blob();if(!current())return;
   if(!blob.size)throw Error();
   const url=URL.createObjectURL(blob),expiresAt=Date.now()+CSV_TTL_MS;
   objectUrl.current=url;controller.current=null;
   setReady({url,expiresAt});setStep("ready");
   expiry.current=setTimeout(()=>reset(c.csvExpired),CSV_TTL_MS);
  }catch{if(current())reset(common.unavailable);}
 }
 return <div className="space-y-2">
  {step==="idle"&&<button type="button" className={button} disabled={!available} onClick={()=>{setStep("confirm");setNotice("");}}>{common.download}</button>}
  {step==="confirm"&&<div className="space-y-3 rounded-lg border border-neutral-300 bg-neutral-50 p-3">
   <p className="text-sm">{common.exportConfirm}</p>
   <div className="flex flex-wrap gap-2"><button type="button" className={button} onClick={()=>void prepare()}>{c.csvPrepare}</button><button type="button" className={button} onClick={()=>reset()}>{c.csvClose}</button></div>
  </div>}
  {step==="loading"&&<div className="flex flex-wrap items-center gap-2"><p role="status" className="text-sm">{common.loading}</p><button type="button" className={button} onClick={()=>reset()}>{c.csvClose}</button></div>}
  {step==="ready"&&ready&&<div className="space-y-2 rounded-lg border border-emerald-300 bg-emerald-50 p-3">
   <p role="status" className="text-sm font-medium">{c.csvReady}</p>
   <p className="break-all text-xs text-neutral-600">{CSV_FILENAME}</p>
   <div className="flex flex-wrap gap-2">
    <a className="inline-flex items-center gap-2 rounded-lg bg-neutral-900 px-4 py-2 text-sm font-semibold text-white" href={ready.url} download={CSV_FILENAME} onClick={e=>{if(!isCurrent(token)||Date.now()>=ready.expiresAt){e.preventDefault();reset(c.csvExpired);}}}>
     <span aria-hidden="true">↓</span>{c.csvSave}
    </a>
    <button type="button" className={button} onClick={()=>reset()}>{c.csvClose}</button>
   </div>
   <p className="text-xs text-neutral-600">{c.csvHelp}</p>
  </div>}
  {notice&&<p role="status" className="text-sm">{notice}</p>}
 </div>;
}
