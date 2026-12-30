// src/components/parari/panels/simulator/SimulatorPanelRenderer.tsx — 2026-12-30 JST
// PART: Reader-local calculation; no API, storage, analytics or SSOT access.
"use client";
import {useState,useId} from "react";
import {usePreferredUiLocale} from "@/components/parari/settings/PreferredUiLocale";
import type {PanelRendererProps} from "../panelDefinitionTypes";
import {calculateSimulator,formatSimNumber,validInputValue,validSimulator,type SimulatorConfig,type SimulatorData} from "@/lib/parari/simulator/model";
import {simulatorCopy} from "./simulatorCopy";
export function SimulatorPanelRenderer({data}:PanelRendererProps<SimulatorData>){
 const {locale}=usePreferredUiLocale();
 if(!validSimulator(data?.config))return <p role="status" className="text-sm text-neutral-500">{simulatorCopy(locale).unavailable}</p>;
 return <SimulatorView key={JSON.stringify(data.config)} config={data.config}/>;
}
export function SimulatorView({config}:{config:SimulatorConfig}){
 const {locale}=usePreferredUiLocale(),c=simulatorCopy(locale),rootId=useId();
 const [entries,setEntries]=useState<Record<string,string>>({});
 const values=calculateSimulator(config,Object.fromEntries(Object.entries(entries).map(([id,v])=>[id,v.trim()===""?null:Number(v)])));
 return <section data-simulator-reader className="w-full min-w-0 space-y-4 rounded-xl border border-current/15 p-3 sm:p-4">
  <h3 className="m-0 text-lg font-semibold break-words">{config.title}</h3>
  {config.description&&<p className="text-sm whitespace-pre-wrap break-words">{config.description}</p>}
  <div className="space-y-3">{config.inputs.map(i=>{
   const value=entries[i.id]??String(i.default),valid=validInputValue(i,value.trim()===""?null:Number(value)),labelId=rootId+"-"+i.id;
   const props={id:labelId,min:i.min,max:i.max,step:i.step,value,onChange:(e:React.ChangeEvent<HTMLInputElement>)=>setEntries(old=>({...old,[i.id]:e.target.value})), "aria-invalid":!valid,"aria-describedby":labelId+"-hint"};
   return <div key={i.id} className="min-w-0 space-y-1">
    <div className="flex flex-wrap items-center justify-between gap-2"><label htmlFor={labelId} className="text-sm font-medium break-words">{i.label}</label><div className="flex max-w-full items-center gap-2">{i.control==="slider"?<output htmlFor={labelId} className="tabular-nums">{valid?formatSimNumber(Number(value),6,locale):c.unavailable}</output>:<input {...props} type="number" inputMode="decimal" className="w-28 max-w-full rounded-md border border-current/25 bg-transparent px-2 py-1.5 text-right tabular-nums"/>}<span className="text-sm break-all">{i.unit}</span></div></div>
    {i.control==="slider"&&<input {...props} type="range" className="block w-full accent-teal-700"/>}
    <p id={labelId+"-hint"} className={"text-xs "+(!valid?"text-red-700":"opacity-70")}>{!valid?c.invalidInput:i.description||""}</p>
   </div>;
  })}</div>
  <div aria-live="polite" className="grid grid-cols-1 gap-2 sm:grid-cols-2">{config.calculations.filter(x=>x.display).map(r=>{const result=values.get(r.id);return <div key={r.id} className="min-w-0 rounded-lg border border-current/15 bg-current/[.03] p-3">
   <div className="text-xs break-words">{r.label}</div><div className={"text-xl font-semibold tabular-nums break-words "+(result&&"value" in result&&result.value<0?"text-red-700":"")} data-sim-result={r.id}>{result&&"value" in result?formatSimNumber(result.value,r.decimals,locale)+(r.unit?" "+r.unit:""):c.unavailable}</div>
   {r.description&&<p className="text-xs opacity-70 break-words">{r.description}</p>}
  </div>;})}</div>
  <button type="button" className="rounded-md border border-current/25 px-3 py-2 text-sm" onClick={()=>setEntries({})}>{c.reset}</button>
  {config.note&&<p className="text-xs opacity-75 whitespace-pre-wrap break-words">{config.note}</p>}
 </section>;
}
