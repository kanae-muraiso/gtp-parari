"use client";

import { useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import JSZip from "jszip";

type Slide = { id: string; start: number; image: string; script: string };
type Crop = { left: number; top: number; right: number; bottom: number };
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
export default function LectureExtractor() {
  const video = useRef<HTMLVideoElement>(null), scan = useRef<AbortController | null>(null), urlRef = useRef(""), busy = useRef(false);
  const [ready, setReady] = useState(false);
  const [url, setUrl] = useState(""), [name, setName] = useState(""), [title, setTitle] = useState(""), [duration, setDuration] = useState(0);
  const [slides, setSlides] = useState<Slide[]>([]), [crop, setCrop] = useState<Crop>(FULL), [interval, setInterval] = useState(2), [threshold, setThreshold] = useState(0.025);
  const [running, setRunning] = useState(false), [saving, setSaving] = useState(false), [progress, setProgress] = useState(0), [status, setStatus] = useState(""), [error, setError] = useState("");
  const [time, setTime] = useState(0), [playing, setPlaying] = useState(false), [rate, setRate] = useState(1), [original, setOriginal] = useState(false), [consent, setConsent] = useState(false);
  const [lang, setLang] = useState<"ja"|"en">("ja");
  const t = (ja: string, en: string) => lang === "ja" ? ja : en;
  const index = activeAt(slides, time), current = slides[index], disabled = running || saving;
  useEffect(() => { setLang(navigator.language.startsWith("ja") ? "ja" : "en"); return () => { scan.current?.abort(); if (urlRef.current) URL.revokeObjectURL(urlRef.current); }; }, []);
  function pick(file?: File) {
    if (!file || busy.current) return;
    video.current?.pause(); if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    const u = URL.createObjectURL(file); urlRef.current = u; setUrl(u); setName(file.name); setTitle(file.name.replace(/\.[^.]+$/, ""));
    setReady(false); setDuration(0); setTime(0); setSlides([]); setCrop(FULL); setOriginal(false); setStatus(""); setError(""); setConsent(false); setProgress(0);
  }
  async function extract() {
    const v = video.current; if (!v || !ready || !duration || busy.current) return;
    busy.current = true; const controller = new AbortController(); scan.current = controller;
    setRunning(true); setError(""); setStatus(""); setProgress(0); setSlides([]); v.pause();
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
      check(controller.signal); setSlides(found); setProgress(100); setStatus(t("抽出完了：","Extracted: ") + found.length);
    } catch (e) { if (!controller.signal.aborted) setError(fail(e)); else setStatus(t("中止しました。","Cancelled.")); }
    finally { if (scan.current === controller) scan.current = null; busy.current = false; setRunning(false); v.pause(); v.currentTime = 0; setTime(0); }
  }
  function jump(at: number) { const v = video.current; if (!v || disabled) return; v.currentTime = Math.max(0, Math.min(duration, at)); setTime(v.currentTime); }
  async function play() { const v = video.current; if (!v || disabled) return; try { if (v.paused) { if (v.ended || (slides.length && v.currentTime < slides[0].start)) jump(slides[0]?.start ?? 0); await v.play(); } else v.pause(); } catch (e) { setError(fail(e)); } }
  function remove(i: number) { if (slides.length <= 1) return; const next = slides.filter((_, j) => j !== i); setSlides(next); if (i === 0 && time < next[0].start) jump(next[0].start); }
  function addFrame() { const v=video.current; if (!v || disabled || v.seeking || v.readyState < 2) return; v.pause(); const at=v.currentTime; if (slides.some(s=>Math.abs(s.start-at)<0.1)) return; try { const canvas=document.createElement("canvas"); draw(v,canvas,crop,1920); setSlides(old=>[...old,{id:crypto.randomUUID(),start:at,image:canvas.toDataURL("image/jpeg",0.86),script:""}].sort((a,b)=>a.start-b.start)); } catch(e) {setError(fail(e));} }
  async function exportZip() {
    if (!slides.length || busy.current) return; busy.current = true; setSaving(true); setError("");
    try {
      const zip = new JSZip(), paths = slides.map((_, i) => "slides/slide-" + String(i + 1).padStart(3, "0") + ".jpg");
      for (let i = 0; i < slides.length; i++) zip.file(paths[i], slides[i].image.split(",")[1], { base64: true });
      zip.file("timeline.json", JSON.stringify({ version: 1, title, source: { name, duration }, slides: slides.map((s,i) => ({ id: s.id, start: s.start, end: slides[i+1]?.start ?? duration, image: paths[i], script: s.script })) }, null, 2));
      zip.file("page.ssot.txt", ssot(title, slides, paths, duration));
      const blob = await zip.generateAsync({ type: "blob" }), u = URL.createObjectURL(blob), a = document.createElement("a");
      a.href = u; a.download = "lecture-extractor.zip"; a.click(); window.setTimeout(() => URL.revokeObjectURL(u), 30000);
    } catch (e) { setError(fail(e)); } finally { busy.current = false; setSaving(false); }
  }
  async function savePage() {
    if (!slides.length || !consent || busy.current) return;
    busy.current = true; setSaving(true); setError(""); setStatus(t("保存準備中…","Preparing to save…"));
    const uploaded: string[] = []; let submitted = false;
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) throw new Error(t("PARARIにログインしてからお試しください。","Please sign in to PARARI first."));
      const requestId = crypto.randomUUID(), urls: string[] = [];
      for (let i = 0; i < slides.length; i++) {
        const path = session.user.id + "/inline/lecture-" + requestId + "-" + i + ".jpg";
        const blob = await (await fetch(slides[i].image)).blob();
        const { error: uploadError } = await supabase.storage.from("parari-images").upload(path, blob, { contentType: "image/jpeg", upsert: false });
        if (uploadError) throw uploadError; uploaded.push(path);
        urls.push(supabase.storage.from("parari-images").getPublicUrl(path).data.publicUrl);
        setStatus(t("画像を保存中：","Saving images: ") + (i+1) + "/" + slides.length);
      }
      submitted = true;
      const res = await fetch("/api/works/create", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + session.access_token }, body: JSON.stringify({ createRequestId: requestId, stableSlug: "lecture-" + requestId.slice(0, 8), template: { kind: "page", initialTitle: title.replace(/[\r\n]/g, " ").trim().slice(0, 200) || "Lecture", ssot: ssot(title, slides, urls, duration), privateImport: true } }) });
      const result = await res.json().catch(() => null);
      if (!res.ok || !result?.ok || !result.id) { if (res.status >= 400 && res.status < 500) submitted = false; throw new Error(result?.message || t("作品を保存できませんでした。","Could not save the work.")); }
      setStatus(t("作品を保存しました。下のリンクから開けます。","Work saved. Open it using the link below."));
      setSavedId(String(result.id));
    } catch (e) {
      if (!submitted && uploaded.length) { try { await supabase.storage.from("parari-images").remove(uploaded); } catch { /* library can manage unused images */ } }
      setError(fail(e) + (submitted ? t(" 保存結果が不明な場合は作品一覧をご確認ください。"," Check My Works if the result is uncertain.") : ""));
    } finally { busy.current = false; setSaving(false); }
  }
  const [savedId, setSavedId] = useState("");
  return <main lang={lang} className="min-h-screen bg-[#f5f7f4] text-[#18332b]">
    <div className="mx-auto max-w-5xl px-4 py-8">
      <header className="flex flex-wrap items-center justify-between gap-3"><a href="/" className="font-bold tracking-[.18em]">PARARI</a><button className={BTN} onClick={() => setLang(lang === "ja" ? "en" : "ja")}>{lang === "ja" ? "English" : "日本語"}</button></header>
      <h1 className="mt-8 text-3xl font-bold tracking-tight sm:text-5xl">LECTURE EXTRACTOR</h1>
      <p className="mt-3 text-neutral-600">{t("動画を選ぶだけ。スライドを抽出し、元音声を聴きながら内容単位で移動できます。","Choose a lecture video. Extract slides and navigate by content while listening to the original audio.")}</p>
      <section className="mt-6 rounded-2xl border bg-white p-4 sm:p-6">
        <label className="block font-semibold">{t("講義動画（MP4 / MOV / WebM）","Lecture video (MP4 / MOV / WebM)")}
          <input className="mt-2 block w-full text-sm" type="file" accept="video/*,.mov,.mp4,.webm" disabled={disabled} onChange={e => { setSavedId(""); pick(e.target.files?.[0]); }}/></label>
        <p className="mt-2 text-xs text-neutral-600">{t("動画はアップロードされません。対応コーデックはブラウザに依存します。","The video is not uploaded. Codec support depends on your browser.")}</p>
        {url && <div className="mt-4">
          <p className="text-xs break-all">{name} · {clock(duration)}</p>
          <div className="relative mt-2 overflow-hidden rounded-lg bg-neutral-900">
            <video ref={video} src={url} preload="auto" playsInline className={current && !original && !running ? "absolute h-px w-px opacity-0 pointer-events-none" : "block w-full max-h-[60vh] object-contain"} onLoadedMetadata={e => { const v=e.currentTarget; if (Number.isFinite(v.duration) && v.duration>0) setDuration(v.duration); else setError(t("動画の再生時間が取得できません。","Unknown video duration.")); v.playbackRate=rate; }} onLoadedData={()=>setReady(true)} onTimeUpdate={e => setTime(e.currentTarget.currentTime)} onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => setPlaying(false)} onError={() => setError(t("この動画をブラウザで再生できません。H.264のMP4などをお試しください。","This video cannot be decoded. Try an H.264 MP4."))}/>
            {current && !original && !running ? <img src={current.image} alt={"Slide "+(index+1)} className="mx-auto block max-h-[60vh] w-full object-contain"/> : null}
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
            <button className={BTN} disabled={disabled || !slides.length || index===0} onClick={() => jump(slides[index-1].start)}>⏮ {t("前","Previous")}</button>
            <button className={PRIMARY} disabled={disabled || !duration} onClick={play}>{playing ? "⏸" : "▶"} {playing ? t("一時停止","Pause") : t("再生","Play")}</button>
            <button className={BTN} disabled={disabled || index>=slides.length-1} onClick={() => jump(slides[index+1].start)}>{t("次","Next")} ⏭</button>
            <select aria-label={t("再生速度","Speed")} className={BTN} value={rate} disabled={disabled} onChange={e=>{const n=Number(e.target.value);setRate(n);if(video.current)video.current.playbackRate=n;}}>{[0.75,1,1.25,1.5,1.75,2,2.5].map(n=><option key={n} value={n}>{n}×</option>)}</select>
            {slides.length>0 && <button className={BTN} disabled={disabled} onClick={()=>setOriginal(!original)}>{original?t("スライド表示","Show slide"):t("元動画表示","Show video")}</button>}
          </div>
          <input aria-label={t("再生位置","Playback position")} type="range" min={0} max={duration||1} step={0.1} value={Math.min(time,duration)} disabled={disabled || !duration} onChange={e=>jump(Number(e.target.value))} className="mt-3 w-full"/>
          <p className="text-center text-xs tabular-nums">{clock(time)} / {clock(duration)}{slides.length ? " · Slide "+(index+1)+"/"+slides.length : ""}</p>
          <details className="mt-4 rounded-lg border p-3"><summary className="cursor-pointer text-sm font-semibold">{t("解析設定（必要な場合だけ）","Detection settings (optional)")}</summary>
            <p className="mt-2 text-xs">{t("講師の顔などを除外するには画像の端を切り取ります。再抽出時に反映されます。","Crop the edges to exclude the presenter. Applies when extracting again.")}</p>
            <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">{(["left","top","right","bottom"] as const).map((key,i)=><label key={key} className="text-xs">{t(["左","上","右","下"][i],key)} {crop[key]}%<input className="w-full" type="range" min={0} max={45} step={1} value={crop[key]} disabled={disabled} onChange={e=>setCrop({...crop,[key]:Number(e.target.value)})}/></label>)}</div>
            <div className="relative mt-2 aspect-video overflow-hidden rounded bg-neutral-200"><div className="absolute border-2 border-dashed border-emerald-700 bg-emerald-100/50" style={{left:crop.left+"%",right:crop.right+"%",top:crop.top+"%",bottom:crop.bottom+"%"}}/></div>
            <div className="mt-3 flex flex-wrap gap-4"><label className="text-sm">{t("解析間隔","Sample interval")} <select className={BTN} disabled={disabled} value={interval} onChange={e=>setInterval(Number(e.target.value))}>{[1,2,3,5].map(n=><option key={n} value={n}>{n}s</option>)}</select></label><label className="text-sm">{t("感度","Sensitivity")} <select className={BTN} disabled={disabled} value={threshold} onChange={e=>setThreshold(Number(e.target.value))}><option value={0.012}>{t("高","High")}</option><option value={0.025}>{t("標準","Normal")}</option><option value={0.05}>{t("低","Low")}</option></select></label></div>
          </details>
          <div className="mt-4 flex flex-wrap items-center gap-3"><button className={PRIMARY} disabled={disabled||!duration||!ready} onClick={()=>void extract()}>{t("スライド抽出","Extract slides")}</button>{running&&<><button className={BTN} onClick={()=>scan.current?.abort()}>{t("中止","Cancel")}</button><progress value={progress} max={100}/><span className="text-sm">{progress}%</span></>}</div>
        </div>}
        {status && <p role="status" className="mt-3 text-sm">{status}</p>}{error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
      </section>
      {slides.length>0&&<section className="mt-6 rounded-2xl border bg-white p-4 sm:p-6"><h2 className="text-xl font-bold">{t("スライド一覧","Slides")} · {slides.length}</h2><p className="mt-2 text-xs">{t("画像を選ぶと該当時刻に移動。不要な候補を削除できます。","Select an image to jump to its time. Remove unwanted candidates.")}</p>
        <button className={BTN+" mt-3"} disabled={disabled} onClick={addFrame}>{t("現在位置の画像を追加","Add frame at current time")}</button><div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">{slides.map((s,i)=><article key={s.id} className={"rounded-lg border p-2 "+(index===i?"border-emerald-700 ring-1 ring-emerald-700":"border-neutral-200")}><button className="block w-full text-left" disabled={disabled} onClick={()=>jump(s.start)}><img src={s.image} alt={"Slide "+(i+1)} className="aspect-video w-full rounded object-contain bg-neutral-100"/><span className="mt-1 block text-xs tabular-nums">{i+1}. {clock(s.start)}</span></button><button className="mt-1 text-xs underline text-neutral-600" disabled={disabled||slides.length<=1} onClick={()=>remove(i)}>{t("削除","Remove")}</button></article>)}</div>
        {current&&<label className="mt-5 block text-sm font-semibold">{t("現在のスライドの原稿（任意）","Script for current slide (optional)")}<textarea className="mt-2 w-full rounded border p-3 font-normal" rows={4} disabled={disabled} value={current.script} onChange={e=>setSlides(old=>old.map(s=>s.id===current.id?{...s,script:e.target.value}:s))}/></label>}
        <label className="mt-5 block text-sm font-semibold">{t("作品タイトル","Work title")}<input className="mt-1 block w-full rounded border p-2 font-normal" value={title} maxLength={200} disabled={disabled} onChange={e=>setTitle(e.target.value)}/></label>
        <button className={BTN+" mt-4"} disabled={disabled} onClick={()=>void exportZip()}>{t("画像・タイムライン・SSOTをZIP保存","Save images, timeline and SSOT as ZIP")}</button>
        <p className="mt-1 text-xs text-neutral-600">{t("ZIP内のSSOTは画像相対パスを含む素材用です。元動画は含まれません。","The ZIP contains source assets with relative image paths, not the original video.")}</p>
        <div className="mt-5 border-t pt-4"><label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={consent} disabled={disabled} onChange={e=>setConsent(e.target.checked)}/><span>{t("スライド画像をPARARIに送信することに同意します。画像はURLを知る人が閲覧できる可能性があります。利用権のある素材のみ保存してください。","I consent to uploading slide images to PARARI. Anyone with an image URL may be able to access it. Save only material you have permission to use.")}</span></label>
        <button className={PRIMARY+" mt-3"} disabled={disabled||!consent} onClick={()=>void savePage()}>{t("非公開PARARI作品を作成","Create private PARARI work")}</button><p className="mt-2 text-xs text-neutral-600">{t("ログイン・既存インポート利用資格が必要です。作品にはIMAGE・TEXT・時刻を保存します。音声同期再生はこの画面のみ。","Sign-in and existing import entitlement required. The work contains IMAGE, TEXT and time labels. Synchronized playback is available on this screen only.")}</p>
        {savedId&&<a className="mt-3 block underline" target="_blank" rel="noopener noreferrer" href={"/writing/"+encodeURIComponent(savedId)}>{t("作成した作品を開く","Open saved work")}</a>}</div>
      </section>}
    </div></main>;
}
