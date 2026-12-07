"use client";
import { useEffect,useState,useRef } from "react";
import { downloadBackup } from "@/lib/parari/personal-storage/projectBackup";
import { ownerStorageSummary,localStorageEstimate,requestLocalPersistence,cleanRetiredAsset,readLocalAsset,projectBytes,type RetiredAsset } from "@/lib/parari/personal-storage/localMedia";
type Summary=Awaited<ReturnType<typeof ownerStorageSummary>>;
type Estimate=Awaited<ReturnType<typeof localStorageEstimate>>;
export function storageSize(n:number){return n>=1e9?(n/1e9).toFixed(2)+" GB":n>=1e6?(n/1e6).toFixed(1)+" MB":n>=1e3?(n/1e3).toFixed(1)+" KB":n+" B";}
const button="rounded-full border border-neutral-300 bg-white px-4 py-2 text-sm font-medium disabled:opacity-40";
export function PersonalStorageManager({ownerId,works,disabled,revision,onBusy}:{ownerId:string;works:{id:string;title:string}[];disabled:boolean;revision:number;onBusy:(value:boolean)=>void}){
  const [summary,setSummary]=useState<Summary|null>(null),[estimate,setEstimate]=useState<Estimate|null>(null);
  const [message,setMessage]=useState(""),[busy,setBusy]=useState(false);
  const [checked,setChecked]=useState<string[]>([]),live=useRef(true),lock=useRef(false),sequence=useRef(0);
  const names=new Map(works.map(w=>[w.id,w.title]));
  async function refresh(){
    const ticket=++sequence.current;
    const [s,e]=await Promise.all([ownerStorageSummary(ownerId),localStorageEstimate().catch(()=>null)]);
    if(!live.current||ticket!==sequence.current)return;
    setSummary(s);setEstimate(e);setChecked(previous=>previous.filter(id=>s.retired.some(a=>a.key===id)));
  }
  useEffect(()=>{live.current=true;return()=>{live.current=false;sequence.current++;onBusy(false)}},[ownerId,onBusy]);
  useEffect(()=>{void refresh().catch(e=>{if(live.current)setMessage(e instanceof Error?e.message:String(e))})},[ownerId,revision,disabled]);
  async function run(fn:()=>Promise<void>){
    if(lock.current||disabled)return;
    lock.current=true;setBusy(true);onBusy(true);setMessage("");
    try{await fn();await refresh();}
    catch(e){if(live.current)setMessage(e instanceof Error?e.message:String(e));}
    finally{lock.current=false;if(live.current){setBusy(false);onBusy(false)}}
  }
  async function clean(rows:RetiredAsset[]){
    if(!rows.length||!window.confirm("Permanently remove "+rows.length+" retired local files ("+storageSize(rows.reduce((n,a)=>n+a.size,0))+")? This does not delete active project media or cloud backups. Retired files cannot be recovered after deletion."))return;
    await run(async()=>{
      let count=0,bytes=0;const failed:string[]=[];
      for(const row of rows){if(!live.current)break;try{bytes+=await cleanRetiredAsset(ownerId,row.key);count++}catch(e){failed.push(row.name+": "+(e instanceof Error?e.message:String(e)))}}
      if(live.current)setMessage("Removed "+count+" files · "+storageSize(bytes)+(failed.length?". Could not remove "+failed.length+": "+failed.join("; "):"."));
    });
  }
  const used=estimate?.usage,quota=estimate?.quota,ratio=used!=null&&quota!=null&&quota>0?Math.min(1,used/quota):null;
  const rows=summary?.retired??[],selection=rows.filter(a=>checked.includes(a.key));
  return <details className="rounded-2xl border border-neutral-200 bg-white p-4 space-y-3">
    <summary className="cursor-pointer font-semibold">Personal Storage {summary&&<span className="ml-2 text-xs font-normal text-neutral-500">{storageSize(summary.activeBytes+summary.retiredBytes)} tracked on this device</span>}</summary>
    <div className="grid grid-cols-2 gap-3">
      <div><p className="text-xs text-neutral-500">Active project media</p><p className="text-lg font-bold">{summary?storageSize(summary.activeBytes):"—"}</p></div>
      <div><p className="text-xs text-neutral-500">Retired media</p><p className="text-lg font-bold">{summary?storageSize(summary.retiredBytes):"—"}</p></div>
    </div>
    <div className="rounded-xl bg-neutral-50 p-3">
      <p className="text-sm font-medium">Browser storage estimate (this site)</p>
      <p className="text-sm">{used!=null&&quota!=null?storageSize(used)+" used / "+storageSize(quota)+" estimated quota":"Estimate unavailable"}</p>
      {ratio!==null&&<><progress className="w-full" value={ratio} max={1}/>{ratio>=.8&&<p className="text-sm text-amber-800">Storage is getting full. Back up projects before freeing space.</p>}</>}
      <p className="text-xs text-neutral-500">This is not the device's free disk space or your PARARI cloud allowance. It includes other site data and untracked older files.</p>
      <p className="mt-2 text-xs">{estimate?.persistent?"Persistent browser storage granted.":"Browser storage may be reclaimed by the browser or OS."}</p>
      <div className="mt-2 flex flex-wrap gap-2"><button className={button} type="button" disabled={busy||disabled} onClick={()=>void run(async()=>{const ok=await requestLocalPersistence();if(live.current)setMessage(ok?"Persistent storage granted. Keep a separate backup.":"Persistence was not granted by this browser.")})}>Request persistent storage</button><button type="button" className={button} disabled={busy||disabled} onClick={()=>void run(async()=>{})}>Refresh</button></div>
    </div>
    <h3 className="text-sm font-semibold">Projects on this device</h3>
    {summary?.projects.length? <div className="divide-y divide-neutral-100">{summary.projects.map(p=><div key={p.key} className="flex items-center justify-between gap-3 py-2 text-sm"><span className="min-w-0 break-words">{names.get(p.scope.workId)??"Local project · "+p.scope.workId.slice(0,8)}</span><span className="shrink-0">{storageSize(projectBytes(p))}</span></div>)}</div>:<p className="text-xs text-neutral-500">No active local media recorded.</p>}
    <h3 className="text-sm font-semibold">Retired media · optional cleanup</h3>
    <p className="text-xs text-neutral-500">Replaced or detached files are kept until you explicitly remove them. Only files recorded as retired by this version can be cleaned up; older untracked files are not deleted.</p>
    {rows.length>0?<><div className="max-h-72 overflow-y-auto divide-y divide-neutral-100">{rows.map(a=><div key={a.key} className="flex items-start gap-2 py-2 text-sm"><label className="flex min-w-0 flex-1 items-start gap-2"><input type="checkbox" className="mt-1" disabled={busy||disabled} checked={checked.includes(a.key)} onChange={e=>setChecked(old=>e.target.checked?[...old,a.key]:old.filter(k=>k!==a.key))}/><span className="min-w-0 flex-1 break-all">{a.name}<span className="block text-xs text-neutral-500">{names.get(a.scope.workId)??a.scope.workId.slice(0,8)} · {a.role} · {storageSize(a.size)}</span></span></label><button type="button" className="shrink-0 rounded-full px-2 py-1 text-xs underline disabled:opacity-40" disabled={busy||disabled} onClick={()=>void run(async()=>{const blob=await readLocalAsset(a.scope,a);if(live.current)downloadBackup(new File([blob],a.name,{type:a.type}));})}>Save file</button></div>)}</div><div className="flex flex-wrap gap-2"><button type="button" className={button} disabled={busy||disabled} onClick={()=>setChecked(rows.map(a=>a.key))}>Select all</button><button type="button" className={button+" text-red-700"} disabled={busy||disabled||!selection.length} onClick={()=>void clean(selection)}>Permanently remove selected · {storageSize(selection.reduce((n,a)=>n+a.size,0))}</button></div></>:<p className="text-xs text-neutral-500">No recorded retired files.</p>}
    <p role="status" aria-live="polite" className="break-words text-sm text-neutral-600">{message}</p>
  </details>;
}
