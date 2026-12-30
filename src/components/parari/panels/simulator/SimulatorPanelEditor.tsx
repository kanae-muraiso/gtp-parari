// src/components/parari/panels/simulator/SimulatorPanelEditor.tsx — 2026-12-30 JST
// PART: Beginner-friendly draft builder; commit one validated SSOT panel only.
"use client";
import {useEffect,useRef,useState,type ReactNode} from "react";
import {createPortal} from "react-dom";
import {usePreferredUiLocale} from "@/components/parari/settings/PreferredUiLocale";
import type {PanelEditorProps} from "../panelDefinitionTypes";
import {SIM_LIMITS,SIM_OPS,calculateSimulator,defaultsCalculate,formatSimNumber,operandUses,validSimulator,type SimulatorConfig,type SimulatorData,type SimCalculation,type SimInput,type SimOperand} from "@/lib/parari/simulator/model";
import {serializeSimulatorPanel} from "@/lib/parari/simulator/ssot";
import {SIM_TEMPLATE_IDS,simulatorTemplate,type SimTemplateId} from "@/lib/parari/simulator/templates";
import {SimulatorView} from "./SimulatorPanelRenderer";
import {simulatorCopy} from "./simulatorCopy";
const field="block w-full min-w-0 rounded-md border border-current/25 bg-transparent px-2 py-2 text-sm";
const btn="rounded-md border border-current/25 px-3 py-2 text-sm disabled:opacity-40";
const primary=btn+" bg-teal-700 text-white";
function TextField({label,value,onChange,maxLength=100}:{label:string;value:string;onChange:(v:string)=>void;maxLength?:number}){
 return <label className="block min-w-0 space-y-1 text-xs">{label}<input className={field} value={value} maxLength={maxLength} onChange={e=>onChange(e.target.value)}/></label>;
}
function NumberField({label,value,onChange,min,max,step="any"}:{label:string;value:number;onChange:(v:number)=>void;min?:number;max?:number;step?:number|"any"}){
 return <label className="block min-w-0 space-y-1 text-xs">{label}<input type="number" className={field} step={step} min={min} max={max} value={Number.isFinite(value)?value:""} onChange={e=>onChange(e.target.value.trim()===""?NaN:Number(e.target.value))}/></label>;
}
function move<T>(items:T[],i:number,j:number):T[]{const next=[...items];if(j>=0&&j<next.length){[next[i],next[j]]=[next[j],next[i]];}return next;}
function refsValid(items:SimInput[],calcs:SimCalculation[]){const known=new Set(items.map(e=>e.id));for(const c of calcs){for(const o of [c.left,c.right])if("ref" in o&&!known.has(o.ref))return false;known.add(c.id);}return true;}
function uniqueId(draft:SimulatorConfig,prefix:string){let n=1;const used=new Set([...draft.inputs,...draft.calculations].map(x=>x.id));while(used.has(prefix+n))n++;return prefix+n;}
type Copy=ReturnType<typeof simulatorCopy>;
function OperandField({label,value,onChange,available,c}:{label:string;value:SimOperand;onChange:(v:SimOperand)=>void;available:{id:string;label:string}[];c:Copy}){
 return <div className="min-w-0 space-y-1"><label className="block text-xs">{label}<select className={field} value={"ref" in value?value.ref:"@constant"} onChange={e=>onChange(e.target.value==="@constant"?{value:0}:{ref:e.target.value})}>
 <option value="@constant">{c.constant}</option>{available.map(x=><option key={x.id} value={x.id}>{x.label||x.id}</option>)}</select></label>
 {"value" in value&&<NumberField label={c.constant} value={value.value} onChange={v=>onChange({value:v})}/>}</div>;
}
function DraftBuilder({initial,onApply,onCancel,chooseTemplate=false}:{initial:SimulatorConfig;onApply:(config:SimulatorConfig)=>void;onCancel:()=>void;chooseTemplate?:boolean}){
 const {locale}=usePreferredUiLocale(),c=simulatorCopy(locale);
 const [draft,setDraft]=useState(initial),[stage,setStage]=useState(0),[template,setTemplate]=useState<SimTemplateId>("blank");
 const valid=validSimulator(draft),initialOk=valid&&defaultsCalculate(draft),results=valid?calculateSimulator(draft):new Map();
 const set=(patch:Partial<SimulatorConfig>)=>setDraft(old=>({...old,...patch}));
 const updateInput=(id:string,patch:Partial<SimInput>)=>setDraft(old=>({...old,inputs:old.inputs.map(x=>x.id===id?{...x,...patch}:x)}));
 const updateCalc=(id:string,patch:Partial<SimCalculation>)=>setDraft(old=>({...old,calculations:old.calculations.map(x=>x.id===id?{...x,...patch}:x)}));
 const used=(id:string)=>draft.calculations.some(x=>operandUses(x.left,id)||operandUses(x.right,id));
 function addInput(){const id=uniqueId(draft,"input");set({inputs:[...draft.inputs,{id,label:c.newInput,default:0,min:0,max:10000,step:1,unit:"",control:"number"}]});}
 function addCalc(){const id=uniqueId(draft,"calc");set({calculations:[...draft.calculations,{id,label:c.newCalc,op:"add",left:{ref:draft.inputs[0].id},right:{value:0},unit:"",display:true,decimals:2}]});}
 function changeOrder(kind:"inputs"|"calculations",i:number,j:number){if(kind==="inputs")set({inputs:move(draft.inputs,i,j)});else{const next=move(draft.calculations,i,j);if(refsValid(draft.inputs,next))set({calculations:next});}}
 const rowActions=(kind:"inputs"|"calculations",i:number,id:string)=>{const xs=draft[kind];const canMove=(j:number)=>j>=0&&j<xs.length&&(kind==="inputs"||refsValid(draft.inputs,move(draft.calculations,i,j)));
 return <div className="flex flex-wrap justify-end gap-1"><button type="button" className={btn} aria-label={c.up} disabled={!canMove(i-1)} onClick={()=>changeOrder(kind,i,i-1)}>↑</button><button type="button" className={btn} aria-label={c.down} disabled={!canMove(i+1)} onClick={()=>changeOrder(kind,i,i+1)}>↓</button><button type="button" className={btn} disabled={xs.length<=1||used(id)} onClick={()=>kind==="inputs"?set({inputs:draft.inputs.filter(x=>x.id!==id)}):set({calculations:draft.calculations.filter(x=>x.id!==id)})}>{c.remove}</button></div>;};
 return <div data-simulator-editor className="space-y-4 min-w-0">
  {chooseTemplate&&<label className="block text-sm">{c.template}<select className={field} value={template} onChange={e=>{const id=e.target.value as SimTemplateId;setTemplate(id);setDraft(simulatorTemplate(id,locale==="ja"));setStage(0);}}>{SIM_TEMPLATE_IDS.map(id=><option key={id} value={id}>{c[id]}{id!=="blank"&&locale!=="ja"?" (日本語)":""}</option>)}</select></label>}
  <TextField label={c.name} value={draft.title} onChange={title=>set({title})}/>
  <nav className="flex flex-wrap gap-2" aria-label={c.title}>{[c.input,c.calculations,c.preview].map((label,i)=><button key={i} type="button" className={stage===i?primary:btn} aria-current={stage===i?"step":undefined} onClick={()=>setStage(i)}>{i+1}. {label}</button>)}</nav>
  {stage===0&&<div className="space-y-3">
   {draft.inputs.map((x,i)=><fieldset key={x.id} className="rounded-lg border border-current/15 p-3 min-w-0 space-y-2">
    <legend className="text-sm font-medium">{i+1}. {x.label||c.newInput}</legend>
    {rowActions("inputs",i,x.id)}
    <TextField label={c.name} value={x.label} onChange={label=>updateInput(x.id,{label})}/>
    <div className="grid grid-cols-2 gap-2"><NumberField label={c.initial} value={x.default} onChange={v=>updateInput(x.id,{default:v})}/><TextField label={c.unit} maxLength={30} value={x.unit} onChange={unit=>updateInput(x.id,{unit})}/></div>
    <details><summary className="cursor-pointer text-sm">{c.details}</summary><div className="mt-2 grid grid-cols-1 sm:grid-cols-3 gap-2"><NumberField label={c.min} value={x.min} onChange={min=>updateInput(x.id,{min})}/><NumberField label={c.max} value={x.max} onChange={max=>updateInput(x.id,{max})}/><NumberField label={c.step} value={x.step} onChange={step=>updateInput(x.id,{step})}/></div><label className="block text-xs mt-2">{c.control}<select className={field} value={x.control} onChange={e=>updateInput(x.id,{control:e.target.value as SimInput["control"]})}><option value="number">{c.number}</option><option value="slider">{c.slider}</option></select></label><TextField label={c.description} maxLength={500} value={x.description??""} onChange={description=>updateInput(x.id,{description})}/></details>
   </fieldset>)}
   <button type="button" className={btn} disabled={draft.inputs.length>=SIM_LIMITS.inputs} onClick={addInput}>＋ {c.addInput}</button>
  </div>}
  {stage===1&&<div className="space-y-3">{draft.calculations.map((x,i)=>{const available=[...draft.inputs,...draft.calculations.slice(0,i)],r=results.get(x.id);return <fieldset key={x.id} className="rounded-lg border border-current/15 p-3 min-w-0 space-y-2">
    <legend className="text-sm font-medium">{i+1}. {x.label||c.newCalc}</legend>
    {rowActions("calculations",i,x.id)}
    <TextField label={c.name} value={x.label} onChange={label=>updateCalc(x.id,{label})}/>
    <OperandField label={c.left} value={x.left} available={available} c={c} onChange={left=>updateCalc(x.id,{left})}/>
    <label className="block text-xs">{c.operation}<select className={field} value={x.op} onChange={e=>updateCalc(x.id,{op:e.target.value as SimCalculation["op"]})}>{SIM_OPS.map((op,j)=><option key={op} value={op}>{["＋","−","×","÷","%"][j]} {c[op]}</option>)}</select></label>
    <OperandField label={c.right} value={x.right} available={available} c={c} onChange={right=>updateCalc(x.id,{right})}/>
    <div className="flex flex-wrap items-center justify-between gap-2"><output className="font-semibold break-all">{r&&"value" in r?formatSimNumber(r.value,x.decimals,locale)+" "+x.unit:c.unavailable}</output><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={x.display} onChange={e=>updateCalc(x.id,{display:e.target.checked})}/>{c.output}</label></div>
    <details><summary className="cursor-pointer text-sm">{c.details}</summary><div className="mt-2 grid grid-cols-2 gap-2"><TextField label={c.unit} value={x.unit} maxLength={30} onChange={unit=>updateCalc(x.id,{unit})}/><NumberField label={c.decimals} value={x.decimals} min={0} max={6} step={1} onChange={decimals=>updateCalc(x.id,{decimals})}/></div><TextField label={c.description} maxLength={500} value={x.description??""} onChange={description=>updateCalc(x.id,{description})}/></details>
   </fieldset>;})}
   <button type="button" className={btn} disabled={draft.calculations.length>=SIM_LIMITS.calculations} onClick={addCalc}>＋ {c.addCalc}</button>
  </div>}
  {stage===2&&<div className="space-y-3">
   <label className="block text-xs">{c.description}<textarea className={field} value={draft.description} maxLength={500} onChange={e=>set({description:e.target.value})}/></label>
   <label className="block text-xs">{c.note}<textarea className={field} value={draft.note} maxLength={500} onChange={e=>set({note:e.target.value})}/></label>
   {valid?<SimulatorView key={JSON.stringify(draft)} config={draft}/>:<p role="status" className="text-sm text-red-700">{c.invalid}</p>}
  </div>}
  <p className="text-xs opacity-70">{c.privateFormula}</p>
  {!valid?<p role="status" className="text-sm text-red-700">{c.invalid}</p>:!initialOk?<p role="status" className="text-sm text-red-700">{c.needsInitial}</p>:null}
  <div className="flex flex-wrap justify-between gap-2"><button type="button" className={btn} onClick={onCancel}>{c.cancel}</button><div className="flex gap-2">{stage>0&&<button type="button" className={btn} onClick={()=>setStage(s=>s-1)}>{c.back}</button>}{stage<2?<button type="button" className={primary} onClick={()=>setStage(s=>s+1)}>{c.next}</button>:<button type="button" className={primary} disabled={!valid||!initialOk} onClick={()=>onApply(draft)}>{c.apply}</button>}</div></div>
 </div>;
}
export function SimulatorPanelEditor({block,data,onChangeRaw}:PanelEditorProps<SimulatorData>){
 const {locale}=usePreferredUiLocale(),c=simulatorCopy(locale);
 const [editing,setEditing]=useState(false);
 if(!editing)return <div className="space-y-2">{data.config?<SimulatorView key={JSON.stringify(data.config)} config={data.config}/>:<p role="status" className="text-sm">{c.repair}</p>}<button type="button" className={btn} onClick={()=>setEditing(true)}>{data.config?c.edit:c.repair}</button></div>;
 return <DraftBuilder key={block.raw} initial={data.config??simulatorTemplate("blank",locale==="ja")} chooseTemplate={!data.config} onCancel={()=>setEditing(false)} onApply={config=>{onChangeRaw?.(serializeSimulatorPanel(config,block.raw));setEditing(false);}}/>;
}
export function SimulatorCreateDialog({onApply,onCancel,stale}:{onApply:(config:SimulatorConfig)=>void;onCancel:()=>void;stale:boolean}){
 const {locale}=usePreferredUiLocale(),c=simulatorCopy(locale),dialog=useRef<HTMLDialogElement>(null);
 const [initial]=useState(()=>simulatorTemplate("blank",locale==="ja"));
 useEffect(()=>{const node=dialog.current;if(node&&typeof node.showModal==="function"&&!node.open)node.showModal();return()=>{if(node?.open&&typeof node.close==="function")node.close();};},[]);
 const body:ReactNode=stale?<><p role="alert">{c.changed}</p><button className={btn} onClick={onCancel}>{c.cancel}</button></>:<DraftBuilder initial={initial} chooseTemplate onCancel={onCancel} onApply={onApply}/>;
 return createPortal(<dialog ref={dialog} aria-label={c.title} onCancel={e=>{e.preventDefault();onCancel();}} className="fixed inset-0 m-auto max-h-[90dvh] w-[min(94vw,680px)] overflow-y-auto rounded-xl bg-white p-4 text-neutral-900 shadow-xl backdrop:bg-black/40"><h2 className="mb-4 text-lg font-semibold">{c.title}</h2>{body}</dialog>,document.body);
}
