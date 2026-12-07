"use client";
import {useEffect,useRef,useState} from "react";
import {supabase} from "@/lib/supabaseClient";
import {findLecture,type LocalLecture} from "@/lib/parari/lecture/localLecture";
const clock=(s:number)=>{const n=Math.max(0,Math.floor(s||0));return [Math.floor(n/3600),Math.floor(n/60)%60,n%60].map(v=>String(v).padStart(2,"0")).join(":");};
const btn="rounded-lg border px-3 py-2 text-sm disabled:opacity-40";
type View={project:LocalLecture;url:string};
export default function PersonalLectureViewer({ownerId,projectId}:{ownerId:string;projectId:string}){
 const [view,setView]=useState<View|null>(null),[status,setStatus]=useState("確認中…"),[time,setTime]=useState(0),[rate,setRate]=useState(1);
 const audio=useRef<HTMLAudioElement>(null);
 useEffect(()=>{
  let live=true,allowed=true,url="";
  function clear(){allowed=false;audio.current?.pause();if(url)URL.revokeObjectURL(url);url="";if(live){setView(null);setStatus("作者本人の端末でのみ閲覧できます。");}}
  const {data:{subscription}}=supabase.auth.onAuthStateChange((_event,session)=>{if(!session||session.user.id!==ownerId)clear();});
  async function load(){
   try{
    const {data:{user},error}=await supabase.auth.getUser();
    if(!live||!allowed)return;
    if(error||user?.id!==ownerId){clear();return;}
    const found=await findLecture(ownerId,projectId);
    if(!live||!allowed)return;
    const p=found?.project;
    if(!p||p.projectId!==projectId||!p.slides.length){setStatus("この端末に保存された講義がありません。編集画面で講義を準備してください。");return;}
    url=p.audio?.size?URL.createObjectURL(p.audio):"";
    setView({project:p,url});setStatus("");
   }catch{if(live&&allowed)setStatus("端末内の講義を読み込めませんでした。");}
  }
  void load();
  return()=>{live=false;allowed=false;subscription.unsubscribe();if(url)URL.revokeObjectURL(url);};
 },[ownerId,projectId]);
 const p=view?.project,slides=p?.slides??[];
 let index=0;while(index+1<slides.length&&slides[index+1].start<=time+0.001)index++;
 const slide=slides[index];
 function jump(i:number){const s=slides[i];if(!s)return;if(audio.current)audio.current.currentTime=s.start;setTime(s.start);}
 return <section className="w-full space-y-3 rounded-xl border bg-white p-3 text-neutral-900">
  <div className="flex flex-wrap items-center gap-2"><strong>LECTURE</strong><span className="rounded bg-neutral-100 px-2 py-1 text-xs">自分用・端末内保存</span></div>
  {status&&<p role="status" className="text-sm">{status}</p>}
  {p&&slide&&<>
   <h3 className="font-semibold">{p.title}</h3>
   <img src={slide.image} alt={"Slide "+(index+1)} className="w-full rounded bg-neutral-100 object-contain max-h-[65vh]"/>
   {view?.url?<audio ref={audio} src={view.url} controls preload="metadata" className="w-full" onTimeUpdate={e=>setTime(e.currentTarget.currentTime)} onLoadedMetadata={e=>{e.currentTarget.playbackRate=rate;}} onError={()=>setStatus("音声を再生できませんでした。")}/>:<p className="text-xs">音声は未保存です。編集画面で音声を抽出してください。</p>}
   <div className="flex flex-wrap items-center gap-2">
    <button className={btn} disabled={index===0} onClick={()=>jump(index-1)}>前</button>
    <button className={btn} disabled={index===slides.length-1} onClick={()=>jump(index+1)}>次</button>
    <span className="text-xs tabular-nums">{index+1}/{slides.length} · {clock(time)}</span>
    {view?.url&&<select aria-label="再生速度" className={btn} value={rate} onChange={e=>{const r=Number(e.target.value);setRate(r);if(audio.current)audio.current.playbackRate=r;}}>{[.75,1,1.25,1.5,1.75,2,2.5].map(r=><option key={r} value={r}>{r}×</option>)}</select>}
   </div>
   {slide.script&&<div className="rounded bg-neutral-50 p-3 text-sm whitespace-pre-wrap"><p className="mb-1 text-xs font-semibold">メモ</p>{slide.script}</div>}
   <details><summary className="cursor-pointer text-sm">スライド一覧</summary><div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">{slides.map((s,i)=><button key={s.id} className={"rounded border p-1 text-left text-xs "+(index===i?"ring-2 ring-emerald-700":"")} onClick={()=>jump(i)}><img loading="lazy" src={s.image} alt={"Slide "+(i+1)} className="aspect-video w-full object-contain"/>{i+1} · {clock(s.start)}</button>)}</div></details>
  </>}
  <p className="text-xs text-neutral-500">講義資料・音声・メモは共有されません。変更は編集画面で行えます。</p>
 </section>;
}
