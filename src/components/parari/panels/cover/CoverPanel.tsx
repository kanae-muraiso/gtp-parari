// src/components/parari/panels/cover/CoverPanel.tsx
// 2026-12-16 JST — PART: One cover content renderer for design, WYSIWYG and reader.
"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { PanelEditorProps, PanelRendererProps } from "../panelDefinitionTypes";
import { ImagePanelEditor } from "../image/ImagePanelEditor";
import { PARARI_STOCK_GALLERY } from "../image/stockImageGallery";
import { parseImagePanel } from "../image/parseImagePanel";
import { safeParariUrl } from "@/lib/parari/security/safeParariUrl";
import { applyCoverPreset, COVER_ALIGNS, COVER_FONTS, COVER_KEYS, COVER_LABELS, COVER_LAYOUTS, COVER_POSITIONS, COVER_PRESETS, serializeCoverPanel, type CoverKey, type CoverLettering, type CoverPanelData, type CoverPreset, type CoverPosition } from "./coverSsot";

const positionLabels: Record<CoverPosition,string> = { above:"写真の上",top:"写真内・上",middle:"写真内・中央",bottom:"写真内・下",below:"写真の下",hidden:"非表示" };

export function CoverDisplay({data}:{data:CoverPanelData}) {
  if(!data.valid) return <div className="text-sm text-neutral-500">COVERの記法を確認してください。</div>;
  const layout=COVER_LAYOUTS[data.preset];
  const image=safeParariUrl(data.coverImage,"image");
  const zones = (position:CoverPosition) => layout.order.filter(key=>data.lettering[key].position===position && data[key].trim());
  const renderKeys=(keys:CoverKey[], overlay=false)=>keys.map(key=>{
    const font=data.lettering[key];
    const style:CSSProperties={
      // Scale with the cover area rather than viewport, including narrow PANEL widths.
      fontSize:`clamp(10px, ${font.size/4.8}cqw, ${font.size*1.6}px)`,
      fontFamily:font.font === "serif" ? "serif" : "sans-serif",
      fontWeight:key==="title"||key==="feature" ? 700:400,
      textAlign:font.align,
      overflowWrap:"anywhere",
      lineHeight:1.2,
      ...(overlay?{color:"#fff",textShadow:"0 1px 6px rgba(0,0,0,.8)"}:{})
    };
    return <div key={key} data-cover-field={key} style={style}>{data[key]}</div>;
  });
  const group = (position:CoverPosition, overlay=false) => {
    const keys=zones(position);
    return keys.length?<div data-cover-zone={position} className={overlay?"relative z-10 space-y-2":"space-y-2"}>{renderKeys(keys,overlay)}</div>:null;
  };
  const photoMinHeight=layout.height/4.8+"cqw";
  const arc="arch" in layout && layout.arch;
  return <section aria-label="表紙" data-cover-preset={data.preset} className="w-full" style={{containerType:"inline-size"}}>
    <div className="space-y-3">
      {group("above")}
      {image ? <div className="relative isolate mx-auto overflow-hidden" style={{width:layout.width/4.8+"%",minHeight:photoMinHeight,borderRadius:arc?"50% 50% 0 0 / 45% 45% 0 0":undefined}}>
        <img src={image} alt="" className="absolute inset-0 -z-20 h-full w-full object-cover" />
        {(zones("top").length>0||zones("middle").length>0||zones("bottom").length>0)&&<div aria-hidden className="absolute inset-0 -z-10 bg-black/25"/>}
        <div className="relative flex flex-col gap-2" style={{minHeight:photoMinHeight,padding:arc?"12% 8% 5%":"4%"}}>
          <div className="flex-1">{group("top",true)}</div>
          {group("middle",true)}
          <div className="flex flex-1 flex-col justify-end">{group("bottom",true)}</div>
        </div>
      </div>:<>{group("top")}{group("middle")}{group("bottom")}</>}
      {group("below")}
    </div>
  </section>;
}

export function CoverPanelRenderer({data}:PanelRendererProps<CoverPanelData>) {
  return <CoverDisplay data={data}/>;
}

export function CoverPanelEditor({block,data,onChangeRaw}:PanelEditorProps<CoverPanelData>) {
  const [draft,setDraft]=useState(data);
  const current=useRef(data);
  const updated=useRef(onChangeRaw);
  updated.current=onChangeRaw;
  useEffect(()=>{current.current=data;setDraft(data);},[block.raw]);
  function change(next:CoverPanelData,commit=true) {
    current.current=next;
    setDraft(next);
    if(commit)updated.current?.(serializeCoverPanel(next));
  }
  function patchStyle(key:CoverKey, part:Partial<CoverLettering>) {
    const next=current.current;
    change({...next,lettering:{...next.lettering,[key]:{...next.lettering[key],...part}}});
  }
  if(!data.valid) return <CoverDisplay data={data}/>;
  const imageBlock={...block,tag:"IMAGE",variant:undefined,raw:"[IMAGE]\nurl: "+draft.coverImage};
  const imageData=parseImagePanel(imageBlock.raw,imageBlock);
  const controlClass="min-w-0 w-full rounded-lg border border-neutral-200 bg-white px-2 py-1.5 text-xs";
  return <div className="space-y-4">
    <label className="block text-xs text-neutral-600">表紙のデザイン
      <select className={controlClass+" mt-1"} value={draft.preset} onChange={e=>change(applyCoverPreset(current.current,e.target.value as CoverPreset))}>
        {COVER_PRESETS.map(id=><option key={id} value={id}>{COVER_LAYOUTS[id].label}</option>)}
      </select>
    </label>
    <CoverDisplay data={draft}/>
    <details className="rounded-lg border border-neutral-200 p-3">
      <summary className="cursor-pointer text-sm">表紙画像</summary>
      <div className="mt-2"><ImagePanelEditor block={imageBlock} data={imageData} sourceOnly stockGallery={PARARI_STOCK_GALLERY} onChangeRaw={nextRaw=>change({...current.current,coverImage:parseImagePanel(nextRaw,imageBlock).url})}/></div>
    </details>
    <div className="space-y-3">
      {COVER_KEYS.map(key=>{
        const style=draft.lettering[key];
        const name=COVER_LABELS[key];
        return <div className="space-y-2 border-t border-neutral-100 pt-2" key={key}>
          <label className="block text-xs font-semibold text-neutral-600">{name}
            <input className={controlClass+" mt-1 font-normal"} value={draft[key]} onChange={e=>change({...current.current,[key]:e.target.value},false)} onBlur={()=>{if(current.current[key]!==data[key])change(current.current);}}/>
          </label>
          <details>
            <summary className="cursor-pointer text-xs text-neutral-600">{name}の書式・位置</summary>
            <div className="mt-2 grid grid-cols-2 gap-2 text-xs text-neutral-600">
              <label>文字サイズ <span className="tabular-nums">{style.size}</span>
                <select aria-label={name+"の文字サイズ"} className={controlClass} value={style.size} onChange={e=>patchStyle(key,{size:Number(e.target.value)})}>
                  {Array.from({length:53},(_,i)=>i+12).map(n=><option key={n} value={n}>{n}</option>)}
                </select>
              </label>
              <label>書体
                <select aria-label={name+"の書体"} className={controlClass} value={style.font} onChange={e=>patchStyle(key,{font:e.target.value as CoverLettering["font"]})}>
                  {COVER_FONTS.map(font=><option key={font} value={font}>{font==="serif"?"明朝":"ゴシック"}</option>)}
                </select>
              </label>
              <label>位置
                <select aria-label={name+"の位置"} className={controlClass} value={style.position} onChange={e=>patchStyle(key,{position:e.target.value as CoverPosition})}>
                  {COVER_POSITIONS.map(position=><option key={position} value={position}>{positionLabels[position]}</option>)}
                </select>
              </label>
              <label>揃え
                <select aria-label={name+"の揃え"} className={controlClass} value={style.align} onChange={e=>patchStyle(key,{align:e.target.value as CoverLettering["align"]})}>
                  {COVER_ALIGNS.map(align=><option key={align} value={align}>{align==="left"?"左":align==="center"?"中央":"右"}</option>)}
                </select>
              </label>
            </div>
          </details>
        </div>;
      })}
    </div>
  </div>;
}
