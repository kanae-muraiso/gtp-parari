// src/app/my/operations/gallery/page.tsx
// 2026-12-17 00:00 JST
// PART: Gallery operations UI; no change to editor, SSOT or selection dialog.
// 2026-12-18 14:31 JST — bounded concurrent approval of selected drafts.
"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import useParariStaff from "@/components/parari/hooks/useParariStaff";
import MyAreaHeader from "@/components/parari/navigation/MyAreaHeader";
import { supabase } from "@/lib/supabaseClient";
import { GALLERY_LANGUAGES, GALLERY_MAX_UPLOAD_BYTES, type GalleryCategory, type GalleryAsset, type GalleryKey } from "@/lib/parari/gallery/types";
import { PARARI_STOCK_GALLERY } from "@/components/parari/panels/image/stockImageGallery";

const API = "/api/internal/gallery";
const fields = "w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900";
const button = "rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm font-semibold text-neutral-800 hover:bg-neutral-100 disabled:opacity-50";
const primary = "rounded-lg bg-neutral-900 px-4 py-2 text-sm font-semibold text-white hover:bg-neutral-700 disabled:opacity-50";
const panel = "rounded-2xl border border-neutral-200 bg-white p-4 sm:p-6";
const statusLabels = {draft:"公開待ち",published:"公開済み",hidden:"非表示"};
const legacyCount = PARARI_STOCK_GALLERY.reduce((n,c)=>n+c.images.length,0);
const BULK_PUBLISH_CONCURRENCY = 4;
type PublishFailure = {id:string;title:string;message:string};
type PublishProgress = {total:number;completed:number;failures:PublishFailure[];refreshing:boolean;finished:boolean};
type Catalog = {categories:GalleryCategory[]; assets:GalleryAsset[]; keys:GalleryKey[]; count:number; page:number; limit:number};

async function api(path = "", init?:RequestInit) {
  const token = (await supabase?.auth.getSession())?.data.session?.access_token;
  if (!token) throw new Error("ログインしてください。");
  const headers = new Headers(init?.headers);
  headers.set("Authorization","Bearer " + token);
  const r = await fetch(API + path,{...init,headers,cache:"no-store"});
  const body = await r.json().catch(()=>null);
  if (!r.ok) throw new Error(body?.error ?? "ギャラリーに接続できません。");
  return body;
}
const errorMessage = (error:unknown) => error instanceof Error ? error.message : "処理に失敗しました。";

export default function GalleryManager() {
  const {isSuperuser,loading} = useParariStaff();
  const [catalog,setCatalog] = useState<Catalog|null>(null);
  const [error,setError] = useState("");
  const [notice,setNotice] = useState("");
  const [busy,setBusy] = useState(false);
  const [files,setFiles] = useState<File[]>([]);
  const [fileInputKey,setFileInputKey] = useState(0);
  const [uploadCategory,setUploadCategory] = useState("");
  const [source,setSource] = useState("");
  const [license,setLicense] = useState("");
  const [tags,setTags] = useState("");
  const [results,setResults] = useState<string[]>([]);
  const [category,setCategory] = useState<GalleryCategory>({slug:"",labels:{},sort_order:60});
  const [categoryExisting,setCategoryExisting] = useState(false);
  const [editing,setEditing] = useState<GalleryAsset|null>(null);
  const [keyLabel,setKeyLabel] = useState("");
  const [newKey,setNewKey] = useState("");
  const [copied,setCopied] = useState(false);
  const [filter,setFilter] = useState<"all"|"draft"|"published"|"hidden">("all");

  const [selectedIds,setSelectedIds] = useState<string[]>([]);
  const [publishProgress,setPublishProgress] = useState<PublishProgress|null>(null);
  const visibleDrafts = (catalog?.assets ?? []).filter(a=>a.status==="draft" && (filter==="all" || filter==="draft"));
  const selectedDrafts = visibleDrafts.filter(a=>selectedIds.includes(a.id));

  const load = useCallback(async (page=1) => {
    try {
      const data:Catalog = await api("?page="+page);
      setCatalog(data);
      setSelectedIds(previous=>previous.filter(id=>data.assets.some(a=>a.id===id&&a.status==="draft")));
      setUploadCategory(previous=>previous || data.categories[0]?.slug || "");
      setError("");
    } catch (e) { setError(errorMessage(e)); }
  },[]);
  useEffect(()=>{ if (!loading && isSuperuser) void load(); },[loading,isSuperuser,load]);

  async function action(body:Record<string,unknown>, message:string) {
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await api("",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
      setNotice(message);
      await load(catalog?.page ?? 1);
      return response;
    } catch(e) { setError(errorMessage(e)); return null; }
    finally { setBusy(false); }
  }

  async function publishSelected() {
    if (busy || !selectedDrafts.length || !catalog) return;
    // Capture exactly the reviewed selection; published/hidden rows are never included.
    const targets = [...selectedDrafts];
    if (!window.confirm(targets.length+"点の素材を一括公開しますか？ 画像URLは公開され、後から非表示にしても公開済み画像は残ります。")) return;
    setBusy(true); setError(""); setNotice("");
    let next = 0, completed = 0;
    const failures:PublishFailure[] = [];
    const successful = new Set<string>();
    const report = (refreshing=false,finished=false) => setPublishProgress({total:targets.length,completed,failures:[...failures],refreshing,finished});
    report();
    async function worker() {
      while (next < targets.length) {
        const asset = targets[next++];
        try {
          // Same admin-only, immutable-storage approval as individual publishing.
          const response = await api("",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"set-status",id:asset.id,status:"published"})});
          if (response?.ok !== true) throw new Error("公開結果を確認できませんでした。");
          successful.add(asset.id);
        } catch(e) {
          failures.push({id:asset.id,title:asset.title,message:errorMessage(e)});
        }
        completed++;
        report();
      }
    }
    try {
      // Bound the number of active requests and avoid reloading the catalog per asset.
      await Promise.all(Array.from({length:Math.min(BULK_PUBLISH_CONCURRENCY,targets.length)},worker));
      setSelectedIds(previous=>previous.filter(id=>!successful.has(id)));
      report(true);
      await load(catalog.page);
      report(false,true);
    } finally { setBusy(false); }
  }

  async function upload(event:FormEvent) {
    event.preventDefault();
    if (!files.length) return;
    setBusy(true);setError("");setNotice("");setResults([]);
    const messages:string[] = [];
    try {
      // One request per file avoids platform HTTP body limits. Continue past individual failures.
      const remaining:File[] = [];
      for (const [index,file] of files.entries()) {
        let outcome:string;
        try {
          if (file.size > GALLERY_MAX_UPLOAD_BYTES) throw new Error("4MBを超えています。");
          const form = new FormData();
          form.append("file",file);
          form.append("title",file.name.replace(/\.[^.]+$/,"").slice(0,150));
          form.append("category_slug",uploadCategory);form.append("source",source);form.append("license",license);form.append("tags",tags);
          const result = await api("/import",{method:"POST",body:form});
          outcome = result.duplicate ? "登録済み（重複）" : "公開待ちに登録";
        } catch(e) { outcome = "失敗：" + errorMessage(e);remaining.push(file); }
        messages.push((index+1)+"/"+files.length+" "+file.name+" — "+outcome);
        setResults([...messages]);
      }
      setFiles(remaining);setFileInputKey(x=>x+1);await load(1);
    } finally {setBusy(false);}
  }

  if (loading) return <main className="min-h-screen bg-neutral-50" aria-busy="true"/>;
  if (!isSuperuser) return <main className="mx-auto max-w-xl px-4 py-16 text-center"><h1 className="text-lg font-semibold">アクセスできません</h1><p className="mt-2 text-sm text-neutral-600">この画面はPARARI運営管理者専用です。</p></main>;

  return (
    <main className="min-h-screen bg-neutral-50">
      <div className="mx-auto max-w-6xl space-y-5 px-4 py-6 sm:px-6">
        <MyAreaHeader title="GALLERY MANAGER" area="operations"/>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link href="/my/operations?tab=parari" className="text-sm text-neutral-600 hover:underline">← 運営管理に戻る</Link>
          <button type="button" className={button} disabled={busy} onClick={()=>void load(catalog?.page??1)}>再読み込み</button>
        </div>
        {error && <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</div>}
        {notice && <div role="status" className="rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-800">{notice}</div>}
        {!catalog && !error && <p role="status" className="text-sm text-neutral-500">読み込み中…</p>}
        {catalog && <>
          <div className="grid grid-cols-2 gap-3">
            <div className={panel}><p className="text-sm text-neutral-500">既存素材（変更なし）</p><p className="mt-1 text-3xl font-semibold">{legacyCount}</p></div>
            <div className={panel}><p className="text-sm text-neutral-500">新規登録素材</p><p className="mt-1 text-3xl font-semibold">{catalog.count}</p></div>
          </div>
          <section className={panel}>
            <h2 className="text-lg font-semibold">素材を登録</h2>
            <p className="mt-1 text-sm text-neutral-600">登録した素材は公開待ちになります。JPEG・PNG・静止WebP、1枚4MBまで。</p>
            <form className="mt-4 space-y-3" onSubmit={upload}>
              <label className="block rounded-xl border border-dashed border-neutral-300 bg-neutral-50 p-4 text-sm font-medium">
                画像ファイル（複数選択可）
                <input key={fileInputKey} type="file" accept="image/jpeg,image/png,image/webp" multiple disabled={busy} className="mt-2 block w-full text-sm" onChange={e=>setFiles(Array.from(e.target.files??[]))}/>
                {files.length>0 && <span className="mt-2 block text-neutral-600">{files.length}点選択済み</span>}
              </label>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="text-sm">カテゴリー<select className={fields} required value={uploadCategory} onChange={e=>setUploadCategory(e.target.value)}>{catalog.categories.map(c=><option key={c.slug} value={c.slug}>{c.labels.ja}</option>)}</select></label>
                <label className="text-sm">出典<input className={fields} required maxLength={500} placeholder="自社制作、AI生成、提供元など" value={source} onChange={e=>setSource(e.target.value)}/></label>
                <label className="text-sm">利用条件<input className={fields} required maxLength={1000} placeholder="PARARI内での作品利用条件" value={license} onChange={e=>setLicense(e.target.value)}/></label>
                <label className="text-sm">タグ（カンマ区切り）<input className={fields} value={tags} onChange={e=>setTags(e.target.value)}/></label>
              </div>
              <button className={primary} disabled={busy||!files.length||!uploadCategory}>{busy?"処理中…":"公開待ちに登録"}</button>
            </form>
            {results.length>0 && <ul className="mt-4 max-h-56 space-y-1 overflow-auto rounded-lg bg-neutral-50 p-3 text-sm" aria-live="polite">{results.map((line,i)=><li key={i}>{line}</li>)}</ul>}
          </section>
          <section className={panel}>
            <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-lg font-semibold">新規素材</h2><label className="text-sm">このページの表示 <select className={fields} value={filter} disabled={busy} onChange={e=>{setFilter(e.target.value as typeof filter);setSelectedIds([]);}}><option value="all">すべて</option><option value="draft">公開待ち</option><option value="published">公開済み</option><option value="hidden">非表示</option></select></label></div>
            {visibleDrafts.length>0 && <div className="mt-4 flex flex-wrap items-center gap-2 rounded-lg bg-neutral-50 p-3">
              <button type="button" className={button} disabled={busy||selectedDrafts.length===visibleDrafts.length} onClick={()=>setSelectedIds(visibleDrafts.map(a=>a.id))}>このページの公開待ちを全選択</button>
              <button type="button" className={button} disabled={busy||!selectedDrafts.length} onClick={()=>setSelectedIds([])}>選択解除</button>
              <span className="text-sm text-neutral-600">{selectedDrafts.length}点選択中</span>
              <button type="button" className={primary+" sm:ml-auto"} disabled={busy||!selectedDrafts.length} onClick={()=>void publishSelected()}>選択した{selectedDrafts.length}点を一括公開</button>
            </div>}
            {publishProgress && <div className="mt-3 space-y-2 rounded-lg border border-neutral-200 p-3 text-sm" role="status" aria-live="polite">
              <p className="font-semibold">{publishProgress.finished?"一括公開の処理結果":publishProgress.refreshing?"公開状態を再読み込み中…":"一括公開中…"}　{publishProgress.completed}/{publishProgress.total}点</p>
              <progress className="w-full" max={publishProgress.total} value={publishProgress.completed} aria-label="一括公開の進捗"/>
              <p>{publishProgress.completed-publishProgress.failures.length}点の公開成功 · {publishProgress.failures.length}点の失敗・結果未確認</p>
              {!publishProgress.finished && <p className="text-neutral-600">完了までこの画面を開いておいてください。</p>}
              {publishProgress.failures.length>0 && <ul className="max-h-40 space-y-1 overflow-auto text-red-800">{publishProgress.failures.map(f=><li key={f.id}>{f.title}：{f.message}</li>)}</ul>}
              {publishProgress.finished && publishProgress.failures.length>0 && <p className="text-neutral-600">公開待ちの素材は選択したままです。公開状態を確認して再試行できます。</p>}
            </div>}
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
              {catalog.assets.filter(a=>filter==="all"||a.status===filter).map(a=><article key={a.id} className="min-w-0 overflow-hidden rounded-xl border border-neutral-200">
                {a.thumbnail_url ? <img src={a.thumbnail_url} alt={a.title} loading="lazy" className="aspect-[4/3] w-full bg-neutral-100 object-contain"/>:<div className="flex aspect-[4/3] items-center justify-center bg-neutral-100 text-xs text-neutral-500">プレビューなし</div>}
                <div className="space-y-2 p-3">
                  {a.status==="draft" && <label className="flex cursor-pointer items-center gap-2 text-sm text-neutral-700"><input type="checkbox" checked={selectedIds.includes(a.id)} disabled={busy} aria-label={a.title+"を公開対象に選択"} onChange={e=>{const checked=e.target.checked;setSelectedIds(previous=>checked?[...new Set([...previous,a.id])]:previous.filter(id=>id!==a.id));}} className="h-4 w-4 accent-neutral-900"/>公開対象</label>}
                  <p className="break-words font-semibold">{a.title}</p>
                  <p className="text-xs text-neutral-600">{catalog.categories.find(c=>c.slug===a.category_slug)?.labels.ja} · {statusLabels[a.status]}</p>
                  <div className="flex flex-wrap gap-1">
                    <button type="button" className={button} disabled={busy} onClick={()=>setEditing({...a})}>編集</button>
                    <button type="button" className={button} disabled={busy} onClick={()=>{const next=a.status==="published"?"hidden":"published";if(window.confirm(next==="published"?"この素材を公開しますか？ 画像URLは公開され、後から非表示にしても公開済み画像は残ります。":"ギャラリーで非表示にしますか？既に使われた画像は維持されます。"))void action({action:"set-status",id:a.id,status:next},"公開状態を更新しました。");}}>{a.status==="published"?"非表示":"公開"}</button>
                  </div>
                </div>
              </article>)}
            </div>
            {!catalog.assets.some(a=>filter==="all"||a.status===filter)&&<p className="mt-3 text-sm text-neutral-500">該当する新規素材はありません。</p>}
            <div className="mt-4 flex items-center justify-between">
              <button className={button} disabled={busy||catalog.page<=1} onClick={()=>{setSelectedIds([]);void load(catalog.page-1);}}>前へ</button>
              <span className="text-sm">{catalog.page} / {Math.max(1,Math.ceil(catalog.count/catalog.limit))}</span>
              <button className={button} disabled={busy||catalog.page*catalog.limit>=catalog.count} onClick={()=>{setSelectedIds([]);void load(catalog.page+1);}}>次へ</button>
            </div>
            {editing && <form className="mt-5 space-y-3 rounded-xl border border-neutral-200 bg-neutral-50 p-4" onSubmit={async e=>{e.preventDefault();if(await action({action:"update-asset",...editing},"素材情報を更新しました。"))setEditing(null);}}>
              <h3 className="font-semibold">素材情報を編集</h3>
              <label className="block text-sm">タイトル<input className={fields} required maxLength={150} value={editing.title} onChange={e=>setEditing({...editing,title:e.target.value})}/></label>
              <label className="block text-sm">カテゴリー<select className={fields} value={editing.category_slug} onChange={e=>setEditing({...editing,category_slug:e.target.value})}>{catalog.categories.map(c=><option key={c.slug} value={c.slug}>{c.labels.ja}</option>)}</select></label>
              <label className="block text-sm">出典<input className={fields} required value={editing.source} onChange={e=>setEditing({...editing,source:e.target.value})}/></label>
              <label className="block text-sm">利用条件<input className={fields} required value={editing.license} onChange={e=>setEditing({...editing,license:e.target.value})}/></label>
              <label className="block text-sm">タグ<input className={fields} value={editing.tags.join(",")} onChange={e=>setEditing({...editing,tags:e.target.value.split(",")})}/></label>
              <button className={primary} disabled={busy}>保存</button>{" "}<button className={button} type="button" disabled={busy} onClick={()=>setEditing(null)}>閉じる</button>
            </form>}
          </section>
          <section className={panel}>
            <h2 className="text-lg font-semibold">カテゴリー</h2>
            <ul className="mt-3 divide-y divide-neutral-100">
              {catalog.categories.map(c=><li key={c.slug} className="flex items-center justify-between gap-2 py-2 text-sm"><span>{c.labels.ja} <span className="text-neutral-500">· {c.labels.en} · {c.sort_order}</span></span><button className={button} onClick={()=>{setCategory({...c,labels:{...c.labels}});setCategoryExisting(true);}}>編集</button></li>)}
            </ul>
            <form className="mt-4 space-y-3" onSubmit={async e=>{e.preventDefault();if(await action({action:"save-category",...category},"カテゴリーを保存しました。")){setCategory({slug:"",labels:{},sort_order:60});setCategoryExisting(false);}}}>
              <div className="flex items-center justify-between"><h3 className="font-semibold">{categoryExisting?"カテゴリーを編集":"カテゴリーを追加"}</h3>{categoryExisting&&<button type="button" className={button} onClick={()=>{setCategory({slug:"",labels:{},sort_order:60});setCategoryExisting(false);}}>新規に切替</button>}</div>
              <div className="grid gap-3 sm:grid-cols-2"><label className="text-sm">ID（英小文字・数字・ハイフン）<input className={fields} required readOnly={categoryExisting} pattern="[a-z0-9]+(-[a-z0-9]+)*" maxLength={64} value={category.slug} onChange={e=>setCategory({...category,slug:e.target.value})}/></label><label className="text-sm">並び順<input type="number" className={fields} min={0} max={100000} required value={category.sort_order} onChange={e=>setCategory({...category,sort_order:Number(e.target.value)})}/></label></div>
              <div className="grid gap-3 sm:grid-cols-2">
                {GALLERY_LANGUAGES.map(lang=><label className="text-sm" key={lang}>{lang}{lang==="ja"||lang==="en"?"（必須）":""}<input className={fields} required={lang==="ja"||lang==="en"} maxLength={100} value={category.labels[lang]??""} onChange={e=>setCategory({...category,labels:{...category.labels,[lang]:e.target.value}})}/></label>)}
              </div>
              <button className={primary} disabled={busy}>カテゴリーを保存</button>
            </form>
          </section>
          <section className={panel}>
            <h2 className="text-lg font-semibold">外部登録API</h2>
            <p className="mt-1 text-sm text-neutral-600">専用キーで画像登録のみ許可します。キーは管理・公開・削除には使えません。</p>
            <p className="mt-2 break-all rounded bg-neutral-50 p-2 font-mono text-xs">POST /api/gallery/import</p>
            <form className="mt-3 flex flex-wrap items-end gap-2" onSubmit={async e=>{e.preventDefault();setNewKey("");setCopied(false);const result=await action({action:"create-key",label:keyLabel},"登録APIキーを発行しました。");if(result?.token){setNewKey(result.token);setKeyLabel("");}}}>
              <label className="min-w-48 flex-1 text-sm">キーの名称<input className={fields} required maxLength={100} value={keyLabel} onChange={e=>setKeyLabel(e.target.value)}/></label><button className={primary} disabled={busy}>発行</button>
            </form>
            {newKey && <div className="mt-3 space-y-2 rounded-lg border border-amber-300 bg-amber-50 p-3"><p className="text-sm font-semibold">このキーは今だけ表示されます。安全な場所に保存してください。</p><input readOnly className={fields} value={newKey} aria-label="発行したAPIキー"/><button className={button} onClick={async()=>{try{await navigator.clipboard.writeText(newKey);setCopied(true);}catch{setCopied(false);}}}>{copied?"コピー済み":"コピー"}</button>{" "}<button className={button} onClick={()=>{setNewKey("");setCopied(false);}}>閉じる</button></div>}
            <ul className="mt-4 divide-y divide-neutral-100">{catalog.keys.map(k=><li key={k.id} className="flex items-center justify-between gap-2 py-2 text-sm"><span>{k.label} <span className="text-neutral-500">· {k.revoked_at?"無効":"有効"}</span></span>{!k.revoked_at&&<button className={button} disabled={busy} onClick={()=>{if(window.confirm("このキーを無効化しますか？"))void action({action:"revoke-key",id:k.id},"キーを無効化しました。");}}>無効化</button>}</li>)}</ul>
          </section>
        </>}
      </div>
    </main>
  );
}
