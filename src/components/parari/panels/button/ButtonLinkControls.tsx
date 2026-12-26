// 2026-12-21 JST — existing URL field with typed shortcuts, safe checking and tab setting.
"use client";
import {useEffect,useState} from "react";
import type {UiLocale} from "@/lib/parari/i18n/locale";
import {buttonLinkCopy} from "./buttonLinkCopy";
import {buttonLinkInput,buttonLinkMode,normalizeButtonLinkDraft,safeButtonUrl,type ButtonLinkMode,type ButtonTarget} from "./buttonLink";
import {ButtonWorkPicker} from "./ButtonWorkPicker";
import {RegistrationLinkControls} from "@/components/parari/workSubscriptions/RegistrationLinkControls";

export function ButtonLinkControls({locale,url,target,onUrl,onTarget,onRegistration}:{locale:UiLocale;url:string;target?:ButtonTarget;onUrl:(url:string)=>void;onTarget:(target?:ButtonTarget)=>void;onRegistration?:(url:string,label:string)=>void}){
 const copy=buttonLinkCopy[locale];
 const [mode,setMode]=useState<ButtonLinkMode>(()=>buttonLinkMode(url));
 const [draft,setDraft]=useState(()=>buttonLinkInput(url,buttonLinkMode(url)));
 const [picker,setPicker]=useState(false);
 const [dirty,setDirty]=useState(false);
 useEffect(()=>{const next=buttonLinkMode(url);setMode(next);setDraft(buttonLinkInput(url,next));setDirty(false);},[url]);
 const normalized=normalizeButtonLinkDraft(draft,mode);
 const invalid=normalized===null;
 const committedHref=safeButtonUrl(url);
 const apply=()=>{if(!dirty||normalized===null)return;setDirty(false);if(normalized!==url)onUrl(normalized);};
 const selectMode=(next:ButtonLinkMode)=>{setMode(next);setDraft(next===buttonLinkMode(url)?buttonLinkInput(url,next):"");setDirty(false);};
 const selectClass="w-full rounded-md border border-neutral-200 bg-white px-2 py-1.5 text-xs text-neutral-800";
 return <div className="space-y-2">
   <div className="grid grid-cols-2 gap-2">
     <label className="text-xs text-neutral-600"><span className="mb-1 block">{copy[0]}</span><select className={selectClass} value={mode} onChange={e=>selectMode(e.target.value as ButtonLinkMode)}><option value="url">{copy[1]}</option><option value="email">{copy[2]}</option><option value="phone">{copy[3]}</option></select></label>
     <label className="text-xs text-neutral-600"><span className="mb-1 block">{copy[4]}</span><select className={selectClass} value={target??"new"} onChange={e=>onTarget(e.target.value==="same"?"same":undefined)}><option value="new">{copy[5]}</option><option value="same">{copy[6]}</option></select></label>
   </div>
   <label className="block text-xs text-neutral-600"><span className="mb-1 block">{mode==="email"?copy[2]:mode==="phone"?copy[3]:copy[1]}</span>
     <input value={draft} onChange={e=>{setDraft(e.target.value);setDirty(true);}} onBlur={apply} onKeyDown={e=>{if(e.key==="Enter"){e.preventDefault();e.currentTarget.blur();}}} inputMode={mode==="email"?"email":mode==="phone"?"tel":"url"} aria-invalid={invalid} className="w-full min-w-0 rounded-md border border-neutral-200 bg-white px-2 py-1.5 text-sm outline-none aria-invalid:border-rose-400" placeholder={mode==="email"?"name@example.com":mode==="phone"?"+81 90 1234 5678":"https://..."} />
   </label>
   {invalid&&<p role="alert" className="text-xs text-rose-700">{copy[19]}</p>}
   <div className="flex flex-wrap items-center gap-2">
     <button type="button" className="rounded border border-neutral-300 px-2 py-1 text-xs" aria-expanded={picker} onClick={()=>setPicker(v=>!v)}>{copy[7]} ▾</button>
     {!invalid&&committedHref&&normalized===url&&<a href={committedHref} target="_blank" rel="noopener noreferrer" className="text-xs text-sky-700 underline">{copy[20]}</a>}
   </div>
   {picker&&<ButtonWorkPicker locale={locale} onChoose={href=>{setMode("url");setDraft(href);setDirty(false);onUrl(href);setPicker(false);}}/>}
   {onRegistration&&<RegistrationLinkControls locale={locale} onChoose={(href,label)=>{setMode("url");setDraft(href);setDirty(false);onRegistration(href,label);}}/>}
 </div>;
}
