"use client";
import {useState} from "react";
import {usePreferredUiLocale} from "@/components/parari/settings/PreferredUiLocale";
import {FORTUNE_METHODS,type FortuneConfig} from "./fortuneSsot";
import {localDay,dayKey,parseBirth} from "./fortuneEngine";
import {fortuneCopy,fortuneParagraphs} from "./fortuneCopy";
import {richCopy,tarotImage} from "./fortuneRichCopy";
import {phase2Copy} from "./fortunePhase2Copy";
import {tarotReading,compatibilityReading,castIChing,hexagramNames} from "./fortunePhase2Engine";
const btn="rounded-xl border border-purple-300 bg-purple-200 px-3 py-2 text-sm font-medium text-purple-950 enabled:hover:bg-purple-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-purple-600 disabled:cursor-not-allowed disabled:bg-purple-100 disabled:text-purple-700";
const field="block w-full rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-neutral-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-600";
function randomSeed(){return globalThis.crypto?.randomUUID?.()??Math.random().toString(36)+Date.now().toString(36);}
export function FortunePhase2Panel({data}:{data:FortuneConfig}){
 const {locale}=usePreferredUiLocale(),c=fortuneCopy(locale),p=phase2Copy(locale);
 const [question,setQuestion]=useState(""),[birth,setBirth]=useState(""),[other,setOther]=useState("");
 const rich=richCopy(locale);
 const [deckSeed,setDeckSeed]=useState(randomSeed);
 const [tarot,setTarot]=useState<(ReturnType<typeof tarotReading>&{choice:number})|null>(null);
 const [match,setMatch]=useState<ReturnType<typeof compatibilityReading>>(null);
 const [iching,setIChing]=useState<ReturnType<typeof castIChing>|null>(null);
 const today=localDay(),a=parseBirth(birth),b=parseBirth(other);
 const valid=!!a&&!!b&&dayKey(a)<=dayKey(today)&&dayKey(b)<=dayKey(today);
 const result=data.method==="tarot"?tarot:data.method==="compatibility"?match:iching;
 const advice=result?fortuneParagraphs(data,{theme:result.theme,variant:result.variant,start:dayKey(today)},locale):[];
 const reading=<div className="space-y-3 text-sm leading-7"><h5 className="font-semibold">{rich.labels[1]}</h5>{advice.slice(0,2).map((paragraph,i)=><p key={i}>{paragraph}</p>)}<h5 className="font-semibold">{rich.labels[2]}</h5>{advice[2]&&<p>{advice[2]}</p>}</div>;
 const reset=()=>{setTarot(null);setMatch(null);setIChing(null);setDeckSeed(randomSeed());};
 return <section className="space-y-4 rounded-2xl border border-neutral-300 p-4 text-inherit">
  <div className="text-center"><div aria-hidden="true" className="text-3xl text-amber-600">{data.method==="tarot"?"✧":data.method==="compatibility"?"♡":"☯"}</div><h3 className="text-lg font-semibold">{data.title||c.methods[FORTUNE_METHODS.indexOf(data.method)]}</h3></div>
  {data.method==="compatibility"?<>
   <label className="block text-sm">{c.labels[4]}<input type="date" min="1900-01-01" max={dayKey(today)} className={field} value={birth} onChange={e=>{setBirth(e.target.value);reset();}}/></label>
   <label className="block text-sm">{p.labels[2]}<input type="date" min="1900-01-01" max={dayKey(today)} className={field} value={other} onChange={e=>{setOther(e.target.value);reset();}}/></label>
   <button type="button" className={btn+" w-full"} disabled={!valid} onClick={()=>{if(a&&b)setMatch(compatibilityReading(a,b,localDay(),data.id));}}>{p.labels[3]}</button>
   {match&&<div aria-live="polite" className="space-y-2 border-t border-purple-200 pt-4"><h4 className="text-center text-xl font-semibold">{c.signs[match.signs[0]]} × {c.signs[match.signs[1]]}</h4><p className="text-center font-medium">{p.labels[10+match.relation]}</p><p>{p.relations[match.relation]}</p>{reading}</div>}
  </>:<>
   <label className="block text-sm">{p.labels[0]}<textarea maxLength={300} rows={2} className={field} value={question} onChange={e=>{setQuestion(e.target.value);reset();}}/></label>
   {data.method==="tarot"?<>
    <p className="text-center text-sm">{p.labels[9]}</p><p className="text-center text-sm">{p.labels[1]}</p>
    {!tarot&&<div className="mx-auto grid max-w-sm grid-cols-3 gap-3">{[0,1,2].map(i=><button key={i} type="button" aria-label={p.labels[1]+" "+(i+1)} onClick={()=>setTarot({...tarotReading(deckSeed+"|"+data.id,i),choice:i})} className="overflow-hidden rounded-xl border border-purple-500 shadow-md transition hover:-translate-y-1 focus-visible:outline focus-visible:outline-2 focus-visible:outline-purple-600"><img src="/fortune/tarot/back.svg" alt="" width={300} height={500} className="block h-auto w-full"/></button>)}</div>}
    {tarot&&<div aria-live="polite" className="space-y-4 border-t border-purple-200 pt-4"><figure className="mx-auto max-w-[220px]"><img src={tarotImage(tarot.card)} alt={p.cards[tarot.card]} width={300} height={500} className="mx-auto h-auto w-full rounded-lg border border-amber-400 shadow-lg"/><figcaption className="mt-2 text-center text-[10px] opacity-70">{rich.labels[3]}</figcaption></figure><h4 className="text-center text-xl font-semibold">{p.cards[tarot.card]}</h4><div className="space-y-2 text-sm leading-7"><h5 className="font-semibold">{rich.labels[0]}</h5><p className="font-medium">{p.keywords[tarot.card]}</p>{rich.cards?.[tarot.card]&&<p>{rich.cards[tarot.card]}</p>}</div>{reading}</div>}
   </>:<>
    <button type="button" disabled={!!iching} className={btn+" w-full"} onClick={()=>setIChing(castIChing(randomSeed()+"|"+data.id))}>{p.labels[4]}</button>
    {iching&&<div aria-live="polite" className="space-y-3 border-t border-purple-200 pt-4">
     <div className="flex flex-wrap items-start justify-center gap-6">{[{num:iching.primary,changed:false,label:p.labels[5]},...(iching.relating!==iching.primary?[{num:iching.relating,changed:true,label:p.labels[6]}]:[])].map(h=><div key={h.label} className="space-y-2 text-center"><p className="text-xs">{h.label}</p><p className="font-semibold">{h.num} · {hexagramNames[h.num-1]}</p><div aria-hidden="true" className="mx-auto flex w-20 flex-col gap-1.5">{[...iching.lines].reverse().map((n,i)=>{const yang=h.changed?(n===6||n===7):(n===7||n===9);const color=!h.changed&&(n===6||n===9)?"bg-amber-600":"bg-purple-900";return <div key={i} className="flex h-1.5 gap-2">{yang?<div className={"w-full "+color}/>:<><div className={"flex-1 "+color}/><div className={"flex-1 "+color}/></>}</div>;})}</div></div>)}</div>
     <p className="text-center text-sm">{p.labels[7]}: {iching.lines.map((n,i)=>n===6||n===9?i+1:null).filter(n=>n!==null).join(", ")||"—"}</p><p className="text-center font-medium">{c.themes[iching.theme]}</p>{reading}
    </div>}
   </>}
   {(tarot||iching)&&<button type="button" className={btn+" w-full"} onClick={reset}>{p.labels[8]}</button>}
  </>}
  <p className="text-xs opacity-70">{c.disclaimer}</p>
 </section>;
}
