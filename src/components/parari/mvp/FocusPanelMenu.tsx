"use client";

import {useEffect,useLayoutEffect,useRef,useState,type ReactNode} from "react";
import {createPortal} from "react-dom";
import {useOutsideClick} from "@/components/parari/hooks/useOutsideClick";
import {usePreferredUiLocale} from "@/components/parari/settings/PreferredUiLocale";

// 2026-12-19 JST — PART: a single quiet, floating control for each body panel.
// The hit target is larger than the visible dot; no document-flow space.
const copy:Record<string,[string,string,string]> = {
  ja:["パネル操作","設計","スタイル"],
  en:["Panel actions","Design","Style"],
  ko:["패널 작업","설계","스타일"],
  "zh-CN":["面板操作","设计","样式"],
  "zh-TW":["面板操作","設計","樣式"],
  es:["Acciones del panel","Diseño","Estilo"],
  "pt-BR":["Ações do painel","Design","Estilo"],
  de:["Panelaktionen","Gestaltung","Stil"],
  fr:["Actions du panneau","Conception","Style"],
  it:["Azioni del pannello","Progettazione","Stile"],
};
export const focusPanelActionClass="block min-h-8 w-full rounded px-2 py-1.5 text-left text-xs text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900 focus-visible:outline focus-visible:outline-[#91abc5]";
export function FocusPanelMenu({tag,onDesign,onDelete,styleControls,inDesign=false}:{tag:string;onDesign?:()=>void;onDelete?:()=>void;styleControls?:ReactNode;inDesign?:boolean}) {
  const {t,locale}=usePreferredUiLocale("ja");
  const labels=copy[locale]??copy.en;
  const [open,setOpen]=useState(false);
  const [styleOpen,setStyleOpen]=useState(false);
  const [position,setPosition]=useState({top:0,left:0,maxHeight:300,ready:false});
  const trigger=useRef<HTMLButtonElement>(null);
  const menu=useRef<HTMLDivElement>(null);
  const close=()=>{setOpen(false);setStyleOpen(false);};
  useOutsideClick(trigger,close,menu,open);
  useLayoutEffect(()=>{
    if(!open)return;
    const place=()=>{
      const anchor=trigger.current,body=menu.current;
      if(!anchor||!body)return;
      const r=anchor.getBoundingClientRect();
      const width=body.offsetWidth;
      const height=body.scrollHeight;
      const below=window.innerHeight-r.bottom-8,above=r.top-8;
      const up=below<Math.min(height,240)&&above>below;
      const available=Math.max(80,up?above:below);
      setPosition({top:up?Math.max(4,r.top-Math.min(height,available)-4):r.bottom+4,left:Math.max(4,Math.min(r.right-width,window.innerWidth-width-8)),maxHeight:available,ready:true});
    };
    place();
    window.addEventListener("resize",place);window.addEventListener("scroll",place,true);
    return()=>{window.removeEventListener("resize",place);window.removeEventListener("scroll",place,true);};
  },[open,styleOpen]);
  useEffect(()=>{if(!open)return;const esc=(e:KeyboardEvent)=>{if(e.key==="Escape"){e.preventDefault();e.stopPropagation();close();trigger.current?.focus();}};document.addEventListener("keydown",esc);return()=>document.removeEventListener("keydown",esc);},[open]);
  const label=labels[0]+"："+tag;
  return <>
    <button type="button" ref={trigger} data-focus-panel-dot aria-label={label} title={label} aria-expanded={open}
      onClick={e=>{e.stopPropagation();if(open)close();else{setPosition(p=>({...p,ready:false}));setOpen(true);}}}
      className="absolute right-0 top-0 z-30 grid size-9 place-items-center rounded bg-transparent focus-visible:outline focus-visible:outline-[#91abc5] hover:bg-white/70">
      <span aria-hidden="true" className="size-2.5 rounded-full bg-[#9bbfdc]"/>
    </button>
    {open&&createPortal(<div ref={menu} data-focus-panel-menu role="group" aria-label={label}
      className={"fixed z-[110] overflow-y-auto rounded-lg border border-neutral-200 bg-white p-1 text-neutral-600 shadow-md "+(styleOpen?"w-72 max-w-[calc(100vw-16px)]":"w-36")}
      style={{top:position.top,left:position.left,maxHeight:position.maxHeight,visibility:position.ready?"visible":"hidden"}} onClick={e=>e.stopPropagation()} onDoubleClick={e=>e.stopPropagation()}>
      {onDesign&&<button type="button" className={focusPanelActionClass} onClick={()=>{close();onDesign();}}>{inDesign?t("panel.done"):labels[1]}</button>}
      {styleControls&&<><button type="button" className={focusPanelActionClass} aria-expanded={styleOpen} onClick={()=>setStyleOpen(v=>!v)}>{labels[2]} <span aria-hidden="true">{styleOpen?"▾":"▸"}</span></button>{styleOpen&&<div className="border-t border-neutral-100 p-2">{styleControls}</div>}</>}
      {onDelete&&<button type="button" className={focusPanelActionClass+" hover:text-rose-600"} onClick={()=>{close();onDelete();}}>{t("works.delete")}</button>}
    </div>,trigger.current?.closest("dialog")??trigger.current?.closest("[data-parari-work-palette]")??document.body)}
  </>;
}
