"use client";
import {useEffect,useState} from "react";
import Link from "next/link";
import {supabase} from "@/lib/supabaseClient";
import {usePreferredUiLocale} from "@/components/parari/settings/PreferredUiLocale";
export const NOTIFICATION_CHANGED="parari-notifications-changed";
export default function NotificationBell({dark=false}:{dark?:boolean}){
 const {t}=usePreferredUiLocale("ja");
 const [state,setState]=useState<{signedIn:boolean;unread:number}>({signedIn:false,unread:0});
 useEffect(()=>{
  let live=true,seq=0;
  async function refresh(){
   const ticket=++seq;
   const {data:{session}}=await supabase.auth.getSession();
   if(!live||ticket!==seq)return;
   if(!session){setState({signedIn:false,unread:0});return;}
   setState(old=>({...old,signedIn:true}));
   try{const r=await fetch("/api/notifications?count=1",{headers:{Authorization:"Bearer "+session.access_token},cache:"no-store"});const j=await r.json();if(live&&ticket===seq&&r.ok&&j.ok)setState({signedIn:true,unread:Number(j.unread)||0});}catch{}
  }
  function visibleRefresh(){if(document.visibilityState==="visible")void refresh();}
  const {data:{subscription}}=supabase.auth.onAuthStateChange((_event,session)=>{seq++;setState({signedIn:!!session,unread:0});if(session)void Promise.resolve().then(visibleRefresh);});
  void refresh();
  const timer=setInterval(visibleRefresh,30000);
  window.addEventListener("focus",visibleRefresh);document.addEventListener("visibilitychange",visibleRefresh);window.addEventListener(NOTIFICATION_CHANGED,visibleRefresh);
  return()=>{live=false;clearInterval(timer);subscription.unsubscribe();window.removeEventListener("focus",visibleRefresh);document.removeEventListener("visibilitychange",visibleRefresh);window.removeEventListener(NOTIFICATION_CHANGED,visibleRefresh);};
 },[]);
 if(!state.signedIn)return null;
 return <Link href="/my/notifications" aria-label={t("notification.title")+(state.unread?" ("+state.unread+")":"")} title={t("notification.title")} className={"relative inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full "+(dark?"text-white hover:bg-white/15":"bg-white text-neutral-700 ring-1 ring-neutral-200 hover:bg-neutral-50")}>
  <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/></svg>
  {state.unread>0&&<span className="absolute -right-1 -top-1 min-w-4 rounded-full bg-red-600 px-1 text-center text-[10px] font-bold leading-4 text-white">{state.unread>99?"99+":state.unread}</span>}
 </Link>;
}
