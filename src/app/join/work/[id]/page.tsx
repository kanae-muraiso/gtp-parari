"use client";
import {useEffect,useState} from "react";
import {useParams} from "next/navigation";
import {supabase} from "@/lib/supabaseClient";
import {usePreferredUiLocale,getPreferredUiLocale} from "@/components/parari/settings/PreferredUiLocale";
import {registrationLoginHref,registrationResultHref,safeRegistrationOrigin,WORK_ID,type WorkRegistrationAction} from "@/lib/parari/workSubscriptions/links";
import {workSubscriptionCopy} from "@/lib/parari/workSubscriptions/copy";
type Offer={workId:string;title:string;authorId:string;authorName:string;mode:string;noticeVersion:string;authenticated:boolean;own:boolean;active:boolean;alreadySubscribed:boolean;email:string|null};
export default function WorkJoinPage(){
 const {id}=useParams<{id:string}>();
 return <WorkJoin key={id} id={id}/>;
}
function WorkJoin({id}:{id:string}){
 const {locale}=usePreferredUiLocale("ja");
 const copy=workSubscriptionCopy(locale);
 const [offer,setOffer]=useState<Offer|null>(null);
 const [action,setAction]=useState<WorkRegistrationAction>("continue");
 const [origin,setOrigin]=useState<string|null>(null);
 const [status,setStatus]=useState<"loading"|"ready"|"unavailable"|"success"|"cancelled">("loading");
 const [share,setShare]=useState(false),[marketing,setMarketing]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState("");
 useEffect(()=>{
  let active=true;const params=new URLSearchParams(window.location.search);
  const nextAction=params.get("action")==="subscribe"?"subscribe":"continue";
  setAction(nextAction);setOrigin(params.get("returnTo"));setShare(false);setMarketing(false);setError("");setStatus("loading");
  if(!WORK_ID.test(id)){setStatus("unavailable");return;}
  void (async()=>{
   const session=(await supabase?.auth.getSession())?.data.session;
   const response=await fetch("/api/works/subscription?workId="+id,{headers:session?{Authorization:"Bearer "+session.access_token}:undefined,cache:"no-store"}).catch(()=>null);
   const result=await response?.json().catch(()=>null);
   if(!active)return;
   if(!response?.ok||!result?.offer){setStatus("unavailable");return;}
   setOffer(result.offer);setStatus("ready");
  })();
  return()=>{active=false;};
 },[id]);
 const back=safeRegistrationOrigin(origin,WORK_ID.test(id)?"/p/"+id:"/mypage");
 const destination=WORK_ID.test(id)?registrationResultHref(action,id,origin,locale):"/mypage";
 const login=()=>window.location.assign(registrationLoginHref(window.location.pathname+window.location.search,getPreferredUiLocale()));
 async function submit(cancel=false){
  if(!offer||busy||(!cancel&&(!share||!offer.email||!offer.authenticated)))return;
  if(cancel&&!window.confirm(copy.cancel+"?"))return;
  setBusy(true);setError("");
  try{
   const session=(await supabase?.auth.getSession())?.data.session;
   if(!session){login();return;}
   const response=await fetch("/api/works/subscription",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+session.access_token},body:JSON.stringify(cancel?{action:"cancel",workId:id,confirmed:true}:{action:"register",workId:id,expectedAuthorId:offer.authorId,noticeVersion:offer.noticeVersion,shareEmail:share,marketingOptIn:marketing})});
   const result=await response.json();
   if(response.status===401){login();return;}
   if(!response.ok||!result.ok)throw Error("registration failed");
   if(cancel){setStatus("cancelled");setOffer(null);return;}
   setStatus("success");
   if(action==="continue")window.location.replace(destination);
  }catch{setError(copy.failed);}finally{setBusy(false);}
 }
 const primary="block w-full rounded-lg bg-neutral-900 px-4 py-3 text-center text-sm font-semibold text-white disabled:opacity-40";
 return <main lang={locale} className="min-h-screen bg-neutral-50 px-4 py-12">
  <section className="mx-auto max-w-md space-y-5 rounded-2xl border bg-white p-6 shadow-sm">
   <h1 className="text-lg font-semibold">{copy[action]}</h1>
   {status==="loading"?<p role="status">{copy.loading}</p>:status==="unavailable"?<p role="alert">{copy.unavailable}</p>:status==="success"?<><p role="status">{copy.success}</p><a href={destination} className={primary}>{action==="continue"?copy.continue:copy.back}</a></>:status==="cancelled"?<p role="status">{copy.cancelled}</p>:offer&&<>
    <dl className="space-y-2 text-sm">
     <div><dt className="text-neutral-500">{copy.work}</dt><dd className="font-semibold break-words">{offer.title||copy.work}</dd></div>
     <div><dt className="text-neutral-500">{copy.author}</dt><dd className="font-semibold break-words">{offer.authorName}</dd></div>
    </dl>
    {offer.own?<a href={"/p/"+id} className={primary}>{copy.back}</a>:!offer.authenticated?<button type="button" className={primary} onClick={login}>{copy.signIn}</button>:offer.alreadySubscribed?<><p role="status">{copy.already}</p><a href={destination} className={primary}>{action==="continue"?copy.continue:copy.back}</a><button type="button" className="text-sm text-neutral-600 underline" disabled={busy} onClick={()=>void submit(true)}>{copy.cancel}</button></>:!offer.email?<p role="alert">{copy.verify}</p>:<>
     <p className="break-all rounded-lg bg-neutral-100 p-3 text-sm">{offer.email}</p>
     <label className="flex gap-2 text-sm"><input type="checkbox" checked={share} onChange={e=>setShare(e.target.checked)} className="mt-1 shrink-0"/><span>{copy.share}</span></label>
     <label className="flex gap-2 text-sm"><input type="checkbox" checked={marketing} onChange={e=>setMarketing(e.target.checked)} className="mt-1 shrink-0"/><span>{copy.marketing}</span></label>
     <button type="button" className={primary} disabled={!share||busy} onClick={()=>void submit()}>{busy?copy.loading:copy[action]}</button>
     {offer.active&&<button type="button" className="text-sm underline" disabled={busy} onClick={()=>void submit(true)}>{copy.cancel}</button>}
    </>}
   </>}
   {error&&<p role="alert" className="text-sm text-rose-700">{error}</p>}
   <a href={"/my/work-subscriptions?lang="+locale} className="block text-center text-sm text-neutral-500 underline">{copy.settings}</a>
   <a href={back} className="block text-center text-sm text-neutral-500 underline">{copy.back}</a>
  </section>
 </main>;
}
