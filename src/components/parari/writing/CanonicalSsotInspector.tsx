"use client";

import {useEffect,useState} from "react";
import {supabase} from "@/lib/supabaseClient";
import type {UiLocale} from "@/lib/parari/i18n/locale";

// Mounted only after the existing internal administrator check succeeds.
// Raw saved SSOT is fetched only while the canonical subsection is open. It is never
// assigned to editor state, and fetching/copying it cannot trigger a save.
const labels:Record<UiLocale,readonly string[]>={
 ja:["SSOT（正本）","保存済みの完全なSSOT・翻訳を含む／読み取り専用","コピー","再読み込み","読み込み中…","取得できませんでした","コピーしました","原文の直接編集","原文のみ・自動保存","コピーできませんでした"],
 en:["SSOT (canonical)","Complete saved SSOT including translations · read only","Copy","Reload","Loading…","Could not load SSOT","Copied","Edit original source","Original only · autosave","Could not copy"],
 ko:["SSOT (정본)","번역을 포함한 전체 저장 SSOT · 읽기 전용","복사","새로고침","불러오는 중…","불러오지 못했습니다","복사됨","원문 직접 편집","원문만 · 자동 저장","복사하지 못했습니다"],
 "zh-CN":["SSOT（正本）","完整已保存 SSOT（含翻译）· 只读","复制","重新加载","加载中…","无法读取","已复制","直接编辑原文","仅原文 · 自动保存","复制失败"],
 "zh-TW":["SSOT（正本）","完整已儲存 SSOT（含翻譯）· 唯讀","複製","重新載入","載入中…","無法讀取","已複製","直接編輯原文","僅原文 · 自動儲存","複製失敗"],
 es:["SSOT (canónico)","SSOT guardado completo con traducciones · solo lectura","Copiar","Recargar","Cargando…","No se pudo cargar","Copiado","Editar el original","Solo original · guardado automático","No se pudo copiar"],
 "pt-BR":["SSOT (canônico)","SSOT completo salvo com traduções · somente leitura","Copiar","Recarregar","Carregando…","Falha ao carregar","Copiado","Editar o original","Somente original · salvamento automático","Falha ao copiar"],
 de:["SSOT (Originaldatensatz)","Vollständiger gespeicherter SSOT mit Übersetzungen · schreibgeschützt","Kopieren","Neu laden","Lädt…","Laden fehlgeschlagen","Kopiert","Original bearbeiten","Nur Original · automatisches Speichern","Kopieren fehlgeschlagen"],
 fr:["SSOT (canonique)","SSOT enregistré complet avec traductions · lecture seule","Copier","Recharger","Chargement…","Chargement impossible","Copié","Modifier le texte original","Original uniquement · sauvegarde automatique","Copie impossible"],
 it:["SSOT (canonico)","SSOT completo salvato con traduzioni · sola lettura","Copia","Ricarica","Caricamento…","Caricamento non riuscito","Copiato","Modifica originale","Solo originale · salvataggio automatico","Copia non riuscita"]
};
type Snapshot={content:string;revision:number};
type Props={workId:string;ownerId:string;revision:number;source:string;onChangeSource:(source:string)=>void;locale:UiLocale;compact?:boolean};
export default function CanonicalSsotInspector({workId,ownerId,revision,source,onChangeSource,locale,compact=false}:Props){
 const t=labels[locale];
 const [open,setOpen]=useState(false);
 const [canonicalOpen,setCanonicalOpen]=useState(false);
 const [reload,setReload]=useState(0);
 const [snapshot,setSnapshot]=useState<Snapshot|null>(null);
 const [status,setStatus]=useState<"idle"|"loading"|"error"|"copied"|"copy_error">("idle");
 useEffect(()=>{
   if(!open){setSnapshot(null);setStatus("idle");setCanonicalOpen(false);return;}
   if(!canonicalOpen){setSnapshot(null);setStatus("idle");return;}
   let live=true;
   setSnapshot(null);setStatus("loading");
   void (async()=>{
    try{
     const {data:{user}}=await supabase.auth.getUser();
     if(!user||user.id!==ownerId)throw Error("owner_required");
     const {data,error}=await supabase.from("parari_books").select("content,revision")
      .eq("id",workId).eq("owner",ownerId).or("is_deleted.is.null,is_deleted.eq.false").maybeSingle();
     if(error||!data||typeof data.content!=="string"||typeof data.revision!=="number")throw Error("unavailable");
     if(live){setSnapshot({content:data.content,revision:data.revision});setStatus("idle");}
    }catch{if(live)setStatus("error");}
   })();
   return()=>{live=false;};
 },[open,canonicalOpen,workId,ownerId,revision,reload]);
 async function copy(){
  if(!snapshot)return;
  try{await navigator.clipboard.writeText(snapshot.content);setStatus("copied");}
  catch{setStatus("copy_error");}
 }
 const body=open&&<div className={compact?"order-last max-h-[40vh] w-full basis-full overflow-auto border-b border-neutral-200 pb-2":""}>
    <div className="mt-2">
     <p className="text-xs font-semibold text-neutral-700">{t[7]}</p>
     <p className="mt-2 text-xs text-neutral-500">{t[8]}</p>
     <textarea value={source} onChange={e=>onChangeSource(e.target.value)} spellCheck={false} aria-label={t[7]}
      className="mt-3 h-64 w-full resize-y rounded-lg border border-neutral-200 bg-white p-3 font-mono text-xs text-neutral-800"/>
    </div>
    <details className="mt-3 border-t border-neutral-200 pt-2" open={canonicalOpen} onToggle={e=>setCanonicalOpen(e.currentTarget.open)}>
     <summary className="cursor-pointer text-xs font-semibold text-neutral-600">{t[0]}</summary>
     {canonicalOpen&&<div>
      <p className="mt-2 text-xs text-neutral-500">{t[1]}</p>
      <div className="mt-2 flex items-center gap-2">
       <button type="button" disabled={!snapshot} onClick={()=>void copy()} className="rounded-md border bg-white px-3 py-1 text-xs disabled:opacity-40">{t[2]}</button>
       <button type="button" disabled={status==="loading"} onClick={()=>setReload(n=>n+1)} className="rounded-md border bg-white px-3 py-1 text-xs disabled:opacity-40">{t[3]}</button>
       {snapshot&&<span className="ml-auto text-xs text-neutral-500">Rev. {snapshot.revision}</span>}
      </div>
      {status!=="idle"&&<p role="status" className="mt-2 text-xs text-neutral-600">{t[status==="loading"?4:status==="error"?5:status==="copied"?6:9]}</p>}
      {snapshot&&<textarea value={snapshot.content} readOnly spellCheck={false} aria-label={t[0]}
        className="mt-3 h-80 w-full resize-y rounded-lg border border-neutral-200 bg-white p-3 font-mono text-xs text-neutral-800"/>}
     </div>}
    </details>
   </div>;
 if(compact)return <><button type="button" aria-expanded={open} onClick={()=>setOpen(v=>!v)} className="min-h-7 px-1 text-xs text-neutral-500 hover:text-neutral-800">{open?"▾ SSOT":"▸ SSOT"}</button>{body}</>;
 return <details className="mt-4 rounded-xl border border-neutral-300 bg-neutral-50 p-3" open={open} onToggle={e=>setOpen(e.currentTarget.open)}><summary className="cursor-pointer text-sm font-semibold text-neutral-700">SSOT</summary>{body}</details>;
}
