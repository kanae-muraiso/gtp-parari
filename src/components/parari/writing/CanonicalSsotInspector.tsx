"use client";

import {useRef,useState} from "react";
import {useOutsideClick} from "@/components/parari/hooks/useOutsideClick";
import {supabase} from "@/lib/supabaseClient";
import type {UiLocale} from "@/lib/parari/i18n/locale";

// One SSOT editor. The full saved PAGE (including translations) can be
// copied on demand, but is never displayed as a second input or saved back.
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

const fullCopyLabels:Record<UiLocale,string>={"ja":"翻訳込みでコピー","en":"Copy with translations","ko":"번역 포함 복사","zh-CN":"复制含翻译版本","zh-TW":"複製含翻譯版本","es":"Copiar con traducciones","pt-BR":"Copiar com traduções","de":"Mit Übersetzungen kopieren","fr":"Copier avec traductions","it":"Copia con traduzioni"};
type Props={bookSource?:string;workId:string;ownerId:string;revision:number;source:string;onChangeSource:(source:string)=>void;locale:UiLocale;compact?:boolean;readOnly?:boolean;allowCanonicalCopy?:boolean;autoSave?:boolean};
export default function CanonicalSsotInspector({bookSource,workId,ownerId,source,onChangeSource,locale,compact=false,readOnly=false,allowCanonicalCopy=true,autoSave=true}:Props){
 const t=labels[locale];
 const [open,setOpen]=useState(false);
 const triggerRef=useRef<HTMLButtonElement>(null);
 const bodyRef=useRef<HTMLDivElement>(null);
 const detailsRef=useRef<HTMLDetailsElement>(null);
 useOutsideClick(compact?triggerRef:detailsRef,()=>setOpen(false),compact?bodyRef:undefined,open);
 const [status,setStatus]=useState("");
 const [busy,setBusy]=useState(false);
 async function copySource(text=source){
  try{await navigator.clipboard.writeText(text);setStatus(t[6]);}
  catch{setStatus(t[9]);}
 }
 async function copyCanonical(){
  if(!allowCanonicalCopy||busy)return;
  setBusy(true);setStatus(t[4]);
  try{
   const {data:{user}}=await supabase.auth.getUser();
   if(!user||user.id!==ownerId)throw Error("owner_required");
   const {data,error}=await supabase.from("parari_books").select("content,revision")
    .eq("id",workId).eq("owner",ownerId).or("is_deleted.is.null,is_deleted.eq.false").maybeSingle();
   if(error||!data||typeof data.content!=="string")throw Error("unavailable");
   await navigator.clipboard.writeText(data.content);setStatus(t[6]);
  }catch{setStatus(t[9]);}finally{setBusy(false);}
 }
 const body=open&&<div ref={bodyRef} className={compact?"order-last max-h-[40vh] w-full basis-full overflow-auto border-b border-neutral-200 pb-2":""}>
    {bookSource&&<>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <b className="mr-auto">BOOK　{locale==="ja"?"誌全体・読み取り専用":"Read only"}</b>
        <button type="button" onClick={()=>void copySource(bookSource)} className="rounded-md border bg-white px-2 py-1 text-xs">BOOK {t[2]}</button>
        <button type="button" onClick={()=>void copySource(bookSource.trimEnd()+"\n\n"+source)} className="rounded-md border bg-white px-2 py-1 text-xs">BOOK ＋ PAGE {t[2]}</button>
      </div>
      <pre aria-label="BOOK SSOT" className="mt-1 max-h-48 overflow-auto whitespace-pre-wrap break-all rounded-lg bg-neutral-50 p-3 font-mono text-xs text-neutral-800">{bookSource}</pre>
    </>}
    <div className="mt-2 flex flex-wrap items-center gap-2">
     {bookSource&&<b>PAGE　{locale==="ja"?"今号":"Issue"}</b>}
     {!readOnly&&autoSave&&<span className="mr-auto text-xs text-neutral-500">{t[8]}</span>}
     <button type="button" onClick={()=>void copySource()} className="rounded-md border bg-white px-2 py-1 text-xs">{t[2]}</button>
     {allowCanonicalCopy&&<button type="button" disabled={busy} onClick={()=>void copyCanonical()} className="px-1 py-1 text-xs text-neutral-500 hover:text-neutral-800 disabled:opacity-40">{fullCopyLabels[locale]}</button>}
    </div>
    {status&&<p role="status" className="mt-1 text-xs text-neutral-500">{status}</p>}
    <textarea value={source} readOnly={readOnly} onChange={e=>{if(readOnly)return;
       if(bookSource&&/^\s*\[(?:BOOK|BOOKINFO)\b/im.test(e.target.value)){
         setStatus(locale==="ja"?"BOOKを含む原稿はPAGE欄に保存できません。":"Paste only the PAGE here.");return;
       }
       setStatus("");onChangeSource(e.target.value);}} spellCheck={false} aria-label="SSOT"
     className="mt-2 h-64 w-full resize-y rounded-lg border border-neutral-200 bg-white p-3 font-mono text-xs text-neutral-800"/>
   </div>;
 if(compact)return <><button ref={triggerRef} type="button" aria-expanded={open} onClick={()=>setOpen(v=>!v)} className="min-h-7 px-1 text-xs text-neutral-500 hover:text-neutral-800">{open?"▾ SSOT":"▸ SSOT"}</button>{body}</>;
 return <details ref={detailsRef} className="mt-4 rounded-xl border border-neutral-300 bg-neutral-50 p-3" open={open} onToggle={e=>setOpen(e.currentTarget.open)}><summary className="cursor-pointer text-sm font-semibold text-neutral-700">SSOT</summary>{body}</details>;
}
