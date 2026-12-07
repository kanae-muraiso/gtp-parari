"use client";
import {useEffect,useRef,useState} from "react";
import {usePreferredUiLocale} from "@/components/parari/settings/PreferredUiLocale";
import type {MessageKey} from "@/lib/parari/i18n/messages";
import {supabase} from "@/lib/supabaseClient";
import {findLecture,type LocalLecture} from "@/lib/parari/lecture/localLecture";
const clock=(s:number)=>{const n=Math.max(0,Math.floor(s||0));return [Math.floor(n/3600),Math.floor(n/60)%60,n%60].map(v=>String(v).padStart(2,"0")).join(":");};
const btn="rounded-lg border px-3 py-2 text-sm disabled:opacity-40";
type View={project:LocalLecture;url:string};
export default function PersonalLectureViewer({ownerId,projectId}:{ownerId:string;projectId:string}){
 const {t,locale}=usePreferredUiLocale("ja");
 const [view,setView]=useState<View|null>(null),[status,setStatus]=useState<MessageKey|"">("local.checking"),[time,setTime]=useState(0),[rate,setRate]=useState(1);
 const audio=useRef<HTMLAudioElement>(null);
 useEffect(()=>{
  let live=true,allowed=true,url="";
  function clear(){allowed=false;audio.current?.pause();if(url)URL.revokeObjectURL(url);url="";if(live){setView(null);setStatus("lecture.view.ownerOnly");}}
  const {data:{subscription}}=supabase.auth.onAuthStateChange((_event,session)=>{if(!session||session.user.id!==ownerId)clear();});
  async function load(){
   try{
    const {data:{user},error}=await supabase.auth.getUser();
    if(!live||!allowed)return;
    if(error||user?.id!==ownerId){clear();return;}
    const found=await findLecture(ownerId,projectId);
    if(!live||!allowed)return;
    const p=found?.project;
    if(!p||p.projectId!==projectId||!p.slides.length){setStatus("lecture.view.notFound");return;}
    url=p.audio?.size?URL.createObjectURL(p.audio):"";
    setView({project:p,url});setStatus("");
   }catch{if(live&&allowed)setStatus("lecture.view.loadFailed");}
  }
  void load();
  return()=>{live=false;allowed=false;subscription.unsubscribe();if(url)URL.revokeObjectURL(url);};
 },[ownerId,projectId]);
 const p=view?.project,slides=p?.slides??[];
 let index=0;while(index+1<slides.length&&slides[index+1].start<=time+0.001)index++;
 const slide=slides[index];
 function jump(i:number){const s=slides[i];if(!s)return;if(audio.current)audio.current.currentTime=s.start;setTime(s.start);}
 return <section lang={locale} className="w-full space-y-3 rounded-xl border bg-white p-3 text-neutral-900">
  <div className="flex flex-wrap items-center gap-2"><strong>LECTURE</strong><span className="rounded bg-neutral-100 px-2 py-1 text-xs">{t("lecture.view.personal")}</span></div>
  {status&&<p role="status" className="text-sm">{t(status)}</p>}
  {p&&slide&&<>
   <h3 className="font-semibold">{p.title}</h3>
   <img src={slide.image} alt={t("lecture.work.slide")+" "+(index+1)} className="w-full rounded bg-neutral-100 object-contain max-h-[65vh]"/>
   {view?.url?<audio ref={audio} src={view.url} controls preload="metadata" className="w-full" onTimeUpdate={e=>setTime(e.currentTarget.currentTime)} onLoadedMetadata={e=>{e.currentTarget.playbackRate=rate;}} onError={()=>setStatus("lecture.view.audioFailed")}/>:<p className="text-xs">{t("lecture.view.noAudio")}</p>}
   <div className="flex flex-wrap items-center gap-2">
    <button className={btn} disabled={index===0} onClick={()=>jump(index-1)}>{t("lecture.work.previous")}</button>
    <button className={btn} disabled={index===slides.length-1} onClick={()=>jump(index+1)}>{t("lecture.work.next")}</button>
    <span className="text-xs tabular-nums">{index+1}/{slides.length} · {clock(time)}</span>
    {view?.url&&<select aria-label={t("lecture.work.speed")} className={btn} value={rate} onChange={e=>{const r=Number(e.target.value);setRate(r);if(audio.current)audio.current.playbackRate=r;}}>{[.75,1,1.25,1.5,1.75,2,2.5].map(r=><option key={r} value={r}>{r}×</option>)}</select>}
   </div>
   {slide.script&&<div className="rounded bg-neutral-50 p-3 text-sm whitespace-pre-wrap"><p className="mb-1 text-xs font-semibold">{t("lecture.view.note")}</p>{slide.script}</div>}
   <details><summary className="cursor-pointer text-sm">{t("lecture.work.slides")}</summary><div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">{slides.map((s,i)=><button key={s.id} className={"rounded border p-1 text-left text-xs "+(index===i?"ring-2 ring-emerald-700":"")} onClick={()=>jump(i)}><img loading="lazy" src={s.image} alt={t("lecture.work.slide")+" "+(i+1)} className="aspect-video w-full object-contain"/>{i+1} · {clock(s.start)}</button>)}</div></details>
  </>}
  <p className="text-xs text-neutral-500">{t("lecture.view.footer")}</p>
 </section>;
}
