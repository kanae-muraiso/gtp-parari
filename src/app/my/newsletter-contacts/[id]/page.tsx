// 2026-12-27 JST — PART: consented contacts, separate from immutable issue cohort statistics.
"use client";
import {useEffect,useState} from "react";
import {useParams} from "next/navigation";
import {usePreferredUiLocale} from "@/components/parari/settings/PreferredUiLocale";
import {useSubscriptionSession} from "@/components/parari/workSubscriptions/useSubscriptionSession";
import {workSubscriberCopy} from "@/lib/parari/workSubscriptions/managementCopy";
import {newsletterContactCopy} from "@/lib/parari/customerContacts/newsletterContactCopy";
import {subscribeCopy} from "@/lib/parari/newsletter/subscribeCopy";
import {registrationLoginHref,WORK_ID} from "@/lib/parari/workSubscriptions/links";
import {localizedHref} from "@/lib/parari/i18n/locale";
import {CONTACT_RELATION_PAGE_SIZE as PAGE,type RelationshipPage,type NewsletterContact} from "@/lib/parari/customerContacts/relationshipTypes";
export default function NewsletterContactsPage(){
 const {id}=useParams<{id:string}>();
 return <Contacts key={id} id={id}/>;
}
function Contacts({id}:{id:string}){
 const {locale}=usePreferredUiLocale("ja"),copy=workSubscriberCopy(locale),n=subscribeCopy(locale),contact=newsletterContactCopy(locale);
 const {token,isCurrent}=useSubscriptionSession();
 const [offset,setOffset]=useState(0),[refresh,setRefresh]=useState(0),[view,setView]=useState<{token:string;page:RelationshipPage}|null>(null),[failed,setFailed]=useState(false);
 const data=view&&view.token===token&&view.page.offset===offset?view.page:null;
 const login=()=>window.location.assign(registrationLoginHref(window.location.pathname+window.location.search,locale));
 useEffect(()=>{
  setView(null);setFailed(false);if(!token||!WORK_ID.test(id))return;
  const ctrl=new AbortController();let live=true;
  void (async()=>{
   try{
    const res=await fetch("/api/customer-contacts/relationships?kind=newsletter&sourceId="+encodeURIComponent(id)+"&offset="+offset,{cache:"no-store",headers:{Authorization:"Bearer "+token},signal:ctrl.signal});
    const result=await res.json();
    if(!live||!isCurrent(token))return;
    if(res.status===401){login();return;}
    if(!res.ok||!result.ok||result.kind!=="newsletter"||result.source.id!==id)throw Error();
    if(offset>0&&result.candidateTotal<=offset){setOffset(Math.max(0,Math.floor(Math.max(0,result.candidateTotal-1)/PAGE)*PAGE));return;}
    setView({token,page:result});
   }catch{if(live&&isCurrent(token))setFailed(true);}
  })();
  return()=>{live=false;ctrl.abort();};
 },[token,id,offset,refresh]);
 const rows=(data?.rows??[]) as NewsletterContact[];
 return <main lang={locale} className="mx-auto max-w-2xl space-y-5 px-4 py-8">
  <a className="text-sm underline" href={localizedHref(WORK_ID.test(id)?"/editor/book/"+id:"/my/works",locale)}>{copy.back}</a>
  <h1 className="text-xl font-semibold">NEWSLETTER · {copy.subscribers}</h1>
  {token===null?<button onClick={login} className="rounded-lg border px-4 py-2">{copy.signIn}</button>:failed||!WORK_ID.test(id)?<p role="alert">{copy.unavailable}</p>:!data?<p role="status">{copy.loading}</p>:<>
   <h2 className="break-words font-semibold">{data.source.title}</h2>
   <p className="text-sm text-neutral-600">{contact.authorListHint}</p>
   <button className="rounded-lg border px-3 py-2 text-sm" onClick={()=>setRefresh(v=>v+1)}>{copy.refresh}</button>
   {rows.length?<ul className="divide-y rounded-xl border">{rows.map(r=><li className="space-y-1 p-4" key={r.readerId}><p className="break-all font-medium">{r.email}</p><p className="text-sm">{r.tier==="paid"?n.paidSubscription:n.freeSubscription} · {copy.marketing}: {r.marketing==="allowed"?copy.allowed:copy.notAllowed}</p></li>)}</ul>:<p role="status" className="rounded-xl border p-4 text-sm">{copy.empty}</p>}
   <nav className="flex gap-3 justify-between"><button className="rounded border px-3 py-2 text-sm disabled:opacity-40" disabled={offset===0} onClick={()=>setOffset(Math.max(0,offset-PAGE))}>{copy.previous}</button><button className="rounded border px-3 py-2 text-sm disabled:opacity-40" disabled={offset+PAGE>=data.candidateTotal} onClick={()=>setOffset(offset+PAGE)}>{copy.next}</button></nav>
  </>}
 </main>;
}
