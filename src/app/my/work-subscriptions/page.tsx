// 2026-12-28 JST — PART: two independent choices across PAGE/BOOK and NEWSLETTER.
"use client";
import {useEffect,useState} from "react";
import {usePreferredUiLocale,getPreferredUiLocale} from "@/components/parari/settings/PreferredUiLocale";
import {requestAuthorMarketingStop} from "@/components/parari/workSubscriptions/SubscriptionContactControls";
import {useSubscriptionSession} from "@/components/parari/workSubscriptions/useSubscriptionSession";
import {workSubscriberCopy} from "@/lib/parari/workSubscriptions/managementCopy";
import {registrationLoginHref,registrationHref,registrationLinkInContext} from "@/lib/parari/workSubscriptions/links";
import {localizedHref} from "@/lib/parari/i18n/locale";
import type {ReaderWorkPreference,ReaderMarketingPreference} from "@/lib/parari/workSubscriptions/managementServer";
import type {ReaderNewsletterPreference} from "@/lib/parari/customerContacts/contactsTypes";
import {newsletterContactCopy} from "@/lib/parari/customerContacts/newsletterContactCopy";
import {newsletterContactHref} from "@/lib/parari/customerContacts/newsletterContactLinks";
import {SUBSCRIBER_PAGE_SIZE as PAGE} from "@/lib/parari/workSubscriptions/managementConfig";

type Scope="works"|"newsletter"|"marketing";
type View=({scope:"works";rows:ReaderWorkPreference[]}|{scope:"newsletter";rows:ReaderNewsletterPreference[]}|{scope:"marketing";rows:ReaderMarketingPreference[]})&{total:number;offset:number};
type Entry={token:string;data:View|null;failed:boolean};
export default function WorkSubscriptionPreferences(){
 const {locale}=usePreferredUiLocale("ja"),copy=workSubscriberCopy(locale),news=newsletterContactCopy(locale);
 const {token,isCurrent}=useSubscriptionSession();
 const [tab,setTab]=useState<"subscriptions"|"marketing">("subscriptions"),[initialized,setInitialized]=useState(false);
 const [offsets,setOffsets]=useState<Record<Scope,number>>({works:0,newsletter:0,marketing:0}),[refresh,setRefresh]=useState(0);
 const [stopAuthor,setStopAuthor]=useState<string|null>(null),[pendingRevocation,setPendingRevocation]=useState<string|null>(null);
 const [views,setViews]=useState<Partial<Record<Scope,Entry>>>({}),[busy,setBusy]=useState(false),[notice,setNotice]=useState("");
 useEffect(()=>{setBusy(false);setNotice("");setStopAuthor(null);setPendingRevocation(null);},[token]);
 const login=()=>window.location.assign(registrationLoginHref(window.location.pathname+window.location.search,getPreferredUiLocale()));
 useEffect(()=>{setTab(new URLSearchParams(window.location.search).get("scope")==="marketing"?"marketing":"subscriptions");setInitialized(true);},[]);
 useEffect(()=>{
  if(!initialized||token===undefined)return;
  if(!token){setViews({});login();return;}
  let active=true;const controller=new AbortController();
  const fetchScopes:Scope[]=tab==="subscriptions"?["works","newsletter"]:["marketing"];
  setViews(old=>Object.fromEntries(Object.entries(old).filter(([scope,entry])=>!fetchScopes.includes(scope as Scope)&&entry?.token===token)));
  for(const scope of fetchScopes)void (async()=>{
   try{
    const offset=offsets[scope];
    const response=await fetch("/api/works/subscription-preferences?scope="+scope+"&offset="+offset,{headers:{Authorization:"Bearer "+token},cache:"no-store",signal:controller.signal});
    const result=await response.json();if(!active||!isCurrent(token))return;
    if(response.status===401){login();return;}
    if(!response.ok||!result.ok||result.scope!==scope)throw Error("unavailable");
    if(offset>0&&result.total<=offset){setOffsets(old=>({...old,[scope]:Math.max(0,Math.floor(Math.max(0,result.total-1)/PAGE)*PAGE)}));return;}
    setViews(old=>({...old,[scope]:{token,data:result,failed:false}}));
    if(scope==="marketing"&&pendingRevocation){
     const stillGranted=(result.rows as ReaderMarketingPreference[]).some(row=>row.authorId===pendingRevocation);
     setNotice(stillGranted?copy.unavailable:copy.confirmed);setPendingRevocation(null);
    }
   }catch{if(active&&isCurrent(token)){setViews(old=>({...old,[scope]:{token,data:null,failed:true}}));if(scope==="marketing"&&pendingRevocation){setNotice(copy.unavailable);setPendingRevocation(null);}}}
  })();
  return()=>{active=false;controller.abort();};
 },[token,tab,offsets,refresh,initialized]);
 const date=(value:string)=>{try{return new Intl.DateTimeFormat(locale,{dateStyle:"medium",timeStyle:"short"}).format(new Date(value));}catch{return value;}};
 function selectTab(next:"subscriptions"|"marketing"){setTab(next);setNotice("");setStopAuthor(null);setPendingRevocation(null);const url=new URL(window.location.href);url.searchParams.set("scope",next==="marketing"?"marketing":"works");window.history.replaceState(window.history.state,"",url);}
 async function change(action:"cancel_work"|"cancel_newsletter"|"revoke_marketing",id:string){
  if(!token||!isCurrent(token)||busy||(action==="revoke_marketing"?stopAuthor!==id:!window.confirm(copy.cancelConfirm)))return;
  setBusy(true);setNotice("");
  try{
   if(action==="revoke_marketing"){
    const result=await requestAuthorMarketingStop(token,id);if(!isCurrent(token))return;
    if(!result.authenticated){login();return;}if(!result.ok)throw Error("unavailable");
    setStopAuthor(null);setPendingRevocation(id);setRefresh(v=>v+1);return;
   }
   const response=await fetch(action==="cancel_newsletter"?"/api/newsletter/subscriptions":"/api/works/subscription-preferences",{method:action==="cancel_newsletter"?"DELETE":"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},body:JSON.stringify(action==="cancel_newsletter"?{bookId:id}:{action,confirmed:true,workId:id})});
   if(!isCurrent(token))return;
   if(response.status===401){login();return;}
   if(action==="cancel_newsletter"){
    const result=await response.json();if(!isCurrent(token))return;
    if(result.code==="paid"){window.location.assign(localizedHref("/my/purchases",locale));return;}
    if(result.ok!==true)throw Error("unavailable");
   }
   if(!response.ok)throw Error("unavailable");
   setNotice(copy.confirmed);setRefresh(v=>v+1);
  }catch{if(isCurrent(token))setNotice(copy.unavailable);}finally{if(isCurrent(token))setBusy(false);}
 }
 const actionClass="inline-block rounded border px-3 py-2 text-sm disabled:opacity-40";
 const back="/my/work-subscriptions?scope=works";
 function list(scope:Scope){
  const entry=views[scope]?.token===token?views[scope]:null,data=entry?.data;
  if(!entry)return <p role="status">{copy.loading}</p>;
  if(entry.failed||!data||data.scope!==scope)return <p role="alert">{copy.unavailable}</p>;
  return <>
   {data.rows.length===0?<p className="rounded-xl border p-4 text-sm text-neutral-500">{copy.empty}</p>:data.scope==="marketing"?<ul className="divide-y rounded-xl border">{data.rows.map(row=><li key={row.authorId} className="space-y-2 p-4">
    <p className="break-words font-semibold">{row.authorName||copy.unknownAuthor}</p><p className="text-sm text-neutral-600">{copy.changed} {date(row.changedAt)} · {row.valid?copy.allowed:copy.recheck}</p>
    {stopAuthor===row.authorId?<><p className="text-sm text-neutral-600">{copy.withdrawConfirm}</p><div className="flex flex-wrap gap-2"><button type="button" disabled={busy} className={actionClass} onClick={()=>void change("revoke_marketing",row.authorId)}>{news.marketingStopConfirm}</button><button type="button" disabled={busy} className={actionClass} onClick={()=>setStopAuthor(null)}>{news.marketingStopCancel}</button></div></>:<button type="button" disabled={busy||!!stopAuthor} className={actionClass} onClick={()=>{setNotice("");setStopAuthor(row.authorId);}}>{copy.withdraw}</button>}
   </li>)}</ul>:<ul className="divide-y rounded-xl border">
    {data.scope==="works"?data.rows.map(row=>{
     const href=registrationHref("subscribe",row.workId);
     return <li key={row.workId} className="space-y-2 p-4">
      <p className="break-words font-semibold">{row.title?<a className="underline" href={localizedHref("/p/"+row.workId,locale)}>{row.title}</a>:copy.unknownWork}</p>
      <p className="text-sm text-neutral-600">{row.authorName||copy.unknownAuthor} · {date(row.registeredAt)}</p>
      {!row.shareValid&&<p className="text-xs text-amber-800">{copy.recheck}</p>}
      <div className="flex flex-wrap gap-2">{row.title&&href&&<a className={actionClass} href={registrationLinkInContext(href,back,locale)??undefined}>{news.settings}</a>}
       <button type="button" disabled={busy} className={actionClass} onClick={()=>void change("cancel_work",row.workId)}>{copy.cancel}</button></div>
     </li>;
    }):data.rows.map(row=><li key={row.bookId} className="space-y-2 p-4">
     <p className="break-words font-semibold">{row.title?<a className="underline" href={localizedHref("/p/"+row.bookId,locale)}>{row.title}</a>:copy.unknownWork}</p>
     <p className="text-sm text-neutral-600">{row.authorName||copy.unknownAuthor} · {date(row.registeredAt)}</p>
     {!row.shareValid&&<p className="text-xs text-amber-800">{copy.recheck}</p>}
     <div className="flex flex-wrap gap-2">
      {row.title&&<a className={actionClass} href={newsletterContactHref(row.bookId,"manage",back,locale)??undefined}>{news.settings}</a>}
      {row.paid?<a className={actionClass} href={localizedHref("/my/purchases",locale)}>{copy.cancel}</a>:<button type="button" disabled={busy} className={actionClass} onClick={()=>void change("cancel_newsletter",row.bookId)}>{copy.cancel}</button>}
     </div>
    </li>)}
   </ul>}
   {data.total>PAGE&&<nav className="flex items-center justify-between text-sm"><button disabled={offsets[scope]===0} className={actionClass} onClick={()=>setOffsets(old=>({...old,[scope]:Math.max(0,old[scope]-PAGE)}))}>{copy.previous}</button><span className="text-neutral-500 tabular-nums">{data.offset+1}–{Math.min(data.offset+PAGE,data.total)} / {data.total}</span><button disabled={offsets[scope]+PAGE>=data.total} className={actionClass} onClick={()=>setOffsets(old=>({...old,[scope]:old[scope]+PAGE}))}>{copy.next}</button></nav>}
  </>;
 }
 return <main lang={locale} className="mx-auto max-w-2xl space-y-5 px-4 py-8">
  <a href={localizedHref("/my/settings",locale)} className="text-sm underline">{copy.back}</a>
  <h1 className="text-xl font-semibold">{copy.preferences}</h1>
  <p className="text-sm text-neutral-600">{copy.preferencesHint}</p>
  <div role="group" aria-label={copy.preferences} className="flex flex-wrap gap-2">{(["subscriptions","marketing"] as const).map(value=><button key={value} type="button" aria-pressed={tab===value} className={"rounded-lg border px-3 py-2 text-sm "+(tab===value?"bg-neutral-900 text-white":"bg-white")} onClick={()=>selectTab(value)}>{value==="subscriptions"?copy.works:copy.marketingPermissions}</button>)}</div>
  {tab==="subscriptions"?<><section className="space-y-2"><h2 className="text-base font-medium">PAGE / BOOK</h2>{list("works")}</section>
   <section className="space-y-2"><h2 className="text-base font-medium">NEWSLETTER</h2>{list("newsletter")}</section></>:list("marketing")}
  {notice&&<p role="status" className="text-sm">{notice}</p>}
 </main>;
}
