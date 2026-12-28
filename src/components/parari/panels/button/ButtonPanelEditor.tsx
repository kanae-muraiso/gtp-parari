"use client";
// 2026-12-21 JST — compact BUTTON design and link editing.
import { useEffect, useId, useState } from "react";
import type { PanelEditorProps } from "../panelDefinitionTypes";
import type { ButtonAlign, ButtonPanelData, ButtonWidth } from "./parseButtonPanel";
import { BUTTON_VARIANT_CLASSES, buttonWidthClass } from "./ButtonPanelRenderer";
import { serializeButtonPanel } from "./serializeButtonPanel";
import { usePreferredUiLocale } from "@/components/parari/settings/PreferredUiLocale";
import { BUTTON_COLORS, BUTTON_COLOR_HEX, BUTTON_SHAPES, BUTTON_SIZES, buttonDesignClasses, buttonDesignStyle, normalizeButtonDesign, type ButtonColor, type ButtonDesign, type ButtonShape, type ButtonSize } from "./buttonDesign";
import { buttonColorLabel, buttonDesignCopy } from "./buttonDesignCopy";
import { ButtonLinkControls } from "./ButtonLinkControls";
import {AccessLinkControls} from "@/components/parari/workSubscriptions/RegistrationLinkControls";
import {accessButtonCopy} from "@/lib/parari/workAccess/buttonCopy";
import { BUTTON_ICONS,normalizeButtonIcon } from "./buttonIcon";
import { ButtonIcon } from "./ButtonIcon";
import { buttonIconCopy } from "./buttonIconCopy";

const VARIANTS = ["", "dark", "primary", "green", "red", "amber", "outline", "light"] as const;
const ALIGNS = ["left", "center", "right"] as const;
const SELECT_CLASS = "min-w-0 w-full rounded-md border border-neutral-200 bg-white px-2 py-1.5 text-xs text-neutral-800";

export function ButtonPanelEditor({ data, onChangeRaw }: PanelEditorProps<ButtonPanelData>) {
  const {locale} = usePreferredUiLocale("ja");
  const copy = buttonDesignCopy[locale];
  const iconCopy = buttonIconCopy[locale];
  const id = useId();
  const [menu, setMenu] = useState<"design"|"link"|"access"|null>(null);
  const [draftData, setDraftData] = useState<ButtonPanelData>({...data, align:data.align??"left"});
  useEffect(() => { setDraftData({...data, align:data.align??"left"}); }, [data.raw]);
  const commit = (next: ButtonPanelData = draftData) => {
    const raw = serializeButtonPanel(next);
    if (raw !== data.raw) onChangeRaw?.(raw);
  };
  const update = (partial: Partial<ButtonPanelData>) => {
    const next = {...draftData, ...partial};
    setDraftData(next);
    commit(next);
  };
  const design = draftData.design;
  const icon = normalizeButtonIcon(draftData.icon);
  const changeDesign = (partial: Partial<ButtonDesign>) => update({design:normalizeButtonDesign({...design,...partial})});
  const variantLabels = [copy.standard,buttonColorLabel(copy,"black"),buttonColorLabel(copy,"blue"),buttonColorLabel(copy,"green"),buttonColorLabel(copy,"red"),buttonColorLabel(copy,"yellow"),copy.outline,copy.light];
  const buttonClass = BUTTON_VARIANT_CLASSES[(draftData.variant||"dark").toLowerCase()]??BUTTON_VARIANT_CLASSES.dark;
  const alignClass = draftData.align==="center" ? "justify-center" : draftData.align==="right" ? "justify-end" : "justify-start";
  const menuButton = "rounded border border-neutral-300 bg-white px-2 py-1 text-xs text-neutral-700 aria-expanded:bg-sky-50";

  function colorControl(field: "background"|"foreground"|"borderColor", label: string) {
    const color = design?.[field];
    return <label className="min-w-0 text-xs text-neutral-600">
      <span className="mb-1 block">{label}</span>
      <div className="flex items-center gap-1">
        <span aria-hidden="true" className="h-5 w-5 shrink-0 rounded border border-neutral-300" style={color?{backgroundColor:BUTTON_COLOR_HEX[color]}:undefined}>{!color?"／":""}</span>
        <select className={SELECT_CLASS} aria-label={label} value={color??""} onChange={e=>changeDesign({[field]:e.target.value as ButtonColor||undefined})}>
          <option value="">{field==="foreground"?copy.auto:copy.standard}</option>
          {BUTTON_COLORS.map(c=><option key={c} value={c}>{buttonColorLabel(copy,c)}</option>)}
        </select>
      </div>
    </label>;
  }
  return <div>
    <div className={"flex "+alignClass}>
      <div className={["inline-flex max-w-full min-w-0 items-center justify-center shadow-sm font-bold",buttonWidthClass(draftData.width),buttonDesignClasses(design),buttonClass,...(icon?["gap-2"]:[])].join(" ")} style={buttonDesignStyle(design)}>
        {icon&&draftData.iconPosition!=="right"&&<ButtonIcon name={icon}/>}
        <input
          aria-label={copy.label}
          value={draftData.label}
          onChange={e=>setDraftData(current=>({...current,label:e.target.value}))}
          onBlur={()=>commit()}
          style={{fontSize:"inherit",lineHeight:"inherit",fontWeight:"inherit",...((draftData.width??"auto")==="auto"?{width:Math.max(6,Array.from(draftData.label||copy.label).length)*1.15+"em"}:{})}}
          className="min-w-0 w-full border-0 bg-transparent p-0 text-center text-inherit outline-none placeholder:opacity-60"
          placeholder={copy.label}
        />
        {icon&&draftData.iconPosition==="right"&&<ButtonIcon name={icon}/>}
      </div>
    </div>
    <div className="mt-2 flex flex-wrap items-center gap-1.5" onKeyDown={e=>{if(e.key==="Escape"&&menu){e.stopPropagation();setMenu(null);}}}>
      <button type="button" className={menuButton} aria-expanded={menu==="design"} aria-controls={menu==="design"?id:undefined} onClick={()=>setMenu(menu==="design"?null:"design")}>{copy.design} <span aria-hidden="true">▾</span></button>
      <button type="button" className={menuButton} aria-expanded={menu==="link"} aria-controls={menu==="link"?id:undefined} onClick={()=>setMenu(menu==="link"?null:"link")}>{copy.link} <span aria-hidden="true">▾</span></button>
      <button type="button" className={menuButton} aria-expanded={menu==="access"} aria-controls={menu==="access"?id:undefined} onClick={()=>setMenu(menu==="access"?null:"access")}>{accessButtonCopy[locale].choose} <span aria-hidden="true">▾</span></button>
    </div>
    {menu&&<div id={id} className="mt-2 space-y-3 rounded-md border border-neutral-200 bg-white p-2" onKeyDown={e=>{if(e.key==="Escape"){e.stopPropagation();setMenu(null);}}}>
      {menu==="link"?<ButtonLinkControls locale={locale} url={draftData.url} target={draftData.target} onUrl={url=>update({url})} onTarget={target=>update({target})} onRegistration={(url,label)=>update({url,label,target:"same"})}/>:menu==="access"?<AccessLinkControls locale={locale} currentUrl={draftData.url} onChoose={(url,label)=>{update({url,label,target:"same"});setMenu(null);}}/>:<>
        <div role="group" aria-label={copy.preset}>
          <span className="mb-1 block text-xs text-neutral-600">{copy.preset}</span>
          <div className="flex flex-wrap gap-1.5">
            {VARIANTS.map((variant,i)=><button type="button" key={variant} aria-label={variantLabels[i]} title={variantLabels[i]} aria-pressed={(draftData.variant??"")===variant} onClick={()=>update({variant:variant||undefined,design:normalizeButtonDesign({...design,background:undefined,foreground:undefined,borderColor:undefined})})} className={"grid h-7 w-9 place-items-center rounded-md border border-neutral-200 "+(BUTTON_VARIANT_CLASSES[variant||"dark"]??BUTTON_VARIANT_CLASSES.dark)+((draftData.variant??"")===variant?" ring-2 ring-neutral-400 ring-offset-1":"")}>{(draftData.variant??"")===variant?"✓":""}</button>)}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          <label className="min-w-0 text-xs text-neutral-600"><span className="mb-1 block">{copy.width}</span><select className={SELECT_CLASS} value={draftData.width??"auto"} onChange={e=>update({width:e.target.value as ButtonWidth})}>{["auto","25","50","75","100"].map(w=><option key={w} value={w}>{w==="auto"?copy.auto:w+"%"}</option>)}</select></label>
          <label className="min-w-0 text-xs text-neutral-600"><span className="mb-1 block">{copy.align}</span><select className={SELECT_CLASS} value={draftData.align} onChange={e=>update({align:e.target.value as ButtonAlign})}>{ALIGNS.map((a,i)=><option key={a} value={a}>{copy.aligns[i]}</option>)}</select></label>
          <label className="min-w-0 text-xs text-neutral-600"><span className="mb-1 block">{copy.shape}</span><select className={SELECT_CLASS} value={design?.shape??"pill"} onChange={e=>changeDesign({shape:e.target.value as ButtonShape})}>{BUTTON_SHAPES.map((s,i)=><option key={s} value={s}>{copy.shapes[i]}</option>)}</select></label>
          <label className="min-w-0 text-xs text-neutral-600"><span className="mb-1 block">{copy.height}</span><select className={SELECT_CLASS} value={design?.height??"medium"} onChange={e=>changeDesign({height:e.target.value as ButtonSize})}>{BUTTON_SIZES.map((s,i)=><option key={s} value={s}>{copy.sizes[i]}</option>)}</select></label>
          <label className="min-w-0 text-xs text-neutral-600"><span className="mb-1 block">{copy.textSize}</span><select className={SELECT_CLASS} value={design?.textSize??"medium"} onChange={e=>changeDesign({textSize:e.target.value as ButtonSize})}>{BUTTON_SIZES.map((s,i)=><option key={s} value={s}>{copy.sizes[i]}</option>)}</select></label>
        </div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          {colorControl("background",copy.background)}
          {colorControl("foreground",copy.foreground)}
          {colorControl("borderColor",copy.border)}
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          <label className="min-w-0 text-xs text-neutral-600"><span className="mb-1 block">{iconCopy[0]}</span><div className="flex items-center gap-1">
            {icon&&<span className="flex h-5 w-5 shrink-0 items-center justify-center text-neutral-700"><ButtonIcon name={icon}/></span>}
            <select className={SELECT_CLASS} value={icon??""} onChange={e=>{const next=normalizeButtonIcon(e.target.value);update({icon:next,...(!next?{iconPosition:undefined}:{})});}}>
              <option value="">{iconCopy[1]}</option>
              {BUTTON_ICONS.map((name,i)=><option key={name} value={name}>{iconCopy[5][i]}</option>)}
            </select>
          </div></label>
          {icon&&<label className="min-w-0 text-xs text-neutral-600"><span className="mb-1 block">{iconCopy[2]}</span><select className={SELECT_CLASS} value={draftData.iconPosition??"left"} onChange={e=>update({iconPosition:e.target.value==="right"?"right":undefined})}><option value="left">{iconCopy[3]}</option><option value="right">{iconCopy[4]}</option></select></label>}
        </div>
        {design&&<button type="button" className="text-xs text-neutral-600 underline" onClick={()=>update({design:undefined})}>{copy.reset}</button>}
      </>}
    </div>}
  </div>;
}
