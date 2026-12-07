"use client";
import {useEffect,useState} from "react";
import {supabase} from "@/lib/supabaseClient";
import {hasLocalVideoMixer} from "@/lib/parari/video/videoPage";
import {readOfflineGrant} from "@/lib/parari/video-mixer/offline";
import {loadLocalProject,readLocalAsset} from "@/lib/parari/personal-storage/localMedia";
import {usePreferredUiLocale} from "@/components/parari/settings/PreferredUiLocale";
import PublicLocaleSelect from "@/components/parari/settings/PublicLocaleSelect";
export default function VideoLocalView({workId}:{workId:string}){
 const {t:msg,locale}=usePreferredUiLocale("ja");
 const [title,setTitle]=useState(""),[url,setUrl]=useState(""),[status,setStatus]=useState<"loading"|"missing"|"ready"|"error">("loading");
 useEffect(()=>{
   let live=true,objectUrl="",authSubscription:{unsubscribe:()=>void}|undefined;
   async function load(){
     try{
       if(!/^[0-9a-f-]{36}$/i.test(workId))throw Error("Invalid work.");
       let owner:string,workTitle:string;
       if(!navigator.onLine){
         const grant=readOfflineGrant(),work=grant?.works.find(w=>w.id===workId);
         if(!grant||!work||!hasLocalVideoMixer(work.content))throw Error("Unavailable");
         owner=grant.owner;workTitle=work.title;
       }else{
         const {data:{user},error}=await supabase.auth.getUser();if(error||!user)throw Error("Sign in first.");
         const result=await supabase.from("parari_books").select("id,title,content,owner,visibility").eq("id",workId).eq("owner",user.id).eq("visibility","private").or("is_deleted.is.null,is_deleted.eq.false").maybeSingle();
         if(result.error||!result.data||!hasLocalVideoMixer(result.data.content))throw Error("Unavailable");
         owner=user.id;workTitle=result.data.title??"";
         authSubscription=supabase.auth.onAuthStateChange((event,session)=>{if(event!=="INITIAL_SESSION"&&session?.user.id!==owner){if(objectUrl)URL.revokeObjectURL(objectUrl);setUrl("");setStatus("error");live=false;}}).data.subscription;
       }
       if(!live)return;setTitle(workTitle);
       const scope={ownerId:owner,workId},project=await loadLocalProject(scope),asset=project?.assets.export;
       if(!live)return;
       if(!asset){setStatus("missing");return;}
       const blob=await readLocalAsset(scope,asset);if(!live)return;objectUrl=URL.createObjectURL(blob);setUrl(objectUrl);setStatus("ready");
     }catch{if(live)setStatus("error");}
   }
   void load();
   return()=>{live=false;authSubscription?.unsubscribe();if(objectUrl)URL.revokeObjectURL(objectUrl)};
 },[workId]);
 return <main lang={locale} className="min-h-screen bg-neutral-50 p-5"><div className="mx-auto max-w-[768px] space-y-4"><header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-white p-4"><a href="/my/video-mixer" className="text-sm font-bold underline">← My LOCAL</a><PublicLocaleSelect locale={locale} inPlace/></header><h1 className="text-xl font-bold">{title||"VIDEO"}</h1>{status==="loading"?<p>{msg("localView.check")}</p>:status==="ready"?<><video src={url} controls playsInline className="mx-auto max-h-[75vh] w-full rounded-xl bg-black"/><p className="text-xs text-neutral-500">{msg("localView.last")}</p></>:status==="missing"?<p>{msg("localView.missing")}</p>:<p role="alert">{msg("localView.failed")}</p>}</div></main>
}
