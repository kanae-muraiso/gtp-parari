"use client";

import {useRef} from "react";
import {useOutsideClick} from "@/components/parari/hooks/useOutsideClick";
import {WORK_PALETTES,workPaletteSwatches,type WorkPalette} from "@/lib/parari/ssot-v2/workPalette";

export function WorkPalettePicker({value,onChange,locale="ja",align="right"}:{value:WorkPalette;onChange:(value:WorkPalette)=>void;locale?:string;align?:"left"|"right"}) {
  const detailsRef=useRef<HTMLDetailsElement>(null);
  useOutsideClick(detailsRef,()=>{if(detailsRef.current)detailsRef.current.open=false;});
  const label=({ja:"配色",ko:"색상 팔레트","zh-CN":"配色","zh-TW":"配色",es:"Paleta","pt-BR":"Paleta",de:"Farbpalette",fr:"Palette",it:"Tavolozza"} as Record<string,string>)[locale]??"Palette";
  return <details ref={detailsRef} className="group/color relative w-fit text-xs text-neutral-500" data-work-palette-picker>
    <summary aria-label={label+" "+value.toUpperCase()} className="inline-flex min-h-7 cursor-pointer list-none items-center gap-1 px-1 hover:text-neutral-800 [&::-webkit-details-marker]:hidden">
      <span aria-hidden="true" className="group-open/color:hidden">▸</span><span aria-hidden="true" className="hidden group-open/color:inline">▾</span><span>color</span>
    </summary>
    <div className={"absolute z-40 mt-1 w-56 rounded-xl border border-neutral-200 bg-white p-2 shadow-lg "+(align==="left"?"left-0":"right-0")} role="group" aria-label={label}>
      {WORK_PALETTES.map(palette=><button type="button" key={palette} aria-pressed={value===palette} onClick={()=>onChange(palette)} className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left hover:bg-neutral-50">
        <span className="w-3" aria-hidden="true">{value===palette?"✓":""}</span><span className="flex-1 font-medium">{palette.toUpperCase()}</span>
        <span className="flex gap-0.5" aria-hidden="true">{workPaletteSwatches(palette).map(color=><span key={color} className="h-3 w-3 rounded-sm" style={{backgroundColor:color}}/>)}</span>
      </button>)}
    </div>
  </details>;
}
