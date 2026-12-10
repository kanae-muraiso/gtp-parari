"use client";
import { useEffect, useRef, useState } from "react";
import { defaultOverlay, type OverlaySettings, type OverlayLayer } from "./imageTextComposition";

const FONTS: Record<OverlayLayer["font"],string> = {
  sans: "400", serif: "400", italic: "italic 400", bold: "700",
};
const LABELS = ["補助見出し（上）","メイン見出し","説明文（下）"];
function fontFor(layer: OverlayLayer, px:number) {
  const family = layer.font === "serif" || layer.font === "italic" ? 'Georgia,"Yu Mincho","Hiragino Mincho ProN",serif' : 'Arial,"Hiragino Kaku Gothic ProN","Yu Gothic",sans-serif';
  return FONTS[layer.font]+" "+px+"px "+family;
}
function wrap(ctx:CanvasRenderingContext2D,text:string,maxWidth:number) {
  const lines:string[]=[];
  for (const paragraph of text.replace(/\r\n?/g,"\n").split("\n")) {
    let line="";
    // Break on words when possible, but also support Japanese and long unbroken strings.
    for (const token of paragraph.match(/\S+\s*|\s+/gu) ?? []) {
      if (line && ctx.measureText(line+token).width>maxWidth) {lines.push(line.trimEnd());line="";}
      if (ctx.measureText(token).width<=maxWidth) {line+=token;continue;}
      for (const ch of Array.from(token)) {
        if (line && ctx.measureText(line+ch).width>maxWidth) {lines.push(line.trimEnd());line="";}
        line+=ch;
      }
    }
    lines.push(line.trimEnd());
  }
  return lines;
}
function draw(canvas:HTMLCanvasElement,image:HTMLImageElement,settings:OverlaySettings) {
  const scale=Math.min(1,1200/Math.max(image.naturalWidth,image.naturalHeight));
  canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));
  canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));
  const w=canvas.width,h=canvas.height, ctx=canvas.getContext("2d");
  if (!ctx) throw new Error("画像を描画できませんでした。");
  ctx.fillStyle="#ffffff";ctx.fillRect(0,0,w,h);ctx.drawImage(image,0,0,w,h);
  if (settings.shade>0) {ctx.fillStyle="rgba(0,0,0,"+settings.shade/100+")";ctx.fillRect(0,0,w,h);}
  const layers=settings.layers.filter(l=>l.text.trim());
  if (!layers.length) return true;
  const margin=Math.max(1,Math.min(w,h)*0.07);
  const maxWidth=Math.max(1,w-margin*2), available=Math.max(1,h-margin*2);
  const gap=Math.max(1,Math.min(w,h)*0.025);
  let shrink=1;
  function measure() {
    return layers.map(layer=>{
      const px=Math.max(1,w*layer.size/100*shrink);
      ctx!.font=fontFor(layer,px);
      const lines=wrap(ctx!,layer.text.trim(),maxWidth);
      return {layer,px,lines,lineHeight:px*1.3};
    });
  }
  let measured=measure();
  const total=()=>measured.reduce((a,l)=>a+l.lines.length*l.lineHeight,0)+gap*(measured.length-1);
  for(let i=0;i<32&&total()>available;i++){shrink*=0.9;measured=measure();}
  if(total()>available || measured.some(l=>l.px<Math.max(3,w*0.012))) return false;
  let top=margin+(available-total())*settings.position/100;
  const x=settings.align==="left"?margin:settings.align==="right"?w-margin:w/2;
  ctx.textAlign=settings.align;ctx.textBaseline="middle";
  for(const l of measured) {
    ctx.font=fontFor(l.layer,l.px);
    ctx.fillStyle=l.layer.color;
    for(const line of l.lines){ctx.fillText(line,x,top+l.lineHeight/2,maxWidth);top+=l.lineHeight;}
    top+=gap;
  }
  return true;
}
export function ImageTextDialog({sourceUrl,initial,onClose,onSave,onRemove}:{
  sourceUrl:string; initial?:OverlaySettings; onClose:()=>void;
  onSave:(blob:Blob,settings:OverlaySettings)=>Promise<void>; onRemove?:()=>void;
}) {
  const canvas=useRef<HTMLCanvasElement|null>(null);
  const [image,setImage]=useState<HTMLImageElement|null>(null);
  const [settings,setSettings]=useState<OverlaySettings>(()=>initial??defaultOverlay());
  const [error,setError]=useState("");
  const [fits,setFits]=useState(true);
  const [saving,setSaving]=useState(false);
  useEffect(()=>{
    let active=true;
    const img=new Image();img.crossOrigin="anonymous";
    img.onload=()=>{if(active)setImage(img);};
    img.onerror=()=>{if(active)setError("元画像を読み込めません。外部画像の場合はマイ画像から選択してください。");};
    img.src=sourceUrl;
    return()=>{active=false;img.onload=null;img.onerror=null;};
  },[sourceUrl]);
  useEffect(()=>{
    if(!image||!canvas.current)return;
    try{setFits(draw(canvas.current,image,settings));}
    catch{setFits(false);setError("画像を描画できませんでした。");}
  },[image,settings]);
  function changeLayer(i:number,partial:Partial<OverlayLayer>){
    setSettings(s=>({...s,layers:s.layers.map((l,j)=>i===j?{...l,...partial}:l)}));
  }
  async function save(){
    if(!image||saving||!fits||!settings.layers.some(l=>l.text.trim()))return;
    setSaving(true);setError("");
    try {
      const output=document.createElement("canvas");
      if(!draw(output,image,settings))throw new Error("文字を減らすかサイズを小さくしてください。");
      const blob=await new Promise<Blob>((resolve,reject)=>output.toBlob(b=>b?resolve(b):reject(new Error("画像を生成できませんでした。")),"image/jpeg",0.90));
      await onSave(blob,settings);
    }catch(e){setError(e instanceof Error?e.message:"画像を保存できませんでした。");}
    finally{setSaving(false);}
  }
  return <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/50 p-3">
    <section role="dialog" aria-modal="true" aria-label="画像に文字を入れる" className="max-h-[92dvh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-4 shadow-xl">
      <div className="flex items-center justify-between gap-2"><h2 className="text-base font-bold">画像に文字を入れる</h2><button type="button" onClick={onClose} disabled={saving} className="rounded-full border px-3 py-1 text-sm">閉じる</button></div>
      <p className="my-2 text-xs text-neutral-500">元画像を残し、文字入り画像を別ファイルとして保存します。</p>
      <div className="sticky top-0 z-10 my-2 flex min-h-[80px] items-center justify-center rounded-lg bg-neutral-100 p-2">
        {image?<canvas ref={canvas} aria-label="文字入り画像プレビュー" className="max-h-[32vh] max-w-full object-contain"/>:!error?<p className="text-xs text-neutral-500">画像を読み込んでいます…</p>:null}
      </div>
      <fieldset disabled={saving} className="space-y-3">
        {settings.layers.map((l,i)=><div key={i} className="rounded-xl border border-neutral-200 p-3">
          <label className="block text-xs font-semibold">{LABELS[i]}<textarea rows={i===2?2:1} maxLength={240} value={l.text} onChange={e=>changeLayer(i,{text:e.target.value})} className="mt-1 w-full rounded-lg border border-neutral-200 p-2 text-sm font-normal" placeholder={LABELS[i]}/></label>
          <div className="mt-2 flex flex-wrap items-center gap-3 text-xs">
            <label className="flex items-center gap-1">書体<select value={l.font} onChange={e=>changeLayer(i,{font:e.target.value as OverlayLayer["font"]})} className="rounded border p-1"><option value="sans">標準</option><option value="serif">明朝・セリフ</option><option value="italic">斜体</option><option value="bold">太字</option></select></label>
            <label className="flex items-center gap-1">文字色<input type="color" value={l.color} onChange={e=>changeLayer(i,{color:e.target.value})}/></label>
            <label className="flex flex-1 items-center gap-2">サイズ<input className="min-w-16 flex-1" type="range" min={2} max={20} step={0.5} value={l.size} onChange={e=>changeLayer(i,{size:Number(e.target.value)})}/>{l.size}%</label>
          </div>
        </div>)}
        <div className="space-y-2 rounded-xl border border-neutral-200 p-3 text-xs">
          <label className="flex items-center gap-2">文字の揃え<select className="rounded border p-1" value={settings.align} onChange={e=>setSettings(s=>({...s,align:e.target.value as OverlaySettings["align"]}))}><option value="left">左</option><option value="center">中央</option><option value="right">右</option></select></label>
          <label className="flex items-center gap-2"><span className="w-20">上下位置</span><input className="flex-1" type="range" min={0} max={100} value={settings.position} onChange={e=>setSettings(s=>({...s,position:Number(e.target.value)}))}/></label>
          <label className="flex items-center gap-2"><span className="w-20">背景の暗さ</span><input className="flex-1" type="range" min={0} max={75} value={settings.shade} onChange={e=>setSettings(s=>({...s,shade:Number(e.target.value)}))}/>{settings.shade}%</label>
        </div>
      </fieldset>
      {!fits?<p role="alert" className="mt-2 text-xs text-red-700">文字量が画像に収まりません。文字を減らすかサイズを小さくしてください。</p>:null}
      {error?<p role="alert" className="mt-2 text-xs text-red-700">{error}</p>:null}
      <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
        {onRemove?<button type="button" disabled={saving||!image} onClick={onRemove} className="mr-auto rounded-full border px-3 py-2 text-xs">元画像に戻す</button>:null}
        <button type="button" disabled={saving} onClick={onClose} className="rounded-full border px-4 py-2 text-sm">キャンセル</button>
        <button type="button" disabled={saving||!image||!fits||!settings.layers.some(l=>l.text.trim())} onClick={()=>void save()} className="rounded-full bg-neutral-800 px-4 py-2 text-sm text-white disabled:opacity-40">{saving?"保存中…":"文字入り画像を保存"}</button>
      </div>
    </section>
  </div>;
}
