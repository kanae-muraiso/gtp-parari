"use client";
import {useEffect,useState,type ReactNode} from "react";
import {usePreferredUiLocale} from "@/components/parari/settings/PreferredUiLocale";
import {supabase} from "@/lib/supabaseClient";
import {registrationLink,registrationLinkInContext} from "@/lib/parari/workSubscriptions/links";
export function JoinButtonLink({href,className,children}:{href:string;className:string;children:ReactNode}){
 const {locale}=usePreferredUiLocale("ja");
 const [location,setLocation]=useState("");
 const [signedIn,setSignedIn]=useState(false);
 const action=registrationLink(href)?.action;
 useEffect(()=>{
  setLocation(window.location.pathname+window.location.search+window.location.hash);
  if(action!=="register"||!supabase)return;
  let active=true;
  void supabase.auth.getSession().then(({data})=>{if(active)setSignedIn(!!data.session?.user&&!data.session.user.is_anonymous);});
  const {data:{subscription}}=supabase.auth.onAuthStateChange((_event,session)=>setSignedIn(!!session?.user&&!session.user.is_anonymous));
  return()=>{active=false;subscription.unsubscribe();};
 },[href,action]);
 if(action==="register"&&signedIn)return null;
 const resolved=location?registrationLinkInContext(href,location,locale):href;
 return <a href={resolved} target="_self" className={className} onClick={e=>{
  // Capture the current fragment/query at the moment of the click, not authoring time.
  e.currentTarget.href=registrationLinkInContext(href,window.location.pathname+window.location.search+window.location.hash,locale);
 }}>{children}</a>;
}
