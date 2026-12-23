"use client";
// src/app/my/reel-create/page.tsx
// 2026-12-23 JST — PART: derive a temporary, local MP4 from a saved public work.
// A separately confirmed Reel job may publish the local MP4; never modifies SSOT.
import {Suspense,useEffect,useMemo,useRef,useState} from "react";
import Link from "next/link";
import {useSearchParams} from "next/navigation";
import {usePreferredUiLocale} from "@/components/parari/settings/PreferredUiLocale";
import {supabase} from "@/lib/supabaseClient";
import {reelEnabled,type ReelSource} from "@/lib/parari/reels/sourcePolicy";
import {planPhotoReel,REEL_MAX_PHOTOS} from "@/lib/parari/reels/photoReelPlan";
import {loadReelPhoto} from "@/lib/parari/reels/loadPhoto";
import type {PhotoReelAsset} from "@/lib/parari/reels/exportPhotoReel";
import type {MessageKey} from "@/lib/parari/i18n/messages";
import InstagramConnection from "@/components/parari/reels/InstagramConnection";
import InstagramPublish from "@/components/parari/reels/InstagramPublish";
import type {ConnectionStatus} from "@/lib/parari/instagram/connectionPolicy";

const sourceErrors:Record<string,MessageKey>={login:"reel.login",disabled:"reel.disabled",notPublic:"reel.notPublic",paid:"reel.paid",unsupported:"reel.unsupported",invalid:"reel.unavailable"};
function ReelContent(){
  const params=useSearchParams(),workId=params.get("workId")??"";
  const {locale,t}=usePreferredUiLocale("ja");
  const [source,setSource]=useState<ReelSource|null>(null),[selected,setSelected]=useState<string[]>([]),[captions,setCaptions]=useState<Record<string,string>>({});
  const [pageFilter,setPageFilter]=useState("all"),[seconds,setSeconds]=useState(3),[showCaptions,setShowCaptions]=useState(false);
  const [loading,setLoading]=useState(true),[error,setError]=useState<MessageKey|null>(null),[retry,setRetry]=useState(0);
  const [exporting,setExporting]=useState(false),[phase,setPhase]=useState<"photos"|"encode"|"server">("photos"),[progress,setProgress]=useState(0);
  const [preview,setPreview]=useState<string|null>(null),[file,setFile]=useState<File|null>(null);
  const [connection,setConnection]=useState<ConnectionStatus|null>(null),[postingEnabled,setPostingEnabled]=useState(false),[publishing,setPublishing]=useState(false);
  const run=useRef<AbortController|null>(null),resultUrl=useRef<string|null>(null);
  function clearPreview(){
    if(resultUrl.current)URL.revokeObjectURL(resultUrl.current);
    resultUrl.current=null;setPreview(null);setFile(null);
  }
  useEffect(()=>{
    const controller=new AbortController();
    run.current?.abort();run.current=null;
    if(resultUrl.current)URL.revokeObjectURL(resultUrl.current);
    resultUrl.current=null;setPreview(null);setFile(null);setSource(null);setSelected([]);setCaptions({});setPageFilter("all");setSeconds(3);setShowCaptions(false);setExporting(false);setLoading(true);setError(null);
    async function load(){
      try{
        if(!reelEnabled()){setError("reel.disabled");return;}
        if(!supabase){setError("reel.unavailable");return;}
        const {data:{session}}=await supabase.auth.getSession();
        if(controller.signal.aborted)return;
        if(!session?.access_token){setError("reel.login");return;}
        const response=await fetch("/api/works/reel-source",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+session.access_token},body:JSON.stringify({workId}),cache:"no-store",signal:controller.signal});
        const result=await response.json() as {ok?:boolean;source?:ReelSource;code?:string};
        if(controller.signal.aborted)return;
        if(!response.ok||!result.ok||!result.source){setError(sourceErrors[result.code??""]??"reel.unavailable");return;}
        setSource(result.source);
        setSelected(result.source.photos.slice(0,10).map(p=>p.id));
      }catch{if(!controller.signal.aborted)setError("reel.unavailable");}
      finally{if(!controller.signal.aborted)setLoading(false);}
    }
    void load();
    return()=>{controller.abort();run.current?.abort();run.current=null;if(resultUrl.current)URL.revokeObjectURL(resultUrl.current);resultUrl.current=null;};
  },[workId,retry]);
  const pageOptions=useMemo(()=>Array.from(new Map((source?.photos??[]).map(p=>[p.pageIndex,p.pageTitle])).entries()),[source]);
  const activePhotos=useMemo(()=>(source?.photos??[]).filter(p=>selected.includes(p.id)),[source,selected]);
  const visiblePhotos=(source?.photos??[]).filter(p=>pageFilter==="all"||String(p.pageIndex)===pageFilter);
  const plan=activePhotos.length?planPhotoReel(activePhotos,{secondsPerPhoto:seconds,includeCaptions:showCaptions}):null;
  const duration=plan?.duration??0;
  function changeSelection(ids:string[]){
    clearPreview();setError(null);setSelected(ids);
  }
  function toggle(id:string){
    if(exporting||publishing)return;
    if(selected.includes(id))changeSelection(selected.filter(x=>x!==id));
    else if(selected.length<REEL_MAX_PHOTOS)changeSelection([...selected,id]);
  }
  async function generate(){
    if(run.current||!activePhotos.length||exporting||publishing)return;
    clearPreview();setError(null);setProgress(0);setExporting(true);setPhase("photos");
    const controller=new AbortController();run.current=controller;
    const frozen=activePhotos.map(p=>({id:p.id,src:p.src,caption:captions[p.id]??p.caption}));
    const inputs:PhotoReelAsset[]=[];
    let bytes=0,encodingStarted=false;
    try{
      // Limit aggregate memory before decoding and encode on the local device.
      for(let i=0;i<frozen.length;i++){
        const photo=frozen[i],image=await loadReelPhoto(photo.src,controller.signal);
        if(controller.signal.aborted||run.current!==controller)return;
        bytes+=image.size;if(bytes>40*1024*1024)throw Error("PHOTO_LIMIT");
        inputs.push({id:photo.id,image,caption:photo.caption});
        setProgress(Math.round((i+1)/frozen.length*100));
      }
      if(controller.signal.aborted)return;
      encodingStarted=true;setPhase("encode");setProgress(0);
      const {exportPhotoReel}=await import("@/lib/parari/reels/exportPhotoReel");
      let file:File;
      try{file=await exportPhotoReel({photos:inputs,secondsPerPhoto:seconds,includeCaptions:showCaptions,signal:controller.signal,progress:n=>{if(!controller.signal.aborted)setProgress(Math.round(n*100));}});}
      catch(e){
        if(!(e instanceof Error&&e.message.includes("H.264/AAC"))||!postingEnabled||!connection?.connected||connection.connected.expired||connection.pending||controller.signal.aborted)throw e;
        if(showCaptions)throw Error("SERVER_CAPTIONS");
        if(!supabase)throw e;
        const {data:{session}}=await supabase.auth.getSession();if(!session?.access_token)throw e;
        setPhase("server");setProgress(0);
        const response=await fetch("/api/works/reel-render",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+session.access_token},body:JSON.stringify({workId,photoIds:frozen.map(p=>p.id),seconds,includeCaptions:false}),signal:controller.signal,cache:"no-store"});
        if(response.status===404)throw e;if(response.status===429)throw Error("SERVER_RATE");
        if(!response.ok||response.headers.get("content-type")!=="video/mp4")throw Error("SERVER_FAILED");
        const blob=await response.blob();if(!blob.size||blob.size>25*1024*1024)throw Error("SERVER_FAILED");
        file=new File([blob],"PARARI-reel.mp4",{type:"video/mp4"});
      }
      if(controller.signal.aborted||run.current!==controller)return;
      const url=URL.createObjectURL(file);resultUrl.current=url;setPreview(url);setFile(file);
    }catch(err){if(!controller.signal.aborted&&run.current===controller)setError(err instanceof Error&&err.message==="SERVER_CAPTIONS"?"reel.serverCaptions":err instanceof Error&&err.message==="SERVER_RATE"?"reel.serverRate":err instanceof Error&&err.message==="SERVER_FAILED"?"reel.serverFailed":err instanceof Error&&err.message.includes("H.264/AAC")?"reel.codec":!encodingStarted?"reel.photoFailed":"reel.exportFailed");}
    finally{if(run.current===controller){run.current=null;setExporting(false);}}
  }
  const btn="rounded-full border border-neutral-300 bg-white px-4 py-2 text-sm font-semibold text-neutral-800 hover:bg-neutral-50 disabled:opacity-40";
  return <main lang={locale} className="min-h-screen bg-neutral-100 px-4 py-6 sm:px-6">
    <div className="mx-auto max-w-4xl space-y-4">
      <nav className="flex items-center justify-between"><Link href="/my/works" className="text-sm font-semibold text-blue-800 underline">{t("reel.back")}</Link></nav>
      <header className="space-y-2"><h1 className="text-2xl font-bold text-neutral-950">{t("reel.open")}</h1>{source&&<p className="break-words text-lg font-semibold text-neutral-800">{source.title}</p>}<p className="text-sm leading-6 text-neutral-600">{t(postingEnabled?"reelPost.intro":"reel.localOnly")}</p></header>
      {loading&&<p role="status" className="rounded-xl bg-white p-4 text-sm">{t("reel.loading")}</p>}
      {error&&<div role="alert" className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900"><p>{t(error)}</p>{!exporting&&["reel.unavailable","reel.photoFailed","reel.login","reel.notPublic"].includes(error)&&<button className="mt-2 font-semibold underline" onClick={()=>setRetry(n=>n+1)}>{t("reel.reload")}</button>}</div>}
      {source&&!loading&&<InstagramConnection key={"connection:"+workId} workId={workId} callback={params.get("instagram")} disabled={exporting||publishing} onStatus={setConnection} postingEnabled={postingEnabled}/>}
      {source&&!loading&&<div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <section className="space-y-3 rounded-2xl bg-white p-4 shadow-sm">
          <h2 className="font-bold text-neutral-900">{t("reel.selectPhotos")}</h2>
          <p className="text-xs text-neutral-600">{t("reel.originalOrder")}</p>
          {source.eligibleCount>source.photos.length&&<p className="text-xs text-amber-800">{t("reel.first120")}</p>}
          {source.omittedCount>0&&<p className="text-xs text-neutral-500">{t("reel.omitted")}</p>}
          {!source.photos.length&&<p className="rounded-lg bg-neutral-50 p-4 text-sm text-neutral-600">{t("reel.noPhotos")}</p>}
          {pageOptions.length>1&&<label className="block text-xs font-semibold text-neutral-700">{t("reel.pageFilter")}
            <select className="mt-1 block w-full rounded-lg border border-neutral-300 bg-white p-2 text-sm" disabled={exporting||publishing} value={pageFilter} onChange={e=>setPageFilter(e.target.value)}>
              <option value="all">{t("reel.allPages")}</option>{pageOptions.map(([i,title])=><option key={i} value={String(i)}>{i+1}. {title}</option>)}
            </select>
          </label>}
          {source.photos.length>0&&<div className="flex flex-wrap items-center gap-2">
            <button className={btn} disabled={exporting||publishing} onClick={()=>changeSelection(visiblePhotos.slice(0,REEL_MAX_PHOTOS).map(p=>p.id))}>{t("reel.selectShown")}</button>
            <button className={btn} disabled={exporting||publishing||!selected.length} onClick={()=>changeSelection([])}>{t("reel.clear")}</button>
            <span aria-live="polite" className="ml-auto text-xs font-semibold text-neutral-700">{t("reel.selection")} {selected.length}/{REEL_MAX_PHOTOS}</span>
          </div>}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {visiblePhotos.map(photo=>{
              const checked=selected.includes(photo.id),order=activePhotos.findIndex(p=>p.id===photo.id)+1;
              return <div key={photo.id} className={"overflow-hidden rounded-xl border "+(checked?"border-blue-600 ring-1 ring-blue-600":"border-neutral-200")}>
                <label className="relative block cursor-pointer">
                  <img src={photo.src} alt="" loading="lazy" referrerPolicy="no-referrer" className="aspect-square w-full bg-neutral-100 object-contain"/>
                  <span className="absolute left-2 top-2 flex items-center gap-1 rounded-full bg-white/95 px-2 py-1 text-xs font-bold text-neutral-900 shadow">
                    <input type="checkbox" aria-label={t("reel.selectPhotos")+" "+photo.pageTitle+" "+photo.id} checked={checked} disabled={exporting||publishing||!checked&&selected.length>=REEL_MAX_PHOTOS} onChange={()=>toggle(photo.id)}/>{checked?order:""}
                  </span>
                  <span className="block truncate px-2 py-1 text-xs text-neutral-600">{photo.pageIndex+1}. {photo.pageTitle}</span>
                </label>
                {showCaptions&&checked&&<label className="block space-y-1 px-2 pb-2 text-xs text-neutral-700">{t("reel.caption")}
                  <textarea aria-label={t("reel.caption")+" "+order} rows={2} maxLength={100} disabled={exporting||publishing} className="w-full rounded-md border border-neutral-300 p-1 text-xs" value={captions[photo.id]??photo.caption} onChange={e=>{clearPreview();setCaptions(prev=>({...prev,[photo.id]:e.target.value}));}}/>
                </label>}
              </div>;
            })}
          </div>
        </section>
        <section className="space-y-4 rounded-2xl bg-white p-4 shadow-sm">
          <h2 className="font-bold text-neutral-900">{t("reel.settings")}</h2>
          <label className="block text-sm text-neutral-700">{t("reel.seconds")} 
            <select value={seconds} disabled={exporting||publishing} onChange={e=>{clearPreview();setSeconds(Number(e.target.value));}} className="mt-1 block w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm">{[2,3,4,5,6].map(n=><option key={n} value={n}>{n}</option>)}</select>
          </label>
          <label className="flex items-start gap-2 text-sm text-neutral-700"><input className="mt-1" type="checkbox" checked={showCaptions} disabled={exporting||publishing} onChange={e=>{clearPreview();setShowCaptions(e.target.checked);}}/>{t("reel.includeCaptions")}</label>
          <div className="rounded-xl bg-neutral-50 p-3 text-sm"><p className="font-semibold text-neutral-800">{t("reel.duration")} {Math.round(duration*10)/10} {t("reel.secondUnit")}</p><p className="mt-1 text-xs text-neutral-600">9:16 · 720 × 1280 · MP4 · 30 fps</p></div>
          <button type="button" disabled={exporting||publishing||!activePhotos.length} className="w-full rounded-full bg-blue-700 px-4 py-3 text-sm font-bold text-white hover:bg-blue-800 disabled:opacity-40" onClick={()=>void generate()}>{t("reel.generate")}</button>
          {exporting&&<div role="status" aria-live="polite" className="space-y-2 rounded-xl border border-neutral-200 p-3 text-sm"><p>{t(phase==="photos"?"reel.loadingPhotos":phase==="server"?"reel.serverEncoding":"reel.encoding")} {phase!=="server"?progress+"%":""}</p><progress max={100} value={phase==="server"?undefined:progress} className="w-full"/><button type="button" className={btn} onClick={()=>run.current?.abort()}>{t("reel.cancel")}</button></div>}
          {preview&&<div className="space-y-2"><h3 className="font-semibold text-neutral-900">{t("reel.preview")}</h3><video aria-label={t("reel.preview")} className="mx-auto aspect-[9/16] max-h-[65vh] w-full rounded-xl bg-black object-contain" controls playsInline preload="metadata" src={preview}/><a className="block rounded-full border border-blue-700 px-4 py-3 text-center text-sm font-bold text-blue-800 hover:bg-blue-50" href={preview} download="PARARI-reel.mp4">{t("reel.download")}</a></div>}
        </section>
      </div>}
      {source&&!loading&&<InstagramPublish key={"publish:"+workId} workId={workId} file={file} duration={duration} connection={connection} onEnabled={setPostingEnabled} onLock={setPublishing}/>}
    </div>
  </main>;
}

function ReelLoading(){const {t}=usePreferredUiLocale("ja");return <div role="status" className="p-6">{t("reel.loading")}</div>;}
export default function ReelCreatePage(){
  return <Suspense fallback={<ReelLoading/>}><ReelContent/></Suspense>;
}
