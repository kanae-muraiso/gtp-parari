// src/components/parari/panels/table/TableGridControls.tsx
// 2026-12-21 JST
// PART: Explicit grid paste and compact direction controls.
"use client";
import { useId, useState } from "react";
import type { UiLocale } from "@/lib/parari/i18n/locale";
import { tableGridCopy } from "./tableGridCopy";

export function TableGridControls({row, col, rows, cols, locale, onPaste, onMove}: {
  row: number; col: number; rows: number; cols: number; locale: UiLocale;
  onPaste: (value: string, delimiter: "\t" | ",") => boolean;
  onMove: (axis: "row" | "col", offset: -1 | 1) => void;
}) {
  const copy = tableGridCopy[locale];
  const [menu, setMenu] = useState<"paste" | "move" | null>(null);
  const [draft, setDraft] = useState("");
  const [delimiter, setDelimiter] = useState<"\t" | ",">("\t");
  const id = useId();
  const button = "rounded border border-neutral-300 bg-white px-2 py-1 text-xs aria-expanded:bg-sky-50 disabled:opacity-40";
  const close = () => setMenu(null);
  return <>
    <div className="inline-flex flex-wrap items-center gap-1.5" onKeyDown={e=>{if(e.key==="Escape"&&menu){e.stopPropagation();close();}}}>
      <button type="button" className={button} aria-expanded={menu==="paste"} aria-controls={menu==="paste"?id:undefined} onClick={()=>setMenu(menu==="paste"?null:"paste")}>{copy[0]} <span aria-hidden="true">▾</span></button>
      <button type="button" className={button} aria-expanded={menu==="move"} aria-controls={menu==="move"?id:undefined} onClick={()=>setMenu(menu==="move"?null:"move")}>{copy[1]} <span aria-hidden="true">▾</span></button>
    </div>
    {menu&&<div id={id} className="w-full space-y-2 rounded-md border border-neutral-200 bg-white p-2" onKeyDown={e=>{if(e.key==="Escape"){e.stopPropagation();close();}}}>
      {menu==="paste" ? <>
        <p className="text-xs text-neutral-600">{copy[6]}</p>
        <label className="flex flex-wrap items-center gap-2 text-xs text-neutral-600">{copy[7]}
          <select value={delimiter} className="rounded border border-neutral-300 bg-white px-2 py-1" onChange={e=>setDelimiter(e.target.value===","?",":"\t")}>
            <option value={"\t"}>TSV</option><option value=",">CSV</option>
          </select>
        </label>
        <textarea aria-label={copy[8]} value={draft} onChange={e=>setDraft(e.target.value)} rows={4} className="block w-full rounded border border-neutral-300 p-2 text-sm" spellCheck={false}/>
        <button type="button" className="rounded bg-sky-100 px-3 py-1.5 text-xs text-neutral-800 disabled:opacity-40" disabled={!draft.length} onClick={()=>{
          if(onPaste(draft,delimiter)){setDraft("");close();}
        }}>{copy[9]}</button>
      </> : <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={copy[1]}>
        <button type="button" className={button} disabled={row===0} onClick={()=>onMove("row",-1)}>↑ {copy[2]}</button>
        <button type="button" className={button} disabled={row>=rows-1} onClick={()=>onMove("row",1)}>↓ {copy[3]}</button>
        <button type="button" className={button} disabled={col===0} onClick={()=>onMove("col",-1)}>← {copy[4]}</button>
        <button type="button" className={button} disabled={col>=cols-1} onClick={()=>onMove("col",1)}>→ {copy[5]}</button>
      </div>}
    </div>}
  </>;
}
