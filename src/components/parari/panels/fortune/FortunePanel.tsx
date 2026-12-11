"use client";
import { useState } from "react";
import type { PanelEditorProps, PanelRendererProps } from "../panelDefinitionTypes";
import { usePreferredUiLocale } from "@/components/parari/settings/PreferredUiLocale";
import { FORTUNE_METHODS, FORTUNE_STYLES, FORTUNE_PERIODS, serializeFortunePanel, type FortuneConfig, type FortunePeriod } from "./fortuneSsot";
import { calculate, localDay, dayKey, parseBirth, type FortuneResult } from "./fortuneEngine";
import { fortuneCopy, fortuneParagraphs, periodReading } from "./fortuneCopy";
import { FortuneEasternPanel } from "./FortuneEasternPanel";
import { FortunePhase2Panel } from "./FortunePhase2Panel";
const inputClass="w-full rounded-lg border border-neutral-300 bg-transparent px-3 py-2";
const birthDateClass="w-full rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-neutral-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600";
const buttonClass="rounded-xl border border-purple-300 bg-purple-200 px-3 py-2 text-sm font-medium text-purple-950 transition-colors enabled:hover:bg-purple-300 aria-expanded:bg-purple-700 aria-expanded:border-purple-700 aria-expanded:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-purple-600 disabled:cursor-not-allowed disabled:bg-purple-100 disabled:text-purple-700";
export function FortunePanelEditor({data,onChangeRaw}:PanelEditorProps<FortuneConfig>) {
 const {locale}=usePreferredUiLocale(), c=fortuneCopy(locale);
 const change=(patch:Partial<FortuneConfig>)=>onChangeRaw?.(serializeFortunePanel({...data,...patch}));
 return <div className="space-y-3">
  <label className="block text-sm">{c.labels[0]}<select className={inputClass} value={data.method} onChange={e=>change({method:e.target.value as FortuneConfig["method"]})}>{FORTUNE_METHODS.map((m,i)=><option key={m} value={m}>{c.methods[i]}</option>)}</select></label>
  <label className="block text-sm">{c.labels[1]}<input className={inputClass} maxLength={120} value={data.title} onChange={e=>change({title:e.target.value})}/></label>
  <label className="block text-sm">{c.labels[2]}<select className={inputClass} value={data.style} onChange={e=>change({style:e.target.value as FortuneConfig["style"]})}>{FORTUNE_STYLES.map((s,i)=><option key={s} value={s}>{c.styles[i]}</option>)}</select></label>
  {(data.method==="astrology"||data.method==="numerology"||data.method==="nine-star")&&<fieldset className="space-y-1"><legend>{c.labels[3]}</legend>{FORTUNE_PERIODS.map((p,i)=><label key={p} className="mr-3 inline-flex items-center gap-1 text-sm"><input type="checkbox" checked={data.periods.includes(p)} disabled={data.periods.length===1&&data.periods.includes(p)} onChange={e=>change({periods:e.target.checked?[...data.periods,p]:data.periods.filter(x=>x!==p)})}/>{c.periods[i]}</label>)}</fieldset>}
  <FortunePanelRenderer key={JSON.stringify(data)} block={{id:"preview",kind:"panel",tag:"FORTUNE",raw:"",start:0,end:0,implemented:true}} data={data}/>
 </div>;
}
export function FortunePanelRenderer(props:PanelRendererProps<FortuneConfig>) {
 if(props.data.method==="nine-star"||props.data.method==="four-pillars"||props.data.method==="name-reading")return <FortuneEasternPanel key={JSON.stringify(props.data)} data={props.data}/>;
 if(props.data.method==="tarot"||props.data.method==="compatibility"||props.data.method==="iching")return <FortunePhase2Panel key={JSON.stringify(props.data)} data={props.data}/>;
 return <FortuneOriginalRenderer {...props}/>;
}
function FortuneOriginalRenderer({data}:PanelRendererProps<FortuneConfig>) {
 const {locale}=usePreferredUiLocale(),c=fortuneCopy(locale);
 const [birth,setBirth]=useState("");
 const [result,setResult]=useState<{value:FortuneResult;period:FortunePeriod;signature:string}|null>(null);
 const signature=JSON.stringify(data);
 const active=result?.signature===signature?result:null;
 const birthDate=parseBirth(birth);
 const valid=!!birthDate&&dayKey(birthDate)<=dayKey(localDay());
 function draw(period:FortunePeriod) {
   if(active?.period===period){setResult(null);return;}
   const value=calculate(data,birthDate,localDay(),period,data.method==="omikuji"?(globalThis.crypto?.randomUUID?.()??Math.random().toString()):"");
   if(value)setResult({value,period,signature});
 }
 return <section className="space-y-4 rounded-2xl border border-neutral-300 p-4 text-inherit">
  <div className="text-center"><div aria-hidden="true" className="text-3xl text-amber-600">{data.method==="omikuji"?"吉":data.method==="numerology"?"⑦":"✧"}</div><h3 className="text-lg font-semibold">{data.title||c.methods[FORTUNE_METHODS.indexOf(data.method)]}</h3></div>
  {data.method==="omikuji"?<button type="button" className={buttonClass+" w-full"} aria-expanded={!!active} onClick={()=>draw("day")}>{active?c.labels[6]:c.labels[5]}</button>:<>
   <label className="block text-sm">{c.labels[4]}<input type="date" className={birthDateClass} min="1900-01-01" max={dayKey(localDay())} value={birth} onChange={e=>{setBirth(e.target.value);setResult(null);}}/></label>
   <div className="flex flex-wrap gap-2">{FORTUNE_PERIODS.filter(p=>data.periods.includes(p)).map(p=><button key={p} type="button" className={buttonClass+" flex-1"} disabled={!valid} aria-expanded={active?.period===p} onClick={()=>draw(p)}>{c.periods[FORTUNE_PERIODS.indexOf(p)]}</button>)}</div>
  </>}
  {active&&<div aria-live="polite" className="space-y-2 border-t border-neutral-300 pt-4">
   <div className="text-center text-xl font-semibold">{active.value.fortune!==undefined?c.fortunes[active.value.fortune]:c.themes[active.value.theme]}</div>
   {active.value.sign!==undefined&&<p><span aria-hidden="true" className="mr-2 text-2xl text-amber-600">{["♈","♉","♊","♋","♌","♍","♎","♏","♐","♑","♒","♓"][active.value.sign]}</span>{c.labels[7]}: {c.signs[active.value.sign]}</p>}
   {active.value.number!==undefined&&<p className="text-center"><span className="mx-auto mb-2 flex h-16 w-16 items-center justify-center rounded-full border-2 border-amber-400 bg-amber-50 text-3xl font-bold text-purple-900">{active.value.number}</span>{c.labels[8]}</p>}
   {data.method!=="omikuji"&&<p className="text-center text-sm font-semibold text-purple-800">{c.periods[FORTUNE_PERIODS.indexOf(active.period)]} · {active.value.start}</p>}
   <div className="space-y-4 text-sm leading-7">{data.method==="omikuji"?fortuneParagraphs(data,active.value,locale).map((paragraph,i)=><p key={i}>{paragraph}</p>):periodReading(data,active.value,locale,active.period).map(section=><div key={section.label}><h5 className="mb-1 font-semibold text-purple-800">{section.label}</h5><p>{section.text}</p></div>)}</div>
  </div>}
  <p className="text-xs opacity-70">{c.disclaimer}</p>
 </section>;
}
