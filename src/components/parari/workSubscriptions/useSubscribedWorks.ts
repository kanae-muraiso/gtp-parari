// 2026-12-28 JST — PART: read-only ordinary PAGE/BOOK bookshelf projection.
"use client";
import {useEffect,useState} from "react";
import {useSubscriptionSession} from "./useSubscriptionSession";
import {SUBSCRIBER_PAGE_SIZE} from "@/lib/parari/workSubscriptions/managementConfig";
import type {ReaderWorkPreference} from "@/lib/parari/workSubscriptions/managementServer";

// The same authenticated active-subscription projection used by management.
// No shelf record, consent record, work SSOT, or access grant is written here.
export async function loadSubscribedWorks(token:string,signal:AbortSignal):Promise<ReaderWorkPreference[]>{
 const rows=new Map<string,ReaderWorkPreference>();
 for(let offset=0;offset<=1000000;offset+=SUBSCRIBER_PAGE_SIZE){
  const response=await fetch("/api/works/subscription-preferences?scope=works&offset="+offset,{headers:{Authorization:"Bearer "+token},cache:"no-store",signal});
  const page=await response.json();
  if(!response.ok||page.ok!==true||page.scope!=="works"||page.offset!==offset||!Array.isArray(page.rows)||!Number.isSafeInteger(page.total)||page.total<0||page.rows.length>SUBSCRIBER_PAGE_SIZE)throw Error("subscription list unavailable");
  for(const row of page.rows as ReaderWorkPreference[])rows.set(row.workId,row);
  if(offset+SUBSCRIBER_PAGE_SIZE>=page.total)return Array.from(rows.values());
 }
 throw Error("subscription list exceeds supported pagination");
}

type View={token:string;status:"ready"|"error";rows:ReaderWorkPreference[]};
export function useSubscribedWorks(enabled:boolean){
 const {token,isCurrent}=useSubscriptionSession();
 const [view,setView]=useState<View|null>(null);
 useEffect(()=>{
  setView(null);
  if(!enabled||!token)return;
  let controller:AbortController|undefined,live=true;
  const refresh=()=>{
   if(document.visibilityState!=="visible"||!live||!isCurrent(token))return;
   controller?.abort();
   const request=new AbortController();controller=request;
   setView(null);
   void loadSubscribedWorks(token,request.signal).then(rows=>{
    if(live&&!request.signal.aborted&&isCurrent(token))setView({token,status:"ready",rows});
   }).catch(()=>{
    if(live&&!request.signal.aborted&&isCurrent(token))setView({token,status:"error",rows:[]});
   });
  };
  refresh();
  window.addEventListener("focus",refresh);
  document.addEventListener("visibilitychange",refresh);
  // Browser back/forward cache can restore a previously viewed shelf.
  window.addEventListener("pageshow",refresh);
  return()=>{live=false;controller?.abort();window.removeEventListener("focus",refresh);document.removeEventListener("visibilitychange",refresh);window.removeEventListener("pageshow",refresh);};
 },[enabled,token]);
 if(!enabled||token===null)return {status:"signed_out" as const,rows:[] as ReaderWorkPreference[]};
 return view&&view.token===token?view:{status:"loading" as const,rows:[] as ReaderWorkPreference[]};
}
