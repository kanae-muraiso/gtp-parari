// 2026-12-27 JST — PART: explicit newsletter consent and existing author-wide marketing withdrawal; no work/source mutation.
"use client";
import {useEffect,useState} from "react";
import {useParams} from "next/navigation";
import {usePreferredUiLocale} from "@/components/parari/settings/PreferredUiLocale";
import {useSubscriptionSession} from "@/components/parari/workSubscriptions/useSubscriptionSession";
import {workSubscriptionCopy} from "@/lib/parari/workSubscriptions/copy";
import {workSubscriberCopy} from "@/lib/parari/workSubscriptions/managementCopy";
import {subscribeCopy} from "@/lib/parari/newsletter/subscribeCopy";
import {newsletterContactCopy} from "@/lib/parari/customerContacts/newsletterContactCopy";
import {registrationLoginHref,safeRegistrationOrigin,WORK_ID} from "@/lib/parari/workSubscriptions/links";
import {localizedHref} from "@/lib/parari/i18n/locale";
type Offer={available:boolean;bookId?:string;title?:string;authorId?:string;authorName?:string;email?:string|null;
 shareNoticeVersion?:string;marketingNoticeVersion?:string;share:boolean;marketingGranted:boolean;canJoin:boolean;canGrant:boolean;canRevoke:boolean};
export default function NewsletterContactPage(){
 const {id}=useParams<{id:string}>();
 return <ContactPage key={id} id={id}/>;
}
function ContactPage({id}:{id:string}){
 const {locale}=usePreferredUiLocale("ja"),c=workSubscriptionCopy(locale),m=workSubscriberCopy(locale),n=newsletterContactCopy(locale),newsletter=subscribeCopy(locale);
 const {token,isCurrent}=useSubscriptionSession();
 const [context,setContext]=useState<{mode:"join"|"manage";origin:string}|null>(null);
 const [view,setView]=useState<{token:string;offer:Offer}|null>(null);
 const [share,setShare]=useState(false),[marketing,setMarketing]=useState(false),[refresh,setRefresh]=useState(0),[busy,setBusy]=useState(false),[failure,setFailure]=useState(false),[notice,setNotice]=useState("");
 const [confirmMarketing,setConfirmMarketing]=useState(false),[marketingStopped,setMarketingStopped]=useState(false);
 const offer=view&&view.token===token?view.offer:null;
 useEffect(()=>{
  const q=new URLSearchParams(window.location.search);
  setContext({mode:q.get("mode")==="join"?"join":"manage",origin:safeRegistrationOrigin(q.get("returnTo"),WORK_ID.test(id)?"/p/"+id:"/mypage")});
 },[id]);
 const login=()=>window.location.assign(registrationLoginHref(window.location.pathname+window.location.search,locale));
 useEffect(()=>{
  if(token===undefined||!context||!WORK_ID.test(id))return;
  setView(null);setShare(false);setMarketing(false);setBusy(false);setFailure(false);setNotice("");setConfirmMarketing(false);setMarketingStopped(false);
  if(!token)return;
  let live=true;const controller=new AbortController();
  void (async()=>{
   try{
    const res=await fetch("/api/newsletter/contact-consent?bookId="+encodeURIComponent(id),{headers:{Authorization:"Bearer "+token},cache:"no-store",signal:controller.signal});
    const result=await res.json();
    if(!live||!isCurrent(token))return;
    if(res.status===401){login();return;}
    if(!res.ok||!result.ok||!result.offer)throw Error();
    setView({token,offer:result.offer});
   }catch{if(live&&isCurrent(token))setFailure(true);}
  })();
  return()=>{live=false;controller.abort();};
 },[token,context,id,refresh]);
 const back=localizedHref(context?.origin??"/mypage",locale);
 const join=context?.mode==="join"&&!offer?.canGrant;
 const mayConfirm=!!offer?.available&&!!offer.email&&(join?offer.canJoin:offer.canGrant);
 async function save(action:"join"|"grant"|"revoke"){
  if(!token||!offer||busy||confirmMarketing||(action!=="revoke"&&(!share||!mayConfirm))||(action==="revoke"&&!offer.canRevoke))return;
  if(action==="revoke"&&!window.confirm(n.revokeHint))return;
  setBusy(true);setNotice("");
  try{
   const body=action==="revoke"?{action,bookId:id,confirmed:true}:{action,bookId:id,confirmed:true,expectedAuthorId:offer.authorId,expectedEmail:offer.email,shareEmail:true,shareNoticeVersion:offer.shareNoticeVersion,marketingOptIn:marketing,marketingNoticeVersion:offer.marketingNoticeVersion};
   const res=await fetch("/api/newsletter/contact-consent",{method:"POST",cache:"no-store",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify(body)});
   const result=await res.json();
   if(!isCurrent(token))return;
   if(res.status===401){login();return;}
   if(!res.ok||!result.ok){setNotice(result.code==="limit"?newsletter.limit:c.failed);return;}
   if(context?.mode==="join"&&action!=="revoke"){window.location.assign(back);return;}
   setRefresh(v=>v+1);
  }catch{if(isCurrent(token))setNotice(c.failed);}finally{if(isCurrent(token))setBusy(false);}
 }
 // Author-wide withdrawal uses the SAME authenticated endpoint as reader preferences.
 // Confirm with a fresh offer; never assume a successful HTTP status means the
 // current grant changed. No subscription, sharing, or work SSOT writes here.
 async function stopMarketing(){
  const authorId=offer?.authorId;
  if(!token||!offer?.marketingGranted||!authorId||!WORK_ID.test(authorId)||busy||!confirmMarketing||!isCurrent(token))return;
  setBusy(true);setNotice("");
  try{
   const res=await fetch("/api/works/subscription-preferences",{method:"POST",cache:"no-store",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify({action:"revoke_marketing",authorId,confirmed:true})});
   const result=await res.json();
   if(!isCurrent(token))return;
   if(res.status===401){login();return;}
   if(!res.ok||!result.ok)throw Error();
   const current=await fetch("/api/newsletter/contact-consent?bookId="+encodeURIComponent(id),{headers:{Authorization:"Bearer "+token},cache:"no-store"});
   const updated=await current.json();
   if(!isCurrent(token))return;
   if(current.status===401){login();return;}
   if(!current.ok||!updated.ok||updated.offer?.authorId!==authorId||updated.offer.marketingGranted!==false)throw Error();
   setView({token,offer:updated.offer});setMarketing(false);setConfirmMarketing(false);setMarketingStopped(true);
  }catch{if(isCurrent(token))setNotice(c.failed);}finally{if(isCurrent(token))setBusy(false);}
 }
 const primary="rounded-lg bg-neutral-900 px-4 py-3 text-sm font-semibold text-white disabled:opacity-40 w-full";
 return <main lang={locale} className="min-h-screen bg-neutral-50 px-4 py-12"><section className="mx-auto max-w-md space-y-5 rounded-2xl border bg-white p-6 shadow-sm">
  <h1 className="text-xl font-semibold">{context?.mode==="join"?n.joinTitle:n.settings}</h1>
  {!WORK_ID.test(id)||failure?<p role="alert">{c.unavailable}</p>:token===null?<button className={primary} onClick={login}>{c.signIn}</button>:!offer?<p role="status">{c.loading}</p>:<>
   {offer.available&&<dl className="space-y-2 text-sm"><div><dt className="text-neutral-500">{c.work}</dt><dd className="break-words font-semibold">{offer.title}</dd></div><div><dt className="text-neutral-500">{c.author}</dt><dd className="break-words font-semibold">{offer.authorName}</dd></div></dl>}
   {context?.mode==="manage"&&offer.available&&<p className="text-sm font-medium">{offer.share?n.shared:n.notShared}</p>}
   {mayConfirm?<><p className="text-sm leading-6">{n.purpose}</p>
    <p className="break-all rounded-lg bg-neutral-100 p-3 text-sm">{offer.email}</p>
    <label className="flex gap-2 text-sm"><input type="checkbox" checked={share} disabled={busy} onChange={e=>setShare(e.target.checked)}/><span>{c.share}</span></label>
    {!offer.marketingGranted&&<label className="flex gap-2 text-sm"><input type="checkbox" checked={marketing} disabled={busy} onChange={e=>setMarketing(e.target.checked)}/><span>{c.marketing}</span></label>}
   </>:<p role="status" className="text-sm">{offer.available&&!offer.email?c.verify:c.unavailable}</p>}
   {offer.marketingGranted&&offer.authorId&&<div className="space-y-2 rounded-lg border border-neutral-200 bg-neutral-50 p-3">
    <p className="text-sm font-medium">{n.marketingExisting}</p>
    {confirmMarketing?<><p className="text-sm text-neutral-600">{m.withdrawConfirm}</p>
     <div className="flex flex-wrap gap-2"><button type="button" className="rounded-lg border border-neutral-400 bg-white px-3 py-2 text-sm font-medium disabled:opacity-40" disabled={busy} onClick={()=>void stopMarketing()}>{n.marketingStopConfirm}</button>
      <button type="button" className="rounded-lg border bg-white px-3 py-2 text-sm disabled:opacity-40" disabled={busy} onClick={()=>{setConfirmMarketing(false);setNotice("");}}>{n.marketingStopCancel}</button></div>
    </>:<button type="button" className="rounded-lg border border-neutral-400 bg-white px-3 py-2 text-sm font-medium disabled:opacity-40" disabled={busy} onClick={()=>{setConfirmMarketing(true);setNotice("");}}>{m.withdraw}</button>}
   </div>}
   {marketingStopped&&!offer.marketingGranted&&<p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">{n.marketingStopped}</p>}
   {mayConfirm&&<button className={primary} disabled={!share||busy||confirmMarketing} onClick={()=>void save(join?"join":"grant")}>{join?c.subscribe:c.save}</button>}
   {offer.canRevoke&&<div className="space-y-2 border-t pt-4"><p className="text-sm text-neutral-600">{n.revokeHint}</p><button className="rounded-lg border px-3 py-2 text-sm" disabled={busy||confirmMarketing} onClick={()=>void save("revoke")}>{n.revoke}</button></div>}
  </>}
  {notice&&<p role="alert" className="text-sm text-rose-700">{notice}</p>}
  <a className="block text-sm underline" href={localizedHref("/my/work-subscriptions?scope=marketing",locale)}>{n.preferences}</a>
  <a className="block text-sm underline" href={back}>{m.back}</a>
 </section></main>;
}
