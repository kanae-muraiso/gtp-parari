// 2026-12-28 JST — PART: same subscription controls as ordinary PAGE/BOOK.
// Existing free enrollment, paid rights, receipts and author permissions remain canonical.
"use client";
import {useEffect,useState} from "react";
import {useParams} from "next/navigation";
import {usePreferredUiLocale} from "@/components/parari/settings/PreferredUiLocale";
import {useSubscriptionSession} from "@/components/parari/workSubscriptions/useSubscriptionSession";
import {SubscriptionContactControls,requestAuthorMarketingStop} from "@/components/parari/workSubscriptions/SubscriptionContactControls";
import {workSubscriptionCopy} from "@/lib/parari/workSubscriptions/copy";
import {workSubscriberCopy} from "@/lib/parari/workSubscriptions/managementCopy";
import {subscribeCopy} from "@/lib/parari/newsletter/subscribeCopy";
import {newsletterContactCopy} from "@/lib/parari/customerContacts/newsletterContactCopy";
import {registrationLoginHref,safeRegistrationOrigin,WORK_ID} from "@/lib/parari/workSubscriptions/links";
import {localizedHref} from "@/lib/parari/i18n/locale";
type Offer={available:boolean;bookId?:string;title?:string;authorId?:string;authorName?:string;email?:string|null;
 shareNoticeVersion?:string;marketingNoticeVersion?:string;subscribed:boolean;paid:boolean;share:boolean;marketingGranted:boolean;canJoin:boolean;canGrant:boolean};
export default function NewsletterContactPage(){
 const {id}=useParams<{id:string}>();
 return <ContactPage key={id} id={id}/>;
}
function ContactPage({id}:{id:string}){
 const {locale}=usePreferredUiLocale("ja"),c=workSubscriptionCopy(locale),m=workSubscriberCopy(locale),n=newsletterContactCopy(locale),newsletter=subscribeCopy(locale);
 const {token,isCurrent}=useSubscriptionSession();
 const [context,setContext]=useState<{mode:"join"|"manage";origin:string}|null>(null);
 const [view,setView]=useState<{token:string;offer:Offer}|null>(null);
 const [marketing,setMarketing]=useState(false),[busy,setBusy]=useState(false),[failure,setFailure]=useState(false),[notice,setNotice]=useState("");
 const [confirmMarketing,setConfirmMarketing]=useState(false),[marketingStopped,setMarketingStopped]=useState(false),[cancelled,setCancelled]=useState(false);
 const offer=view&&view.token===token?view.offer:null;
 useEffect(()=>{
  const q=new URLSearchParams(window.location.search);
  setContext({mode:q.get("mode")==="join"?"join":"manage",origin:safeRegistrationOrigin(q.get("returnTo"),WORK_ID.test(id)?"/p/"+id:"/mypage")});
 },[id]);
 const login=()=>window.location.assign(registrationLoginHref(window.location.pathname+window.location.search,locale));
 useEffect(()=>{
  if(token===undefined||!context||!WORK_ID.test(id))return;
  setView(null);setMarketing(false);setBusy(false);setFailure(false);setNotice("");setConfirmMarketing(false);setMarketingStopped(false);setCancelled(false);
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
 },[token,context,id]);
 const back=localizedHref(context?.origin??"/mypage",locale);
 const join=context?.mode==="join"&&!offer?.subscribed;
 const mayConfirm=!!offer?.available&&!!offer.email&&(join?offer.canJoin:offer.subscribed&&!offer.share&&offer.canGrant);
 async function save(enableMarketing=false){
  if(!token||!isCurrent(token)||!offer||busy||confirmMarketing||!(enableMarketing?offer.subscribed&&offer.share&&offer.canGrant&&!offer.marketingGranted:mayConfirm))return;
  setBusy(true);setNotice("");
  try{
   const body={action:join?"join":"grant",bookId:id,confirmed:true,expectedAuthorId:offer.authorId,expectedEmail:offer.email,shareEmail:true,shareNoticeVersion:offer.shareNoticeVersion,marketingOptIn:enableMarketing||marketing,marketingNoticeVersion:offer.marketingNoticeVersion};
   const res=await fetch("/api/newsletter/contact-consent",{method:"POST",cache:"no-store",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify(body)});
   const result=await res.json();
   if(!isCurrent(token))return;
   if(res.status===401){login();return;}
   if(!res.ok||!result.ok){setNotice(result.code==="limit"?newsletter.limit:c.failed);return;}
   if(join){window.location.assign(back);return;}
   const current=await fetch("/api/newsletter/contact-consent?bookId="+encodeURIComponent(id),{headers:{Authorization:"Bearer "+token},cache:"no-store"});
   const updated=await current.json();
   if(!isCurrent(token))return;
   if(current.status===401){login();return;}
   if(!current.ok||!updated.ok||updated.offer?.authorId!==offer.authorId||updated.offer.share!==true||(enableMarketing&&updated.offer.marketingGranted!==true))throw Error();
   setView({token,offer:updated.offer});setMarketing(false);setMarketingStopped(false);setNotice("");
  }catch{if(isCurrent(token))setNotice(c.failed);}finally{if(isCurrent(token))setBusy(false);}
 }
 async function stopMarketing(){
  const authorId=offer?.authorId;
  if(!token||!offer?.marketingGranted||!authorId||!WORK_ID.test(authorId)||busy||!confirmMarketing||!isCurrent(token))return;
  setBusy(true);setNotice("");
  try{
   const result=await requestAuthorMarketingStop(token,authorId);
   if(!isCurrent(token))return;
   if(!result.authenticated){login();return;}
   if(!result.ok)throw Error();
   const current=await fetch("/api/newsletter/contact-consent?bookId="+encodeURIComponent(id),{headers:{Authorization:"Bearer "+token},cache:"no-store"});
   const updated=await current.json();
   if(!isCurrent(token))return;
   if(current.status===401){login();return;}
   if(!current.ok||!updated.ok||updated.offer?.authorId!==authorId||updated.offer.marketingGranted!==false||updated.offer.share!==offer.share||updated.offer.subscribed!==offer.subscribed)throw Error();
   setView({token,offer:updated.offer});setMarketing(false);setConfirmMarketing(false);setMarketingStopped(true);
  }catch{if(isCurrent(token))setNotice(c.failed);}finally{if(isCurrent(token))setBusy(false);}
 }
 async function cancelSubscription(){
  if(!token||!isCurrent(token)||!offer?.subscribed||busy||confirmMarketing)return;
  if(offer.paid){window.location.assign(localizedHref("/my/purchases",locale));return;}
  if(!window.confirm(m.cancelConfirm))return;
  setBusy(true);setNotice("");
  try{
   const res=await fetch("/api/newsletter/subscriptions",{method:"DELETE",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify({bookId:id})});
   const result=await res.json();
   if(!isCurrent(token))return;
   if(res.status===401){login();return;}
   if(result.code==="paid"){window.location.assign(localizedHref("/my/purchases",locale));return;}
   if(!res.ok||result.ok!==true)throw Error();
   setCancelled(true);setView(null);
  }catch{if(isCurrent(token))setNotice(c.failed);}finally{if(isCurrent(token))setBusy(false);}
 }
 const primary="rounded-lg bg-neutral-900 px-4 py-3 text-sm font-semibold text-white disabled:opacity-40 w-full";
 return <main lang={locale} className="min-h-screen bg-neutral-50 px-4 py-12"><section className="mx-auto max-w-md space-y-5 rounded-2xl border bg-white p-6 shadow-sm">
  <h1 className="text-xl font-semibold">{join?n.joinTitle:n.settings}</h1>
  {!WORK_ID.test(id)||failure?<p role="alert">{c.unavailable}</p>:token===null?<button className={primary} onClick={login}>{c.signIn}</button>:cancelled?<p role="status">{c.cancelled}</p>:!offer?<p role="status">{c.loading}</p>:<>
   {offer.available&&<dl className="space-y-2 text-sm"><div><dt className="text-neutral-500">{c.work}</dt><dd className="break-words font-semibold">{offer.title}</dd></div><div><dt className="text-neutral-500">{c.author}</dt><dd className="break-words font-semibold">{offer.authorName}</dd></div></dl>}
   {offer.subscribed?<><p role="status">{c.already}{offer.paid?" · "+newsletter.paidSubscription:""}</p>{!offer.share&&<p className="text-sm text-amber-800">{m.recheck}</p>}</>:!mayConfirm?<p role="status" className="text-sm">{offer.available&&!offer.email?c.verify:c.unavailable}</p>:null}
   <SubscriptionContactControls locale={locale} email={offer.email} showConsent={mayConfirm} subscribed={offer.subscribed} marketingGranted={offer.marketingGranted===true&&!!offer.authorId} marketing={marketing} onMarketing={setMarketing} busy={busy} confirmStop={confirmMarketing} stopped={marketingStopped} canEnableMarketing={offer.subscribed&&offer.share&&offer.canGrant} onEnableMarketing={()=>void save(true)} onRequestStop={()=>{setConfirmMarketing(true);setNotice("");}} onCancelStop={()=>{setConfirmMarketing(false);setNotice("");}} onStop={()=>void stopMarketing()}/>
   {mayConfirm&&<button type="button" className={primary} disabled={busy||confirmMarketing} onClick={()=>void save()}>{join?c.subscribe:c.save}</button>}
   {offer.subscribed&&<button type="button" className="text-sm text-neutral-600 underline" disabled={busy||confirmMarketing} onClick={()=>void cancelSubscription()}>{m.cancel}</button>}
  </>}
  {notice&&<p role="alert" className="text-sm text-rose-700">{notice}</p>}
  <a className="block text-sm underline" href={localizedHref("/my/work-subscriptions?scope=marketing",locale)}>{n.preferences}</a>
  <a className="block text-sm underline" href={back}>{m.back}</a>
 </section></main>;
}
