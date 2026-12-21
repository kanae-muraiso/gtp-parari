"use client";
// 2026-12-22 JST — compact touch-friendly link editing, using existing work picker.
import {useEffect,useRef,useState} from "react";
import type {PanelEditorProps} from "../panelDefinitionTypes";
import {usePreferredUiLocale} from "@/components/parari/settings/PreferredUiLocale";
import {variantClasses} from "@/components/parari/reader/SsotBlockRenderer";
import {buttonColorLabel,buttonDesignCopy} from "../button/buttonDesignCopy";
import {buttonLinkCopy} from "../button/buttonLinkCopy";
import {ButtonWorkPicker} from "../button/ButtonWorkPicker";
import {BUTTON_COLORS,BUTTON_COLOR_HEX,BUTTON_SHAPES,BUTTON_SIZES,type ButtonColor} from "../button/buttonDesign";
import {LEGACY_UI_VARIANTS,linksAccordionCopy} from "../shared/linksAccordionCopy";
import {linkItemClass,linksGroupClass,linksItemStyle,normalizeLinksDesign,normalizeLinksUrlDraft,safeLinksUrl,type LinksDesign} from "./linksDesign";
import type {LinksPanelData,LinksPanelItem} from "./parseLinksPanel";
import {serializeLinksPanel} from "./serializeLinksPanel";
import type {SsotVariant} from "@/lib/parari/parseSsotBlocks";

const field="min-w-0 w-full rounded-md border border-neutral-200 bg-white px-2 py-1.5 text-xs text-neutral-800";
const smallButton="rounded border border-neutral-300 bg-white px-2 py-1.5 text-xs text-neutral-700 disabled:opacity-30";
export function LinksPanelEditor({data,onChangeRaw}:PanelEditorProps<LinksPanelData>){
 const {locale}=usePreferredUiLocale("ja"),copy=linksAccordionCopy[locale],designCopy=buttonDesignCopy[locale],linkCopy=buttonLinkCopy[locale];
 const [draft,setDraft]=useState(data),ref=useRef(data);
 const [active,setActive]=useState<number|null>(null),[picker,setPicker]=useState(false),[urlDraft,setUrlDraft]=useState("");
 useEffect(()=>{ref.current=data;setDraft(data);setActive(current=>current!==null&&current<data.items.length?current:null);},[data.raw]);
 useEffect(()=>{if(active!==null)setUrlDraft(data.items[active]?.url??"");},[active,data.items[active??-1]?.url]);
 const update=(partial:Partial<LinksPanelData>,save=true)=>{
   const next={...ref.current,...partial};ref.current=next;setDraft(next);
   const raw=serializeLinksPanel(next);
   if(save&&raw!==data.raw)onChangeRaw?.(raw);
 };
 const updateItem=(i:number,partial:Partial<LinksPanelItem>,save=true)=>update({items:ref.current.items.map((item,index)=>index===i?{...item,...partial}:item)},save);
 const design=normalizeLinksDesign(draft.design);
 const patchDesign=(patch:Partial<LinksDesign>)=>update({design:normalizeLinksDesign({...ref.current.design,...patch})});
 const variant=draft.variant&&Object.hasOwn(variantClasses,draft.variant)?variantClasses[draft.variant as SsotVariant]:variantClasses.primary;
 const variantLabels=[designCopy.standard,...["blue","gray","green","red","yellow","blue","white","black"].map(c=>buttonColorLabel(designCopy,c))];variantLabels[6]=buttonColorLabel(designCopy,"blue")+" / "+designCopy.light;
 const normalized=normalizeLinksUrlDraft(urlDraft),invalid=normalized===null;
 const setLink=(i:number)=>{
   if(active===i){setActive(null);setPicker(false);return;}
   setActive(i);setUrlDraft(ref.current.items[i]?.url??"");setPicker(false);
 };
 const move=(i:number,step:-1|1)=>{
   const items=[...ref.current.items],next=i+step;if(next<0||next>=items.length)return;
   [items[i],items[next]]=[items[next],items[i]];update({items});setActive(next);
 };
 const add=()=>{
   const i=ref.current.items.length;
   update({items:[...ref.current.items,{label:copy[5],url:""}]});
   setActive(i);setUrlDraft("");setPicker(false);
 };
 const commitUrl=()=>{if(active!==null&&normalized!==null&&normalized!==ref.current.items[active]?.url)updateItem(active,{url:normalized});};
 const select=(label:string,value:string,choices:readonly string[],labels:readonly string[],change:(v:string)=>void)=><label className="min-w-0 text-xs text-neutral-600"><span className="mb-1 block">{label}</span><select aria-label={label} className={field} value={value} onChange={e=>change(e.target.value)}>{choices.map((v,i)=><option key={v} value={v}>{labels[i]}</option>)}</select></label>;
 const color=(key:"background"|"foreground"|"borderColor",label:string)=><label className="min-w-0 text-xs text-neutral-600"><span className="mb-1 block">{label}</span><div className="flex items-center gap-1"><span aria-hidden="true" className="h-5 w-5 shrink-0 rounded border border-neutral-300" style={design?.[key]?{backgroundColor:BUTTON_COLOR_HEX[design[key]]}:undefined}/><select aria-label={label} className={field} value={design?.[key]??""} onChange={e=>patchDesign({[key]:e.target.value as ButtonColor||undefined})}><option value="">{designCopy.standard}</option>{BUTTON_COLORS.map(c=><option key={c} value={c}>{buttonColorLabel(designCopy,c)}</option>)}</select></div></label>;
 return <div>
   <div className={linksGroupClass(design)}>
     {draft.items.map((item,index)=><div key={index} className="flex max-w-full min-w-0 items-center gap-1">
       <div className={linkItemClass(design)+" "+(design?.layout==="text"?variant.text:variant.buttonOutline)} style={linksItemStyle(design)}>
         <input aria-label={copy[5]+" "+(index+1)} value={item.label} onChange={e=>updateItem(index,{label:e.target.value.replaceAll("|","｜")},false)} onBlur={e=>updateItem(index,{label:e.currentTarget.value.replaceAll("|","｜")})}
           className="min-w-0 max-w-full border-0 bg-transparent p-0 text-inherit outline-none" style={{width:Math.max(4,Math.min(23,Array.from(item.label||copy[5]).length)*1.05)+"em"}} placeholder={copy[5]}/>
       </div>
       <button type="button" aria-label={copy[6]+" "+(index+1)} aria-expanded={active===index} onClick={()=>setLink(index)} className={smallButton}>⋯</button>
     </div>)}
   </div>
   {active!==null&&draft.items[active]&&<div className="mt-2 space-y-2 rounded-md border border-neutral-200 bg-white p-2" onKeyDown={e=>{if(e.key==="Escape"){e.stopPropagation();setActive(null);setPicker(false);}}}>
     <label className="block text-xs text-neutral-600"><span className="mb-1 block">{linkCopy[1]} — {draft.items[active].label}</span>
       <input aria-label={linkCopy[1]} value={urlDraft} inputMode="url" placeholder="https://..." aria-invalid={invalid} className={field+" aria-invalid:border-rose-400"} onChange={e=>setUrlDraft(e.target.value)} onBlur={commitUrl} onKeyDown={e=>{if(e.key==="Enter"){e.preventDefault();e.currentTarget.blur();}}}/>
     </label>
     {invalid&&<p role="alert" className="text-xs text-rose-700">{linkCopy[19]}</p>}
     <div className="flex flex-wrap items-center gap-1">
       <button type="button" className={smallButton} aria-expanded={picker} onClick={()=>setPicker(v=>!v)}>{linkCopy[7]} ▾</button>
       {!invalid&&safeLinksUrl(draft.items[active].url)&&normalized===safeLinksUrl(draft.items[active].url)&&<a className="text-xs text-sky-700 underline" href={safeLinksUrl(draft.items[active].url)??undefined} target="_blank" rel="noopener noreferrer">{linkCopy[20]}</a>}
       <button type="button" className={smallButton} disabled={active===0} aria-label={copy[8]} onClick={()=>move(active,-1)}>←</button>
       <button type="button" className={smallButton} disabled={active===draft.items.length-1} aria-label={copy[9]} onClick={()=>move(active,1)}>→</button>
       <button type="button" className={smallButton} onClick={()=>{update({items:ref.current.items.filter((_,i)=>i!==active)});setActive(null);setPicker(false);}}>{copy[7]}</button>
     </div>
     {picker&&<ButtonWorkPicker locale={locale} onChoose={url=>{setUrlDraft(url);updateItem(active,{url});setPicker(false);}}/>}
   </div>}
   <div className="mt-2 flex flex-wrap items-start gap-2">
     <button type="button" className={smallButton} onClick={add}>＋ {copy[4]}</button>
     <details className="min-w-0 max-w-full flex-1 text-xs text-neutral-600">
       <summary className="cursor-pointer select-none py-1.5">{designCopy.design} ▾</summary>
       <div className="mt-2 grid grid-cols-2 gap-2 rounded-md border border-neutral-200 bg-white p-2 sm:grid-cols-3">
        {select(copy[0],design?.layout??"",["","vertical","text"],copy.slice(1,4),v=>patchDesign({layout:v as LinksDesign["layout"]||undefined}))}
        {select(designCopy.align,design?.align??"left",["left","center","right"],designCopy.aligns,v=>patchDesign({align:v as LinksDesign["align"]}))}
        {select(designCopy.textSize,design?.size??"medium",BUTTON_SIZES,designCopy.sizes,v=>patchDesign({size:v as LinksDesign["size"]}))}
        {design?.layout!=="text"&&select(designCopy.shape,design?.shape??"pill",BUTTON_SHAPES,designCopy.shapes,v=>patchDesign({shape:v as LinksDesign["shape"]}))}
        {select(designCopy.preset,draft.variant??"",LEGACY_UI_VARIANTS,variantLabels,v=>update({variant:v||undefined,design:normalizeLinksDesign({...design,background:undefined,foreground:undefined,borderColor:undefined})}))}
        {select(copy[18],design?.target??"new",["new","same"],[linkCopy[5],linkCopy[6]],v=>patchDesign({target:v==="same"?"same":undefined}))}
        {design?.layout!=="text"&&color("background",designCopy.background)}
        {color("foreground",designCopy.foreground)}
        {design?.layout!=="text"&&color("borderColor",designCopy.border)}
        <button type="button" className="col-span-2 text-left underline" onClick={()=>update({design:undefined,variant:undefined})}>{designCopy.reset}</button>
       </div>
     </details>
   </div>
 </div>;
}
