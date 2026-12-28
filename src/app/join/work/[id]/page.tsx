// 2026-12-28 JST — PART: ordinary subscription; author contact is part of enrollment.
"use client";
import {useEffect,useState} from "react";
import {useParams} from "next/navigation";
import {usePreferredUiLocale,getPreferredUiLocale} from "@/components/parari/settings/PreferredUiLocale";
import {useSubscriptionSession} from "@/components/parari/workSubscriptions/useSubscriptionSession";
import {SubscriptionContactControls,requestAuthorMarketingStop} from "@/components/parari/workSubscriptions/SubscriptionContactControls";
import {registrationLoginHref,registrationResultHref,safeRegistrationOrigin,WORK_ID,type WorkRegistrationAction} from "@/lib/parari/workSubscriptions/links";
import {accessButtonCopy} from "@/lib/parari/workAccess/buttonCopy";
import {workSubscriptionCopy} from "@/lib/parari/workSubscriptions/copy";
import {workSubscriberCopy} from "@/lib/parari/workSubscriptions/managementCopy";
import {newsletterContactCopy} from "@/lib/parari/customerContacts/newsletterContactCopy";
type Offer={workId:string;title:string;authorId:string;authorName:string;mode:string;acceptsNew:boolean;noticeVersion:string;authenticated:boolean;own:boolean;active:boolean;alreadySubscribed:boolean;marketingGranted:boolean;email:string|null};
export default function WorkJoinPage(){
 const {id}=useParams<{id:string}>();
 return <WorkJoin key={id} id={id}/>;
}
function WorkJoin({id}:{id:string}){
 const {locale}=usePreferredUiLocale("ja"),copy=workSubscriptionCopy(locale),m=workSubscriberCopy(locale),n=newsletterContactCopy(locale);
 const {token,isCurrent}=useSubscriptionSession();
 const [context,setContext]=useState<{action:WorkRegistrationAction;origin:string|null}|null>(null);
 const [view,setView]=useState<{token:string|null;offer:Offer}|null>(null);
 const [status,setStatus]=useState<"loading"|"ready"|"unavailable"|"success"|"cancelled">("loading");
 const [marketing,setMarketing]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState("");
 const [confirmMarketing,setConfirmMarketing]=useState(false),[marketingStopped,setMarketingStopped]=useState(false);
 const offer=view&&view.token===token?view.offer:null;
 useEffect(()=>{
  const params=new URLSearchParams(window.location.search);
  setContext({action:params.get("action")==="subscribe"?"subscribe":"continue",origin:params.get("returnTo")});
 },[id]);
 useEffect(()=>{
  if(token===undefined||!context)return;
  let live=true;const controller=new AbortController();
  setView(null);setMarketing(false);setConfirmMarketing(false);setMarketingStopped(false);setError("");setBusy(false);setStatus("loading");
  if(!WORK_ID.test(id)){setStatus("unavailable");return;}
  void (async()=>{
   try{
    const response=await fetch("/api/works/subscription?workId="+id,{headers:token?{Authorization:"Bearer "+token}:undefined,cache:"no-store",signal:controller.signal});
    const result=await response.json();
    if(!live||(token&&!isCurrent(token)))return;
    if(!response.ok||!result.offer)throw Error();
    setView({token,offer:result.offer});setStatus("ready");
   }catch{if(live&&(!token||isCurrent(token)))setStatus("unavailable");}
  })();
  return()=>{live=false;controller.abort();};
 },[token,context,id]);
 const action=context?.action??"continue",origin=context?.origin??null;
 const back=safeRegistrationOrigin(origin,WORK_ID.test(id)?"/p/"+id:"/mypage");
 const readsAfter=action==="continue"||offer?.mode==="subscriber_only";
 const destination=WORK_ID.test(id)?registrationResultHref(readsAfter?"continue":action,id,origin,locale):"/mypage";
 const joinLabel=offer?.mode==="subscriber_only"?copy.subscribe:copy[action];
 const resultLabel=readsAfter?accessButtonCopy[locale].read:copy.back;
 const login=()=>window.location.assign(registrationLoginHref(window.location.pathname+window.location.search,getPreferredUiLocale()));
 const mayConfirm=!!offer?.authenticated&&!offer.own&&!offer.alreadySubscribed&&!!offer.email&&(offer.active||offer.acceptsNew);
 async function submit(cancel=false,enableMarketing=false){
  if(!token||!isCurrent(token)||!offer||busy||confirmMarketing||(!cancel&&!(enableMarketing?offer.alreadySubscribed&&!!offer.email&&!offer.marketingGranted:mayConfirm)))return;
  if(cancel&&!window.confirm(m.cancelConfirm))return;
  setBusy(true);setError("");
  try{
   const response=await fetch("/api/works/subscription",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},body:JSON.stringify(cancel?{action:"cancel",workId:id,confirmed:true}:{action:"register",workId:id,expectedAuthorId:offer.authorId,noticeVersion:offer.noticeVersion,expectedEmail:offer.email,shareEmail:true,marketingOptIn:enableMarketing||marketing})});
   const result=await response.json();
   if(!isCurrent(token))return;
   if(response.status===401){login();return;}
   if(!response.ok||!result.ok)throw Error("registration failed");
   if(cancel){setStatus("cancelled");setView(null);return;}
   if(enableMarketing){
    const current=await fetch("/api/works/subscription?workId="+id,{headers:{Authorization:"Bearer "+token},cache:"no-store"}),updated=await current.json();
    if(!isCurrent(token))return;
    if(current.status===401){login();return;}
    if(!current.ok||updated.offer?.authorId!==offer.authorId||updated.offer.marketingGranted!==true||!updated.offer.alreadySubscribed)throw Error();
    setView({token,offer:updated.offer});setMarketingStopped(false);return;
   }
   setStatus("success");
   if(readsAfter)window.location.replace(destination);
  }catch{if(isCurrent(token))setError(copy.failed);}finally{if(isCurrent(token))setBusy(false);}
 }
 async function stopMarketing(){
  if(!token||!isCurrent(token)||!offer?.marketingGranted||!WORK_ID.test(offer.authorId)||busy||!confirmMarketing)return;
  setBusy(true);setError("");
  try{
   const result=await requestAuthorMarketingStop(token,offer.authorId);
   if(!isCurrent(token))return;
   if(!result.authenticated){login();return;}
   if(!result.ok)throw Error();
   const current=await fetch("/api/works/subscription?workId="+id,{headers:{Authorization:"Bearer "+token},cache:"no-store"});
   const updated=await current.json();
   if(!isCurrent(token))return;
   if(current.status===401){login();return;}
   if(!current.ok||updated.offer?.authorId!==offer.authorId||updated.offer.marketingGranted!==false||updated.offer.active!==offer.active||updated.offer.alreadySubscribed!==offer.alreadySubscribed)throw Error();
   setView({token,offer:updated.offer});setMarketing(false);setConfirmMarketing(false);setMarketingStopped(true);
  }catch{if(isCurrent(token))setError(copy.failed);}finally{if(isCurrent(token))setBusy(false);}
 }
 const primary="block w-full rounded-lg bg-neutral-900 px-4 py-3 text-center text-sm font-semibold text-white disabled:opacity-40";
 return <main lang={locale} className="min-h-screen bg-neutral-50 px-4 py-12">
  <section className="mx-auto max-w-md space-y-5 rounded-2xl border bg-white p-6 shadow-sm">
   <h1 className="text-lg font-semibold">{offer?.active?n.settings:joinLabel}</h1>
   {status==="loading"?<p role="status">{copy.loading}</p>:status==="unavailable"?<p role="alert">{copy.unavailable}</p>:status==="success"?<><p role="status">{copy.success}</p><a href={destination} className={primary}>{resultLabel}</a></>:status==="cancelled"?<p role="status">{copy.cancelled}</p>:offer&&<>
    <dl className="space-y-2 text-sm">
     <div><dt className="text-neutral-500">{copy.work}</dt><dd className="font-semibold break-words">{offer.title||copy.work}</dd></div>
     <div><dt className="text-neutral-500">{copy.author}</dt><dd className="font-semibold break-words">{offer.authorName}</dd></div>
    </dl>
    {offer.own?<a href={"/p/"+id} className={primary}>{copy.back}</a>:!offer.authenticated?<button type="button" className={primary} onClick={login}>{copy.signIn}</button>:<>
     {offer.alreadySubscribed?<p role="status">{copy.already}</p>:!offer.email?<p role="alert">{copy.verify}</p>:offer.active?<p className="text-sm text-amber-800">{m.recheck}</p>:null}
     <SubscriptionContactControls locale={locale} email={offer.email} showConsent={mayConfirm} subscribed={offer.active} marketingGranted={offer.marketingGranted===true} marketing={marketing} onMarketing={setMarketing} busy={busy} confirmStop={confirmMarketing} stopped={marketingStopped} canEnableMarketing={offer.alreadySubscribed&&!!offer.email} onEnableMarketing={()=>void submit(false,true)} onRequestStop={()=>{setConfirmMarketing(true);setError("");}} onCancelStop={()=>{setConfirmMarketing(false);setError("");}} onStop={()=>void stopMarketing()}/>
     {offer.alreadySubscribed?<a href={destination} className={primary}>{resultLabel}</a>:mayConfirm?<button type="button" className={primary} disabled={busy||confirmMarketing} onClick={()=>void submit()}>{busy?copy.loading:offer.active?copy.save:joinLabel}</button>:null}
     {offer.active&&<button type="button" className="text-sm text-neutral-600 underline" disabled={busy||confirmMarketing} onClick={()=>void submit(true)}>{m.cancel}</button>}
    </>}
   </>}
   {error&&<p role="alert" className="text-sm text-rose-700">{error}</p>}
   <a href={"/my/work-subscriptions?lang="+locale} className="block text-center text-sm text-neutral-500 underline">{m.preferences}</a>
   <a href={back} className="block text-center text-sm text-neutral-500 underline">{copy.back}</a>
  </section>
 </main>;
}
