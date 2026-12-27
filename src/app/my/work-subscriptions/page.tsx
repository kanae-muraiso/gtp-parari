// src/app/my/work-subscriptions/page.tsx
// 2026-12-28 JST — PART: one simple list, two independent controls.
"use client";
import {useEffect,useState} from "react";
import {customerMessageHref} from "@/lib/parari/messages/customerTypes";
import {customerMessageCopy} from "@/lib/parari/messages/customerCopy";
import {usePreferredUiLocale,getPreferredUiLocale} from "@/components/parari/settings/PreferredUiLocale";
import {requestAuthorMarketingStop} from "@/components/parari/workSubscriptions/SubscriptionContactControls";
import {useSubscriptionSession} from "@/components/parari/workSubscriptions/useSubscriptionSession";
import {workSubscriberCopy} from "@/lib/parari/workSubscriptions/managementCopy";
import {readerListCopy} from "@/lib/parari/workSubscriptions/readerListCopy";
import {registrationLoginHref,registrationHref,registrationLinkInContext} from "@/lib/parari/workSubscriptions/links";
import {localizedHref} from "@/lib/parari/i18n/locale";
import {newsletterContactHref} from "@/lib/parari/customerContacts/newsletterContactLinks";
import {SUBSCRIBER_PAGE_SIZE as PAGE} from "@/lib/parari/workSubscriptions/managementConfig";
import type {ReaderCombinedPreferences,ReaderSubscriptionRow} from "@/lib/parari/workSubscriptions/readerCombinedPreferences";

type View={token:string;pages:ReaderCombinedPreferences[]};
export default function WorkSubscriptionPreferences(){
 const {locale}=usePreferredUiLocale("ja"),copy=workSubscriberCopy(locale),labels=readerListCopy(locale);
 const {token,isCurrent}=useSubscriptionSession();
 const [view,setView]=useState<View|null>(null),[pageCount,setPageCount]=useState(1);
 const [busy,setBusy]=useState(false),[loading,setLoading]=useState(true),[notice,setNotice]=useState("");
 const login=()=>window.location.assign(registrationLoginHref(window.location.pathname+window.location.search,getPreferredUiLocale()));
 async function loadPages(auth:string,count:number,signal?:AbortSignal){
  const pages:ReaderCombinedPreferences[]=[];
  // A single visible list; each server page is independently bounded.
  for(let i=0;i<count;i++){
   const response=await fetch("/api/works/subscription-preferences?scope=combined&offset="+i*PAGE,{headers:{Authorization:"Bearer "+auth},cache:"no-store",signal});
   const result=await response.json();
   if(!isCurrent(auth))throw Error("session changed");
   if(response.status===401){login();throw Error("unauthenticated");}
   if(!response.ok||!result.ok||result.scope!=="combined"||!Array.isArray(result.rows)||!Array.isArray(result.authorGrants))throw Error("unavailable");
   pages.push(result);if(!result.more)break;
  }
  return pages;
 }
 useEffect(()=>{
  setBusy(false);setNotice("");setView(null);setPageCount(1);
 },[token]);
 useEffect(()=>{
  if(token===undefined)return;
  if(!token){setView(null);login();return;}
  let active=true;const controller=new AbortController();setLoading(true);setNotice("");
  void loadPages(token,pageCount,controller.signal).then(pages=>{if(active&&isCurrent(token))setView({token,pages});})
   .catch(()=>{if(active&&isCurrent(token)){setView(null);setNotice(copy.unavailable);}})
   .finally(()=>{if(active&&isCurrent(token))setLoading(false);});
  return()=>{active=false;controller.abort();};
 },[token,pageCount]);
 const pages=view&&view.token===token?view.pages:[],more=pages.at(-1)?.more===true;
 const rows=Array.from(new Map(pages.flatMap(page=>page.rows).map(row=>[row.kind+":"+row.workId,row])).values())
  .sort((a,b)=>b.registeredAt.localeCompare(a.registeredAt)||a.workId.localeCompare(b.workId));
 // One effective value per author, including all works and newsletters in the list.
 const marketing=new Map<string,boolean>();
 for(const row of rows)if(row.authorId)marketing.set(row.authorId,row.marketingGranted);
 const grants=Array.from(new Map(pages.flatMap(page=>page.authorGrants).map(row=>[row.authorId,row])).values());
 // Preserve withdrawal access even after the last subscription is cancelled.
 // This is an exceptional row, not a separate tab or management screen.
 const detached=more?[]:grants.filter(grant=>!rows.some(row=>row.authorId===grant.authorId&&marketing.get(grant.authorId)));
 const actionClass="inline-flex items-center rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm font-medium disabled:opacity-40";
 const back="/my/work-subscriptions";
 function detailsHref(row:ReaderSubscriptionRow){
  const href=registrationHref("subscribe",row.workId);
  return row.kind==="newsletter"?newsletterContactHref(row.workId,"manage",back,locale):href?registrationLinkInContext(href,back,locale):null;
 }
 async function change(action:"cancel"|"allow"|"block",row?:ReaderSubscriptionRow,authorId?:string){
  if(!token||!isCurrent(token)||busy||loading)return;
  if(action==="cancel"&&(!row||!window.confirm(copy.cancelConfirm)))return;
  if(action==="allow"&&(!row||!row.shareValid||!row.subscribed||!row.authorId||!window.confirm(labels.allowConfirm)))return;
  if(action==="block"&&(!authorId||!window.confirm(copy.withdrawConfirm)))return;
  setBusy(true);setNotice("");
  try{
   if(action==="block"){
    const result=await requestAuthorMarketingStop(token,authorId!);
    if(!isCurrent(token))return;
    if(!result.authenticated){login();return;}if(!result.ok)throw Error("unavailable");
   }else{
    const newsletterCancel=action==="cancel"&&row!.kind==="newsletter";
    const body=action==="allow"?{action:"grant_marketing",kind:row!.kind,workId:row!.workId,authorId:row!.authorId,confirmed:true}:
     newsletterCancel?{bookId:row!.workId}:{action:"cancel_work",workId:row!.workId,confirmed:true};
    const res=await fetch(newsletterCancel?"/api/newsletter/subscriptions":"/api/works/subscription-preferences",{method:newsletterCancel?"DELETE":"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},body:JSON.stringify(body)});
    const result=await res.json();if(!isCurrent(token))return;
    if(res.status===401){login();return;}
    if(newsletterCancel&&result.code==="paid"){window.location.assign(localizedHref("/my/purchases",locale));return;}
    if(!res.ok||!result.ok)throw Error("unavailable");
   }
   // Do not optimistically flip a local consent flag. Reload every loaded page
   // and confirm the persisted result before showing success.
   const fresh=await loadPages(token,pageCount);
   if(!isCurrent(token))return;
   setView({token,pages:fresh});
   const all=fresh.flatMap(page=>page.rows),freshGrants=fresh.flatMap(page=>page.authorGrants);
   const matches=action==="cancel"?!all.some(r=>r.kind===row!.kind&&r.workId===row!.workId&&r.subscribed):
    action==="allow"?all.some(r=>r.authorId===row!.authorId&&r.marketingGranted):
    !all.some(r=>r.authorId===authorId&&r.marketingGranted)&&!freshGrants.some(r=>r.authorId===authorId);
   setNotice(matches?copy.confirmed:copy.unavailable);
  }catch{if(isCurrent(token))setNotice(copy.unavailable);}
  finally{if(isCurrent(token))setBusy(false);}
 }
 const disabled=busy||loading;
 return <main lang={locale} className="mx-auto max-w-2xl space-y-5 px-4 py-8">
  <a href={localizedHref("/my/settings",locale)} className="text-sm underline">{copy.back}</a>
  <h1 className="text-xl font-semibold">{labels.title}</h1>
  {loading&&!pages.length?<p role="status">{copy.loading}</p>:rows.length||detached.length?<ul className="divide-y rounded-xl border">
   {rows.map(row=>{
    const allowed=!!row.authorId&&marketing.get(row.authorId)===true;
    const href=detailsHref(row);
    return <li key={row.kind+":"+row.workId} className="space-y-2 p-4">
     <p className="break-words font-semibold">{row.title?<a href={localizedHref("/p/"+row.workId,locale)} className="underline">{row.title}</a>:copy.unknownWork}</p>
     {row.authorName&&<p className="text-sm text-neutral-600">{row.authorName}</p>}
     <div className="flex flex-wrap gap-2 text-xs"><span className="rounded-full bg-neutral-100 px-2.5 py-1">{row.subscribed?labels.subscribed:labels.unavailable}</span>
      <span className={"rounded-full px-2.5 py-1 "+(allowed?"bg-emerald-50 text-emerald-900":"bg-neutral-100 text-neutral-700")}>{allowed?labels.allow:labels.block}</span></div>
     <div className="flex flex-wrap gap-2">
      {row.paid?<a className={actionClass} href={localizedHref("/my/purchases",locale)}>{labels.cancel}</a>:<button type="button" disabled={disabled} className={actionClass} onClick={()=>void change("cancel",row)}>{labels.cancel}</button>}
      {allowed&&row.authorId?<button type="button" disabled={disabled} className={actionClass} onClick={()=>void change("block",row,row.authorId!)}>{labels.block}</button>:
       row.shareValid&&row.subscribed&&row.authorId&&row.authorName?<button type="button" disabled={disabled} className={actionClass} onClick={()=>void change("allow",row)}>{labels.allow}</button>:
       row.title&&href?<a className={actionClass} href={href}>{labels.confirmDetails}</a>:null}
      {row.subscribed&&row.authorId&&<a className={actionClass} href={localizedHref(customerMessageHref(row.kind==="work"?"work_subscription":"newsletter_subscription",row.workId),locale)}>{customerMessageCopy(locale).message}</a>}
     </div>
    </li>;
   })}
   {detached.map(grant=><li key={"author:"+grant.authorId} className="space-y-2 p-4">
    <p className="font-semibold">{grant.authorName||copy.unknownAuthor}</p><p className="text-sm text-neutral-600">{grant.valid?labels.orphan:copy.recheck}</p>
    <button type="button" disabled={disabled} className={actionClass} onClick={()=>void change("block",undefined,grant.authorId)}>{labels.block}</button>
   </li>)}
  </ul>:!notice?<p className="rounded-xl border p-4 text-sm text-neutral-500">{copy.empty}</p>:null}
  {more&&<button className={actionClass} type="button" disabled={disabled} onClick={()=>setPageCount(value=>value+1)}>{labels.more}</button>}
  {notice&&<p role="status" className="text-sm">{notice}</p>}
 </main>;
}
