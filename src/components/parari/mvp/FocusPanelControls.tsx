"use client";
import {useRef,type ReactNode} from "react";
import {useOutsideClick} from "@/components/parari/hooks/useOutsideClick";
import {usePreferredUiLocale} from "@/components/parari/settings/PreferredUiLocale";
import type {FocusPanelMode} from "@/lib/parari/ssot-v2/focusPanelModes";

const LABELS:Record<string,readonly [string,string,string]> = {
  ja:["WYSWYG表示","設計表示","領域表示"],
  en:["WYSWYG","Design","Panel boundaries"],
  ko:["WYSWYG 표시","설계 표시","영역 표시"],
  "zh-CN":["WYSWYG 显示","设计显示","显示边界"],
  "zh-TW":["WYSWYG 顯示","設計顯示","顯示邊界"],
  es:["WYSWYG","Diseño","Límites"],
  "pt-BR":["WYSWYG","Design","Limites"],
  de:["WYSWYG","Design","Panelgrenzen"],
  fr:["WYSWYG","Conception","Limites"],
  it:["WYSWYG","Progettazione","Contorni"],
};
const modes=[{mode:"view",guides:false,index:0},{mode:"view",guides:true,index:2},{mode:"edit",guides:false,index:1}] as const;

export function FocusPanelControls({locale,modesInUse,defaultMode,showBoundaries,onChange,settings}:{locale:string;modesInUse:readonly FocusPanelMode[];defaultMode:FocusPanelMode;showBoundaries:boolean;onChange:(mode:FocusPanelMode,guides?:boolean)=>void;settings?:ReactNode}) {
  const {t}=usePreferredUiLocale("ja");
  const labels=LABELS[locale]??LABELS.en;
  const detailsRef=useRef<HTMLDetailsElement>(null);
  useOutsideClick(detailsRef,()=>{if(detailsRef.current)detailsRef.current.open=false;});
  const renderMode=(mode:FocusPanelMode,index:number,guides:boolean)=>{
    const active=(modesInUse.length?modesInUse.every(current=>current===mode):defaultMode===mode)&&(mode==="edit"||showBoundaries===guides);
    return <button key={mode==="view"&&guides?"guides":mode} type="button" aria-pressed={active} data-focus-panel-mode={mode==="view"&&guides?"guides":mode} data-focus-guides={mode==="view"?String(showBoundaries):undefined} onClick={()=>onChange(mode,guides)}
      className={"rounded border px-2 py-1 transition "+(active?"border-neutral-400 bg-neutral-100 text-neutral-800":"border-neutral-200 bg-white hover:bg-neutral-50 hover:text-neutral-800")}>{labels[index]}</button>;
  };
  return <details ref={detailsRef} className="group/panel relative inline-flex min-w-0 text-xs text-neutral-500" data-focus-panel-controls>
    <summary className="inline-flex min-h-7 cursor-pointer list-none items-center gap-1 px-1 hover:text-neutral-800 [&::-webkit-details-marker]:hidden">
      <span aria-hidden="true" className="group-open/panel:hidden">▸</span><span aria-hidden="true" className="hidden group-open/panel:inline">▾</span><span>PANEL</span>
    </summary>
    <div className="absolute left-0 top-full z-40 flex w-max max-w-[calc(100vw-5rem)] flex-wrap items-center gap-1 rounded-lg border border-neutral-200 bg-white p-2 shadow-sm" role="group" aria-label="PANEL">
      {modes.map(({mode,index,guides})=>renderMode(mode,index,guides))}
      {settings&&<details className="basis-full border-t border-neutral-100 pt-1" data-focus-panel-options>
        <summary className="cursor-pointer px-1 py-1 text-neutral-500">{t("editor.options")}</summary>
        <div className="mt-1 max-h-[40vh] w-full space-y-1 overflow-auto">
          {settings}
        </div>
      </details>}
    </div>
  </details>;
}
