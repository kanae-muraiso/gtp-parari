"use client";
import {useEffect,useState} from "react";
import {useParams} from "next/navigation";
import {usePreferredUiLocale,getPreferredUiLocale} from "@/components/parari/settings/PreferredUiLocale";
import {useSubscriptionSession} from "@/components/parari/workSubscriptions/useSubscriptionSession";
import {workSubscriberCopy} from "@/lib/parari/workSubscriptions/managementCopy";
import {registrationLoginHref,WORK_ID} from "@/lib/parari/workSubscriptions/links";
import type {SubscriberRow} from "@/lib/parari/workSubscriptions/managementServer";
import {localizedHref} from "@/lib/parari/i18n/locale";
type View={work:{id:string;title:string;enabled:boolean};rows:SubscriberRow[];total:number;offset:number};
import {SUBSCRIBER_PAGE_SIZE as PAGE,MAX_SUBSCRIBER_EXPORT as MAX_EXPORT} from "@/lib/parari/workSubscriptions/managementConfig";
export default function SubscriberManagementPage(){const {id}=useParams<{id:string}>();return <Subscribers key={id} id={id}/>;}
function Subscribers({id}:{id:string}){
 const {locale}=usePreferredUiLocale("ja"),copy=workSubscriberCopy(locale);
 const {token,isCurrent}=useSubscriptionSession();
 const [offset,setOffset]=useState(0),[refresh,setRefresh]=useState(0);
 const [view,setView]=useState<{token:string;data:View}|null>(null);
 const [loading,setLoading]=useState(true),[failure,setFailure]=useState(false),[exporting,setExporting]=useState(false),[notice,setNotice]=useState("");
 const data=view&&view.token===token?view.data:null;
 const login=()=>window.location.assign(registrationLoginHref(window.location.pathname+window.location.search,getPreferredUiLocale()));
 useEffect(()=>{
  if(token===undefined)return;
  if(!token){setView(null);login();return;}
  if(!WORK_ID.test(id)){setFailure(true);setLoading(false);return;}
  const controller=new AbortController();let active=true;
  setLoading(true);setFailure(false);setView(null);setNotice("");
  void (async()=>{
   try{
    const response=await fetch("/api/works/subscribers?workId="+id+"&offset="+offset,{headers:{Authorization:"Bearer "+token},cache:"no-store",signal:controller.signal});
    const result=await response.json();
    if(!active||!isCurrent(token))return;
    if(response.status===401){login();return;}
    if(!response.ok||!result.ok)throw Error("unavailable");
    if(offset>0&&result.total<=offset){setOffset(Math.max(0,Math.floor(Math.max(0,result.total-1)/PAGE)*PAGE));return;}
    setView({token,data:result});
   }catch{if(active&&isCurrent(token))setFailure(true);}finally{if(active&&isCurrent(token))setLoading(false);}
  })();
  return()=>{active=false;controller.abort();};
 },[id,token,offset,refresh]);
 const date=(value:string)=>{try{return new Intl.DateTimeFormat(locale,{dateStyle:"medium",timeStyle:"short"}).format(new Date(value));}catch{return value;}};
 async function exportCsv(){
  if(!token||!data||exporting||data.total>MAX_EXPORT||!window.confirm(copy.exportConfirm))return;
  setNotice("");setExporting(true);
  try{
   const response=await fetch("/api/works/subscribers?workId="+id+"&format=csv",{headers:{Authorization:"Bearer "+token},cache:"no-store"});
   if(!isCurrent(token))return;
   if(response.status===401){login();return;}
   if(response.status===422){setNotice(copy.exportLimit);return;}
   if(!response.ok||!response.headers.get("content-type")?.startsWith("text/csv"))throw Error("export unavailable");
   const blob=await response.blob();if(!isCurrent(token))return;
   const url=URL.createObjectURL(blob),link=document.createElement("a");
   link.href=url;link.download="parari-marketing-"+id+".csv";document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
   setNotice(copy.exported);
  }catch{if(isCurrent(token))setNotice(copy.unavailable);}finally{setExporting(false);}
 }
 const preferencePath=localizedHref("/my/work-subscriptions?scope=marketing",locale);
 return <main lang={locale} className="mx-auto max-w-4xl space-y-5 px-4 py-8">
  <a href={localizedHref("/my/works/"+id+"/subscription",locale)} className="text-sm underline">{copy.back}</a>
  <h1 className="text-xl font-semibold">{copy.subscribers}</h1>
  {loading?<p role="status">{copy.loading}</p>:failure||!data?<p role="alert">{copy.unavailable}</p>:<>
   <h2 className="break-words font-semibold">{data.work.title||copy.unknownWork}</h2>
   <section className="flex flex-wrap items-end justify-between gap-3 rounded-xl border p-4">
    <div><p className="text-sm text-neutral-600">{copy.active}</p><p className="text-3xl font-bold tabular-nums">{data.total.toLocaleString(locale)}</p></div>
    <div className="flex gap-2"><button type="button" className="rounded-lg border px-3 py-2 text-sm" onClick={()=>setRefresh(v=>v+1)}>{copy.refresh}</button>
     <button type="button" className="rounded-lg bg-neutral-900 px-3 py-2 text-sm font-semibold text-white disabled:opacity-40" disabled={exporting||data.total===0||data.total>MAX_EXPORT} onClick={()=>void exportCsv()}>{exporting?copy.loading:copy.download}</button></div>
    <p className="w-full text-xs leading-relaxed text-neutral-600">{copy.exportHint}</p>
    {data.total>MAX_EXPORT&&<p role="alert" className="text-xs text-amber-800">{copy.exportLimit}</p>}
   </section>
   <section className="overflow-x-auto rounded-xl border">
    <table className="w-full text-left text-sm"><thead className="bg-neutral-50 text-neutral-700"><tr><th scope="col" className="px-3 py-3">{copy.email}</th><th scope="col" className="px-3 py-3">{copy.registered}</th><th scope="col" className="px-3 py-3">{copy.marketing}</th></tr></thead>
     <tbody className="divide-y">{data.rows.map((row,i)=><tr key={data.offset+i}><td className="max-w-xs break-all px-3 py-3">{row.email??"—"}</td><td className="whitespace-nowrap px-3 py-3">{date(row.registeredAt)}</td><td className={"px-3 py-3 "+(row.marketing==="allowed"?"font-semibold text-emerald-800":"text-neutral-600")}>{row.marketing==="allowed"?copy.allowed:row.marketing==="recheck"?copy.recheck:copy.notAllowed}</td></tr>)}
     {data.rows.length===0&&<tr><td colSpan={3} className="px-3 py-5 text-neutral-500">{copy.empty}</td></tr>}</tbody></table>
   </section>
   <nav className="flex items-center justify-between gap-2 text-sm"><button disabled={offset===0} className="rounded border px-3 py-2 disabled:opacity-40" onClick={()=>setOffset(Math.max(0,offset-PAGE))}>{copy.previous}</button><span className="text-neutral-500 tabular-nums">{data.total?data.offset+1:0}–{Math.min(data.offset+PAGE,data.total)} / {data.total}</span><button disabled={offset+PAGE>=data.total} className="rounded border px-3 py-2 disabled:opacity-40" onClick={()=>setOffset(offset+PAGE)}>{copy.next}</button></nav>
   <section className="space-y-2 rounded-xl border p-4"><p className="text-sm">{copy.unsubscribeLink}</p><input readOnly aria-label={copy.preferences} className="w-full rounded border px-2 py-2 text-xs" value={typeof window==="undefined"?preferencePath:window.location.origin+preferencePath} onFocus={e=>e.target.select()}/></section>
  </>}
  {notice&&<p role="status" className="text-sm">{notice}</p>}
 </main>;
}
