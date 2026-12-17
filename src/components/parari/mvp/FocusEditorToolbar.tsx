"use client";

import {useEffect,useRef,useState,type ReactNode} from "react";

/** Shared PAGE/BOOK editor toolbar, positioned below the current owner header. */
export function FocusEditorToolbar({children}:{children:ReactNode}) {
  const ref=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    const header=document.querySelector<HTMLElement>("[data-focus-owner-topbar]");
    const toolbar=ref.current;
    if(!header||!toolbar)return;
    const update=()=>toolbar.parentElement?.style.setProperty("--parari-focus-topbar-height",`${header.getBoundingClientRect().height}px`);
    update();
    const observer=new ResizeObserver(update);observer.observe(header);
    return()=>observer.disconnect();
  },[]);
  return <div ref={ref} className="sticky top-[var(--parari-focus-topbar-height,54px)] z-[70] mb-1 flex flex-wrap items-start gap-x-2 border-b border-neutral-100 bg-white text-xs text-neutral-500" data-focus-toolbar>{children}</div>;
}

/** Existing browser preference, shared by the BOOK toolbar and its PAGEs. */
export function useCodeInsertion() {
  const [enabled,setEnabled]=useState(false);
  useEffect(()=>{try{setEnabled(window.localStorage.getItem("parari:code-insert-enabled")==="true");}catch{}},[]);
  const toggle=(next:boolean)=>{setEnabled(next);try{window.localStorage.setItem("parari:code-insert-enabled",String(next));}catch{}};
  return {enabled,toggle};
}
