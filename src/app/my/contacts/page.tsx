// src/app/my/contacts/page.tsx
// 2026-12-27 JST — PART: STUDIO read-only CONTACT dashboard.
"use client";
import {useEffect,useState} from "react";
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
 const [saving,setSaving]=useState<string|null>(null),[notice,setNotice]=useState<{token:string;text:string}|null>(null);
 const request=JSON.stringify([filter,query,offset,refresh]);
 const data=view&&view.token===token&&view.request===request?view.data:null;
 const failure=error&&error.token===token&&error.request===request?error.code:null;
 const login=()=>window.location.assign(registrationLoginHref("/my/contacts",locale));
 useEffect(()=>{
  setView(null);setError(null);setSaving(null);setNotice(null);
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
 async function exportCsv(){
  if(!token||!data||saving===token||!window.confirm(common.exportConfirm))return;
  setSaving(token);setNotice(null);
  try{
   const res=await fetch("/api/customer-contacts?format=csv",{headers:{Authorization:"Bearer "+token},cache:"no-store"});
   if(!isCurrent(token))return;
   if(res.status===401){login();return;}
   if(!res.ok){const e=await res.json().catch(()=>null);if(isCurrent(token))setNotice({token,text:e?.code==="too_many"?c.limit:common.unavailable});return;}
   if(!res.headers.get("content-type")?.startsWith("text/csv"))throw Error();
   const blob=await res.blob();if(!isCurrent(token))return;
   const url=URL.createObjectURL(blob),a=document.createElement("a");
   try{a.href=url;a.download="parari-marketing-contacts.csv";document.body.appendChild(a);a.click();setNotice({token,text:common.exported});}
   finally{a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);}
  }catch{if(isCurrent(token))setNotice({token,text:common.unavailable});}
  finally{if(isCurrent(token))setSaving(null);}
 }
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
      <details className="mt-3 text-sm"><summary className="cursor-pointer font-medium">{c.history} ({r.relations.length})</summary><ul className="mt-2 space-y-2">{r.relations.map((f,i)=><li key={f.kind+f.sourceId+i} className="rounded-lg border p-3"><p className="break-words font-medium">{c[f.kind]} · {f.title}</p><p className="text-xs text-neutral-600">{date(f.registeredAt)} · {f.kind==="work"?common.active:f.kind==="newsletter"?(f.status==="paid"?c.paid:c.free):f.status}{f.paymentStatus?" · "+f.paymentStatus:""}{f.entitlementActive!==undefined?" · "+(f.entitlementActive?c.active:c.inactive):""}{f.recordRef?" · #"+f.recordRef:""}</p>{f.confirmedAt&&<p className="text-xs text-neutral-500">{date(f.confirmedAt)}</p>}<a className="text-xs underline" href={localizedHref(sourceHref(f),locale)}>{c.source}</a></li>)}</ul></details>
     </li>)}</ul>}
     <nav className="flex items-center justify-between gap-2 text-sm"><button className={button} disabled={!offset} onClick={()=>setOffset(Math.max(0,offset-PAGE))}>{common.previous}</button><span>{data.total?offset+1:0}–{Math.min(offset+PAGE,data.total)} / {data.total}</span><button className={button} disabled={offset+PAGE>=data.total} onClick={()=>setOffset(offset+PAGE)}>{common.next}</button></nav>
     <div className="space-y-2 border-t pt-4">
      <p className="text-sm text-neutral-600">{common.exportHint} {c.exportAll}</p>
      <button className={button} disabled={!data.summary.marketingCustomers||saving===token} onClick={()=>void exportCsv()}>{saving===token?common.loading:common.download}</button>
      <p className="text-xs text-neutral-600">{common.unsubscribeLink} <a className="underline" href={localizedHref("/my/work-subscriptions?scope=marketing",locale)}>{common.preferences}</a></p>
      {notice&&notice.token===token&&<p role="status" className="text-sm">{notice.text}</p>}
     </div>
    </>}
   </>}
  </section>
 </div></main>;
}
