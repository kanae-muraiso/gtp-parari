// 2026-12-28 JST — PART: read-only ordinary PAGE/BOOK bookshelf projection.
"use client";
import {useEffect,useState} from "react";
import {useSubscriptionSession} from "./useSubscriptionSession";
import {SUBSCRIBER_PAGE_SIZE} from "@/lib/parari/workSubscriptions/managementConfig";
import type {ReaderWorkPreference} from "@/lib/parari/workSubscriptions/managementServer";

type SubscribedWork=ReaderWorkPreference & {cover_image:string|null};
type CoverCard={id:string;owner:string;cover_image:string|null};

// The same authenticated active-subscription projection used by management.
// No shelf record, consent record, work SSOT, or access grant is written here.
export async function loadSubscribedWorks(token:string,signal:AbortSignal):Promise<SubscribedWork[]>{
 const rows=new Map<string,SubscribedWork>();
 for(let offset=0;offset<=1000000;offset+=SUBSCRIBER_PAGE_SIZE){
  const response=await fetch("/api/works/subscription-preferences?scope=works&offset="+offset,{headers:{Authorization:"Bearer "+token},cache:"no-store",signal});
  const page=await response.json();
  if(!response.ok||page.ok!==true||page.scope!=="works"||page.offset!==offset||!Array.isArray(page.rows)||!Number.isSafeInteger(page.total)||page.total<0||page.rows.length>SUBSCRIBER_PAGE_SIZE)throw Error("subscription list unavailable");
  const preferences=page.rows as ReaderWorkPreference[];
  // The shared LIBRARY card API checks the active receipt and current access.
  // A cover failure must not hide the independent subscription management list.
  const workIds=preferences.filter(row=>row.title!==null).map(row=>row.workId);
  const covers=new Map<string,CoverCard>();
  if(workIds.length){
   try{
    const result=await fetch("/api/library-v2/cards",{method:"POST",cache:"no-store",signal,
     headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},
     body:JSON.stringify({workIds,scope:"subscriptions"})});
    const data=await result.json();
    if(result.ok&&data.ok===true&&Array.isArray(data.cards)){
     for(const card of data.cards as CoverCard[])covers.set(card.id,card);
    }
   }catch(error){if(signal.aborted)throw error;}
  }
  for(const row of preferences){
   const card=covers.get(row.workId);
   rows.set(row.workId,{...row,cover_image:row.title!==null&&card?.owner===row.authorId?card.cover_image:null});
  }
  if(offset+SUBSCRIBER_PAGE_SIZE>=page.total)return Array.from(rows.values());
 }
 throw Error("subscription list exceeds supported pagination");
}

type View={token:string;status:"ready"|"error";rows:SubscribedWork[]};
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
 if(!enabled||token===null)return {status:"signed_out" as const,rows:[] as SubscribedWork[]};
 return view&&view.token===token?view:{status:"loading" as const,rows:[] as SubscribedWork[]};
}
