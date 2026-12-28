// 2026-12-29 JST — PART: reader-only button, current-session entitlement.
// The original label and URL stay in SSOT. No auth or entitlement is cached across accounts.
"use client";
import {useEffect,useState,type ReactNode} from "react";
import {usePreferredUiLocale} from "@/components/parari/settings/PreferredUiLocale";
import {useSubscriptionSession} from "./useSubscriptionSession";
import {accessButtonCopy} from "@/lib/parari/workAccess/buttonCopy";
import {accessButtonTarget,fetchAccessButtonReadHref} from "@/lib/parari/workAccess/buttonReadLink";
import {registrationLinkInContext,registrationResultHref} from "@/lib/parari/workSubscriptions/links";
import {localizedHref} from "@/lib/parari/i18n/locale";

export function AccessButtonLink({href,label,className,target,children}:{href:string;label:string;className:string;target:"_self"|"_blank";children:(label:string)=>ReactNode}){
 const {locale}=usePreferredUiLocale("ja"),{token,isCurrent}=useSubscriptionSession();
 const [origin,setOrigin]=useState(""),[refresh,setRefresh]=useState(0);
 const [view,setView]=useState<{token:string;href:string;read:string}|null>(null);
 const subscription=accessButtonTarget(href)?.kind==="subscription";
 useEffect(()=>{
  const update=()=>{setOrigin(window.location.pathname+window.location.search+window.location.hash);setView(null);setRefresh(v=>v+1);};
  update();
  window.addEventListener("focus",update);window.addEventListener("pageshow",update);
  const visible=()=>{if(document.visibilityState==="visible")update();};
  document.addEventListener("visibilitychange",visible);
  return()=>{window.removeEventListener("focus",update);window.removeEventListener("pageshow",update);document.removeEventListener("visibilitychange",visible);};
 },[]);
 useEffect(()=>{
  if(!token)return;
  let live=true;const controller=new AbortController();
  void fetchAccessButtonReadHref(href,token,controller.signal).then(read=>{
   if(live&&isCurrent(token))setView(read?{token,href,read}:null);
  }).catch(()=>{if(live&&isCurrent(token))setView(null);});
  return()=>{live=false;controller.abort();};
 },[href,token,refresh]);
 const read=view&&view.token===token&&view.href===href&&token&&isCurrent(token)?view.read:null;
 const fallback=(location:string)=>subscription&&location?registrationLinkInContext(href,location,locale):href;
 const destination=(location:string)=>read?(subscription?registrationResultHref("continue",read.slice(3),location,locale):localizedHref(read,locale)):fallback(location);
 return <a className={className} href={destination(origin)} target={subscription?"_self":target} rel="noreferrer" onClick={e=>{
  const location=window.location.pathname+window.location.search+window.location.hash;
  e.currentTarget.href=read&&token&&isCurrent(token)?destination(location):fallback(location);
 }}>{children(read?accessButtonCopy[locale].read:label||href)}</a>;
}
