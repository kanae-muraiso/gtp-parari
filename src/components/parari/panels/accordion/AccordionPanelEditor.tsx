"use client";
// 2026-12-22 JST — keep body editable; initial open state is for the reader only.
import {useEffect,useRef,useState} from "react";
import {usePreferredUiLocale} from "@/components/parari/settings/PreferredUiLocale";
import {variantClasses} from "@/components/parari/reader/SsotBlockRenderer";
import type {SsotVariant} from "@/lib/parari/parseSsotBlocks";
import type {PanelEditorProps} from "../panelDefinitionTypes";
import {RichTextField} from "../richText/RichTextField";
import {noticeDesignCopy} from "../notice/noticeDesignCopy";
import {NOTICE_SIZES,NOTICE_ALIGNS,noticeFontSize} from "../notice/noticeDesign";
import {buttonColorLabel,buttonDesignCopy} from "../button/buttonDesignCopy";
import {LEGACY_UI_VARIANTS,linksAccordionCopy} from "../shared/linksAccordionCopy";
import {accordionTitleStyle,normalizeAccordionDesign,type AccordionDesign} from "./accordionDesign";
import type {AccordionPanelData} from "./parseAccordionPanel";
import {serializeAccordionPanel} from "./serializeAccordionPanel";

const field="min-w-0 w-full rounded-md border border-neutral-200 bg-white px-2 py-1.5 text-xs text-neutral-800";
export function AccordionPanelEditor({data,onChangeRaw}:PanelEditorProps<AccordionPanelData>){
 const {locale}=usePreferredUiLocale("ja"),copy=linksAccordionCopy[locale],noticeCopy=noticeDesignCopy[locale],buttons=buttonDesignCopy[locale];
 const [draft,setDraft]=useState(data),ref=useRef(data);
 useEffect(()=>{ref.current=data;setDraft(data);},[data.raw]);
 const update=(patch:Partial<AccordionPanelData>,save=true)=>{
   const next={...ref.current,...patch};ref.current=next;setDraft(next);
   const raw=serializeAccordionPanel(next);
   if(save&&raw!==data.raw)onChangeRaw?.(raw);
 };
 const design=normalizeAccordionDesign(draft.design);
 const patchDesign=(patch:Partial<AccordionDesign>)=>update({design:normalizeAccordionDesign({...ref.current.design,...patch})});
 const header=draft.headerVariant&&Object.hasOwn(variantClasses,draft.headerVariant)?variantClasses[draft.headerVariant as SsotVariant]:variantClasses.primary;
 const body=draft.bodyVariant&&Object.hasOwn(variantClasses,draft.bodyVariant)?variantClasses[draft.bodyVariant as SsotVariant]:variantClasses.light;
 const variantLabels=[buttons.standard,...["blue","gray","green","red","yellow","blue","white","black"].map(c=>buttonColorLabel(buttons,c))];variantLabels[6]=buttonColorLabel(buttons,"blue")+" / "+buttons.light;
 const select=(label:string,value:string,options:readonly string[],labels:readonly string[],set:(v:string)=>void)=><label className="min-w-0 text-xs text-neutral-600"><span className="mb-1 block">{label}</span><select aria-label={label} className={field} value={value} onChange={e=>set(e.target.value)}>{options.map((v,i)=><option key={v} value={v}>{labels[i]}</option>)}</select></label>;
 return <div className="overflow-hidden">
   <div className={"flex items-center gap-3 px-4 py-3 "+header.bg}>
     <input aria-label={copy[15]} value={draft.title} onChange={e=>update({title:e.target.value},false)} onBlur={e=>update({title:e.currentTarget.value})} placeholder={copy[15]} className={"min-w-0 flex-1 border-0 bg-transparent p-0 text-sm font-semibold outline-none "+header.text} style={accordionTitleStyle(design)}/>
     <span aria-hidden="true" className={"shrink-0 text-xs "+header.text}>▲</span>
   </div>
   <div className={"border-t px-4 py-3 "+body.border+" "+body.softBg}>
     <RichTextField value={draft.body} onChange={v=>update({body:v})} placeholder={copy[16]} minHeightClassName="min-h-[96px]" contentFontSize={noticeFontSize(design?.textSize,14)} borderless/>
   </div>
   <details className="mt-2 text-xs text-neutral-600">
     <summary className="cursor-pointer select-none font-bold">{noticeCopy[0]}</summary>
     <div className="mt-2 grid grid-cols-2 gap-2 rounded-md border border-neutral-200 bg-white p-2 sm:grid-cols-3">
       {select(copy[13],draft.headerVariant??"",LEGACY_UI_VARIANTS,variantLabels,v=>update({headerVariant:v||undefined}))}
       {select(copy[14],draft.bodyVariant??"",LEGACY_UI_VARIANTS,variantLabels,v=>update({bodyVariant:v||undefined}))}
       {select(noticeCopy[1],design?.titleSize??"100",NOTICE_SIZES,NOTICE_SIZES.map(v=>v+"%"),v=>patchDesign({titleSize:v as AccordionDesign["titleSize"]}))}
       {select(noticeCopy[2],design?.textSize??"100",NOTICE_SIZES,NOTICE_SIZES.map(v=>v+"%"),v=>patchDesign({textSize:v as AccordionDesign["textSize"]}))}
       {select(noticeCopy[3],design?.align??"left",NOTICE_ALIGNS,noticeCopy.slice(4,7),v=>patchDesign({align:v as AccordionDesign["align"]}))}
       {select(copy[10],design?.open?"open":"closed",["closed","open"],[copy[11],copy[12]],v=>patchDesign({open:v==="open"?true:undefined}))}
       <button type="button" className="col-span-2 text-left underline" onClick={()=>update({design:undefined,headerVariant:undefined,bodyVariant:undefined})}>{buttons.reset}</button>
     </div>
   </details>
 </div>;
}
