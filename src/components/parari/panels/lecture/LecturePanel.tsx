"use client";
import {useState,lazy,Suspense} from "react";
import type {PanelEditorProps,PanelRendererProps} from "../panelDefinitionTypes";
import {serializeLecture,type LectureSettings} from "@/lib/parari/lecture/lectureSsot";
import {listLectures,type LectureSummary} from "@/lib/parari/lecture/localLecture";
const Workspace=lazy(()=>import("@/app/lecture-extractor/LectureWorkspace"));
const button="rounded-lg border px-3 py-2 text-sm font-semibold";
export function LectureRenderer(_props:PanelRendererProps<LectureSettings|null>){
 return <div className="rounded-lg border p-4 text-sm text-neutral-600"><strong>LECTURE</strong><p className="mt-1">講義の画像・音声・メモは端末内にあります。共有ビューには表示されません。</p></div>;
}
export function LecturePanelEditor({data,block,onChangeRaw}:PanelEditorProps<LectureSettings|null>){
 const [library,setLibrary]=useState<LectureSummary[]|null>(null),[opened,setOpened]=useState(false),[error,setError]=useState("");
 if(!data)return <p role="alert">Invalid LECTURE panel. Original SSOT retained.</p>;
 return <section className="rounded-lg border p-3 space-y-3">
  <LectureRenderer block={block} data={data}/>
  <p className="text-xs">保存済みの講義を接続します。作品に保存するのは参照IDのみです。</p>
  {onChangeRaw&&<button type="button" className={button} onClick={()=>{setError("");void listLectures().then(setLibrary).catch(e=>setError(String(e)));}}>端末内の講義を選択</button>}
  {library!==null&&<div className="space-y-2">{library.filter(x=>x.projectId).length===0&&<p className="text-xs">LECTURE EXTRACTORで元動画を選択し、スライドを保存してください。</p>}{library.filter(x=>x.projectId).map(item=><button key={item.key} type="button" className={button+" block w-full text-left"} onClick={()=>{setOpened(false);setLibrary(null);onChangeRaw?.(serializeLecture({version:1,projectId:item.projectId}));}}>{item.title} · {item.count}</button>)}</div>}
  {data.projectId&&<button type="button" className={button} onClick={()=>setOpened(v=>!v)}>{opened?"プレイヤーを閉じる":"この端末で再生"}</button>}
  <a className="block text-sm underline" href="/lecture-extractor" target="_blank" rel="noopener noreferrer">LECTURE EXTRACTORを開く</a>
  {opened&&data.projectId&&<Suspense fallback={<p>Loading…</p>}><Workspace key={data.projectId} boundProjectId={data.projectId} embedded/></Suspense>}
  {error&&<p role="alert" className="text-sm text-red-700">{error}</p>}
 </section>;
}
