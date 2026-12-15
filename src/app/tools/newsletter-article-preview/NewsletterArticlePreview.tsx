"use client";

import {useEffect,useState} from "react";
import {PagePanelComposer} from "@/components/parari/mvp/PagePanelComposer";
import {parseArticleSections} from "@/lib/parari/newsletter/articleSsot";
import {usePreferredUiLocale} from "@/components/parari/settings/PreferredUiLocale";
import {ParariOwnerTopBar,ParariTopBarButton} from "@/components/parari/ParariTopBars";
import {WorkPalettePicker} from "@/components/parari/panels/shared/WorkPalettePicker";
import {canSetWorkPalette,readWorkPalette,workPaletteStyle,writeWorkPalette} from "@/lib/parari/ssot-v2/workPalette";
import {WorkLimitsNotice} from "@/components/parari/WorkLimitsNotice";
import CanonicalSsotInspector from "@/components/parari/writing/CanonicalSsotInspector";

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
  const workPalette=readWorkPalette(source);
  return <main className="min-h-screen bg-white">
    <ParariOwnerTopBar quiet hideLeftButton suppressParticipationReturn
      title={ja?"NEWSLETTER｜開発プレビュー":"NEWSLETTER｜Development preview"}
      actions={<>
        <span className="text-xs text-neutral-400" aria-live="polite">{saved===source?(ja?"端末に保存済み":"Saved locally"):(ja?"未保存":"Unsaved")}</span>
        <ParariTopBarButton quiet disabled={!ready} onClick={save}>{ja?"端末に保存":"Save locally"}</ParariTopBarButton>
        <ParariTopBarButton quiet disabled={!ready} onClick={reset}>{ja?"リセット":"Reset"}</ParariTopBarButton>
      </>}/>
    <div data-parari-work-palette={workPalette} style={workPaletteStyle(workPalette)} className="mx-auto flex min-h-screen w-full max-w-[760px] flex-col px-5 pb-24 sm:px-8">
      <section className="mt-1 flex-1 bg-white">
        <p className="mb-3 text-xs text-neutral-500">{ja?"操作確認用です。原稿は端末内のみ保存します。実際の作品や購読者データは使わず、画像のアップロードなども行わないでください。記事の設定は「完了」で確定します。":"Test draft. Source is saved only on this device. Do not use real works, subscriber data, or upload files. Confirm article settings with Done."}</p>
        {error&&<p role="alert" className="mb-3 rounded border border-rose-200 px-3 py-2 text-sm text-rose-800">{error}</p>}
        {ready&&<PagePanelComposer key={revision} focusWriting articlePreview value={source} authoringSet="standard" onChange={change}
          onArticleError={()=>setError(ja?"記事の範囲を変更できませんでした。":"Article boundaries could not be changed.")}
          focusToolbar={canSetWorkPalette(source)?<WorkPalettePicker value={workPalette} locale={locale} align="left" onChange={palette=>change(writeWorkPalette(source,palette))}/>:undefined}
          focusPrefix={<><WorkLimitsNotice source={source} compact/><CanonicalSsotInspector compact readOnly allowCanonicalCopy={false} autoSave={false} workId="newsletter-article-preview" ownerId="" revision={revision} source={source} onChangeSource={change} locale={locale}/></>}
        />}
      </section>
    </div>
  </main>;
}
