"use client";
// 2026-12-28 JST | PART: customer MESSAGE preferences, independent of email.
import {useEffect,useState} from "react";
import {useSubscriptionSession} from "@/components/parari/workSubscriptions/useSubscriptionSession";
import {usePreferredUiLocale} from "@/components/parari/settings/PreferredUiLocale";
import {customerMessageCopy} from "@/lib/parari/messages/customerCopy";
export default function CustomerMessageSettings({threadId,onChanged}:{threadId?:string;onChanged?:()=>void}){
 const {locale}=usePreferredUiLocale("ja"),c=customerMessageCopy(locale),{token,isCurrent}=useSubscriptionSession();
 const [value,setValue]=useState<{token:string;accepting:boolean;blockedByMe:boolean}|null>(null),[busy,setBusy]=useState(false),[notice,setNotice]=useState("");
 useEffect(()=>{setValue(null);setNotice("");setBusy(false);if(!token)return;let live=true;
  void fetch("/api/messages/settings"+(threadId?"?threadId="+encodeURIComponent(threadId):""),{headers:{Authorization:"Bearer "+token},cache:"no-store"}).then(async r=>{const j=await r.json();if(live&&isCurrent(token)){if(r.ok&&j.ok)setValue({token,accepting:j.accepting===true,blockedByMe:j.blockedByMe===true});else setNotice(c.error);}}).catch(()=>{if(live&&isCurrent(token))setNotice(c.error);});
  return()=>{live=false;};
 },[token,threadId,c.error]);
 const current=value&&value.token===token?value:null;
 async function update(){
  if(!token||!current||busy||!isCurrent(token))return;setBusy(true);setNotice("");
  try{const r=await fetch("/api/messages/settings",{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify(threadId?{threadId,blocked:!current.blockedByMe}:{accepting:!current.accepting})});
   const j=await r.json();if(!isCurrent(token))return;if(!r.ok||!j.ok)throw Error();
   setValue({token,accepting:j.accepting===true,blockedByMe:j.blockedByMe===true});onChanged?.();
  }catch{if(isCurrent(token))setNotice(c.error);}finally{if(isCurrent(token))setBusy(false);}
 }
 if(!token)return null;
 return <div className="space-y-2">{threadId?<button type="button" disabled={!current||busy} className="rounded-lg border px-3 py-1.5 text-xs disabled:opacity-40" onClick={()=>void update()}>{current?.blockedByMe?c.unblock:c.block}</button>:<details className="rounded-xl border p-3"><summary className="cursor-pointer text-sm font-semibold">{c.settings}</summary><label className="mt-3 flex items-center gap-2 text-sm"><input type="checkbox" checked={current?.accepting===true} disabled={!current||busy} onChange={()=>void update()}/>{c.accept}</label><p className="mt-2 text-xs text-neutral-600">{c.note}</p></details>}{notice&&<p role="status" className="text-xs text-neutral-600">{notice}</p>}</div>;
}
