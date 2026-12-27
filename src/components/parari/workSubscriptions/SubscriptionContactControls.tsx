// src/components/parari/workSubscriptions/SubscriptionContactControls.tsx
// 2026-12-28 JST — PART: shared reader subscription/contact controls.
// Display only; never create a second permission record or mutate the manuscript.
"use client";
import type {UiLocale} from "@/lib/parari/i18n/locale";
import {workSubscriptionCopy} from "@/lib/parari/workSubscriptions/copy";
import {workSubscriberCopy} from "@/lib/parari/workSubscriptions/managementCopy";
import {newsletterContactCopy} from "@/lib/parari/customerContacts/newsletterContactCopy";

export type ContactControlsProps={
 locale:UiLocale;email?:string|null;showConsent:boolean;subscribed:boolean;
 marketingGranted:boolean;marketing:boolean;onMarketing:(value:boolean)=>void;
 busy:boolean;confirmStop:boolean;stopped:boolean;canEnableMarketing:boolean;onEnableMarketing:()=>void;
 onRequestStop:()=>void;onCancelStop:()=>void;onStop:()=>void;
};
export function SubscriptionContactControls({locale,email,showConsent,subscribed,marketingGranted,marketing,onMarketing,busy,confirmStop,stopped,canEnableMarketing,onEnableMarketing,onRequestStop,onCancelStop,onStop}:ContactControlsProps){
 const c=workSubscriptionCopy(locale),m=workSubscriberCopy(locale),n=newsletterContactCopy(locale);
 return <>
  {showConsent&&<><p className="text-sm leading-6">{n.purpose}</p>
   {email&&<p className="break-all rounded-lg bg-neutral-100 p-3 text-sm">{email}</p>}
   {!marketingGranted&&<label className="flex gap-2 text-sm"><input type="checkbox" checked={marketing} disabled={busy} onChange={e=>onMarketing(e.target.checked)}/><span>{c.marketing}</span></label>}
  </>}
  {marketingGranted?<div className="space-y-2 rounded-lg border border-neutral-200 bg-neutral-50 p-3">
   <p className="text-sm font-medium">{n.marketingExisting}</p>
   {confirmStop?<><p className="text-sm text-neutral-600">{m.withdrawConfirm}</p>
    <div className="flex flex-wrap gap-2"><button type="button" className="rounded-lg border border-neutral-400 bg-white px-3 py-2 text-sm font-medium disabled:opacity-40" disabled={busy} onClick={onStop}>{n.marketingStopConfirm}</button>
     <button type="button" className="rounded-lg border bg-white px-3 py-2 text-sm disabled:opacity-40" disabled={busy} onClick={onCancelStop}>{n.marketingStopCancel}</button></div>
   </>:<button type="button" className="rounded-lg border border-neutral-400 bg-white px-3 py-2 text-sm font-medium disabled:opacity-40" disabled={busy} onClick={onRequestStop}>{m.withdraw}</button>}
  </div>:subscribed&&!showConsent?<div className="space-y-2">
   {!stopped&&<p className="text-sm text-neutral-600">{m.marketing}: {m.notAllowed}</p>}
   {canEnableMarketing&&<button type="button" className="rounded-lg border px-3 py-2 text-sm disabled:opacity-40" disabled={busy} onClick={onEnableMarketing}>{c.marketing}</button>}
  </div>:null}
  {stopped&&!marketingGranted&&<p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">{n.marketingStopped}</p>}
 </>;
}

// Both join routes use exactly the same author-wide withdrawal; never call
// work cancellation, newsletter DELETE, or a sharing-grant/revoke operation.
export async function requestAuthorMarketingStop(token:string,authorId:string){
 const res=await fetch("/api/works/subscription-preferences",{method:"POST",cache:"no-store",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify({action:"revoke_marketing",authorId,confirmed:true})});
 const result=await res.json();
 return {authenticated:res.status!==401,ok:res.ok&&result.ok===true};
}
