"use client";

import {useEffect,useState} from "react";
import {PagePanelComposer} from "@/components/parari/mvp/PagePanelComposer";
import {parseArticleSections} from "@/lib/parari/newsletter/articleSsot";
import {usePreferredUiLocale} from "@/components/parari/settings/PreferredUiLocale";

const KEY="parari:newsletter-article-preview:ssot:v1";
const SAMPLE=[
  "[PAGE]\ntitle: PARARI LETTER\nvisibility: private",
  "[ARTICLE:public] 今月のご挨拶",
  "[T]\nニュースレターを作り始めました。この記事は誰でも読める記事の見本です。",
  "[/ARTICLE]",
  "[T]\n記事の外に、購読のご案内やプレゼントの紹介を置くことができます。",
  "[ARTICLE:member] 購読者へのレター",
  "[T]\n購読者に届ける記事の見本です。",
  "[/ARTICLE]",
].join("\n\n");

export default function NewsletterArticlePreview(){
  const {locale}=usePreferredUiLocale("ja");const ja=locale==="ja";
  const [source,setSource]=useState(SAMPLE);
  const [saved,setSaved]=useState<string|null>(null);
  const [ready,setReady]=useState(false);
  const [error,setError]=useState("");
  const [revision,setRevision]=useState(0);
  const [showSource,setShowSource]=useState(false);
  useEffect(()=>{
    try{
      const draft=window.localStorage.getItem(KEY);
      if(draft!==null){parseArticleSections(draft);setSource(draft);setSaved(draft);}
    }catch{setError(ja?"保存済みの原稿を読み込めません。サンプルで開始します。":"Saved sample could not be read. Using the sample.");}
    setReady(true);
  },[]);
  function change(next:string){
    try{parseArticleSections(next);setSource(next);setError("");}catch{setError(ja?"記事の範囲が正しくありません。変更は反映されていません。":"Invalid article range. Your change was not applied.");}
  }
  function save(){
    try{parseArticleSections(source);window.localStorage.setItem(KEY,source);setSaved(source);setError("");}
    catch{setError(ja?"端末への保存ができませんでした。":"Local save failed.");}
  }
  function reset(){
    if(!window.confirm(ja?"端末内のテスト原稿を削除し、サンプルに戻しますか？":"Remove the local sample draft and reset?"))return;
    try{window.localStorage.removeItem(KEY);setSource(SAMPLE);setSaved(null);setRevision(x=>x+1);setError("");}
    catch{setError(ja?"リセットできませんでした。":"Reset failed.");}
  }
  return <main className="min-h-screen bg-white text-neutral-900">
    <div data-focus-owner-topbar className="sticky top-0 z-[90] border-b border-neutral-200 bg-white px-4 py-2">
      <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-2 text-xs text-neutral-600">
        <div><strong className="font-medium text-neutral-800">NEWSLETTER</strong> <span>{ja?"｜開発プレビュー":"｜Development preview"}</span></div>
        <div className="flex items-center gap-3">
          <span aria-live="polite">{saved===source?(ja?"端末に保存済み":"Saved locally"):(ja?"未保存":"Unsaved")}</span>
          <button disabled={!ready} type="button" onClick={save} className="rounded-md border border-neutral-300 bg-white px-3 py-1.5 disabled:opacity-40">{ja?"端末に保存":"Save locally"}</button>
          <button disabled={!ready} type="button" onClick={reset} className="py-1 text-neutral-500">{ja?"リセット":"Reset"}</button>
        </div>
      </div>
    </div>
    <section className="mx-auto max-w-3xl px-5 pb-20 pt-3">
      <p className="mb-3 text-xs text-neutral-500">{ja?"操作確認用です。原稿は端末内のみ保存します。実際の作品や購読者データは使わず、画像のアップロードなども行わないでください。記事の設定は「完了」で確定します。":"Test draft. Source is saved only on this device. Do not use real works, subscriber data, or upload files. Confirm article settings with Done."}</p>
      {error&&<p role="alert" className="mb-3 rounded border border-rose-200 px-3 py-2 text-sm text-rose-800">{error}</p>}
      {ready&&<PagePanelComposer key={revision} focusWriting articlePreview value={source} authoringSet="standard" onChange={change} onArticleError={()=>setError(ja?"記事の範囲を変更できませんでした。":"Article boundaries could not be changed.")} focusPrefix={<><button type="button" className="min-h-7 px-1 text-xs text-neutral-500" aria-expanded={showSource} onClick={()=>setShowSource(v=>!v)}>{showSource?"▾":"▸"} SSOT</button>{showSource?<pre className="basis-full mb-3 max-h-56 overflow-auto whitespace-pre-wrap rounded border border-[#cbdceb] p-3 text-xs text-neutral-600">{source}</pre>:null}</>}/>}
    </section>
  </main>;
}
