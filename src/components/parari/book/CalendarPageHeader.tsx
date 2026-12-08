"use client";

import { useState } from "react";
import { usePreferredUiLocale } from "@/components/parari/settings/PreferredUiLocale";
import { calendarTitle, type CalendarStamp } from "@/lib/parari/page/calendarPage";
import type { UiLocale } from "@/lib/parari/i18n/locale";

const labels: Record<UiLocale, readonly [string,string,string,string,string,string]> = {
 ja:["新しい記録","カレンダー","日付","時刻","日時昇順","日時降順"],
 en:["New entry","Calendar","Date","Time","Oldest first","Newest first"],
 ko:["새 기록","달력","날짜","시간","오래된 순","최신 순"],
 "zh-CN":["新建记录","日历","日期","时间","日期升序","日期降序"],
 "zh-TW":["新增記錄","日曆","日期","時間","日期升序","日期降序"],
 es:["Nueva entrada","Calendario","Fecha","Hora","Más antiguas primero","Más recientes primero"],
 "pt-BR":["Novo registro","Calendário","Data","Hora","Mais antigos primeiro","Mais recentes primeiro"],
 de:["Neuer Eintrag","Kalender","Datum","Uhrzeit","Älteste zuerst","Neueste zuerst"],
 fr:["Nouvelle entrée","Calendrier","Date","Heure","Plus anciennes d’abord","Plus récentes d’abord"],
 it:["Nuova voce","Calendario","Data","Ora","Meno recenti prima","Più recenti prima"],
};

const shareLabels: Record<UiLocale, readonly [string,string,string,string,string,string,string,string]> = {
 "ja": [
  "投稿",
  "本文をコピー",
  "PAGEのURLをコピー",
  "本文とURLをコピー",
  "コピーしました",
  "コピーできませんでした",
  "URLのコピーでは公開設定は変わりません。",
  "日時を編集"
 ],
 "en": [
  "Share",
  "Copy text",
  "Copy PAGE URL",
  "Copy text and URL",
  "Copied",
  "Could not copy",
  "Copying a URL does not change visibility.",
  "Edit date and time"
 ],
 "ko": [
  "공유",
  "본문 복사",
  "PAGE URL 복사",
  "본문과 URL 복사",
  "복사했습니다",
  "복사하지 못했습니다",
  "URL을 복사해도 공개 설정은 변경되지 않습니다.",
  "날짜 및 시간 편집"
 ],
 "zh-CN": [
  "分享",
  "复制正文",
  "复制 PAGE 链接",
  "复制正文和链接",
  "已复制",
  "复制失败",
  "复制链接不会更改公开设置。",
  "编辑日期和时间"
 ],
 "zh-TW": [
  "分享",
  "複製正文",
  "複製 PAGE 連結",
  "複製正文和連結",
  "已複製",
  "複製失敗",
  "複製連結不會變更公開設定。",
  "編輯日期和時間"
 ],
 "es": [
  "Compartir",
  "Copiar texto",
  "Copiar URL de PAGE",
  "Copiar texto y URL",
  "Copiado",
  "No se pudo copiar",
  "Copiar la URL no cambia la visibilidad.",
  "Editar fecha y hora"
 ],
 "pt-BR": [
  "Compartilhar",
  "Copiar texto",
  "Copiar URL da PAGE",
  "Copiar texto e URL",
  "Copiado",
  "Não foi possível copiar",
  "Copiar o URL não altera a visibilidade.",
  "Editar data e hora"
 ],
 "de": [
  "Teilen",
  "Text kopieren",
  "PAGE-URL kopieren",
  "Text und URL kopieren",
  "Kopiert",
  "Kopieren fehlgeschlagen",
  "Das Kopieren der URL ändert die Sichtbarkeit nicht.",
  "Datum und Uhrzeit bearbeiten"
 ],
 "fr": [
  "Partager",
  "Copier le texte",
  "Copier l’URL de la PAGE",
  "Copier le texte et l’URL",
  "Copié",
  "Échec de la copie",
  "Copier l’URL ne modifie pas la visibilité.",
  "Modifier la date et l’heure"
 ],
 "it": [
  "Condividi",
  "Copia testo",
  "Copia URL della PAGE",
  "Copia testo e URL",
  "Copiato",
  "Impossibile copiare",
  "Copiare l’URL non modifica la visibilità.",
  "Modifica data e ora"
 ]
};

export function useCalendarPageLabels() {
 const {locale}=usePreferredUiLocale("ja");
 const [create,calendar,date,time,ascending,descending]=labels[locale];
 return {locale,create,calendar,date,time,ascending,descending};
}

type Props = {
 stamp: CalendarStamp;
 entries: readonly {id:string;stamp:CalendarStamp}[];
 onNavigate: (id:string)=>void;
 onCreate?: ()=>void;
 onChange?: (stamp:CalendarStamp)=>void;
 showTitle?: boolean;
 getShareText?: ()=>string;
 sharePageId?: string;
 disabled?: boolean;
};

export function CalendarPageHeader({stamp,entries,onNavigate,onCreate,onChange,showTitle=true,disabled,getShareText,sharePageId}:Props) {
 const {locale,create,calendar,date,time}=useCalendarPageLabels();
 const [expanded,setExpanded]=useState(false);
 const [editingStamp,setEditingStamp]=useState(false);
 const [shareOpen,setShareOpen]=useState(false);
 const [copyStatus,setCopyStatus]=useState("");
 const [share,copyText,copyUrl,copyBoth,copied,copyFailed,privacyNotice,editStamp]=shareLabels[locale];
 async function copy(kind:"text"|"url"|"both") {
  setCopyStatus("");
  try {
   const body=kind==="url"?"":getShareText?.()??"";
   const url=sharePageId?new URL("/p/"+encodeURIComponent(sharePageId),window.location.origin).href:"";
   const value=kind==="text"?body:kind==="url"?url:[body,url].filter(Boolean).join("\n\n");
   if(!value.trim()) throw new Error("Empty content");
   await navigator.clipboard.writeText(value);
   setCopyStatus(copied);
  } catch { setCopyStatus(copyFailed); }
 }
 const [month,setMonth]=useState(stamp.date.slice(0,7));
 const [selected,setSelected]=useState("");
 const [year,m]=month.split("-").map(Number);
 const first=new Date(Date.UTC(year,m-1,1));
 const days=new Date(Date.UTC(year,m,0)).getUTCDate();
 const format=(d:Date,options:Intl.DateTimeFormatOptions)=>new Intl.DateTimeFormat(locale,{...options,timeZone:"UTC"}).format(d);
 const move=(offset:number)=>{
  const next=new Date(Date.UTC(year,m-1+offset,1)).toISOString().slice(0,7);
  setMonth(next);setSelected("");
 };
 const matches=(day:string)=>entries.filter(e=>e.stamp.date===day).sort((a,b)=>a.stamp.time.localeCompare(b.stamp.time));
 const choose=(day:string)=>{
  const results=matches(day);
  if(results.length===1){setExpanded(false);onNavigate(results[0].id);}
  else setSelected(day);
 };
 return <section className="space-y-3 rounded-xl border border-neutral-200 p-3">
  {(showTitle||onCreate||onChange)&&<div className="flex items-center justify-between gap-3">
   <div className="min-w-0 flex-1">
    {showTitle&&<h2 className="text-xl font-bold">{format(new Date(stamp.date+"T00:00:00Z"),{year:"numeric",month:"long",day:"numeric",weekday:"short"})}{stamp.time?" "+stamp.time:""}{onChange&&<button type="button" onClick={()=>setEditingStamp(!editingStamp)} aria-label={editStamp} aria-expanded={editingStamp} className="ml-2 text-sm text-neutral-500">✎</button>}</h2>}
    {onChange&&editingStamp&&<div className="mt-1 flex flex-wrap gap-2 text-xs">
     <input type="date" aria-label={date} value={stamp.date} onChange={e=>{if(e.target.value&&/^\d{4}-\d{2}-\d{2}$/.test(e.target.value)){onChange({...stamp,date:e.target.value});setMonth(e.target.value.slice(0,7));setSelected("");}}} />
     <input type="time" aria-label={time} value={stamp.time} onChange={e=>onChange({...stamp,time:e.target.value})}/>
    </div>}
   </div>
   {sharePageId&&getShareText&&<button type="button" aria-expanded={shareOpen} onClick={()=>{setShareOpen(!shareOpen);setCopyStatus("");}} className="rounded-lg border border-neutral-300 px-3 py-2 text-sm font-semibold">{share}</button>}
   {onCreate&&<button type="button" aria-label={create} title={create} disabled={disabled} onClick={onCreate} className="grid h-14 w-14 shrink-0 place-items-center rounded-xl bg-neutral-900 text-4xl leading-none text-white disabled:opacity-50">+</button>}
  </div>}
  {shareOpen&&sharePageId&&getShareText&&<div className="space-y-2 rounded-lg border p-2 text-sm">
   <button type="button" className="block w-full rounded-md p-2 text-left hover:bg-neutral-100" onClick={()=>void copy("text")}>{copyText}</button>
   <button type="button" className="block w-full rounded-md p-2 text-left hover:bg-neutral-100" onClick={()=>void copy("url")}>{copyUrl}</button>
   <button type="button" className="block w-full rounded-md p-2 text-left hover:bg-neutral-100" onClick={()=>void copy("both")}>{copyBoth}</button>
   <p className="text-xs text-neutral-500">{privacyNotice}</p>
   {copyStatus&&<p role="status" className="text-xs font-medium">{copyStatus}</p>}
  </div>}
  <button type="button" aria-expanded={expanded} onClick={()=>{setExpanded(!expanded);setSelected("");}} className="flex w-full items-center justify-between rounded-lg bg-neutral-100 px-3 py-2 text-sm font-semibold">
   <span>{calendar} · {format(first,{year:"numeric",month:"long"})}</span><span aria-hidden="true">{expanded?"▴":"▾"}</span>
  </button>
  {expanded&&<div className="space-y-2">
   <div className="flex items-center justify-between"><button type="button" aria-label="−1" onClick={()=>move(-1)} className="px-4 py-2">‹</button><input type="month" aria-label={calendar} value={month} onChange={e=>{if(/^\d{4}-(?:0[1-9]|1[0-2])$/.test(e.target.value)){setMonth(e.target.value);setSelected("");}}} className="min-w-0 text-sm"/><button type="button" aria-label="+1" onClick={()=>move(1)} className="px-4 py-2">›</button></div>
   <div className="grid grid-cols-7 gap-1 text-center text-sm">
    {Array.from({length:7},(_,i)=><span key={"weekday"+i} className="text-xs text-neutral-500">{format(new Date(Date.UTC(2026,0,4+i)),{weekday:"short"})}</span>)}
    {Array.from({length:first.getUTCDay()},(_,i)=><span key={"empty"+i}/>)}
    {Array.from({length:days},(_,i)=>{
     const day=month+"-"+String(i+1).padStart(2,"0"), count=matches(day).length;
     return <button key={day} type="button" aria-label={day+(count?" ("+count+")":"")} aria-current={day===stamp.date?"date":undefined} disabled={!count} onClick={()=>choose(day)} className={"min-h-10 rounded-lg p-1 "+(day===stamp.date?"bg-neutral-900 text-white":count?"bg-neutral-100 font-bold":"text-neutral-400")}><span>{i+1}</span>{count>0&&<span className="block text-[10px] leading-none">•{count>1?count:""}</span>}</button>;
    })}
   </div>
   {selected&&matches(selected).map(entry=><button key={entry.id} type="button" onClick={()=>{setExpanded(false);onNavigate(entry.id);}} className="block w-full rounded-lg border p-2 text-left text-sm">{calendarTitle(entry.stamp)}</button>)}
  </div>}
 </section>;
}
