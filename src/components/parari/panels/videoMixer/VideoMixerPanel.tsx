"use client";

import { createContext, useContext, useEffect, useRef, useState } from "react";
import type { ChangeEvent, CSSProperties } from "react";
import type { PanelEditorProps, PanelRendererProps } from "../panelDefinitionTypes";
import { initialVideoMixerSettings, serializeVideoMixer, VIDEO_LAYOUTS, type VideoMixerSettings } from "@/lib/parari/video-mixer/videoMixerSsot";
import { analyzeMedia, compactLayout, layoutFor, layoutLabels, previewWav } from "@/lib/parari/video-mixer/engine";
import { loadLocalProject, readLocalAsset, saveLocalAsset, type LocalProject, type MediaRole, type StorageScope } from "@/lib/parari/personal-storage/localMedia";

export const VideoMixerOwnerContext = createContext<StorageScope|null>(null);
const action="rounded-full bg-emerald-800 px-5 py-3 text-sm font-semibold text-white disabled:opacity-40";
const secondary="rounded-full border border-neutral-300 bg-white px-4 py-2 text-sm font-medium disabled:opacity-40";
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
function Workspace({scope,initial,onChangeRaw}:{scope:StorageScope;initial:VideoMixerSettings;onChangeRaw?: (raw:string)=>void}){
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
  const [ready,setReady]=useState(false);
  const [playing,setPlaying]=useState(false);
  const [time,setTime]=useState(0);
  const a=useRef<HTMLVideoElement>(null),b=useRef<HTMLVideoElement>(null),audio=useRef<HTMLAudioElement>(null);
  const masterBuffer=useRef<AudioBuffer|null>(null);
  const live=useRef(true),lock=useRef(false);
  const layout=layoutFor(settings.layout,sizeA,media.videoB?sizeB:undefined);
  const compact=compactLayout(layout);
  function update(next:VideoMixerSettings){
    settingsRef.current=next;setSettings(next);onChangeRaw?.(serializeVideoMixer(next));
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
    finally{if(!cancelled)setBusy(false)}})();
    return()=>{cancelled=true;live.current=false;audio.current?.pause();a.current?.pause();b.current?.pause();masterBuffer.current=null;};
  },[scope.ownerId,scope.workId]);
  useEffect(()=>{
    const next:Partial<Record<MediaRole,string>>={};
    for(const {role} of roles)if(media[role])next[role]=URL.createObjectURL(media[role]!);
    setUrls(next);return()=>{for(const u of Object.values(next))if(u)URL.revokeObjectURL(u);};
  },[media]);
  useEffect(()=>()=>{if(masterUrl)URL.revokeObjectURL(masterUrl)},[masterUrl]);
  async function choose(role:MediaRole,event:ChangeEvent<HTMLInputElement>){
    const file=event.currentTarget.files?.[0];event.currentTarget.value="";
    if(!file||lock.current)return;
    lock.current=true;setBusy(true);setMessage("Saving a local copy…");
    try{
      const next=await saveLocalAsset(scope,role,file,projectRef.current?.revision??0);
      if(!live.current)return;
      projectRef.current=next;setProject(next);
      const files={...mediaRef.current,[role]:file};mediaRef.current=files;setMedia(files);
      invalidate({...settingsRef.current,audioSource:role==="masterAudio"?"external":settingsRef.current.audioSource});
      setMessage("Saved on this device. Press Auto-sync.");
    }catch(e){if(live.current)setMessage("Save failed: "+(e instanceof Error?e.message:String(e)));}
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
    if(lock.current||!mediaRef.current.videoA)return;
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
    if(!ready||busy||!audio.current)return;
    if(!audio.current.paused){stop();return}
    try{if(audio.current.ended)audio.current.currentTime=0;align(true);await Promise.all([audio.current.play(),a.current?.play(),media.videoB?b.current?.play():undefined]);setPlaying(true);}
    catch(e){stop();setMessage("Playback failed: "+(e instanceof Error?e.message:String(e)));}
  }
  function videoStyle(i:number):CSSProperties{
    const r=layout.rects[i]??[0,0,0,0];
    return {position:"absolute",left:r[0]*100+"%",top:r[1]*100+"%",width:r[2]*100+"%",height:r[3]*100+"%",objectFit:layout.cover?"cover":"contain",transform:(i===0?settings.mirrorA:settings.mirrorB)?"scaleX(-1)":"none"};
  }
  return <section className="space-y-4 rounded-2xl border border-neutral-200 bg-white p-4 text-neutral-800 sm:p-6">
    <header><h2 className="text-xl font-bold">VIDEO MIXER</h2><p className="text-sm text-neutral-500">Preview integration · Personal storage</p></header>
    <div className="space-y-3">{roles.map(({role,label,accept})=><label key={role} className="block text-sm font-semibold">{label}
      <span className="block break-all text-xs font-normal text-neutral-500">{project?.assets[role]?.name??"No file selected"}</span>
      <input type="file" accept={accept} disabled={busy} onChange={e=>void choose(role,e)} className="mt-2 block w-full text-sm file:mr-3 file:rounded-full file:border-0 file:bg-emerald-50 file:px-4 file:py-3 file:font-semibold file:text-emerald-900 disabled:opacity-40"/>
    </label>)}</div>
    <label className="block text-sm font-semibold">Audio source
      <select disabled={busy} value={settings.audioSource} onChange={e=>invalidate({...settingsRef.current,audioSource:e.target.value as VideoMixerSettings["audioSource"]})} className="mt-2 block w-full rounded-xl border border-neutral-300 p-3"><option value="a">Video A</option><option value="b" disabled={!media.videoB}>Video B</option><option value="external" disabled={!media.masterAudio}>Master audio file</option></select>
    </label>
    <button type="button" className={action} disabled={busy||!media.videoA} onClick={()=>void sync()}>Auto-sync</button>
    <p role="status" aria-live="polite" className="break-words text-sm text-neutral-600">{message}</p>
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" aria-label="Output layout">{VIDEO_LAYOUTS.map(id=><button type="button" key={id} disabled={busy||!media.videoB} aria-pressed={settings.layout===id} onClick={()=>update({...settingsRef.current,layout:id})} className={secondary+(settings.layout===id?" ring-2 ring-emerald-700":"")}>{layoutLabels[id]}</button>)}</div>
    <div className="relative mx-auto overflow-hidden rounded-xl bg-black" style={{aspectRatio:layout.w+"/"+layout.h,width:"min(100%, "+70*layout.w/layout.h+"vh)"}} onClick={()=>void toggle()}>
      <video ref={a} src={urls.videoA} muted playsInline preload="metadata" style={videoStyle(0)} onLoadedMetadata={e=>setSizeA({width:e.currentTarget.videoWidth,height:e.currentTarget.videoHeight})}/>
      {media.videoB&&<video ref={b} src={urls.videoB} muted playsInline preload="metadata" style={videoStyle(1)} onLoadedMetadata={e=>setSizeB({width:e.currentTarget.videoWidth,height:e.currentTarget.videoHeight})}/>}
      <button type="button" onClick={e=>{e.stopPropagation();void toggle()}} aria-label={playing?"Pause preview":"Play preview"} disabled={!ready||busy} className={"absolute left-1/2 top-1/2 grid h-16 w-16 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-black/75 text-2xl text-white disabled:opacity-40 "+(playing?"opacity-0 hover:opacity-100 focus-visible:opacity-100":"")}>{playing?"Ⅱ":"▶"}</button>
    </div>
    <div className="flex flex-wrap justify-center gap-2">
      <button type="button" className={secondary} disabled={!media.videoA||busy} aria-pressed={settings.mirrorA} onClick={()=>update({...settingsRef.current,mirrorA:!settingsRef.current.mirrorA})}>Mirror A · {settings.mirrorA?"ON":"OFF"}</button>
      {media.videoB&&<button type="button" className={secondary} disabled={busy} aria-pressed={settings.mirrorB} onClick={()=>update({...settingsRef.current,mirrorB:!settingsRef.current.mirrorB})}>Mirror B · {settings.mirrorB?"ON":"OFF"}</button>}
    </div>
    <audio ref={audio} src={masterUrl||undefined} preload="auto" onTimeUpdate={()=>align()} onSeeking={()=>align(true)} onPause={()=>{a.current?.pause();b.current?.pause();setPlaying(false)}} onEnded={stop}/>
    <input aria-label="Preview position" type="range" className="w-full" min={0} max={ready?settings.sync?.duration??1:1} step={.05} value={time} disabled={!ready||busy} onChange={e=>{if(audio.current){audio.current.currentTime=Number(e.target.value);align(true)}}}/>
    <p className="text-center text-xs text-neutral-500">{time.toFixed(1)} / {ready?settings.sync?.duration.toFixed(1):"—"} s · Compact layout {compact.w} × {compact.h}</p>
    <div className="flex flex-wrap gap-2"><button type="button" className={action} disabled>Export MP4</button><button type="button" className={secondary} disabled>Share video</button></div>
    <p className="text-xs text-neutral-500">MP4 export is not connected in this integration build. Media stays on this device. Save the PARARI project to keep its settings.</p>
  </section>;
}
