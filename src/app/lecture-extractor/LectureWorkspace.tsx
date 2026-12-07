"use client";

import { useEffect, useId, useRef, useState } from "react";
import { fileKey,readLocal,writeLocal,listLectures,deleteLecture,findLecture,checkLectureAudioSpace,type LocalLecture,type Slide,type Crop,type LectureSummary } from "@/lib/parari/lecture/localLecture";
import { serializeLecture,isLectureProjectId } from "@/lib/parari/lecture/lectureSsot";
import JSZip from "jszip";
import {extractLectureAudio} from "@/lib/parari/lecture/extractLectureAudio";

const FULL: Crop = { left: 0, top: 0, right: 0, bottom: 0 };
const clock = (s: number) => { const n = Math.max(0, Math.floor(s)); return [Math.floor(n / 3600), Math.floor(n / 60) % 60, n % 60].map(x => String(x).padStart(2, "0")).join(":"); };
const activeAt = (items: Slide[], t: number) => { let i = 0; while (i + 1 < items.length && items[i + 1].start <= t + 0.001) i++; return i; };
const fail = (e: unknown) => e instanceof Error ? e.message : String(e);
const check = (s: AbortSignal) => { if (s.aborted) throw new DOMException("Cancelled", "AbortError"); };
function seek(video: HTMLVideoElement, time: number, signal: AbortSignal) {
  check(signal);
  if (!video.seeking && video.readyState >= 2 && Math.abs(video.currentTime - time) < 0.02) return Promise.resolve();
  return new Promise<void>((resolve, reject) => {
    const finish = (error?: Error) => {
      clearTimeout(timer); video.removeEventListener("seeked", done); video.removeEventListener("error", bad); signal.removeEventListener("abort", abort);
      if (error) reject(error); else resolve();
    };
    const done = () => finish();
    const bad = () => finish(new Error("Video decoding failed."));
    const abort = () => finish(new DOMException("Cancelled", "AbortError"));
    const timer = window.setTimeout(() => finish(new Error("Video seek timed out.")), 15000);
    video.addEventListener("seeked", done, { once: true }); video.addEventListener("error", bad, { once: true }); signal.addEventListener("abort", abort, { once: true });
    try { video.currentTime = time; } catch (e) { finish(new Error(fail(e))); }
  });
}
function draw(video: HTMLVideoElement, canvas: HTMLCanvasElement, crop: Crop, maxWidth: number) {
  const x = Math.floor(video.videoWidth * crop.left / 100), y = Math.floor(video.videoHeight * crop.top / 100);
  const w = Math.max(1, Math.floor(video.videoWidth * (100 - crop.left - crop.right) / 100));
  const h = Math.max(1, Math.floor(video.videoHeight * (100 - crop.top - crop.bottom) / 100));
  const scale = Math.min(1, maxWidth / w); canvas.width = Math.max(1, Math.round(w * scale)); canvas.height = Math.max(1, Math.round(h * scale));
  const ctx = canvas.getContext("2d", { willReadFrequently: maxWidth === 160 });
  if (!ctx) throw new Error("Canvas is unavailable.");
  ctx.drawImage(video, x, y, w, h, 0, 0, canvas.width, canvas.height);
  return ctx;
}
function signature(video: HTMLVideoElement, canvas: HTMLCanvasElement, crop: Crop) {
  const ctx = draw(video, canvas, crop, 160), rgba = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  const result = new Uint8Array(rgba.length / 4);
  for (let i = 0; i < result.length; i++) result[i] = (rgba[i * 4] * 77 + rgba[i * 4 + 1] * 150 + rgba[i * 4 + 2] * 29) >> 8;
  return result;
}
function distance(a: Uint8Array, b: Uint8Array) {
  if (a.length !== b.length) return 1;
  let n = 0, sum = 0;
  for (let i = 0; i < a.length; i++) { const d = Math.abs(a[i] - b[i]); if (d > 24) n++; sum += d; }
  return Math.max(n / a.length, sum / (a.length * 100));
}
const safeText = (s: string) => s.replace(/\r\n?/g, "\n").split("\n").map(x => /^\s*\[[A-Za-z]/.test(x) ? "\u200b" + x : x).join("\n");
function ssot(title: string, slides: Slide[], urls: string[], duration: number) {
  return ["[PAGE]", "title: " + (title.replace(/[\r\n]/g, " ").trim().slice(0, 200) || "Lecture"), "visibility: private", "workType: page", "", ...slides.flatMap((s, i) => ["[IMAGE]", "url: " + urls[i], "caption: " + clock(s.start) + " – " + clock(slides[i + 1]?.start ?? duration), "", "[T]", safeText(s.script), ""])].join("\n");
}
const BTN = "rounded-lg border border-emerald-900/25 px-4 py-2 text-sm font-semibold disabled:opacity-40 disabled:cursor-not-allowed";
const PRIMARY = BTN + " bg-emerald-900 text-white";
export default function LectureExtractor({limit=null,boundProjectId,embedded=false,ownerId="preview-guest",onProjectSaved,onProjectRemoved}:{limit?:number|null;boundProjectId?:string;embedded?:boolean;ownerId?:string;onProjectSaved?:(id:string)=>void;onProjectRemoved?:(id:string)=>void}={}) {
  const callbacks=useRef({onProjectSaved,onProjectRemoved});callbacks.current={onProjectSaved,onProjectRemoved};
  const announcedProject=useRef<string|null>(null);
  const noteInputId=useId();
  const [projectId,setProjectId]=useState(""),[library,setLibrary]=useState<LectureSummary[]>([]),[libraryOpen,setLibraryOpen]=useState(false);
  const refreshLibrary=()=>listLectures(ownerId).then(setLibrary).catch(()=>setLocalStatus("error"));
  const video = useRef<HTMLVideoElement>(null), scan = useRef<AbortController | null>(null), urlRef = useRef(""), busy = useRef(false);
  const [ready, setReady] = useState(false);
  const sourceFile=useRef<File|null>(null);
  const [audio,setAudio]=useState<Blob|null>(null),[audioOnly,setAudioOnly]=useState(false),[audioPhase,setAudioPhase]=useState(false);
  const restoredId=useRef<string|null>(null);
  const [noteSlideId,setNoteSlideId]=useState<string|null>(null);
  const [projectKey, setProjectKey] = useState(""), [localStatus,setLocalStatus] = useState<"idle"|"saving"|"saved"|"error">("idle");
  const [url, setUrl] = useState(""), [name, setName] = useState(""), [title, setTitle] = useState(""), [duration, setDuration] = useState(0);
  const [slides, setSlides] = useState<Slide[]>([]), [crop, setCrop] = useState<Crop>(FULL), [interval, setInterval] = useState(2), [threshold, setThreshold] = useState(0.025);
  const [running, setRunning] = useState(false), [saving, setSaving] = useState(false), [progress, setProgress] = useState(0), [status, setStatus] = useState(""), [error, setError] = useState("");
  const [time, setTime] = useState(0), [playing, setPlaying] = useState(false), [rate, setRate] = useState(1), [original, setOriginal] = useState(false);
  const [lang, setLang] = useState<"ja"|"en">("ja");
  const t = (ja: string, en: string) => lang === "ja" ? ja : en;
  const index = activeAt(slides, time), current = slides[index], disabled = running || saving;
  const noteSlide=slides.find(s=>s.id===noteSlideId)??current, noteIndex=slides.findIndex(s=>s.id===noteSlide?.id);
  useEffect(() => { setLang(navigator.language.startsWith("ja") ? "ja" : "en"); return () => { scan.current?.abort(); if (urlRef.current) URL.revokeObjectURL(urlRef.current); }; }, []);
  useEffect(() => {
    if (!projectKey || !projectId || !slides.length || running) return;
    let active = true; setLocalStatus("saving");
    void writeLocal(ownerId,projectKey,{version:1,projectId,title,slides,crop,interval,threshold,audio:audio??undefined,duration,sourceName:name},limit).then(()=>{if(active){setLocalStatus("saved");if(announcedProject.current!==projectId){announcedProject.current=projectId;callbacks.current.onProjectSaved?.(projectId);}if(libraryOpen)void refreshLibrary();}}).catch(()=>{if(active)setLocalStatus("error");});
    return ()=>{active=false;};
  },[ownerId,projectKey,projectId,slides,title,crop,interval,threshold,running,limit,audio,duration,name]);
  async function pick(file?:File){
    if(!file||busy.current)return;
    busy.current=true;setSaving(true);setError("");
    const key=fileKey(file);
    try {
      const restored=await readLocal(ownerId,key,true);
      if(boundProjectId&&restored?.projectId!==boundProjectId)throw Error(t("このパネルに対応する元動画を選択してください。","Choose the original video for this panel."));
      if(!restored&&limit!==null&&(await listLectures(ownerId)).length>=limit)throw Error(t("FREEはこのブラウザで1作品まで保存できます。既存作品を削除するかPLUSをご利用ください。","FREE supports one saved lecture per browser. Remove an existing lecture or use PLUS."));
      setProjectKey("");setProjectId("");setLocalStatus("idle");setNoteSlideId(null);setAudio(null);setAudioOnly(false);sourceFile.current=file;
      video.current?.pause();if(urlRef.current)URL.revokeObjectURL(urlRef.current);
      const u=URL.createObjectURL(file);urlRef.current=u;setUrl(u);setName(file.name);setTitle(file.name.replace(/\.[^.]+$/,""));
      setReady(false);setDuration(0);setTime(0);setSlides([]);setCrop(FULL);setOriginal(false);setStatus("");setProgress(0);setInterval(2);setThreshold(0.025);
      if(restored?.version===1&&Array.isArray(restored.slides)&&restored.slides.length){
        setSlides(restored.slides);setAudio(restored.audio??null);setTitle(restored.title);setCrop(restored.crop);setInterval(restored.interval);setThreshold(restored.threshold);
        setStatus(t("端末に保存したスライドとメモを復元しました。","Restored slides and notes from this device."));
      }
      setProjectId(isLectureProjectId(restored?.projectId)?restored.projectId:crypto.randomUUID());setProjectKey(key);
    }catch(e){setError(fail(e));}
    finally{busy.current=false;setSaving(false);}
  }
  function applySaved(key:string,p:LocalLecture){
    if(!p.audio?.size||!p.projectId||!p.duration)return;
    video.current?.pause();if(urlRef.current)URL.revokeObjectURL(urlRef.current);
    sourceFile.current=null;const u=URL.createObjectURL(p.audio);urlRef.current=u;
    setProjectKey(key);setProjectId(p.projectId);setName(p.sourceName??p.title);setTitle(p.title);setSlides(p.slides);setCrop(p.crop);setInterval(p.interval);setThreshold(p.threshold);
    setAudio(p.audio);setAudioOnly(true);setUrl(u);setDuration(p.duration);setReady(false);setTime(0);setOriginal(false);setNoteSlideId(null);setError("");setStatus(t("保存済み講義を開きました。元動画は不要です。","Saved lecture opened. Original video not required."));
  }
  useEffect(()=>{
    if(!boundProjectId||restoredId.current===boundProjectId||busy.current)return;
    restoredId.current=boundProjectId;let live=true;
    void findLecture(ownerId,boundProjectId).then(found=>{if(live&&found?.project?.audio?.size&&!sourceFile.current)applySaved(found.key,found.project);}).catch(e=>{if(live)setError(fail(e));});
    return()=>{live=false;};
  },[ownerId,boundProjectId]);
  async function openSaved(item:LectureSummary){
    if(busy.current||!item.hasAudio||(boundProjectId&&boundProjectId!==item.projectId))return;
    busy.current=true;setSaving(true);try{const p=await readLocal(ownerId,item.key);if(!p?.audio?.size)throw Error("Saved audio missing.");applySaved(item.key,p);}catch(e){setError(fail(e));}finally{busy.current=false;setSaving(false);}
  }
  async function makeAudio(signal:AbortSignal){
    const file=sourceFile.current;if(!file)throw Error(t("元動画を選択してください。","Select the original video."));
    setAudioPhase(true);setProgress(0);
    try{const result=await extractLectureAudio(file,signal,f=>setProgress(Math.round(f*100)));await checkLectureAudioSpace(result);check(signal);return result;}
    finally{setAudioPhase(false);}
  }
  async function saveAudio(){
    if(busy.current||!slides.length||!sourceFile.current)return;
    busy.current=true;const controller=new AbortController();scan.current=controller;setRunning(true);setError("");video.current?.pause();
    try{const result=await makeAudio(controller.signal);setAudio(result);setStatus(t("音声の抽出完了。端末に保存します。","Audio extracted. Saving on this device."));}
    catch(e){if(!controller.signal.aborted)setError(fail(e));}
    finally{scan.current=null;busy.current=false;setRunning(false);}
  }
  async function eraseLocal(item:LectureSummary){
    if(busy.current||!window.confirm(t("この端末の保存済みスライドとメモを削除しますか？元動画は削除されません。","Delete the saved slides and notes on this device? The original video will not be deleted.")))return;
    busy.current=true;setSaving(true);setError("");
    try{
      if(item.key===projectKey){video.current?.pause();setProjectKey("");setProjectId("");setSlides([]);setAudio(null);setAudioOnly(false);sourceFile.current=null;setNoteSlideId(null);if(urlRef.current)URL.revokeObjectURL(urlRef.current);urlRef.current="";setUrl("");setName("");setDuration(0);setTime(0);setReady(false);setLocalStatus("idle");}
      await deleteLecture(ownerId,item.key);if(item.projectId){if(announcedProject.current===item.projectId)announcedProject.current=null;callbacks.current.onProjectRemoved?.(item.projectId);}await refreshLibrary();
    }catch(e){setError(fail(e));}
    finally{busy.current=false;setSaving(false);}
  }
  async function extract() {
    const v = video.current; if (!v || !ready || !duration || busy.current || audioOnly) return;
    if (slides.some(s=>s.script.trim()) && !window.confirm(t("再抽出すると現在のスライドとメモが置き換わります。先にZIPを保存することをおすすめします。続けますか？","Re-extraction replaces the current slides and notes. Export a ZIP first if needed. Continue?"))) return;
    busy.current = true; const controller = new AbortController(); scan.current = controller;
    setRunning(true); setError(""); setStatus(""); setProgress(0); v.pause();
    const analysis = document.createElement("canvas"), capture = document.createElement("canvas");
    const found: Slide[] = [];
    let base: Uint8Array | null = null, pending: { sig: Uint8Array; start: number } | null = null;
    try {
      for (let at = 0; at < duration; at += interval) {
        check(controller.signal); await seek(v, at, controller.signal); check(controller.signal);
        const sig = signature(v, analysis, crop);
        if (!base) {
          draw(v, capture, crop, 1920); found.push({ id: crypto.randomUUID(), start: 0, image: capture.toDataURL("image/jpeg", 0.86), script: "" }); base = sig;
        } else if (distance(base, sig) < threshold) { pending = null; }
        else if (pending && distance(pending.sig, sig) < Math.max(0.008, threshold * 0.65)) {
          draw(v, capture, crop, 1920); found.push({ id: crypto.randomUUID(), start: pending.start, image: capture.toDataURL("image/jpeg", 0.86), script: "" }); base = sig; pending = null;
          if (found.length >= 400) throw new Error(t("400枚に達しました。感度を下げて再試行してください。","400 slides reached. Try lower sensitivity."));
        } else { pending = { sig, start: at }; }
        setProgress(Math.min(99, Math.round(at / duration * 100)));
      }
      check(controller.signal); setSlides(found); setProgress(100); setStatus(t("スライド抽出完了：","Slides extracted: ") + found.length);
      if(!audio){try{const result=await makeAudio(controller.signal);setAudio(result);setStatus(t("スライドと音声の抽出完了：","Slides and audio extracted: ")+found.length);}catch(e){if(!controller.signal.aborted)setError(t("音声の抽出に失敗しました。元動画による再生は可能です。再試行してください。","Audio extraction failed. Original video playback remains available. Retry.")+" "+fail(e));}}
    } catch (e) { if (!controller.signal.aborted) setError(fail(e)); else setStatus(t("中止しました。","Cancelled.")); }
    finally { if (scan.current === controller) scan.current = null; busy.current = false; setRunning(false); v.pause(); v.currentTime = 0; setTime(0); }
  }
  function jump(at: number) { const v = video.current; if (!v || disabled) return; v.currentTime = Math.max(0, Math.min(duration, at)); setTime(v.currentTime); }
  async function play() { const v = video.current; if (!v || disabled) return; try { if (v.paused) { if (v.ended || (slides.length && v.currentTime < slides[0].start)) jump(slides[0]?.start ?? 0); await v.play(); } else v.pause(); } catch (e) { setError(fail(e)); } }
  function remove(i: number) { if (slides.length <= 1) return; if(slides[i].script.trim() && !window.confirm(t("このスライドのメモも削除しますか？","Remove this slide and its note?")))return; const next = slides.filter((_, j) => j !== i); setSlides(next); if (i === 0 && time < next[0].start) jump(next[0].start); }
  function addFrame() { const v=video.current; if (!v || disabled || audioOnly || v.seeking || v.readyState < 2) return; v.pause(); const at=v.currentTime; if (slides.some(s=>Math.abs(s.start-at)<0.1)) return; try { const canvas=document.createElement("canvas"); draw(v,canvas,crop,1920); setSlides(old=>[...old,{id:crypto.randomUUID(),start:at,image:canvas.toDataURL("image/jpeg",0.86),script:""}].sort((a,b)=>a.start-b.start)); } catch(e) {setError(fail(e));} }
  async function exportZip() {
    if (!slides.length || busy.current) return; busy.current = true; setSaving(true); setError("");
    try {
      const zip = new JSZip(), paths = slides.map((_, i) => "slides/slide-" + String(i + 1).padStart(3, "0") + ".jpg");
      for (let i = 0; i < slides.length; i++) zip.file(paths[i], slides[i].image.split(",")[1], { base64: true });
      if(audio)zip.file("lecture.m4a",audio);
      zip.file("timeline.json", JSON.stringify({ version: 1, title, audio:audio?"lecture.m4a":null, source: { name, duration }, slides: slides.map((s,i) => ({ id: s.id, start: s.start, end: slides[i+1]?.start ?? duration, image: paths[i], script: s.script })) }, null, 2));
      zip.file("page.ssot.txt", ssot(title, slides, paths, duration));
      if(projectId)zip.file("lecture.ssot.txt","[PAGE]\ntitle: Lecture\nvisibility: private\nworkType: page\n\n"+serializeLecture({version:1,projectId})+"\n");
      zip.file("notes.txt", title+"\n\n"+slides.map((s,i)=>"Slide "+(i+1)+" · "+clock(s.start)+" – "+clock(slides[i+1]?.start??duration)+"\n"+s.script).join("\n\n"));
      const blob = await zip.generateAsync({ type: "blob" }), u = URL.createObjectURL(blob), a = document.createElement("a");
      a.href = u; a.download = "lecture-extractor.zip"; a.click(); window.setTimeout(() => URL.revokeObjectURL(u), 30000);
    } catch (e) { setError(fail(e)); } finally { busy.current = false; setSaving(false); }
  }
  return <div lang={lang} className={(embedded?"":"min-h-screen ")+"bg-[#f5f7f4] text-[#18332b]"}>
    <div className={embedded?"w-full px-0 py-1":"mx-auto max-w-5xl px-4 py-8"}>
      {!embedded&&<header className="flex flex-wrap items-center justify-between gap-3"><a href="/" className="font-bold tracking-[.18em]">PARARI</a><button className={BTN} onClick={() => setLang(lang === "ja" ? "en" : "ja")}>{lang === "ja" ? "English" : "日本語"}</button></header>}
      <h2 className={embedded?"text-lg font-bold":"mt-8 text-3xl font-bold tracking-tight sm:text-5xl"}>{embedded?"LECTURE":"LECTURE EXTRACTOR"}</h2>
      <p className="mt-3 text-neutral-600">{t("動画を選ぶだけ。スライドを抽出し、元音声を聴きながら内容単位で移動できます。","Choose a lecture video. Extract slides and navigate by content while listening to the original audio.")}</p>
      {<section className="mt-4"><button className={BTN} disabled={disabled} onClick={()=>{setLibraryOpen(!libraryOpen);if(!libraryOpen)void refreshLibrary();}}>{t("端末内の保存作品","Saved on this device")}</button>{limit!==null&&<span className="ml-3 text-xs">FREE · {limit} {t("作品まで","saved lecture")}</span>}{libraryOpen&&<div className="mt-2 rounded-lg border bg-white p-3">{library.length===0?<p className="text-sm">{t("保存作品はありません。","No saved lectures.")}</p>:library.map(item=><div key={item.key} className="flex items-center justify-between gap-2 border-b py-2 text-sm"><span className="break-all">{item.title} · {item.count}{item.hasAudio?" · "+(item.audioBytes/1000000).toFixed(1)+" MB":""}</span>{item.hasAudio&&<button className={BTN} disabled={disabled||!!boundProjectId&&boundProjectId!==item.projectId} onClick={()=>void openSaved(item)}>{t("開く","Open")}</button>}<button className={BTN} disabled={disabled} onClick={()=>void eraseLocal(item)}>{t("削除","Delete")}</button></div>)}<p className="mt-2 text-xs">{t("音声保存済みの作品は「開く」だけで再生できます。旧作品は元動画を選択してください。","Open lectures with saved audio directly. Select the original video for older projects.")}</p></div>}</section>}
      <section className="mt-6 rounded-2xl border bg-white p-4 sm:p-6">
        <label className="block font-semibold">{t("講義動画（MP4 / MOV / WebM）","Lecture video (MP4 / MOV / WebM)")}
          <input className="mt-2 block w-full text-sm" type="file" accept="video/*,.mov,.mp4,.webm" disabled={disabled} onChange={e => { const f=e.target.files?.[0]; e.target.value=""; void pick(f); }}/></label>
        {boundProjectId&&!url&&<p className="mt-2 text-sm">{t("保存済み講義の元動画を選択すると、スライドとメモが復元されます。","Select the original video to restore saved slides and notes.")}</p>}
        <p className="mt-2 text-xs text-neutral-600">{t("動画・抽出画像・メモは端末内だけに保存されます。対応コーデックはブラウザに依存します。","Video, slide images and notes stay on your device. Codec support depends on your browser.")}</p>
        {url && <div className="mt-4">
          <p className="text-xs break-all">{name} · {clock(duration)}</p>
          <div className="relative mt-2 overflow-hidden rounded-lg bg-neutral-900">
            <video ref={video} src={url} preload="auto" playsInline className={audioOnly || current && !original && !running ? "absolute h-px w-px opacity-0 pointer-events-none" : "block w-full max-h-[60vh] object-contain"} onLoadedMetadata={e => { const v=e.currentTarget; if (Number.isFinite(v.duration) && v.duration>0) { if(!audioOnly)setDuration(v.duration); else if(Math.abs(v.duration-duration)>0.5)setError(t("音声と元動画の長さに差があります。","Audio duration differs from the original video.")); } else setError(t("動画の再生時間が取得できません。","Unknown video duration.")); v.playbackRate=rate; }} onLoadedData={()=>setReady(true)} onTimeUpdate={e => setTime(e.currentTarget.currentTime)} onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => setPlaying(false)} onError={() => setError(t("この動画をブラウザで再生できません。H.264のMP4などをお試しください。","This video cannot be decoded. Try an H.264 MP4."))}/>
            {current && (audioOnly || !original && !running) ? <img src={current.image} alt={"Slide "+(index+1)} className="mx-auto block max-h-[60vh] w-full object-contain"/> : null}
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
            <button className={BTN} disabled={disabled || !slides.length || index===0} onClick={() => jump(slides[index-1].start)}>⏮ {t("前","Previous")}</button>
            <button className={PRIMARY} disabled={disabled || !duration} onClick={play}>{playing ? "⏸" : "▶"} {playing ? t("一時停止","Pause") : t("再生","Play")}</button>
            <button className={BTN} disabled={disabled || index>=slides.length-1} onClick={() => jump(slides[index+1].start)}>{t("次","Next")} ⏭</button>
            <select aria-label={t("再生速度","Speed")} className={BTN} value={rate} disabled={disabled} onChange={e=>{const n=Number(e.target.value);setRate(n);if(video.current)video.current.playbackRate=n;}}>{[0.75,1,1.25,1.5,1.75,2,2.5].map(n=><option key={n} value={n}>{n}×</option>)}</select>
            {slides.length>0 && !audioOnly && <button className={BTN} disabled={disabled} onClick={()=>setOriginal(!original)}>{original?t("スライド表示","Show slide"):t("元動画表示","Show video")}</button>}
          </div>
          <input aria-label={t("再生位置","Playback position")} type="range" min={0} max={duration||1} step={0.1} value={Math.min(time,duration)} disabled={disabled || !duration} onChange={e=>jump(Number(e.target.value))} className="mt-3 w-full"/>
          <p className="text-center text-xs tabular-nums">{clock(time)} / {clock(duration)}{slides.length ? " · Slide "+(index+1)+"/"+slides.length : ""}</p>
          {noteSlide&&<div className="mt-4 rounded-lg border border-emerald-900/15 bg-emerald-50/40 p-3">
            <label className="block text-sm font-semibold" htmlFor={noteInputId}>{t("スライドのメモ","Slide notes")} · Slide {noteIndex+1} <span className="font-normal text-neutral-600">{clock(noteSlide.start)}</span></label>
            <textarea id={noteInputId} className="mt-2 w-full rounded border bg-white p-3 text-sm" rows={4} placeholder={t("気づいたこと、質問、要点など…","Key points, questions, thoughts…")} disabled={disabled} value={noteSlide.script} onFocus={()=>setNoteSlideId(noteSlide.id)} onBlur={()=>setNoteSlideId(null)} onChange={e=>{const value=e.target.value;setSlides(old=>old.map(s=>s.id===noteSlide.id?{...s,script:value}:s));}}/>
            <p className="mt-1 text-xs text-neutral-600">{localStatus==="saving"?t("端末に保存中…","Saving locally…"):localStatus==="saved"?t("端末に自動保存済み","Saved on this device"):localStatus==="error"?t("保存に失敗しました。ZIPでバックアップしてください。","Saving failed. Export a ZIP."):""}{noteSlideId&&noteSlide.id!==current?.id?t(" · 入力中のメモは元のスライドに固定しています。"," · Your note stays on the slide you started editing."):""}</p>
          </div>}
          {!audioOnly&&<details className="mt-4 rounded-lg border p-3"><summary className="cursor-pointer text-sm font-semibold">{t("解析設定（必要な場合だけ）","Detection settings (optional)")}</summary>
            <p className="mt-2 text-xs">{t("講師の顔などを除外するには画像の端を切り取ります。再抽出時に反映されます。","Crop the edges to exclude the presenter. Applies when extracting again.")}</p>
            <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">{(["left","top","right","bottom"] as const).map((key,i)=><label key={key} className="text-xs">{t(["左","上","右","下"][i],key)} {crop[key]}%<input className="w-full" type="range" min={0} max={45} step={1} value={crop[key]} disabled={disabled} onChange={e=>setCrop({...crop,[key]:Number(e.target.value)})}/></label>)}</div>
            <div className="relative mt-2 aspect-video overflow-hidden rounded bg-neutral-200"><div className="absolute border-2 border-dashed border-emerald-700 bg-emerald-100/50" style={{left:crop.left+"%",right:crop.right+"%",top:crop.top+"%",bottom:crop.bottom+"%"}}/></div>
            <div className="mt-3 flex flex-wrap gap-4"><label className="text-sm">{t("解析間隔","Sample interval")} <select className={BTN} disabled={disabled} value={interval} onChange={e=>setInterval(Number(e.target.value))}>{[1,2,3,5].map(n=><option key={n} value={n}>{n}s</option>)}</select></label><label className="text-sm">{t("感度","Sensitivity")} <select className={BTN} disabled={disabled} value={threshold} onChange={e=>setThreshold(Number(e.target.value))}><option value={0.012}>{t("高","High")}</option><option value={0.025}>{t("標準","Normal")}</option><option value={0.05}>{t("低","Low")}</option></select></label></div>
          </details>}
          {!audioOnly&&<div className="mt-4 flex flex-wrap items-center gap-3"><button className={PRIMARY} disabled={disabled||!duration||!ready} onClick={()=>void extract()}>{t("スライドと音声を抽出","Extract slides and audio")}</button>{slides.length>0&&!audio&&<button className={BTN} disabled={disabled} onClick={()=>void saveAudio()}>{t("音声のみ抽出・保存","Extract and save audio")}</button>}{running&&<><button className={BTN} onClick={()=>scan.current?.abort()}>{t("中止","Cancel")}</button><progress value={progress} max={100}/><span className="text-sm">{audioPhase?t("音声抽出","Audio extraction"):t("スライド抽出","Slide extraction")} {progress}%</span></>}</div>}
        </div>}
        {status && <p role="status" className="mt-3 text-sm">{status}</p>}{error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
      </section>
      {slides.length>0&&<section className="mt-6 rounded-2xl border bg-white p-4 sm:p-6"><h2 className="text-xl font-bold">{t("スライド一覧","Slides")} · {slides.length}</h2><p className="mt-2 text-xs">{t("画像を選ぶと該当時刻に移動。不要な候補を削除できます。","Select an image to jump to its time. Remove unwanted candidates.")}</p>
        <button className={BTN+" mt-3"} disabled={disabled||audioOnly} onClick={addFrame}>{t("現在位置の画像を追加","Add frame at current time")}</button><div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">{slides.map((s,i)=><article key={s.id} className={"rounded-lg border p-2 "+(index===i?"border-emerald-700 ring-1 ring-emerald-700":"border-neutral-200")}><button className="block w-full text-left" disabled={disabled} onClick={()=>jump(s.start)}><img src={s.image} alt={"Slide "+(i+1)} className="aspect-video w-full rounded object-contain bg-neutral-100"/><span className="mt-1 block text-xs tabular-nums">{i+1}. {clock(s.start)}</span>{s.script.trim()&&<span className="block truncate text-xs text-emerald-800">📝 {s.script}</span>}</button><button className="mt-1 text-xs underline text-neutral-600" disabled={disabled||slides.length<=1} onClick={()=>remove(i)}>{t("削除","Remove")}</button></article>)}</div>

        <label className="mt-5 block text-sm font-semibold">{t("作品タイトル","Work title")}<input className="mt-1 block w-full rounded border p-2 font-normal" value={title} maxLength={200} disabled={disabled} onChange={e=>setTitle(e.target.value)}/></label>
        {!embedded&&projectId&&localStatus==="saved"&&<button className={BTN+" mt-4 mr-2"} disabled={disabled} onClick={()=>void navigator.clipboard.writeText(serializeLecture({version:1,projectId})).then(()=>setStatus(t("LECTUREパネルをコピーしました。","LECTURE panel copied."))).catch(e=>setError(fail(e)))}>{t("LECTUREパネルをコピー","Copy LECTURE panel")}</button>}
        <button className={BTN+" mt-4"} disabled={disabled} onClick={()=>void exportZip()}>{t("講義をZIP保存","Save lecture as ZIP")}</button>
        <p className="mt-1 text-xs text-neutral-600">{t("ZIPに元動画は含まれません。保存済み音声・画像・メモ・時刻情報をまとめます。","ZIP includes saved audio, slides, notes and timecodes, not the original video.")}</p>
        <p className="mt-3 text-xs text-neutral-600" role="status">{localStatus==="saving"?t("端末に保存中…","Saving on this device…"):localStatus==="saved"?t("スライド・メモ・抽出済み音声を端末に保存しました。","Slides, notes and extracted audio saved on this device."):localStatus==="error"?t("端末への保存に失敗しました。ZIPを保存してください。","Local saving failed. Export a ZIP."):""}</p>
        <p className="mt-2 text-xs text-neutral-600">{t("ブラウザのデータを消去すると失われることがあります。大切なメモはZIPでバックアップしてください。講義資料は公開・共有せず、利用権の範囲でご自身の端末に保存してください。","Browser data can be cleared. Back up important notes as ZIP. Keep lecture material on your device and respect its usage rights.")}</p>
      </section>}
    </div></div>;
}
