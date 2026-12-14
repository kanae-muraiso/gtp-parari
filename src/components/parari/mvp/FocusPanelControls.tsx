"use client";
import type {ReactNode} from "react";
import {usePreferredUiLocale} from "@/components/parari/settings/PreferredUiLocale";
import type {FocusPanelMode} from "@/lib/parari/ssot-v2/focusPanelModes";

const LABELS:Record<string,readonly [string,string,string,string]> = {
  "ja":["展開","枠あり展開","折りたたみ","設計表示"],
  "en":["Expand","Expand with borders","Collapse","Design"],
  "ko":["펼치기","테두리와 함께 펼치기","접기","설계 표시"],
  "zh-CN":["展开","带边框展开","折叠","设计显示"],
  "zh-TW":["展開","帶邊框展開","折疊","設計顯示"],
  "es":["Expandir","Expandir con bordes","Contraer","Diseño"],
  "pt-BR":["Expandir","Expandir com bordas","Recolher","Design"],
  "de":["Ausklappen","Mit Rahmen ausklappen","Einklappen","Entwurf"],
  "fr":["Développer","Développer avec bordures","Replier","Conception"],
  "it":["Espandi","Espandi con bordi","Comprimi","Progettazione"],
};
const modes:readonly {mode:FocusPanelMode;boundaries:boolean}[]=[{mode:"view",boundaries:false},{mode:"view",boundaries:true},{mode:null,boundaries:false}];

export function FocusPanelControls({locale,modesInUse,defaultMode,showBoundaries,onChange,settings}:{locale:string;modesInUse:readonly FocusPanelMode[];defaultMode:FocusPanelMode;showBoundaries:boolean;onChange:(mode:FocusPanelMode,boundaries:boolean)=>void;settings?:ReactNode}) {
  const {t}=usePreferredUiLocale("ja");
  const labels=LABELS[locale]??LABELS.en;
  return <details className="group/panel relative inline-flex min-w-0 text-xs text-neutral-500" data-focus-panel-controls>
    <summary className="inline-flex min-h-7 cursor-pointer list-none items-center gap-1 px-1 hover:text-neutral-800 [&::-webkit-details-marker]:hidden">
      <span aria-hidden="true" className="group-open/panel:hidden">▸</span><span aria-hidden="true" className="hidden group-open/panel:inline">▾</span><span>PANEL</span>
    </summary>
    <div className="absolute left-0 top-full z-40 flex w-max max-w-[calc(100vw-5rem)] flex-wrap items-center gap-1 rounded-lg border border-neutral-200 bg-white p-2 shadow-sm" role="group" aria-label="PANEL">
      {modes.map(({mode,boundaries},index)=>{
        const allMatch=modesInUse.length?modesInUse.every(current=>current===mode):defaultMode===mode;
        const active=allMatch&&showBoundaries===boundaries;
        return <button key={index} type="button" aria-pressed={active} data-focus-panel-mode={mode??"closed"} data-focus-guides={mode==="view"?String(boundaries):undefined} onClick={()=>onChange(mode,boundaries)}
          className={"rounded border px-2 py-1 transition "+(active?"border-neutral-400 bg-neutral-100 text-neutral-800":"border-neutral-200 bg-white hover:bg-neutral-50 hover:text-neutral-800")}>{labels[index]}</button>;
      })}
      {<details className="basis-full border-t border-neutral-100 pt-1"><summary className="cursor-pointer px-1 py-1 text-neutral-500">{t("editor.options")}</summary><div className="mt-1 max-h-[40vh] w-full overflow-auto"><button type="button" aria-pressed={defaultMode==="edit"&&modesInUse.every(mode=>mode==="edit")} onClick={()=>onChange("edit",false)} className="mb-1 rounded border border-neutral-200 px-2 py-1 hover:bg-neutral-50">{labels[3]}</button>{settings}</div></details>}
    </div>
  </details>;
}
