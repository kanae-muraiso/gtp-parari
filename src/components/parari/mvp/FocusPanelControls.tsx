"use client";
import {useRef,type ReactNode} from "react";
import {useOutsideClick} from "@/components/parari/hooks/useOutsideClick";
import {usePreferredUiLocale} from "@/components/parari/settings/PreferredUiLocale";
import type {FocusPanelMode} from "@/lib/parari/ssot-v2/focusPanelModes";

const LABELS:Record<string,readonly [string,string,string]> = {
  ja:["WYSWYG表示","設計表示","折りたたみ"],
  en:["WYSWYG","Design","Close all"],
  ko:["WYSWYG 표시","설계 표시","모두 닫기"],
  "zh-CN":["WYSWYG 显示","设计显示","全部折叠"],
  "zh-TW":["WYSWYG 顯示","設計顯示","全部收合"],
  es:["WYSWYG","Diseño","Cerrar todo"],
  "pt-BR":["WYSWYG","Design","Fechar tudo"],
  de:["WYSWYG","Design","Alle schließen"],
  fr:["WYSWYG","Conception","Tout fermer"],
  it:["WYSWYG","Progettazione","Chiudi tutto"],
};
const modes:readonly FocusPanelMode[]=["view","edit",null];

export function FocusPanelControls({locale,modesInUse,defaultMode,showBoundaries,onChange,settings:authoringSettings,foldInOptions=false}:{locale:string;modesInUse:readonly FocusPanelMode[];defaultMode:FocusPanelMode;showBoundaries:boolean;onChange:(mode:FocusPanelMode)=>void;settings?:ReactNode;foldInOptions?:boolean}) {
  const {t}=usePreferredUiLocale("ja");
  const labels=LABELS[locale]??LABELS.en;
  const detailsRef=useRef<HTMLDetailsElement>(null);
  useOutsideClick(detailsRef,()=>{if(detailsRef.current)detailsRef.current.open=false;});
  const renderMode=(mode:FocusPanelMode,index:number)=>{
    const active=modesInUse.length?modesInUse.every(current=>current===mode):defaultMode===mode;
    return <button key={mode??"closed"} type="button" aria-pressed={active} data-focus-panel-mode={mode??"closed"} data-focus-guides={mode==="view"?String(showBoundaries):undefined} onClick={()=>onChange(mode)}
      className={"rounded border px-2 py-1 transition "+(active?"border-neutral-400 bg-neutral-100 text-neutral-800":"border-neutral-200 bg-white hover:bg-neutral-50 hover:text-neutral-800")}>{labels[index]}</button>;
  };
  const settings=foldInOptions?<>{renderMode(null,2)}{authoringSettings}</>:authoringSettings;
  return <details ref={detailsRef} className="group/panel relative inline-flex min-w-0 text-xs text-neutral-500" data-focus-panel-controls>
    <summary className="inline-flex min-h-7 cursor-pointer list-none items-center gap-1 px-1 hover:text-neutral-800 [&::-webkit-details-marker]:hidden">
      <span aria-hidden="true" className="group-open/panel:hidden">▸</span><span aria-hidden="true" className="hidden group-open/panel:inline">▾</span><span>PANEL</span>
    </summary>
    <div className="absolute left-0 top-full z-40 flex w-max max-w-[calc(100vw-5rem)] flex-wrap items-center gap-1 rounded-lg border border-neutral-200 bg-white p-2 shadow-sm" role="group" aria-label="PANEL">
      {modes.map((mode,index)=>foldInOptions&&mode===null?null:renderMode(mode,index))}
      {settings&&<details className="basis-full border-t border-neutral-100 pt-1" data-focus-panel-options>
        <summary className="cursor-pointer px-1 py-1 text-neutral-500">{t("editor.options")}</summary>
        <div className="mt-1 max-h-[40vh] w-full space-y-1 overflow-auto">
          {settings}
        </div>
      </details>}
    </div>
  </details>;
}
