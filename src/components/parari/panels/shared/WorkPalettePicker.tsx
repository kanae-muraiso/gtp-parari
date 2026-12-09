"use client";

import {WORK_PALETTES,workPaletteSwatches,type WorkPalette} from "@/lib/parari/ssot-v2/workPalette";

export function WorkPalettePicker({value,onChange,locale="ja"}:{value:WorkPalette;onChange:(value:WorkPalette)=>void;locale?:string}) {
  const label=({ja:"配色",ko:"색상 팔레트","zh-CN":"配色","zh-TW":"配色",es:"Paleta","pt-BR":"Paleta",de:"Farbpalette",fr:"Palette",it:"Tavolozza"} as Record<string,string>)[locale]??"Palette";
  return <details className="relative w-fit text-xs text-neutral-600">
    <summary className="flex cursor-pointer list-none items-center gap-2 rounded-lg border border-neutral-200 bg-white px-3 py-2">
      <span>{label}</span>
      <span className="flex gap-0.5" aria-hidden="true">{workPaletteSwatches(value).map(color=><span key={color} className="h-3 w-3 rounded-sm" style={{backgroundColor:color}}/>)}</span>
      <span className="font-medium">{value.toUpperCase()}</span><span aria-hidden="true">▾</span>
    </summary>
    <div className="absolute right-0 z-40 mt-1 w-56 rounded-xl border border-neutral-200 bg-white p-2 shadow-lg" role="group" aria-label={label}>
      {WORK_PALETTES.map(palette=><button type="button" key={palette} aria-pressed={value===palette} onClick={()=>onChange(palette)} className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left hover:bg-neutral-50">
        <span className="w-3" aria-hidden="true">{value===palette?"✓":""}</span><span className="flex-1 font-medium">{palette.toUpperCase()}</span>
        <span className="flex gap-0.5" aria-hidden="true">{workPaletteSwatches(palette).map(color=><span key={color} className="h-3 w-3 rounded-sm" style={{backgroundColor:color}}/>)}</span>
      </button>)}
    </div>
  </details>;
}
