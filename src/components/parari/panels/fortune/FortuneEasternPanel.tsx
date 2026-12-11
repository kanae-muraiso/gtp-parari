"use client";
import {useState} from "react";
import {usePreferredUiLocale} from "@/components/parari/settings/PreferredUiLocale";
import {FORTUNE_METHODS,FORTUNE_PERIODS,type FortuneConfig,type FortunePeriod} from "./fortuneSsot";
import {parseBirth,localDay,dayKey} from "./fortuneEngine";
import {fortuneCopy,fortuneParagraphs,periodReading} from "./fortuneCopy";
import {easternCopy} from "./fortuneEasternCopy";
import {nineStarReading,fourPillars,fiveGrids,strokeElement} from "./fortuneEasternEngine";
import {nameStrokes} from "./fortuneNameStrokes";
const field="block w-full min-w-0 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-neutral-900";
const btn="rounded-xl border border-purple-300 bg-purple-200 px-3 py-2 text-sm font-medium text-purple-950 enabled:hover:bg-purple-300 aria-pressed:bg-purple-700 aria-pressed:text-white disabled:opacity-50";
const colors=["#376a46","#a9433e","#936625","#66717f","#32648e"];
const starElements=[4,2,0,0,2,3,3,2,1];
const starColors=["#f4f0dd","#37313e","#35658e","#477e5e","#d6b155","#fff5d8","#a9433e","#eae3d5","#70468a"];
const offsets=Array.from({length:105},(_,i)=>i*15-720);
function offsetLabel(n:number){return "UTC"+(n<0?"−":"+")+String(Math.floor(Math.abs(n)/60)).padStart(2,"0")+":"+String(Math.abs(n)%60).padStart(2,"0");}
function chars(s:string){return Array.from(s).filter(x=>!/\s/u.test(x)).slice(0,12);}
type NamePart={text:string;counts:string[]};
function namePart(text:string):NamePart{const letters=chars(text);return {text:letters.join(""),counts:letters.map(c=>Object.prototype.hasOwnProperty.call(nameStrokes,c)?String(nameStrokes[c]):"")};}
export function FortuneEasternPanel({data}:{data:FortuneConfig}){
 const {locale}=usePreferredUiLocale(),c=fortuneCopy(locale),p=easternCopy(locale);
 const [birth,setBirth]=useState(""),[time,setTime]=useState(""),[offset,setOffset]=useState("540");
 const [surname,setSurname]=useState<NamePart>({text:"",counts:[]}),[given,setGiven]=useState<NamePart>({text:"",counts:[]});
 const [star,setStar]=useState<(ReturnType<typeof nineStarReading>&{period:FortunePeriod})|null>(null);
 const [chart,setChart]=useState<ReturnType<typeof fourPillars>>(null);
 const [grids,setGrids]=useState<number[]|null>(null);
 const today=localDay(),date=parseBirth(birth),valid=!!date&&date.year<=2099&&dayKey(date)<=dayKey(today);
 const minutes=time?Number(time.slice(0,2))*60+Number(time.slice(3,5)):null;
 const candidate=fiveGrids(surname.counts.map(Number),given.counts.map(Number));
 const reset=()=>{setStar(null);setChart(null);setGrids(null);};
 const nameFields=(part:NamePart,setPart:(v:NamePart)=>void,label:string)=><div className="space-y-2"><label className="block text-sm">{label}<input className={field} value={part.text} maxLength={24} onChange={e=>{setPart(namePart(e.target.value));setGrids(null);}}/></label>{part.counts.length>0&&<div className="flex flex-wrap gap-2">{chars(part.text).map((character,i)=><label key={i} className="w-[4rem] text-center text-sm"><span className="block text-xl font-semibold">{character}</span><input type="number" min="1" max="64" step="1" inputMode="numeric" className="w-full rounded-md border border-amber-300 bg-amber-50 px-1 py-2 text-center text-neutral-900" aria-label={label+" "+character+" "+(i+1)+" · "+p.labels[11]} value={part.counts[i]} onChange={e=>{setPart({...part,counts:part.counts.map((v,j)=>j===i?e.target.value:v)});setGrids(null);}}/></label>)}</div>}</div>;
 const elementBadge=(element:number)=><span style={{backgroundColor:colors[element]}} className="inline-flex rounded-full px-3 py-1 text-sm font-semibold text-white">{p.elements[element]}</span>;
 return <section className="space-y-4 rounded-2xl border border-neutral-300 p-4 text-inherit">
  <div className="text-center"><div aria-hidden="true" className="text-3xl text-amber-600">{data.method==="nine-star"?"✺":data.method==="four-pillars"?"☯":"五"}</div><h3 className="text-lg font-semibold">{data.title||c.methods[FORTUNE_METHODS.indexOf(data.method)]}</h3></div>
  {data.method==="name-reading"?<>
   <p className="text-xs">{p.labels[11]}</p>
   {nameFields(surname,setSurname,p.labels[9])}{nameFields(given,setGiven,p.labels[10])}
   <p className="text-xs leading-relaxed opacity-80">{p.labels[22]}</p>
   <button type="button" disabled={!candidate} onClick={()=>setGrids(candidate)} className={btn+" w-full"}>{p.labels[12]}</button>
   {grids&&<div aria-live="polite" className="space-y-4 border-t border-purple-200 pt-4">{grids.map((n,i)=><article key={i} className="rounded-xl border border-purple-200 bg-white/70 p-3 text-purple-950"><div className="flex flex-wrap items-center justify-between gap-2"><h4 className="font-semibold">{p.labels[13+i]}</h4><span className="text-lg font-bold">{n} <span className="text-xs font-normal">{p.labels[18]}</span></span>{elementBadge(strokeElement(n))}</div><p className="mt-2 text-sm leading-7">{p.notes[strokeElement(n)]}</p></article>)}</div>}
  </>:<>
   <label className="block text-sm">{c.labels[4]}<input type="date" min="1900-01-01" max={dayKey(today)} className={field} value={birth} onChange={e=>{setBirth(e.target.value);reset();}}/></label>
   {data.method==="nine-star"?<>
    <div className="flex flex-wrap gap-2">{FORTUNE_PERIODS.filter(period=>data.periods.includes(period)).map(period=><button type="button" key={period} disabled={!valid} aria-pressed={star?.period===period} className={btn+" flex-1"} onClick={()=>{if(date)setStar({...nineStarReading(date,localDay(),period,data.id),period});}}>{c.periods[FORTUNE_PERIODS.indexOf(period)]}</button>)}</div>
    {star&&<div aria-live="polite" className="space-y-4 border-t border-purple-200 pt-4"><div className="text-center"><div className="mx-auto mb-2 flex h-20 w-20 items-center justify-center rounded-full border-2 border-amber-400 shadow" style={{backgroundColor:starColors[star.star-1],color:[2,3,4,7,9].includes(star.star)?"white":"#34254b"}}><span className="text-4xl font-bold">{star.star}</span></div><p className="text-xs">{p.labels[0]}</p><h4 className="text-xl font-bold">{p.stars[star.star-1]}</h4><p className="mt-1">{elementBadge(starElements[star.star-1])}</p></div>{star.near&&<p className="rounded-lg bg-amber-50 p-2 text-xs text-amber-900">{p.labels[20]}</p>}<p className="text-sm leading-7">{p.notes[starElements[star.star-1]]}</p><p className="text-center text-sm font-semibold">{c.periods[FORTUNE_PERIODS.indexOf(star.period)]} · {star.start}</p>{periodReading(data,star,locale,star.period).map(section=><div key={section.label}><h5 className="font-semibold text-purple-800">{section.label}</h5><p className="text-sm leading-7">{section.text}</p></div>)}</div>}
   </>:<>
    <label className="block text-sm">{p.labels[1]}<input type="time" className={field} value={time} onChange={e=>{setTime(e.target.value);reset();}}/></label>
    <label className="block text-sm">{p.labels[2]}<select className={field} value={offset} onChange={e=>{setOffset(e.target.value);reset();}}>{offsets.map(n=><option key={n} value={String(n)}>{offsetLabel(n)}</option>)}</select></label>
    <p className="text-xs opacity-80">{p.labels[19]}</p>
    <button type="button" className={btn+" w-full"} disabled={!valid} onClick={()=>{if(date)setChart(fourPillars(date,minutes,Number(offset)));}}>{p.labels[3]}</button>
    {chart&&<div aria-live="polite" className="space-y-4 border-t border-purple-200 pt-4">
     <div className="grid grid-cols-2 gap-2">{chart.pillars.map((v,i)=><div key={i} className="rounded-xl border border-purple-200 bg-white/80 p-3 text-center text-purple-950"><p className="text-xs">{p.labels[4+i]}</p><p className="my-2 text-3xl font-semibold">{v?.text??"—"}</p>{v&&elementBadge(Math.floor(v.stem/2))}</div>)}</div>
     {chart.near&&<p className="rounded-lg bg-amber-50 p-2 text-xs text-amber-900">{p.labels[20]}</p>}
     <div className="text-center"><p className="text-sm">{p.labels[8]}</p>{elementBadge(chart.element)}</div><p className="text-sm leading-7">{p.notes[chart.element]}</p>{fortuneParagraphs(data,{theme:chart.theme,variant:chart.variant,start:birth},locale).map((text,i)=><p key={i} className="text-sm leading-7">{text}</p>)}
    </div>}
   </>}
   <p className="text-xs leading-relaxed opacity-80">{p.labels[21]}</p>
  </>}
  <p className="text-xs leading-relaxed opacity-80">{p.labels[23]}</p><p className="text-xs opacity-70">{c.disclaimer}</p>
 </section>;
}
