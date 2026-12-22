"use client";
// src/components/parari/photoDiary/PrivatePhotoImage.tsx
// 2026-12-23 JST — PART: owner-authorized rendering of a stable photo reference.
import { useEffect,useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import { PHOTO_DIARY_BUCKET,parsePhotoAssetRef } from "@/lib/parari/photoDiary/assets";

export default function PrivatePhotoImage({src,alt}:{src:string;alt:string}){
  const [state,setState]=useState<{ref:string;url:string}>({ref:"",url:""});
  useEffect(()=>{
    const parsed=parsePhotoAssetRef(src);
    if(!parsed||!supabase)return;
    const client=supabase;
    let active=true;
    async function refresh(){
      const {data:{user}}=await client.auth.getUser();
      if(!active)return;
      if(!user||user.id!==parsed!.owner){setState({ref:src,url:""});return;}
      const {data,error}=await client.storage.from(PHOTO_DIARY_BUCKET).createSignedUrl(parsed!.path,300);
      if(active)setState({ref:src,url:error?"":data?.signedUrl??""});
    }
    void refresh().catch(()=>{if(active)setState({ref:src,url:""});});
    const timer=setInterval(()=>void refresh().catch(()=>{if(active)setState({ref:src,url:""});}),240000);
    const subscription=client.auth.onAuthStateChange((_event,session)=>{if(!session||session.user.id!==parsed.owner)setState({ref:src,url:""});});
    return()=>{active=false;clearInterval(timer);subscription.data.subscription.unsubscribe();};
  },[src]);
  return state.ref===src&&state.url
    ? <img src={state.url} alt={alt} className="block h-auto w-full object-contain" style={{borderRadius:"var(--parari-panel-radius, 0px)"}} loading="lazy"/>
    : <div role="img" aria-label={alt} className="min-h-24 rounded bg-neutral-100"/>;
}
