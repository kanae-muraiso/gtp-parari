"use client";

import {useId,useRef,useState,type ReactNode} from "react";
import {useOutsideClick} from "@/components/parari/hooks/useOutsideClick";

/** Same BOOK settings entry in the reference and inline BOOK editors. */
export function BookEditorSettings({children}:{children:ReactNode}) {
  const [open,setOpen]=useState(false);
  const trigger=useRef<HTMLButtonElement>(null);
  const body=useRef<HTMLDivElement>(null);
  const id=useId();
  useOutsideClick(trigger,()=>setOpen(false),body,open);
  return <div className="contents">
    <button type="button" ref={trigger} aria-expanded={open} aria-controls={open?id:undefined} onClick={()=>setOpen(v=>!v)} className="min-h-7 px-1 text-xs text-neutral-500 hover:text-neutral-800">{open?"▾":"▸"} BOOK</button>
    {open&&<div id={id} ref={body} className="order-last mb-2 max-h-[60vh] w-full basis-full overflow-auto border-y border-neutral-200 px-1 py-2">{children}</div>}
  </div>;
}

export function BookEditorTitle({title}:{title:string}) {
  return <h1 className="my-3 break-words text-3xl font-bold leading-tight text-neutral-900">{title}</h1>;
}
