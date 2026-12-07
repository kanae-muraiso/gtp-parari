"use client";
import { useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import { parseVideoMixer, VIDEO_MIXER_TAG } from "@/lib/parari/video-mixer/videoMixerSsot";
import { parseBlocks } from "@/lib/parari/ssot-v2/parseBlocks";
import { getPanelDefinition } from "@/components/parari/panels/registry";
import { VideoMixerOwnerContext } from "@/components/parari/panels/videoMixer/VideoMixerPanel";
import { PersonalStorageManager } from "@/components/parari/panels/videoMixer/PersonalStorageManager";
import {canEditVideoWork,videoOfflineExpiry,type VideoAccess} from "@/lib/billing/videoAccess";
import {loadVideoAccess} from "@/lib/billing/loadVideoAccess";
import {UiLanguageSwitch,useUiLanguage} from "@/components/parari/settings/UiLanguage";


import { readOfflineGrant,writeOfflineGrant,revokeOfflineGrant,readVideoDraft,writeVideoDraft,clearVideoDraft,draftConflict,prepareVideoOffline,type VideoWork as Work } from "@/lib/parari/video-mixer/offline";
const action="rounded-full bg-emerald-800 px-5 py-3 text-sm font-semibold text-white disabled:opacity-40";
const secondary="rounded-full border border-neutral-300 bg-white px-4 py-2 text-sm font-medium disabled:opacity-40";
function mixerBlock(content:string){
  const blocks=parseBlocks(content).filter(b=>b.kind!=="text"||b.raw.trim());
  const panel=blocks[1];
  return blocks.length===2&&blocks[0].kind==="panel"&&blocks[0].tag==="PAGE"&&panel?.kind==="panel"&&panel.tag===VIDEO_MIXER_TAG?panel:null;
}
export default function VideoOfflineWorkspace(){
  const {t}=useUiLanguage();

  const [owner,setOwner]=useState("");
  const [access,setAccess]=useState<VideoAccess|null>(null);
  const [accessUntil,setAccessUntil]=useState(0);
  const [works,setWorks]=useState<Work[]>([]);
  const [selected,setSelected]=useState<Work|null>(null);
  const [draft,setDraft]=useState("");
  const [title,setTitle]=useState("");
  const [status,setStatus]=useState("Checking account…");
  const [busy,setBusy]=useState(true);
  const [panelBusy,setPanelBusy]=useState(false);
  const [storageBusy,setStorageBusy]=useState(false);
  const [offline,setOffline]=useState(false);
  const [offlineEnabled,setOfflineEnabled]=useState(false);
  const [conflict,setConflict]=useState(false);
  const [editorVersion,setEditorVersion]=useState(0);
  const [localSaved,setLocalSaved]=useState(false);
  const [offlineBusy,setOfflineBusy]=useState(false);
  const active=useRef(true),ownerRef=useRef(""),lock=useRef(false);
  const editable=!!selected&&(offline||!!access&&canEditVideoWork(access,selected.id));
  const dirty=!!selected&&(draft!==selected.content||title!==selected.title);
  async function loadOwned(id:string){
    const result=await supabase.from("parari_books").select("id,title,content,revision,owner,visibility").eq("owner",id).eq("visibility","private").or("is_deleted.is.null,is_deleted.eq.false").order("updated_at",{ascending:false}).limit(500);
    if(result.error)throw Error(result.error.message);
    return ((result.data??[]) as Work[]).filter(w=>!!mixerBlock(w.content));
  }
  useEffect(()=>{
    let cancelled=false;active.current=true;
    async function boot(){try{
      if(!navigator.onLine){
        const grant=readOfflineGrant();
        if(!grant)throw Error("Offline access is not enabled or has expired. Open My Videos online first.");
        ownerRef.current=grant.owner;setOwner(grant.owner);setWorks(grant.works);setOffline(true);setOfflineEnabled(true);setAccessUntil(grant.expires);
        setStatus("Offline · this trusted device only. Save changes locally; reconnect to sync.");
        const requested=new URLSearchParams(location.search).get("work"),match=grant.works.find(w=>w.id===requested);if(match)open(match);
        return;
      }
      if(!supabase)throw Error("PARARI connection is unavailable.");
      const {data:{user},error}=await supabase.auth.getUser();
      if(error||!user)throw Error("Sign in to PARARI first.");
      const [quota,list]=await Promise.all([loadVideoAccess(),loadOwned(user.id)]);
      if(cancelled)return;
      const until=videoOfflineExpiry();
      ownerRef.current=user.id;setOwner(user.id);setAccess(quota);setAccessUntil(until);setWorks(list);
      try{const grant=readOfflineGrant();if(grant?.owner===user.id){writeOfflineGrant(user.id,list.filter(w=>canEditVideoWork(quota,w.id)),false,until);setOfflineEnabled(true)}else if(grant)revokeOfflineGrant();}catch{}
      setStatus("Private preview. Media is saved on this device.");
      const requested=new URLSearchParams(location.search).get("work"),match=list.find(w=>w.id===requested);if(match)open(match);
    }catch(e){if(!cancelled)setStatus(e instanceof Error?e.message:String(e));}
    finally{if(!cancelled)setBusy(false)}}
    void boot();
    const authListener=navigator.onLine?supabase?.auth.onAuthStateChange((event,session)=>{
      if(event==="INITIAL_SESSION"&&!session)return;
      if(ownerRef.current&&session?.user.id!==ownerRef.current){ownerRef.current="";setOwner("");setSelected(null);setDraft("");setTitle("");setAccess(null);setWorks([]);setStatus("Account changed. Reload this page.");revokeOfflineGrant();}
    }):undefined;
    return()=>{cancelled=true;active.current=false;authListener?.data.subscription.unsubscribe()};
  },[]);
  useEffect(()=>{if(!dirty||localSaved)return;const handler=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue=""};window.addEventListener("beforeunload",handler);return()=>window.removeEventListener("beforeunload",handler)},[dirty,localSaved]);
  async function token(){
    const {data:{user}}=await supabase.auth.getUser();
    const {data:{session}}=await supabase.auth.getSession();
    if(!user||user.id!==ownerRef.current||!session?.access_token)throw Error("Account changed. Sign in again.");
    return session.access_token;
  }
  function open(work:Work){
    if(dirty&&!localSaved&&!window.confirm("Discard unsaved project settings? Your local media will be kept."))return;
    const saved=readVideoDraft(work.owner,work.id),different=!!saved&&(saved.content!==work.content||saved.title!==work.title),clash=different&&draftConflict(saved!,work);
    setSelected(work);setDraft(different?saved!.content:work.content);setTitle(different?saved!.title:work.title??"Untitled video");setConflict(clash);setLocalSaved(different);
    setStatus(clash?"A local draft and a newer server revision both exist. Your draft is preserved; server sync is blocked.":different?"Local draft opened.": "Project opened.");
  }
  function persistDraft(content:string,nextTitle:string){
    if(!selected)return;
    const existing=readVideoDraft(selected.owner,selected.id);
    writeVideoDraft({owner:selected.owner,id:selected.id,baseRevision:conflict&&existing?existing.baseRevision:selected.revision,title:nextTitle,content});
  }
  async function enableOffline(){
    if(offline||offlineBusy||!owner||!access||accessUntil<=Date.now()||!window.confirm("Enable offline access on this trusted device? Refresh authorization online every 30 days; this is not a FREE membership expiry. Private video project settings and locally saved media can be opened without a network login. Do not enable on a shared device."))return;
    setOfflineBusy(true);
    try{await token();const quota=await loadVideoAccess();await prepareVideoOffline();if(!active.current||ownerRef.current!==owner)return;setAccess(quota);writeOfflineGrant(owner,works.filter(w=>canEditVideoWork(quota,w.id)),true,videoOfflineExpiry());setOfflineEnabled(true);setStatus("Offline app shell prepared. Test by reloading in airplane mode.");}
    catch(e){setStatus("Offline setup failed: "+(e instanceof Error?e.message:String(e)));}
    finally{if(active.current)setOfflineBusy(false)}
  }
  async function save(){
    if(lock.current||panelBusy||storageBusy||!selected||!dirty||!editable||accessUntil<=Date.now())return;
    lock.current=true;setBusy(true);
    const current=selected,content=draft,cleanTitle=title.trim().replace(/[\r\n\u0000-\u001f]/g," ").slice(0,160)||"Untitled video";
    try{
      const block=mixerBlock(content);if(!block)throw Error("Invalid composition structure.");
      parseVideoMixer(block.raw);
      const next=content.replace(/^title:.*$/m,"title: "+cleanTitle);
      persistDraft(next,cleanTitle);setLocalSaved(true);
      if(offline||!navigator.onLine){setStatus("Project settings saved on this device. Reconnect and reopen to sync.");return;}
      if(conflict)throw Error("Server revision changed. Keep the local draft or explicitly load the server version.");
      const response=await fetch("/api/works/update",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+await token()},body:JSON.stringify({workId:current.id,title:cleanTitle,content:next,expectedRevision:current.revision})});
      const result=await response.json();if(!response.ok||!result.ok||!Number.isInteger(result.revision))throw Error(result.message||"Save failed.");
      if(!active.current||ownerRef.current!==owner)return;
      const saved={...current,title:cleanTitle,content:next,revision:result.revision};
      setSelected(saved);setDraft(previous=>previous===content?next:previous);setTitle(previous=>previous===title?cleanTitle:previous);
      const list=works.map(w=>w.id===saved.id?saved:w);setWorks(list);try{if(access)writeOfflineGrant(owner,list.filter(w=>canEditVideoWork(access,w.id)));clearVideoDraft(owner,saved.id)}catch{}setConflict(false);setLocalSaved(false);setStatus("Project settings saved to PARARI.");
    }catch(e){if(active.current)setStatus("Save failed: "+(e instanceof Error?e.message:String(e)));}
    finally{lock.current=false;if(active.current)setBusy(false)}
  }
  function openVideoEditor(){
    if(!selected||offline||dirty||busy||panelBusy||storageBusy||offlineBusy)return;
    location.assign("/my/video-mixer/edit/"+encodeURIComponent(selected.id));
  }
  const block=selected?mixerBlock(draft):null;
  const definition=getPanelDefinition(VIDEO_MIXER_TAG),Editor=definition.Editor;
  return <main className="min-h-screen bg-neutral-50 p-4 text-neutral-900 sm:p-8"><div className="mx-auto max-w-4xl space-y-5">
    <header className="space-y-2"><div className="flex flex-wrap items-center justify-between gap-2"><p className="text-xs tracking-widest text-emerald-800">PARARI · PREVIEW</p><UiLanguageSwitch /></div><h1 className="text-3xl font-bold">{t("端末内ストレージ・オフライン編集","Personal Storage & offline editing")}</h1><a href="/my/video-mixer" className="text-sm font-semibold underline">← My VIDEO</a><p className="text-sm text-neutral-600">{t("PARARI作品のうち動画作品を表示します。","Your video compositions from the same PARARI works library.")}</p>{owner&&!offline&&<a className={secondary} href="/my/video-mixer/settings">{t("設定","Settings")}</a>}</header>
    <p role="status" aria-live="polite" className="break-words rounded-xl bg-white p-3 text-sm">{status}</p>
    {!owner&&!busy&&<a className={secondary} href="/login?returnTo=%2Fmy%2Fvideo-mixer">Sign in</a>}
    {owner&&<div className="rounded-xl border border-neutral-200 bg-white p-3 space-y-2"><p className="text-sm font-semibold">{offline?"Offline mode":offlineEnabled?"Offline access enabled · this device":"Offline access not enabled"}</p><p className="text-xs text-neutral-600">Previously created private projects only. Offline edits stay local until you explicitly save online. Device access is not an encryption boundary.</p><div className="flex flex-wrap gap-2">{!offline&&<button type="button" className={secondary} disabled={busy||panelBusy||storageBusy||offlineBusy} onClick={()=>void enableOffline()}>{offlineEnabled?"Refresh offline access":"Enable offline access"}</button>}{offlineEnabled&&<button type="button" className={secondary} disabled={offlineBusy||busy||panelBusy||storageBusy} onClick={()=>{revokeOfflineGrant();setOfflineEnabled(false);if(offline){ownerRef.current="";setOwner("");setWorks([]);setSelected(null);setStatus("Offline access disabled. Reconnect to sign in.");}else setStatus("Offline access disabled. Local media and drafts retained.");}}>Disable offline access</button>}{offline&&<button type="button" className={secondary} disabled={busy||panelBusy||storageBusy} onClick={()=>{if(dirty&&!localSaved&&!window.confirm("Unsaved settings will be lost. Continue?"))return;location.reload();}}>Reconnect / reload</button>}</div></div>}
    {owner&&<>
      {!offline&&access?.kind==="free"&&<p className="text-sm text-neutral-500">{t("FREEは1作品を期限なく編集できます。追加作品は閲覧・取り出し専用です。","FREE includes one editable work with no time limit. Additional works are read-only / recovery.")} <a className="font-semibold underline" href="/video-mixer">{t("プランを確認","See membership options")}</a></p>}
      {offline&&<p className="text-xs text-neutral-500">Create new works from My VIDEO when online.</p>}
      <div className="grid gap-2 sm:grid-cols-2">{works.map(w=><button key={w.id} type="button" className={secondary+(selected?.id===w.id?" ring-2 ring-emerald-700":"")} disabled={busy||panelBusy||storageBusy} onClick={()=>open(w)}>{w.title||"Untitled video"}</button>)}</div>
      <PersonalStorageManager key={owner} ownerId={owner} works={works} disabled={busy||panelBusy} revision={selected?.revision??0} onBusy={setStorageBusy}/>
      {selected&&block&&<fieldset disabled={storageBusy||busy||offlineBusy} key={selected.id+":"+editorVersion} className="min-w-0 space-y-4">
        <div className="flex flex-wrap items-center gap-2"><input aria-label="Project title" value={title} disabled={!editable} onChange={e=>{setTitle(e.target.value);setLocalSaved(false)}} maxLength={160} className="min-w-0 flex-1 rounded-xl border border-neutral-300 p-3"/><button type="button" className={action} disabled={!editable||busy||panelBusy||storageBusy||!dirty} onClick={()=>void save()}>{offline?t("端末に保存","Save on this device"):t("作品を保存","Save Project")}</button>{!offline&&<button type="button" className={secondary} disabled={busy||panelBusy||storageBusy||offlineBusy||dirty} onClick={openVideoEditor}>{t("動画編集を開く","Open video editor")}</button>}</div>
        {dirty&&<p className="text-sm text-amber-700">{localSaved?"Local draft saved. Server sync is pending.":"Project settings have not been saved. Local source files are saved separately."}</p>}
        {conflict&&<div className="rounded-xl border border-amber-200 p-3 text-sm"><p>The server has a newer revision. Back up your local project before choosing the server version. No automatic overwrite.</p><button type="button" className={secondary} disabled={panelBusy||storageBusy||busy} onClick={()=>{if(!window.confirm("Discard the local settings draft and use the server settings? Local source files are retained."))return;clearVideoDraft(selected.owner,selected.id);setConflict(false);setLocalSaved(false);setDraft(selected.content);setTitle(selected.title);setEditorVersion(v=>v+1);setStatus("Server settings loaded.");}}>Use server settings</button></div>}
        <VideoMixerOwnerContext.Provider value={{ownerId:owner,workId:selected.id,title,accessUntil:editable?accessUntil:0,onRestoreTitle:t=>{setTitle(t);setLocalSaved(false)},onBusy:setPanelBusy}}><Editor block={block} data={definition.parse(block.raw,block)} onChangeRaw={raw=>{setLocalSaved(false);setDraft(previous=>{const p=mixerBlock(previous);return p?previous.slice(0,p.start)+raw+"\n"+previous.slice(p.end):previous})}}/></VideoMixerOwnerContext.Provider>
      </fieldset>}
    </>}
    <p className="text-xs text-neutral-500">My VIDEO does not publish your work. STUDIO activation is optional. Do not use important originals as your only copy. Manual project backup is available; automatic synchronization is not connected yet. Fast MP4 export requires compatible browser codecs. Offline access is optional and device-local.</p>
  </div></main>;
}
