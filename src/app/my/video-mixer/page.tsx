"use client";
import { useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import { createVideoCompositionSsot, parseVideoMixer, VIDEO_MIXER_TAG } from "@/lib/parari/video-mixer/videoMixerSsot";
import { parseBlocks } from "@/lib/parari/ssot-v2/parseBlocks";
import { getPanelDefinition } from "@/components/parari/panels/registry";
import { VideoMixerOwnerContext } from "@/components/parari/panels/videoMixer/VideoMixerPanel";
import { PersonalStorageManager } from "@/components/parari/panels/videoMixer/PersonalStorageManager";
import { getEffectivePlan } from "@/lib/billing/plan";
type Work={id:string;title:string;content:string;revision:number;owner:string;visibility:string};
const action="rounded-full bg-emerald-800 px-5 py-3 text-sm font-semibold text-white disabled:opacity-40";
const secondary="rounded-full border border-neutral-300 bg-white px-4 py-2 text-sm font-medium disabled:opacity-40";
function mixerBlock(content:string){
  const blocks=parseBlocks(content).filter(b=>b.kind!=="text"||b.raw.trim());
  const panel=blocks[1];
  return blocks.length===2&&blocks[0].kind==="panel"&&blocks[0].tag==="PAGE"&&panel?.kind==="panel"&&panel.tag===VIDEO_MIXER_TAG?panel:null;
}
export default function MyVideosPreview(){
  const [owner,setOwner]=useState("");
  const [allowed,setAllowed]=useState(false);
  const [works,setWorks]=useState<Work[]>([]);
  const [selected,setSelected]=useState<Work|null>(null);
  const [draft,setDraft]=useState("");
  const [title,setTitle]=useState("");
  const [newTitle,setNewTitle]=useState("");
  const [status,setStatus]=useState("Checking account…");
  const [busy,setBusy]=useState(true);
  const [panelBusy,setPanelBusy]=useState(false);
  const [storageBusy,setStorageBusy]=useState(false);
  const active=useRef(true),ownerRef=useRef(""),requestId=useRef<string|null>(null),lock=useRef(false);
  const dirty=!!selected&&(draft!==selected.content||title!==selected.title);
  async function loadOwned(id:string){
    const result=await supabase.from("parari_books").select("id,title,content,revision,owner,visibility").eq("owner",id).eq("visibility","private").or("is_deleted.is.null,is_deleted.eq.false").order("updated_at",{ascending:false}).limit(500);
    if(result.error)throw Error(result.error.message);
    return ((result.data??[]) as Work[]).filter(w=>!!mixerBlock(w.content));
  }
  useEffect(()=>{
    let cancelled=false;active.current=true;
    async function boot(){try{
      if(!supabase)throw Error("PARARI connection is unavailable.");
      const {data:{user},error}=await supabase.auth.getUser();
      if(error||!user)throw Error("Sign in to PARARI first.");
      const [profile,billing,list]=await Promise.all([
        supabase.from("profiles").select("is_monitor").eq("user_id",user.id).maybeSingle(),
        supabase.from("user_billing").select("plan,billing_status").eq("user_id",user.id).maybeSingle(),
        loadOwned(user.id)
      ]);
      if(cancelled)return;
      if(profile.error||billing.error)throw Error("Could not verify your plan.");
      ownerRef.current=user.id;setOwner(user.id);setAllowed(profile.data?.is_monitor===true||getEffectivePlan(billing.data)!=="free");setWorks(list);
      setStatus("Private preview. Media is saved on this device.");
    }catch(e){if(!cancelled)setStatus(e instanceof Error?e.message:String(e));}
    finally{if(!cancelled)setBusy(false)}}
    void boot();
    const authListener=supabase?.auth.onAuthStateChange((_event,session)=>{
      if(ownerRef.current&&session?.user.id!==ownerRef.current){ownerRef.current="";setOwner("");setSelected(null);setDraft("");setTitle("");setAllowed(false);setWorks([]);setStatus("Account changed. Reload this page.");}
    });
    return()=>{cancelled=true;active.current=false;authListener?.data.subscription.unsubscribe()};
  },[]);
  useEffect(()=>{if(!dirty)return;const handler=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue=""};window.addEventListener("beforeunload",handler);return()=>window.removeEventListener("beforeunload",handler)},[dirty]);
  async function token(){
    const {data:{user}}=await supabase.auth.getUser();
    const {data:{session}}=await supabase.auth.getSession();
    if(!user||user.id!==ownerRef.current||!session?.access_token)throw Error("Account changed. Sign in again.");
    return session.access_token;
  }
  function open(work:Work){
    if(dirty&&!window.confirm("Discard unsaved project settings? Your local media will be kept."))return;
    setSelected(work);setDraft(work.content);setTitle(work.title??"Untitled video");setStatus("Project opened.");
  }
  async function create(){
    if(lock.current||panelBusy||storageBusy||!allowed||!owner)return;
    if(dirty&&!window.confirm("Discard unsaved project settings? Your local media will be kept."))return;
    lock.current=true;setBusy(true);
    try{
      const t=newTitle.trim().replace(/[\r\n\u0000-\u001f]/g," ").slice(0,160)||"Untitled video";
      if(!requestId.current)requestId.current=crypto.randomUUID();
      const response=await fetch("/api/works/create",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+await token()},body:JSON.stringify({createRequestId:requestId.current,stableSlug:"video-"+requestId.current,template:{kind:"page",initialTitle:t,ssot:createVideoCompositionSsot(t),videoComposition:true}})});
      const result=await response.json();
      if(!response.ok||!result.ok||!result.id)throw Error(result.message||"Unable to create project.");
      const list=await loadOwned(owner);
      const work=list.find(x=>x.id===result.id);if(!work)throw Error("Created project could not be verified.");
      if(!active.current||ownerRef.current!==owner)return;
      requestId.current=null;setWorks(list);setNewTitle("");setSelected(work);setTitle(work.title);setDraft(work.content);setStatus("Private PARARI work created.");
    }catch(e){if(active.current)setStatus("Create failed: "+(e instanceof Error?e.message:String(e)));}
    finally{lock.current=false;if(active.current)setBusy(false)}
  }
  async function save(){
    if(lock.current||panelBusy||storageBusy||!selected||!dirty)return;
    lock.current=true;setBusy(true);
    const current=selected,content=draft,cleanTitle=title.trim().replace(/[\r\n\u0000-\u001f]/g," ").slice(0,160)||"Untitled video";
    try{
      const block=mixerBlock(content);if(!block)throw Error("Invalid composition structure.");
      parseVideoMixer(block.raw);
      const next=content.replace(/^title:.*$/m,"title: "+cleanTitle);
      const response=await fetch("/api/works/update",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+await token()},body:JSON.stringify({workId:current.id,title:cleanTitle,content:next,expectedRevision:current.revision})});
      const result=await response.json();if(!response.ok||!result.ok||!Number.isInteger(result.revision))throw Error(result.message||"Save failed.");
      if(!active.current||ownerRef.current!==owner)return;
      const saved={...current,title:cleanTitle,content:next,revision:result.revision};
      setSelected(saved);setDraft(previous=>previous===content?next:previous);setTitle(previous=>previous===title?cleanTitle:previous);
      setWorks(previous=>previous.map(w=>w.id===saved.id?saved:w));setStatus("Project settings saved to PARARI.");
    }catch(e){if(active.current)setStatus("Save failed: "+(e instanceof Error?e.message:String(e)));}
    finally{lock.current=false;if(active.current)setBusy(false)}
  }
  const block=selected?mixerBlock(draft):null;
  const definition=getPanelDefinition(VIDEO_MIXER_TAG),Editor=definition.Editor;
  return <main className="min-h-screen bg-neutral-50 p-4 text-neutral-900 sm:p-8"><div className="mx-auto max-w-4xl space-y-5">
    <header><p className="text-xs tracking-widest text-emerald-800">PARARI · PREVIEW</p><h1 className="text-3xl font-bold">My Videos</h1><p className="text-sm text-neutral-600">VIDEO COMPOSITION · private project integration test</p></header>
    <p role="status" aria-live="polite" className="break-words rounded-xl bg-white p-3 text-sm">{status}</p>
    {!owner&&!busy&&<a className={secondary} href="/login">Sign in</a>}
    {owner&&<><div className="flex flex-wrap items-center gap-2"><input value={newTitle} onChange={e=>setNewTitle(e.target.value)} placeholder="New video title" maxLength={160} className="min-w-0 flex-1 rounded-xl border border-neutral-300 p-3"/><button type="button" className={action} disabled={busy||panelBusy||storageBusy||!allowed} onClick={()=>void create()}>Create New Video</button></div>
      {!allowed&&<p className="text-sm text-neutral-500">Creating new compositions requires an active paid plan or monitor account.</p>}
      <div className="grid gap-2 sm:grid-cols-2">{works.map(w=><button key={w.id} type="button" className={secondary+(selected?.id===w.id?" ring-2 ring-emerald-700":"")} disabled={busy||panelBusy||storageBusy} onClick={()=>open(w)}>{w.title||"Untitled video"}</button>)}</div>
      <PersonalStorageManager key={owner} ownerId={owner} works={works} disabled={busy||panelBusy} revision={selected?.revision??0} onBusy={setStorageBusy}/>
      {selected&&block&&<fieldset disabled={storageBusy||busy} key={selected.id} className="min-w-0 space-y-4">
        <div className="flex flex-wrap items-center gap-2"><input aria-label="Project title" value={title} onChange={e=>setTitle(e.target.value)} maxLength={160} className="min-w-0 flex-1 rounded-xl border border-neutral-300 p-3"/><button type="button" className={action} disabled={busy||panelBusy||storageBusy||!dirty} onClick={()=>void save()}>Save Project</button></div>
        {dirty&&<p className="text-sm text-amber-700">Project settings have not been saved. Local source files are saved separately.</p>}
        <VideoMixerOwnerContext.Provider value={{ownerId:owner,workId:selected.id,title,onRestoreTitle:setTitle,onBusy:setPanelBusy}}><Editor block={block} data={definition.parse(block.raw,block)} onChangeRaw={raw=>setDraft(previous=>{const p=mixerBlock(previous);return p?previous.slice(0,p.start)+raw+"\n"+previous.slice(p.end):previous})}/></VideoMixerOwnerContext.Provider>
      </fieldset>}
    </>}
    <p className="text-xs text-neutral-500">This preview does not activate STUDIO or publish your work. Do not use important originals as your only copy. Manual project backup is available; automatic synchronization is not connected yet. Fast MP4 export requires compatible browser codecs.</p>
  </div></main>;
}
