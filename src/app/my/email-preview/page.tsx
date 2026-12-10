"use client";
import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { supabase } from "@/lib/supabaseClient";

type Preview = {title:string;html:string;text:string;digest:string;warnings:string[];browserUrl:string;testEnabled:boolean};
function EmailPreview() {
  const workId = useSearchParams().get("workId");
  const [preview,setPreview] = useState<Preview|null>(null);
  const [message,setMessage] = useState("保存済み作品を読み込んでいます…");
  const [sending,setSending] = useState(false);
  const [width,setWidth] = useState<"mobile"|"desktop">("desktop");
  const [reload,setReload] = useState(0);
  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    setPreview(null);
    setMessage("保存済み作品を読み込んでいます…");
    async function load() {
      try {
        if (!workId) throw new Error("作品IDがありません。");
        const {data:{session}} = await supabase.auth.getSession();
        if (!session?.access_token) throw new Error("ログインしてください。");
        const response = await fetch("/api/email/export",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+session.access_token},body:JSON.stringify({workId,action:"preview"}),cache:"no-store",signal:controller.signal});
        const value = await response.json();
        if (!response.ok || typeof value.html !== "string") throw new Error(value.message ?? "作品を読み込めませんでした。");
        if (active) {setPreview(value);setMessage("");}
      } catch(error) {if (active) setMessage(error instanceof Error ? error.message : "作品を読み込めませんでした。");}
    }
    void load();
    return () => {active=false;controller.abort();};
  },[workId,reload]);
  function download() {
    if (!preview) return;
    const url = URL.createObjectURL(new Blob([preview.html],{type:"text/html;charset=utf-8"}));
    const a = document.createElement("a");
    a.href=url;a.download="parari-email.html";a.click();
    window.setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  async function send() {
    if (!preview?.testEnabled || sending || !workId) return;
    if (!window.confirm("ログイン中の確認済みメールアドレスにのみテスト送信します。送信しますか？")) return;
    setSending(true);setMessage("");
    try {
      const {data:{session}} = await supabase.auth.getSession();
      if (!session?.access_token) throw new Error("ログインしてください。");
      const response = await fetch("/api/email/export",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+session.access_token},body:JSON.stringify({workId,action:"test",digest:preview.digest})});
      const value = await response.json();
      if (!response.ok) throw new Error(value.message ?? "送信できませんでした。");
      setMessage(value.message);
    } catch(error) {setMessage(error instanceof Error ? error.message : "送信できませんでした。");}
    finally {setSending(false);}
  }
  return <main className="min-h-screen bg-neutral-100 text-neutral-900">
    <header className="border-b border-neutral-200 bg-white p-4">
      <Link href="/my/works" className="text-xs underline">作品一覧へ</Link>
      <h1 className="my-2 text-lg font-bold">HTMLメール</h1>
      <p className="text-xs text-neutral-600">保存済みPAGEのメール用プレビューです。公開・限定公開の無料作品のみ対応します。</p>
      <p className="mt-1 text-xs text-neutral-600">「ブラウザで表示」は現在の公開PAGEを開きます。送信後に作品を編集すると、ブラウザ版の内容も変わります。</p>
      <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
        <button type="button" onClick={()=>setReload(v=>v+1)} className="rounded-full border px-3 py-2" disabled={sending}>更新</button>
        {preview ? <>
          <button type="button" onClick={()=>setWidth("desktop")} aria-pressed={width==="desktop"} className="rounded-full border px-3 py-2">PC</button>
          <button type="button" onClick={()=>setWidth("mobile")} aria-pressed={width==="mobile"} className="rounded-full border px-3 py-2">スマートフォン</button>
          <button type="button" onClick={download} className="rounded-full border px-3 py-2">HTMLを保存</button>
          <a href={preview.browserUrl} target="_blank" rel="noreferrer" className="rounded-full border px-3 py-2">ブラウザ版</a>
          <button type="button" onClick={()=>void send()} disabled={!preview.testEnabled||sending} className="rounded-full bg-neutral-900 px-3 py-2 text-white disabled:opacity-40">{sending?"送信中…":"自分にテスト送信"}</button>
        </> : null}
      </div>
      {preview&&!preview.testEnabled?<p className="mt-2 text-xs text-neutral-500">テスト送信はモニター会員・確認済みメール・専用送信元の設定が必要です。</p>:null}
    </header>
    {message?<p role="status" className="mx-auto max-w-2xl p-4 text-sm">{message}</p>:null}
    {preview? <div className="mx-auto p-4" style={{maxWidth:width==="mobile"?407:680}}>
      {preview.warnings.length>0?<p role="status" className="mb-3 text-xs text-amber-800">{preview.warnings.join(" / ")}</p>:null}
      <iframe title="HTMLメールプレビュー" sandbox="" referrerPolicy="no-referrer" srcDoc={preview.html} className="h-[80vh] w-full rounded-lg border border-neutral-200 bg-white"/>
    </div>:null}
  </main>;
}
export default function EmailPreviewPage() {return <Suspense fallback={<p>読み込み中…</p>}><EmailPreview/></Suspense>;}
