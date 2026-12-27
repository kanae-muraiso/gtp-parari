"use client";
import {useEffect,useState} from "react";
import {usePreferredUiLocale,getPreferredUiLocale} from "@/components/parari/settings/PreferredUiLocale";
import {useSubscriptionSession} from "@/components/parari/workSubscriptions/useSubscriptionSession";
import {workSubscriberCopy} from "@/lib/parari/workSubscriptions/managementCopy";
import {registrationLoginHref} from "@/lib/parari/workSubscriptions/links";
import {localizedHref} from "@/lib/parari/i18n/locale";
import type {ReaderWorkPreference,ReaderMarketingPreference} from "@/lib/parari/workSubscriptions/managementServer";
import type {ReaderNewsletterPreference} from "@/lib/parari/customerContacts/contactsTypes";
import {newsletterContactCopy} from "@/lib/parari/customerContacts/newsletterContactCopy";
import {newsletterContactHref} from "@/lib/parari/customerContacts/newsletterContactLinks";
type Scope="works"|"newsletter"|"marketing";
type View=({scope:"works";rows:ReaderWorkPreference[]}|{scope:"marketing";rows:ReaderMarketingPreference[]}|{scope:"newsletter";rows:ReaderNewsletterPreference[]})&{total:number;offset:number};
import {SUBSCRIBER_PAGE_SIZE as PAGE} from "@/lib/parari/workSubscriptions/managementConfig";
export default function WorkSubscriptionPreferences(){
 const {locale}=usePreferredUiLocale("ja"),copy=workSubscriberCopy(locale),news=newsletterContactCopy(locale);
 const {token,isCurrent}=useSubscriptionSession();
 const [scope,setScope]=useState<Scope>("works"),[offset,setOffset]=useState(0),[refresh,setRefresh]=useState(0),[initialized,setInitialized]=useState(false);
 const [view,setView]=useState<{token:string;data:View}|null>(null),[loading,setLoading]=useState(true),[failure,setFailure]=useState(false),[busy,setBusy]=useState(false),[notice,setNotice]=useState("");
 const data=view&&view.token===token&&view.data.scope===scope?view.data:null;
 const login=()=>window.location.assign(registrationLoginHref(window.location.pathname+window.location.search,getPreferredUiLocale()));
 useEffect(()=>{const scope=new URLSearchParams(window.location.search).get("scope");setScope(scope==="marketing"||scope==="newsletter"?scope:"works");setInitialized(true);},[]);
 useEffect(()=>{
  if(!initialized||token===undefined)return;
  if(!token){setView(null);login();return;}
  let active=true;const controller=new AbortController();
  setLoading(true);setFailure(false);setView(null);
  void (async()=>{
   try{
    const response=await fetch("/api/works/subscription-preferences?scope="+scope+"&offset="+offset,{headers:{Authorization:"Bearer "+token},cache:"no-store",signal:controller.signal});
    const result=await response.json();if(!active||!isCurrent(token))return;
    if(response.status===401){login();return;}
    if(!response.ok||!result.ok||result.scope!==scope)throw Error("unavailable");
    if(offset>0&&result.total<=offset){setOffset(Math.max(0,Math.floor(Math.max(0,result.total-1)/PAGE)*PAGE));return;}
    setView({token,data:result});
   }catch{if(active&&isCurrent(token))setFailure(true);}finally{if(active&&isCurrent(token))setLoading(false);}
  })();
  return()=>{active=false;controller.abort();};
 },[token,scope,offset,refresh,initialized]);
 const date=(value:string)=>{try{return new Intl.DateTimeFormat(locale,{dateStyle:"medium",timeStyle:"short"}).format(new Date(value));}catch{return value;}};
 function selectScope(next:Scope){setScope(next);setOffset(0);setNotice("");const url=new URL(window.location.href);url.searchParams.set("scope",next);window.history.replaceState(window.history.state,"",url);}
 async function change(action:"cancel_work"|"revoke_marketing",id:string){
  if(!token||busy||!window.confirm(action==="cancel_work"?copy.cancelConfirm:copy.withdrawConfirm))return;
  setBusy(true);setNotice("");
  try{
   const response=await fetch("/api/works/subscription-preferences",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},body:JSON.stringify({action,confirmed:true,...(action==="cancel_work"?{workId:id}:{authorId:id})})});
   if(!isCurrent(token))return;
   if(response.status===401){login();return;}
   if(!response.ok)throw Error("unavailable");
   setNotice(copy.confirmed);setRefresh(v=>v+1);
  }catch{if(isCurrent(token))setNotice(copy.unavailable);}finally{setBusy(false);}
 }
 return <main lang={locale} className="mx-auto max-w-2xl space-y-5 px-4 py-8">
  <a href={localizedHref("/my/settings",locale)} className="text-sm underline">{copy.back}</a>
  <h1 className="text-xl font-semibold">{copy.preferences}</h1>
  <p className="text-sm text-neutral-600">{copy.preferencesHint}</p>
  <div role="group" aria-label={copy.preferences} className="flex flex-wrap gap-2">{(["works","newsletter","marketing"] as const).map(value=><button key={value} type="button" aria-pressed={scope===value} className={"rounded-lg border px-3 py-2 text-sm "+(scope===value?"bg-neutral-900 text-white":"bg-white")} onClick={()=>selectScope(value)}>{value==="works"?copy.works:value==="newsletter"?"NEWSLETTER":copy.marketingPermissions}</button>)}</div>
  {loading?<p role="status">{copy.loading}</p>:failure||!data?<p role="alert">{copy.unavailable}</p>:<>
   {data.rows.length===0?<p className="rounded-xl border p-4 text-sm text-neutral-500">{copy.empty}</p>:data.scope==="works"?<ul className="divide-y rounded-xl border">{data.rows.map(row=><li key={row.workId} className="space-y-2 p-4">
    <p className="break-words font-semibold">{row.title?<a className="underline" href={localizedHref("/p/"+row.workId,locale)}>{row.title}</a>:copy.unknownWork}</p><p className="text-sm text-neutral-600">{row.authorName||copy.unknownAuthor} · {date(row.registeredAt)}</p>
    {!row.shareValid&&<p className="text-xs text-amber-800">{copy.recheck}</p>}
    <button type="button" disabled={busy} className="rounded border px-3 py-2 text-sm disabled:opacity-40" onClick={()=>void change("cancel_work",row.workId)}>{copy.cancel}</button>
   </li>)}</ul>:data.scope==="newsletter"?<ul className="divide-y rounded-xl border">{data.rows.map(row=><li key={row.bookId} className="space-y-2 p-4">
    <p className="break-words font-semibold">{row.title||copy.unknownWork}</p><p className="text-sm text-neutral-600">{row.authorName||copy.unknownAuthor} · {date(row.registeredAt)}</p>
    <p className="text-sm">{row.shareValid?news.shared:news.notShared}</p>
    <a className="inline-block rounded border px-3 py-2 text-sm" href={newsletterContactHref(row.bookId,"manage","/my/work-subscriptions?scope=newsletter",locale)??undefined}>{news.settings}</a>
   </li>)}</ul>:<ul className="divide-y rounded-xl border">{data.rows.map(row=><li key={row.authorId} className="space-y-2 p-4">
    <p className="break-words font-semibold">{row.authorName||copy.unknownAuthor}</p><p className="text-sm text-neutral-600">{copy.changed} {date(row.changedAt)} · {row.valid?copy.allowed:copy.recheck}</p>
    <button type="button" disabled={busy} className="rounded border px-3 py-2 text-sm disabled:opacity-40" onClick={()=>void change("revoke_marketing",row.authorId)}>{copy.withdraw}</button>
   </li>)}</ul>}
   <nav className="flex items-center justify-between text-sm"><button disabled={offset===0} className="rounded border px-3 py-2 disabled:opacity-40" onClick={()=>setOffset(Math.max(0,offset-PAGE))}>{copy.previous}</button><span className="text-neutral-500 tabular-nums">{data.scope==="newsletter"?data.rows.length:(<>{data.total?data.offset+1:0}–{Math.min(data.offset+PAGE,data.total)} / {data.total}</>)}</span><button disabled={offset+PAGE>=data.total} className="rounded border px-3 py-2 disabled:opacity-40" onClick={()=>setOffset(offset+PAGE)}>{copy.next}</button></nav>
  </>}
  {notice&&<p role="status" className="text-sm">{notice}</p>}
 </main>;
}
