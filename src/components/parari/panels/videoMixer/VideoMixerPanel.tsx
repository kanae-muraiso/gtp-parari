"use client";

import { createContext, useContext, useEffect, useRef, useState } from "react";
import type { ChangeEvent, CSSProperties } from "react";
import {usePreferredUiLocale} from "@/components/parari/settings/PreferredUiLocale";
import type { PanelEditorProps, PanelRendererProps } from "../panelDefinitionTypes";
import { initialVideoMixerSettings, serializeVideoMixer, type VideoMixerLayout, type VideoMixerSettings } from "@/lib/parari/video-mixer/videoMixerSsot";
import { analyzeMedia, compactLayout, layoutFor, layoutLabels, previewWav } from "@/lib/parari/video-mixer/engine";
import { exportMp4, exportEstimateBytes, type ExportResult } from "@/lib/parari/video-mixer/exportMp4";
import { makeBackup, parseBackup, backupDigest, downloadBackup, folderSupported, chooseBackupFolder, savedBackupFolder, writeBackupFolder } from "@/lib/parari/personal-storage/projectBackup";
import { storageSize } from "./PersonalStorageManager";
import { loadLocalProject, readLocalAsset, saveLocalAsset, restoreLocalAssets, removeActiveAsset, projectBytes, type LocalProject, type MediaRole, type StorageScope } from "@/lib/parari/personal-storage/localMedia";

type MixerScope=StorageScope & {accessUntil:number;title?:string;onRestoreTitle?:(title:string)=>void;onBusy?:(busy:boolean)=>void};
export const VideoMixerOwnerContext = createContext<MixerScope|null>(null);
const action="rounded-full bg-emerald-800 px-5 py-3 text-sm font-semibold text-white disabled:opacity-40";
const secondary="rounded-full border border-neutral-300 bg-white px-4 py-2 text-sm font-medium disabled:opacity-40";
type VideoSize={width:number;height:number};
const LAYOUT_ORDER:VideoMixerLayout[]=["native-stack","stack","crop","equal","wide","portraitpair","a-main","b-main"];
/** Use the same geometry and object-fit rule as the live preview, including actual source aspect ratios. */
function LayoutThumbnail({id,sizeA,sizeB}:{id:VideoMixerLayout;sizeA:VideoSize;sizeB:VideoSize}){
  const f=layoutFor(id,sizeA,sizeB);
  const scale=Math.min(116/f.w,72/f.h),w=f.w*scale,h=f.h*scale;
  const x=(132-w)/2,y=(86-h)/2;
  return <svg viewBox="0 0 132 86" className="h-[76px] w-full max-w-[132px]" aria-hidden="true" focusable="false">
    <rect x={x} y={y} width={w} height={h} rx={1} fill="#202622"/>
    {f.rects.map((r,i)=>{
      const sx=x+r[0]*w,sy=y+r[1]*h,sw=r[2]*w,sh=r[3]*h;
      const source=i===0?sizeA:sizeB,ratio=(source.width||960)/(source.height||540);
      const vw=f.cover?sw:Math.min(sw,sh*ratio),vh=f.cover?sh:Math.min(sh,sw/ratio);
      const vx=sx+(sw-vw)/2,vy=sy+(sh-vh)/2;
      return <g key={i}>
        <rect x={vx} y={vy} width={vw} height={vh} fill={i===0?"#72b9a0":"#91a6df"} stroke="#202622" strokeWidth={.6}/>
        {Math.min(vw,vh)>=10&&<text x={vx+vw/2} y={vy+vh/2} fill="#142c29" fontSize={Math.min(13,Math.min(vw,vh)*.6)} fontWeight="700" textAnchor="middle" dominantBaseline="central">{i===0?"A":"B"}</text>}
      </g>;
    })}
    <rect x={x} y={y} width={w} height={h} rx={1} fill="none" stroke="#68776f" strokeWidth={.8}/>
  </svg>;
}

type Media = Partial<Record<MediaRole,Blob>>;
const roles: {role:MediaRole; label:string; accept:string}[]=[
  {role:"videoA",label:"Video A",accept:"video/*"},
  {role:"videoB",label:"Video B (optional)",accept:"video/*"},
  {role:"masterAudio",label:"Master audio (optional)",accept:"audio/*"}
];
export function VideoMixerRenderer(_props:PanelRendererProps<VideoMixerSettings|null>){
  // A public or shared reader must never access another person's local media.
  return <div className="rounded-xl border border-neutral-200 p-4 text-sm text-neutral-600">VIDEO MIXER · Personal media is available in the owner's private editing environment.</div>;
}
export function VideoMixerPanelEditor(props:PanelEditorProps<VideoMixerSettings|null>){
  const scope=useContext(VideoMixerOwnerContext);
  if(!props.data)return <p role="alert">Invalid VIDEO MIXER settings. The original SSOT has not been changed.</p>;
  if(!scope)return <VideoMixerRenderer block={props.block} data={props.data}/>;
  return <Workspace key={scope.ownerId+"/"+scope.workId} scope={scope} initial={props.data} onChangeRaw={props.onChangeRaw}/>;
}
function Workspace({scope,initial,onChangeRaw}:{scope:MixerScope;initial:VideoMixerSettings;onChangeRaw?: (raw:string)=>void}){
  const {t,locale:language}=usePreferredUiLocale("ja");
  const [clock,setClock]=useState(Date.now);
  useEffect(()=>{const timer=setInterval(()=>setClock(Date.now()),1000);return()=>clearInterval(timer)},[]);
  const readOnly=scope.accessUntil<=clock;
  const canEdit=()=>scope.accessUntil>Date.now();
  const [settings,setSettings]=useState(initial);
  const settingsRef=useRef(initial);
  const [project,setProject]=useState<LocalProject|null>(null);
  const projectRef=useRef<LocalProject|null>(null);
  const [media,setMedia]=useState<Media>({});
  const mediaRef=useRef<Media>({});
  const [urls,setUrls]=useState<Partial<Record<MediaRole,string>>>({});
  const [masterUrl,setMasterUrl]=useState("");
  const [sizeA,setSizeA]=useState({width:960,height:540});
  const [sizeB,setSizeB]=useState({width:960,height:540});
  const [message,setMessage]=useState("Opening local project…");
  const [busy,setBusy]=useState(true);
  const [loadingSources,setLoadingSources]=useState(true);
  const [pendingSource,setPendingSource]=useState<{role:MediaRole;name:string}|null>(null);
  const [backupMessage,setBackupMessage]=useState("");
  const [preparedBackup,setPreparedBackup]=useState<File|null>(null);
  const [restoreFile,setRestoreFile]=useState<File|null>(null);
  const [folder,setFolder]=useState<Awaited<ReturnType<typeof savedBackupFolder>>>(null);
  const [folderAccess,setFolderAccess]=useState(false);
  useEffect(()=>{scope.onBusy?.(busy);return()=>scope.onBusy?.(false)},[busy,scope.onBusy]);
  useEffect(()=>{let cancelled=false;setFolderAccess(folderSupported());void savedBackupFolder(scope.ownerId).then(f=>{if(!cancelled)setFolder(f)}).catch(()=>{});return()=>{cancelled=true}},[scope.ownerId]);
  useEffect(()=>{setPreparedBackup(null)},[scope.title]);
  const [ready,setReady]=useState(false);
  const [playing,setPlaying]=useState(false);
  const [time,setTime]=useState(0);
  const [exported,setExported]=useState<ExportResult|null>(null);
  const [exportProgress,setExportProgress]=useState<number|null>(null);
  const exportAbort=useRef<AbortController|null>(null);
  const [canShare,setCanShare]=useState(false);
  useEffect(()=>{setCanShare(typeof navigator.share==="function"&&typeof navigator.canShare==="function")},[]);
  const a=useRef<HTMLVideoElement>(null),b=useRef<HTMLVideoElement>(null),audio=useRef<HTMLAudioElement>(null);
  const masterBuffer=useRef<AudioBuffer|null>(null);
  const live=useRef(true),lock=useRef(false);
  const layout=layoutFor(settings.layout,sizeA,media.videoB?sizeB:undefined);
  const compact=compactLayout(layout);
  function update(next:VideoMixerSettings){
    if(!canEdit())return;
    setExported(null);setPreparedBackup(null);settingsRef.current=next;setSettings(next);onChangeRaw?.(serializeVideoMixer(next));
  }
  function stop(){audio.current?.pause();a.current?.pause();b.current?.pause();setPlaying(false)}
  function invalidate(next:VideoMixerSettings){stop();masterBuffer.current=null;setMasterUrl("");setReady(false);setTime(0);update({...next,sync:null});}
  useEffect(()=>{
    let cancelled=false;live.current=true;
    (async()=>{try{
      const p=await loadLocalProject(scope);if(cancelled)return;
      projectRef.current=p;setProject(p);
      const loaded:Media={},missing:string[]=[];
      for(const {role} of roles){const asset=p?.assets[role];if(!asset)continue;try{loaded[role]=await readLocalAsset(scope,asset);}catch{missing.push(role)}}
      if(cancelled)return;
      mediaRef.current=loaded;setMedia(loaded);
      setMessage(missing.length?"Missing or damaged local media: "+missing.join(", ")+". Choose the source again.":loaded.videoA?"Local sources restored. Press Auto-sync to reopen the preview.":"Choose Video A to begin.");
    }catch(e){if(!cancelled)setMessage(String(e instanceof Error?e.message:e));}
    finally{if(!cancelled){setBusy(false);setLoadingSources(false)}}})();
    return()=>{cancelled=true;live.current=false;exportAbort.current?.abort();audio.current?.pause();a.current?.pause();b.current?.pause();masterBuffer.current=null;};
  },[scope.ownerId,scope.workId]);
  useEffect(()=>{
    const next:Partial<Record<MediaRole,string>>={};
    for(const {role} of roles)if(media[role])next[role]=URL.createObjectURL(media[role]!);
    setUrls(next);return()=>{for(const u of Object.values(next))if(u)URL.revokeObjectURL(u);};
  },[media]);
  useEffect(()=>()=>{if(masterUrl)URL.revokeObjectURL(masterUrl)},[masterUrl]);
  async function choose(role:MediaRole,event:ChangeEvent<HTMLInputElement>){
    const file=event.currentTarget.files?.[0];event.currentTarget.value="";
    if(!canEdit()||!file||lock.current)return;
    lock.current=true;setBusy(true);setPendingSource({role,name:file.name});setMessage("Saving a local copy…");
    try{
      const next=await saveLocalAsset(scope,role,file,projectRef.current?.revision??0);
      if(!live.current)return;
      projectRef.current=next;setProject(next);
      const files={...mediaRef.current,[role]:file};mediaRef.current=files;setMedia(files);
      invalidate({...settingsRef.current,audioSource:role==="masterAudio"?"external":settingsRef.current.audioSource});
      setMessage("Saved on this device. Press Auto-sync.");
    }catch(e){if(live.current)setMessage("Save failed: "+(e instanceof Error?e.message:String(e)));}
    finally{lock.current=false;if(live.current){setBusy(false);setPendingSource(null);}}
  }
  async function detach(role:MediaRole){
    const asset=projectRef.current?.assets[role];if(!canEdit()||!asset||lock.current)return;
    if(!window.confirm("Remove "+asset.name+" from this project? Its local copy will be retained under Personal Storage → Retired media. Cloud backups and original files are unchanged."))return;
    lock.current=true;setBusy(true);
    try{
      const next=await removeActiveAsset(scope,role,projectRef.current!.revision);
      if(!live.current)return;
      projectRef.current=next;setProject(next);setPreparedBackup(null);
      if(role==="export"){setExported(null);setMessage("Last exported MP4 moved to retired media.");}
      else{
        const files={...mediaRef.current};delete files[role];mediaRef.current=files;setMedia(files);
        const s=settingsRef.current;
        invalidate({...s,audioSource:(role==="videoB"&&s.audioSource==="b")||(role==="masterAudio"&&s.audioSource==="external")?"a":s.audioSource});
        setMessage("Source removed from project. Its local file is retained in Personal Storage.");
      }
    }catch(e){if(live.current)setMessage("Remove failed: "+(e instanceof Error?e.message:String(e)));}
    finally{lock.current=false;if(live.current)setBusy(false);}
  }
  function metadata(el:HTMLVideoElement|null):Promise<void>{
    if(!el)return Promise.reject(Error("Video is not available."));
    if(el.error)return Promise.reject(Error("Video format is not supported."));
    if(el.readyState>=1)return Promise.resolve();
    return new Promise((resolve,reject)=>{
      const cleanup=()=>{el.removeEventListener("loadedmetadata",ok);el.removeEventListener("error",fail);clearTimeout(timer)};
      const ok=()=>{cleanup();resolve()},fail=()=>{cleanup();reject(Error("Unable to read video metadata."))};
      const timer=setTimeout(fail,15000);el.addEventListener("loadedmetadata",ok);el.addEventListener("error",fail);
    });
  }
  async function sync(){
    if(!canEdit()||lock.current||!mediaRef.current.videoA)return;
    lock.current=true;setBusy(true);stop();setReady(false);setMasterUrl("");masterBuffer.current=null;
    setMessage("Analyzing master audio…");
    try{
      const m=mediaRef.current,s=settingsRef.current;
      const result=await analyzeMedia(m.videoA!,m.videoB??null,m.masterAudio??null,s.audioSource);
      if(!live.current)return;
      await Promise.all([metadata(a.current),...(m.videoB?[metadata(b.current)]:[])]);
      if(!live.current)return;
      if(a.current!.duration+.05<result.sync.duration+result.sync.offsetA||(m.videoB&&b.current!.duration+.05<result.sync.duration+(result.sync.offsetB??0)))throw Error("The video is too short to cover the master audio.");
      masterBuffer.current=result.buffer;setMasterUrl(URL.createObjectURL(previewWav(result.buffer)));
      a.current!.currentTime=result.sync.offsetA;if(b.current&&result.sync.offsetB!==null)b.current.currentTime=result.sync.offsetB;
      update({...s,sync:result.sync});setTime(0);setReady(true);
      setMessage("Synchronized · "+result.sync.duration.toFixed(2)+" s. Your source files are saved locally.");
    }catch(e){if(live.current){update({...settingsRef.current,sync:null});setMessage("Sync failed: "+(e instanceof Error?e.message:String(e)));}}
    finally{lock.current=false;if(live.current)setBusy(false);}
  }
  function align(force=false){
    const s=settingsRef.current.sync,el=audio.current;if(!s||!el)return;
    const pair:[[HTMLVideoElement|null,number],[HTMLVideoElement|null,number|null]]=[[a.current,s.offsetA],[b.current,s.offsetB]];
    for(const [v,offset] of pair){if(!v||offset===null)continue;const t=Math.min(v.duration,el.currentTime+offset);if(Number.isFinite(t)&&(force||Math.abs(v.currentTime-t)>.12))v.currentTime=Math.max(0,t);}
    setTime(el.currentTime);
  }
  async function toggle(){
    if(!canEdit()||!ready||busy||!audio.current)return;
    if(!audio.current.paused){stop();return}
    try{if(audio.current.ended)audio.current.currentTime=0;align(true);await Promise.all([audio.current.play(),a.current?.play(),media.videoB?b.current?.play():undefined]);setPlaying(true);}
    catch(e){stop();setMessage("Playback failed: "+(e instanceof Error?e.message:String(e)));}
  }
  async function runExport(){
    const m=mediaRef.current,s=settingsRef.current,buffer=masterBuffer.current;
    if(!canEdit()||lock.current||!ready||!s.sync||!buffer||!m.videoA)return;
    const controller=new AbortController();exportAbort.current=controller;
    lock.current=true;setBusy(true);stop();setExportProgress(0);setMessage("Encoding MP4 on this device… Keep this tab open.");
    try{
      const result=await exportMp4({a:m.videoA,b:m.videoB,master:buffer,settings:s,layout:compact,signal:controller.signal,progress:f=>{if(live.current)setExportProgress(f)}});
      if(!live.current||controller.signal.aborted)return;
      setExported(result);setPreparedBackup(null);setMessage("MP4 encoded. Saving local copy…");
      try{
        const next=await saveLocalAsset(scope,"export",result.file,projectRef.current?.revision??0);
        if(!live.current)return;
        projectRef.current=next;setProject(next);
        setMessage("MP4 ready and saved on this device.");
      }catch(e){if(live.current)setMessage("MP4 ready. Local copy failed; use Save MP4 now. "+(e instanceof Error?e.message:String(e)))}
    }catch(e){if(live.current)setMessage(controller.signal.aborted?"Export cancelled.":"Export failed: "+(e instanceof Error?e.message:String(e)))}
    finally{exportAbort.current=null;lock.current=false;if(live.current){setBusy(false);setExportProgress(null)}}
  }
  async function saveLastExport(){
    const asset=projectRef.current?.assets.export;if(!asset||lock.current)return;
    lock.current=true;setBusy(true);
    try{const blob=await readLocalAsset(scope,asset);if(live.current)downloadBackup(new File([blob],asset.name,{type:asset.type}));}
    catch(e){if(live.current)setMessage("Saved MP4 unavailable: "+(e instanceof Error?e.message:String(e)));}
    finally{lock.current=false;if(live.current)setBusy(false);}
  }
  function saveExport(){
    if(!exported)return;
    const url=URL.createObjectURL(exported.file),link=document.createElement("a");
    link.href=url;link.download=exported.file.name;document.body.appendChild(link);link.click();link.remove();
    setTimeout(()=>URL.revokeObjectURL(url),60000);
  }
  async function shareExport(){
    if(!exported)return;
    try{if(!navigator.canShare?.({files:[exported.file]}))throw Error("File sharing is not supported. Use Save MP4.");
      await navigator.share({files:[exported.file]});
    }catch(e){if(!(e instanceof DOMException&&e.name==="AbortError"))setMessage(e instanceof Error?e.message:String(e));}
  }
  async function selectBackupFolder(){
    if(lock.current)return;lock.current=true;setBusy(true);
    try{const next=await chooseBackupFolder(scope.ownerId);if(live.current){setFolder(next);setBackupMessage("Folder connected: "+next.name);}}
    catch(e){if(live.current)setBackupMessage(e instanceof Error?e.message:String(e));}
    finally{lock.current=false;if(live.current)setBusy(false);}
  }
  async function prepareBackup(toFolder:boolean){
    if(lock.current||!projectRef.current?.assets.videoA)return;
    lock.current=true;setBusy(true);setPreparedBackup(null);
    try{
      if(toFolder){if(!folder)throw Error("Choose a project folder first.");
        if(await folder.requestPermission({mode:"readwrite"})!=="granted")throw Error("Folder permission was not granted.");}
      const file=await makeBackup({ownerId:scope.ownerId,workId:scope.workId},projectRef.current,scope.title??"Untitled video",settingsRef.current,msg=>{if(live.current)setBackupMessage(msg)});
      if(!live.current)return;
      setPreparedBackup(file);
      if(toFolder&&folder){await writeBackupFolder(folder,file,{ownerId:scope.ownerId,workId:scope.workId},msg=>{if(live.current)setBackupMessage(msg)});if(live.current)setBackupMessage("Verified backup saved to "+folder.name+". Your cloud provider handles synchronization.");}
      else setBackupMessage("Backup ready · "+(file.size/1e6).toFixed(1)+" MB. Download it to your Files or cloud folder.");
    }catch(e){if(live.current)setBackupMessage("Backup failed: "+(e instanceof Error?e.message:String(e)));}
    finally{lock.current=false;if(live.current)setBusy(false);}
  }
  async function restoreBackup(){
    if(!canEdit()||lock.current||!restoreFile)return;lock.current=true;setBusy(true);stop();
    try{
      const backup=await parseBackup(restoreFile,scope,msg=>{if(live.current)setBackupMessage(msg)});
      if(!live.current)return;
      const current=await loadLocalProject(scope),reuse:LocalProject["assets"]={},files={...backup.files};
      for(const entry of backup.entries){
        const existing=current?.assets[entry.role];
        if(existing&&existing.size===entry.size){try{if(await backupDigest(await readLocalAsset(scope,existing))===entry.digest){reuse[entry.role]=existing;delete files[entry.role];}}catch{}}
      }
      if(!live.current)return;
      const changed=Object.keys(files).length>0||Object.keys(current?.assets??{}).some(role=>!backup.entries.some(e=>e.role===role));
      if(current&&changed&&!window.confirm("Replace this device's active project sources with this backup? Older local media files will be retained.")){setBackupMessage("Restore cancelled.");return;}
      if(!window.confirm("Restore this backup's layout, mirrors and synchronization settings? Save Project afterwards to update PARARI.")){setBackupMessage("Restore cancelled.");return;}
      const next=changed||!current?await restoreLocalAssets(scope,files,current?.revision??0,reuse,async(source,stored)=>{if(await backupDigest(source)!==await backupDigest(stored))throw Error("Restored media verification failed.");}):current;
      if(!live.current)return;
      const loaded:Media={};for(const {role} of roles){const asset=next.assets[role];if(asset)loaded[role]=await readLocalAsset(scope,asset);}
      if(!live.current)return;
      projectRef.current=next;setProject(next);mediaRef.current=loaded;setMedia(loaded);
      stop();masterBuffer.current=null;setMasterUrl("");setReady(false);setTime(0);
      update(backup.settings);scope.onRestoreTitle?.(backup.title);setRestoreFile(null);
      setBackupMessage("Restored to this same project. Press Auto-sync to preview and Save Project to save settings.");
      setMessage("Local sources restored.");
    }catch(e){if(live.current)setBackupMessage("Restore failed: "+(e instanceof Error?e.message:String(e)));}
    finally{lock.current=false;if(live.current)setBusy(false);}
  }
  function videoStyle(i:number):CSSProperties{
    const r=layout.rects[i]??[0,0,0,0];
    return {position:"absolute",left:r[0]*100+"%",top:r[1]*100+"%",width:r[2]*100+"%",height:r[3]*100+"%",objectFit:layout.cover?"cover":"contain",transform:(i===0?settings.mirrorA:settings.mirrorB)?"scaleX(-1)":"none"};
  }
  return <section className="space-y-4 rounded-2xl border border-neutral-200 bg-white p-4 text-neutral-800 sm:p-6">
    <header><h2 className="text-xl font-bold">VIDEO MIXER</h2><p className="text-sm text-neutral-500">{t("mixer.storage")}</p></header>
    <p className="text-xs text-neutral-500">{t("mixer.mediaSize")} · {storageSize(projectBytes(project))} {t("mixer.onDevice")}</p>
    {readOnly&&<div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm"><p>{t("mixer.readOnly")}</p><a className="mt-2 inline-block font-bold underline" href={"/video-mixer?lang="+language}>{t("mixer.plan")}</a></div>}
    <fieldset disabled={readOnly} className="min-w-0 space-y-3"><div className="space-y-3">{roles.map(({role,label,accept})=>{
      const asset=project?.assets[role],pending=pendingSource?.role===role?pendingSource:null,available=!!asset&&!!media[role];
      return <div key={role} className="rounded-xl border border-neutral-200 p-3">
        <p className="text-sm font-semibold">{role==="videoA"?t("mixer.videoA"):role==="videoB"?t("mixer.videoBOptional"):t("mixer.audioOptional")}</p>
        <div className="mt-2 flex min-w-0 flex-wrap items-center gap-3">
          <label className={"relative inline-flex shrink-0 items-center rounded-full bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-900 focus-within:ring-2 focus-within:ring-emerald-700 "+(busy?"cursor-not-allowed opacity-40":"cursor-pointer hover:bg-emerald-100")}>
            <input type="file" aria-label={(asset?"Replace ":"Choose ")+label} accept={accept} disabled={busy} onChange={e=>void choose(role,e)} className="sr-only"/>
            {asset?t("mixer.replace"):t("mixer.choose")}
          </label>
          <div className="min-w-0 flex-1" aria-live="polite">
            {pending?<><p className="break-all text-sm font-medium">{pending.name}</p><p className="text-xs text-neutral-500">{t("mixer.savingCopy")}</p></>:loadingSources?<p className="text-sm text-neutral-500">{t("mixer.checking")}</p>:asset?<><p className="break-all text-sm font-medium">{asset.name}</p><p className={"text-xs "+(available?"text-emerald-800":"text-amber-800")}>{available?t("mixer.saved")+(asset.size/1e6).toFixed(1)+" MB":t("mixer.unavailable")}</p></>:<p className="text-sm text-neutral-500">{t("mixer.noFile")}</p>}
          </div>
          {asset&&<button type="button" className="shrink-0 rounded-full px-3 py-2 text-xs text-neutral-500 hover:text-red-700 disabled:opacity-40" disabled={busy} onClick={()=>void detach(role)}>{t("mixer.remove")}</button>}
        </div>
      </div>;
    })}</div>
    <label className="block text-sm font-semibold">{t("mixer.audioSource")}
      <select disabled={busy} value={settings.audioSource} onChange={e=>invalidate({...settingsRef.current,audioSource:e.target.value as VideoMixerSettings["audioSource"]})} className="mt-2 block w-full rounded-xl border border-neutral-300 p-3"><option value="a">{t("mixer.videoA")}</option><option value="b" disabled={!media.videoB}>{t("mixer.videoB")}</option><option value="external" disabled={!media.masterAudio}>{t("mixer.master")}</option></select>
    </label>
    <button type="button" className={action} disabled={busy||!media.videoA} onClick={()=>void sync()}>{t("mixer.sync")}</button>
    <p role="status" aria-live="polite" className="break-words text-sm text-neutral-600">{message}</p>
    <fieldset className="min-w-0 space-y-2">
      <legend className="text-sm font-semibold">{t("mixer.layout")}</legend>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {LAYOUT_ORDER.map(id=>{
          const selected=settings.layout===id;
          return <button type="button" key={id} disabled={busy||!media.videoB} aria-pressed={selected} onClick={()=>update({...settingsRef.current,layout:id})} className={"relative flex min-w-0 flex-col items-center gap-1 rounded-xl border p-2 text-center transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 disabled:opacity-50 "+(selected?"border-emerald-700 bg-emerald-50 ring-1 ring-emerald-700":"border-neutral-200 bg-white hover:border-emerald-600")}>
            {selected&&<span aria-hidden="true" className="absolute right-2 top-1 text-sm font-bold text-emerald-800">✓</span>}
            <LayoutThumbnail id={id} sizeA={sizeA} sizeB={sizeB}/>
            <span className="text-xs font-semibold leading-tight">{layoutLabels[id]}</span>
            <span className="text-[11px] leading-tight text-neutral-500">{id==="crop"?t("mixer.crop"):t("mixer.noCrop")}</span>
          </button>;
        })}
      </div>
      <p className="text-xs text-neutral-500">{media.videoB?t("mixer.layoutHint"):t("mixer.addB")}</p>
    </fieldset>
    <div className="relative mx-auto overflow-hidden rounded-xl bg-black" style={{aspectRatio:layout.w+"/"+layout.h,width:"min(100%, "+70*layout.w/layout.h+"vh)"}} onClick={()=>void toggle()}>
      <video ref={a} src={urls.videoA} muted playsInline preload="metadata" style={videoStyle(0)} onLoadedMetadata={e=>setSizeA({width:e.currentTarget.videoWidth,height:e.currentTarget.videoHeight})}/>
      {media.videoB&&<video ref={b} src={urls.videoB} muted playsInline preload="metadata" style={videoStyle(1)} onLoadedMetadata={e=>setSizeB({width:e.currentTarget.videoWidth,height:e.currentTarget.videoHeight})}/>}
      <button type="button" onClick={e=>{e.stopPropagation();void toggle()}} aria-label={playing?t("lecture.work.pause"):t("lecture.work.play")} disabled={!ready||busy} className={"absolute left-1/2 top-1/2 grid h-16 w-16 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-black/75 text-2xl text-white disabled:opacity-40 "+(playing?"opacity-0 hover:opacity-100 focus-visible:opacity-100":"")}>{playing?"Ⅱ":"▶"}</button>
    </div>
    <div className="flex flex-wrap justify-center gap-2">
      <button type="button" className={secondary} disabled={!media.videoA||busy} aria-pressed={settings.mirrorA} onClick={()=>update({...settingsRef.current,mirrorA:!settingsRef.current.mirrorA})}>{t("mixer.mirrorA")} · {settings.mirrorA?"ON":"OFF"}</button>
      {media.videoB&&<button type="button" className={secondary} disabled={busy} aria-pressed={settings.mirrorB} onClick={()=>update({...settingsRef.current,mirrorB:!settingsRef.current.mirrorB})}>{t("mixer.mirrorB")} · {settings.mirrorB?"ON":"OFF"}</button>}
    </div>
    <audio ref={audio} src={masterUrl||undefined} preload="auto" onTimeUpdate={()=>align()} onSeeking={()=>align(true)} onPause={()=>{a.current?.pause();b.current?.pause();setPlaying(false)}} onEnded={stop}/>
    <input aria-label={t("lecture.work.position")} type="range" className="w-full" min={0} max={ready?settings.sync?.duration??1:1} step={.05} value={time} disabled={!ready||busy} onChange={e=>{if(audio.current){audio.current.currentTime=Number(e.target.value);align(true)}}}/>
    <p className="text-center text-xs text-neutral-500">{time.toFixed(1)} / {ready?settings.sync?.duration.toFixed(1):"—"} s · Compact layout {compact.w} × {compact.h}</p>
    </fieldset>
    <div className="rounded-xl border border-neutral-200 p-4 space-y-3">
      <h3 className="font-semibold">{t("mixer.fastExport")}</h3>
      <p className="text-xs text-neutral-500">H.264 + AAC · 30 fps · {compact.w} × {compact.h}{ready&&settings.sync?" · Target "+(exportEstimateBytes(settings.sync.duration)/1e6).toFixed(1)+" MB":""}</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={action} disabled={readOnly||busy||!ready} onClick={()=>void runExport()}>{t("mixer.export")}</button>
        <button type="button" className={secondary} disabled={busy||!exported} onClick={saveExport}>{t("mixer.saveMP4")}</button>
        <button type="button" className={secondary} disabled={busy||!exported||!canShare} onClick={()=>void shareExport()}>{t("mixer.share")}</button>
        {exportProgress!==null&&<button type="button" className={secondary} disabled={exportProgress>=1} onClick={()=>exportAbort.current?.abort()}>{t("mixer.cancelExport")}</button>}
      </div>
      {exportProgress!==null&&<div><progress className="w-full" max={1} value={exportProgress}/><p role="status" className="text-sm">{exportProgress>=1?"Saving local copy…":Math.floor(exportProgress*100)+"% · Encoding"}</p></div>}
      {!exported&&project?.assets.export&&<button type="button" className={secondary} disabled={busy} onClick={()=>void saveLastExport()}>{t("mixer.lastMP4")}</button>}
      {project?.assets.export&&<button type="button" className={secondary} disabled={readOnly||busy} onClick={()=>void detach("export")}>{t("mixer.removeMP4")}</button>}
      {exported&&!canShare&&<p className="text-xs text-neutral-500">{t("mixer.shareUnavailable")}</p>}
      {exported&&<p className="text-sm font-medium text-emerald-800">{(exported.file.size/1e6).toFixed(1)} MB · {exported.seconds.toFixed(1)} s encoding · {exported.speed.toFixed(2)}× real-time</p>}
      <p className="text-xs text-neutral-500">{t("mixer.exportHint")}</p>
    </div>
    <details className="rounded-xl border border-neutral-200 p-4 space-y-3">
      <summary className="cursor-pointer font-semibold">{t("mixer.backup")}</summary>
      <p className="text-xs text-neutral-500">{t("mixer.backupHint")}</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={secondary} disabled={busy||!project?.assets.videoA} onClick={()=>void prepareBackup(false)}>{t("mixer.prepareBackup")}</button>
        <button type="button" className={secondary} disabled={busy||!preparedBackup} onClick={()=>preparedBackup&&downloadBackup(preparedBackup)}>{t("mixer.downloadBackup")}</button>
        {folderAccess&&<button type="button" className={secondary} disabled={busy} onClick={()=>void selectBackupFolder()}>{t("mixer.chooseFolder")}</button>}
        {folderAccess&&<button type="button" className={secondary} disabled={busy||!folder||!project?.assets.videoA} onClick={()=>void prepareBackup(true)}>{t("mixer.saveFolder")}</button>}
      </div>
      {folderAccess&&<p className="text-xs text-neutral-500">{folder?t("mixer.folder")+folder.name:t("mixer.folderHint")}</p>}
      <p className="text-sm font-semibold">{t("mixer.restore")}</p>
      <div className="flex flex-wrap items-center gap-3">
        <label className={"relative inline-flex rounded-full border border-neutral-300 bg-white px-4 py-2 text-sm font-medium focus-within:ring-2 focus-within:ring-emerald-700 "+(busy?"opacity-40 cursor-not-allowed":"cursor-pointer")}>
          <input type="file" aria-label={t("mixer.chooseBackup")} disabled={busy} className="sr-only" onChange={e=>{const file=e.target.files?.[0];e.target.value="";if(file)setRestoreFile(file)}}/>
          {restoreFile?t("mixer.replaceBackup"):t("mixer.chooseBackup")}
        </label>
        <span aria-live="polite" className="min-w-0 flex-1 break-all text-sm text-neutral-600">{restoreFile?.name??t("mixer.noBackup")}</span>
      </div>
      <button type="button" className={secondary} disabled={readOnly||busy||!restoreFile} onClick={()=>void restoreBackup()}>{t("mixer.restoreProject")}</button>
      <p role="status" aria-live="polite" className="break-words text-sm text-neutral-600">{backupMessage}</p>
      <p className="text-xs text-neutral-500">{t("mixer.restoreHint")}</p>
    </details>
  </section>;
}
