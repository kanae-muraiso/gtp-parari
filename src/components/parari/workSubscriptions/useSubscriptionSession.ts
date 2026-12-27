"use client";
import {useEffect,useRef,useState} from "react";
import {supabase} from "@/lib/supabaseClient";
// Keep responses scoped to the current auth session. A sign-out/account
// switch hides any previous account's contacts before the next fetch.
export function useSubscriptionSession(allowAnonymous=false){
 const [token,setToken]=useState<string|null|undefined>(undefined);
 const current=useRef<string|null|undefined>(undefined);
 useEffect(()=>{
  let active=true,observed=false;
  const client=supabase;
  if(!client){current.current=null;setToken(null);return;}
  const update=(session:{access_token:string;user:{is_anonymous?:boolean}}|null)=>{
   if(!active)return;
   const next=session&&(allowAnonymous||!session.user.is_anonymous)?session.access_token:null;
   current.current=next;setToken(next);
  };
  const {data:{subscription}}=client.auth.onAuthStateChange((_event,session)=>{observed=true;update(session);});
  void client.auth.getSession().then(({data})=>{if(!observed)update(data.session);}).catch(()=>{if(!observed)update(null);});
  return()=>{active=false;current.current=undefined;subscription.unsubscribe();};
 },[allowAnonymous]);
 return {token,isCurrent:(value:string)=>current.current===value};
}
