"use client";
import React from "react";
import {supabase} from "@/lib/supabaseClient";
import {usePreferredUiLocale} from "@/components/parari/settings/PreferredUiLocale";
import {readingCopy,type IssueReadingMap,type IssueReadStatus} from "@/lib/parari/newsletter/readingStatus";

export function NewsletterReadingDot({status}:{status?:IssueReadStatus}){
 const {locale}=usePreferredUiLocale("ja");
 const copy=readingCopy(locale);
 if(status!=="unopened"&&status!=="opened")return null;
 const label=status==="unopened"?copy.unopened:copy.opened;
 return <span role="img" aria-label={label} title={label} className={"inline-block h-3 w-3 shrink-0 rounded-full ring-1 ring-black/10 "+(status==="unopened"?"bg-red-500":"bg-yellow-400")}/>;
}

export function useNewsletterReading(bookId:string|undefined,initial:IssueReadingMap|undefined){
 const [reading,setReading]=React.useState(initial);
 const pending=React.useRef(new Set<string>());
 React.useEffect(()=>{setReading(initial);pending.current.clear();},[bookId,initial]);
 const record=React.useCallback(async(sheetId:string,action:"open"|"confirm")=>{
   const issue=initial?.[sheetId];
   if(!bookId||!issue||!supabase)return false;
   const key=issue.issueId+":"+action;
   if(pending.current.has(key))return false;
   pending.current.add(key);
   try{
     const {data:{session}}=await supabase.auth.getSession();
     if(!session)return false;
     const response=await fetch("/api/newsletter/reading",{method:"POST",cache:"no-store",headers:{Authorization:"Bearer "+session.access_token,"Content-Type":"application/json"},body:JSON.stringify({bookId,issueId:issue.issueId,action})});
     if(!response.ok)return false;
     setReading(old=>{
       const current=old?.[sheetId];
       if(!current||current.issueId!==issue.issueId)return old;
       if(current.status==="confirmed")return old;
       return {...old,[sheetId]:{...current,status:action==="confirm"||current.confirmation==="open"?"confirmed":"opened"}};
     });
     return true;
   }catch{return false;}finally{pending.current.delete(key);}
 },[bookId,initial]);
 return {reading,record};
}

export function NewsletterReadConfirm({status,onConfirm}:{status:IssueReadStatus;onConfirm:()=>Promise<boolean>}){
 const {locale}=usePreferredUiLocale("ja");
 const copy=readingCopy(locale);
 const [busy,setBusy]=React.useState(false),[failed,setFailed]=React.useState(false);
 return <div className="mt-8 mb-4 text-center">
   {status==="confirmed"?<p className="text-sm text-neutral-500" role="status">{copy.confirmed}</p>:<button type="button" disabled={busy} className="rounded-full border border-neutral-300 px-5 py-2 text-sm font-medium hover:bg-neutral-100 disabled:opacity-60" onClick={async()=>{setBusy(true);setFailed(false);try{if(!await onConfirm())setFailed(true);}finally{setBusy(false);}}}>{copy.confirm}</button>}
   {failed&&status!=="confirmed"&&<p className="mt-2 text-sm text-red-700" role="alert">{copy.failure}</p>}
 </div>;
}
