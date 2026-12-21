// 2026-12-21 JST — lazy, paginated selection of the author's own linkable works.
"use client";
import {useEffect,useRef,useState} from "react";
import {supabase} from "@/lib/supabaseClient";
import type {UiLocale} from "@/lib/parari/i18n/locale";
import {buttonLinkCopy} from "./buttonLinkCopy";
import {BUTTON_WORK_PAGE_SIZE,buttonWorkHref,loadButtonWorkChoices,type ButtonWorkChoice} from "./buttonWorkChoices";

export function ButtonWorkPicker({locale,onChoose}:{locale:UiLocale;onChoose:(href:string)=>void}){
 const copy=buttonLinkCopy[locale];
 const [search,setSearch]=useState("");
 const [query,setQuery]=useState("");
 const [offset,setOffset]=useState(0);
 const [choices,setChoices]=useState<ButtonWorkChoice[]>([]);
 const [status,setStatus]=useState<"loading"|"ready"|"login"|"error">("loading");
 const [more,setMore]=useState(false);
 const [revision,setRevision]=useState(0);
 const generation=useRef(0);
 useEffect(()=>{
  const latest=++generation.current;
  setStatus("loading");
  void loadButtonWorkChoices(supabase,query,offset).then(result=>{
   if(generation.current!==latest)return;
   if(result.status!=="ready"){setStatus(result.status);setMore(false);return;}
   setChoices(current=>offset? [...current,...result.choices.filter(row=>!current.some(old=>old.id===row.id))]:result.choices);
   setMore(result.hasMore);setStatus("ready");
  });
  return()=>{generation.current++;};
 },[query,offset,revision]);
 const submit=()=>{setChoices([]);setMore(false);setOffset(0);setQuery(search);setRevision(v=>v+1);};
 return <div className="space-y-2 rounded-md border border-neutral-200 p-2">
   <p className="text-xs text-neutral-500">{copy[21]}</p>
   <div className="flex gap-1">
    <input aria-label={copy[8]} placeholder={copy[8]} value={search} maxLength={100} onChange={e=>setSearch(e.target.value)} onKeyDown={e=>{if(e.key==="Enter"){e.preventDefault();submit();}}} className="min-w-0 flex-1 rounded border border-neutral-200 px-2 py-1 text-xs"/>
    <button type="button" onClick={submit} className="rounded border border-neutral-300 px-2 py-1 text-xs">{copy[9]}</button>
   </div>
   <div className="max-h-52 overflow-auto">
     {choices.map(work=><button type="button" key={work.id} onClick={()=>{const href=buttonWorkHref(work.id);if(href)onChoose(href);}} className="flex w-full items-center justify-between gap-2 border-b border-neutral-100 px-1 py-2 text-left text-xs hover:bg-sky-50">
       <span className="min-w-0 break-words">{work.title||copy[18]}</span><span className="shrink-0 text-neutral-500">{work.kind} · {work.visibility==="public"?copy[16]:copy[17]}</span>
     </button>)}
   </div>
   {status==="loading"&&<p role="status" className="text-xs text-neutral-500">{copy[11]}</p>}
   {status==="ready"&&!choices.length&&<p role="status" className="text-xs text-neutral-500">{copy[12]}</p>}
   {status==="login"&&<p role="status" className="text-xs text-neutral-600">{copy[13]}</p>}
   {status==="error"&&<div className="flex gap-2 text-xs text-neutral-600"><span role="alert">{copy[14]}</span><button type="button" className="underline" onClick={()=>setRevision(v=>v+1)}>{copy[15]}</button></div>}
   {status==="ready"&&more&&<button type="button" className="text-xs text-neutral-600 underline" onClick={()=>setOffset(v=>v+BUTTON_WORK_PAGE_SIZE)}>{copy[10]}</button>}
 </div>;
}
