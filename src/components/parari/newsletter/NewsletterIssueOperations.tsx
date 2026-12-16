// Operational controls for the ordinary BOOK draft, not an alternate editor.
"use client";
import React from "react";
import {supabase} from "@/lib/supabaseClient";

type Status={recipients:string[];issueId:string|null;testSentAt:string|null;scheduledAt:string|null;scheduleError:string|null;bookRevision:number};
const toJst=(value:string)=>new Date(Date.parse(value)+9*3600_000).toISOString().slice(0,16);
const btn="rounded-full border border-neutral-300 px-3 py-1.5 text-xs font-semibold disabled:opacity-40";
export function NewsletterIssueOperations({bookId,bookRevision,issueId,issueRevision,disabled}:{bookId:string;bookRevision:number;issueId:string;issueRevision:number;disabled:boolean}){
  const [status,setStatus]=React.useState<Status|null>(null);
  const [recipients,setRecipients]=React.useState("");
  const [due,setDue]=React.useState("");
  const [busy,setBusy]=React.useState(false);
  const [message,setMessage]=React.useState("");
  const [expanded,setExpanded]=React.useState(false);
  const [stale,setStale]=React.useState(false);
  const dirty=React.useRef(false);
  const dateDirty=React.useRef(false);
  const request=React.useCallback(async(body?:object)=>{
    const {data:{session}}=await supabase.auth.getSession();
    if(!session)throw new Error("ログインしてください。");
    const response=await fetch("/api/newsletter/issues?bookId="+encodeURIComponent(bookId),{method:body?"POST":"GET",headers:{Authorization:"Bearer "+session.access_token,...(body?{"Content-Type":"application/json"}:{})},body:body?JSON.stringify(body):undefined,cache:"no-store"});
    const result=await response.json();
    if(!response.ok)throw new Error(result.message||"発行情報を取得できませんでした。");
    return result as Status;
  },[bookId]);
  const apply=React.useCallback((next:Status)=>{
    setStatus(next);setStale(next.bookRevision!==bookRevision);
    if(!dirty.current)setRecipients(next.recipients.join("\n"));
    if(!dateDirty.current)setDue(next.issueId===issueId&&next.scheduledAt?toJst(next.scheduledAt):"");
  },[bookRevision,issueId]);
  React.useEffect(()=>{
    let active=true;
    const refresh=()=>void request().then(next=>{if(active){apply(next);}}).catch(err=>{if(active)setMessage(err.message);});
    refresh();
    const timer=setInterval(refresh,15000);
    return()=>{active=false;clearInterval(timer);};
  },[request,apply,issueRevision]);
  const act=async(action:"test"|"stop-test"|"schedule"|"cancel")=>{
    if(disabled||busy||stale||!status)return;
    if(action==="schedule"&&!window.confirm("保存済みの原稿を、この日本時間に発行するよう予約しますか？ 原稿を変更すると予約は解除されます。"))return;
    if(action==="test"&&!window.confirm("指定したユーザーとご自身の書棚にテスト号を表示しますか？ 正式には発行されません。"))return;
    setBusy(true);setMessage("");
    try{
      const next=await request({action,bookId,bookRevision,issueId,issueRevision,recipients:recipients.split(/[\s,、]+/).filter(Boolean),dueJst:due});
      dirty.current=false;dateDirty.current=false;apply(next);
      setMessage(action==="test"?"テスト発行しました。":action==="stop-test"?"テスト閲覧を終了しました。":action==="schedule"?"予約を保存しました。":"予約を解除しました。");
    }catch(err){setMessage(err instanceof Error?err.message:"操作できませんでした。");}
    finally{setBusy(false);}
  };
  const testActive=status?.issueId===issueId&&!!status.testSentAt;
  const scheduled=status?.issueId===issueId?status?.scheduledAt:null;
  const blocked=disabled||busy||stale||!status;
  return <div className="border-t border-neutral-100 px-3 py-2 text-xs text-neutral-700">
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" className={btn} aria-expanded={expanded} onClick={()=>setExpanded(v=>!v)}>{expanded?"▾":"▸"} テスト発行・予約発行</button>
      {testActive&&<a className="font-semibold text-amber-800 underline" href={`/p/${issueId}?newsletterTest=1`}>TEST を確認</a>}
      {scheduled&&<span className="font-semibold">予約中 {toJst(scheduled).replace("T"," ")} JST</span>}
    </div>
    {stale&&<p className="mt-2">BOOKの保存版が更新されました。編集内容を確認して再読み込みしてください。 <button className="underline" type="button" disabled={disabled} onClick={()=>window.location.reload()}>再読み込み</button></p>}
    {status?.issueId===issueId&&status.scheduleError&&<p role="status" className="mt-2 text-amber-800">{status.scheduleError}</p>}
    {message&&<p role="status" className="mt-2">{message}</p>}
    {expanded&&<div className="mt-3 space-y-4">
      <section className="space-y-2">
        <h3 className="font-semibold">テスト発行</h3>
        <label className="block">自分以外の確認者（PARARIユーザー名・最大10名）
          <textarea rows={2} className="mt-1 block w-full rounded border border-neutral-300 bg-white p-2" value={recipients} placeholder="ユーザー名を1行に1人" onChange={e=>{dirty.current=true;setRecipients(e.target.value);}} disabled={blocked}/>
        </label>
        <p className="text-neutral-500">指定しない場合は自分のみ。正式発行や原稿の変更でテスト閲覧は終了します。</p>
        <div className="flex flex-wrap gap-2"><button type="button" className={btn} disabled={blocked} onClick={()=>void act("test")}>{testActive?"テスト再発行":"テスト発行"}</button>{testActive&&<button type="button" className={btn} disabled={blocked} onClick={()=>void act("stop-test")}>テスト終了</button>}</div>
      </section>
      <section className="space-y-2">
        <h3 className="font-semibold">予約発行</h3>
        <label className="block">発行日時（日本時間 JST）
          <input type="datetime-local" value={due} className="mt-1 block max-w-full rounded border border-neutral-300 bg-white p-2" min={toJst(new Date().toISOString())} onChange={e=>{dateDirty.current=true;setDue(e.target.value);}} disabled={blocked}/>
        </label>
        <p className="text-neutral-500">保存済み原稿を発行します。原稿変更で予約は解除されます。</p>
        <div className="flex flex-wrap gap-2"><button type="button" className={btn} disabled={blocked||!due} onClick={()=>void act("schedule")}>{scheduled?"予約日時を変更":"予約する"}</button>{scheduled&&<button type="button" disabled={blocked} className={btn} onClick={()=>void act("cancel")}>予約を解除</button>}</div>
      </section>
    </div>}
  </div>;
}
