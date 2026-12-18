// Operational controls for the ordinary BOOK draft, not an alternate editor.
"use client";
import React from "react";
import {supabase} from "@/lib/supabaseClient";
import {nextNewsletterWeeklyDue,newsletterJstMinute,parseNewsletterJstMinute,readNewsletterBookSchedule,readNewsletterIssueSchedule,type NewsletterPublishMode} from "@/lib/parari/newsletter/issues";

type Status={recipients:string[];issueId:string|null;testSentAt:string|null;scheduledAt:string|null;scheduledIssueRevision:number|null;testRevision:number|null;scheduleError:string|null;bookRevision:number};
const toJst=(value:string)=>newsletterJstMinute(Date.parse(value));
const btn="rounded-full border border-neutral-300 px-3 py-1.5 text-xs font-semibold disabled:opacity-40";
export function NewsletterIssueOperations({bookId,bookRevision,issueId,issueRevision,bookSource,issueSource,onSavePolicy,disabled}:{bookId:string;bookRevision:number;issueId:string;issueRevision:number;bookSource:string;issueSource:string;onSavePolicy:(mode:NewsletterPublishMode,dueJst:string)=>Promise<number>;disabled:boolean}){
  const policy=readNewsletterIssueSchedule(issueSource);
  const bookPolicy=readNewsletterBookSchedule(bookSource);
  const suggestion=nextNewsletterWeeklyDue(bookSource);
  const [mode,setMode]=React.useState<NewsletterPublishMode>(policy.mode);
  const [status,setStatus]=React.useState<Status|null>(null);
  const [recipients,setRecipients]=React.useState("");
  const [due,setDue]=React.useState(policy.dueJst);
  const [busy,setBusy]=React.useState(false);
  const [message,setMessage]=React.useState("");
  const [expanded,setExpanded]=React.useState(false);
  const [stale,setStale]=React.useState(false);
  const dirty=React.useRef(false);
  const dateDirty=React.useRef(false);
  const actionBusy=React.useRef(false);
  React.useEffect(()=>{
    setMode(policy.mode);setDue(policy.dueJst);dateDirty.current=false;
  },[issueId,policy.mode,policy.dueJst,policy.legacy]);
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
    // Only pre-STEP-3 reservations need the existing job timestamp for display.
    // All new authoring values come from the saved PAGE SSOT.
    if(policy.legacy&&!dateDirty.current&&next.issueId===issueId&&next.scheduledAt){
      setMode("scheduled");setDue(toJst(next.scheduledAt));
    }
  },[bookRevision,issueId,policy.legacy]);
  React.useEffect(()=>{
    let active=true;
    const refresh=()=>{if(!actionBusy.current)void request().then(next=>{if(active&&!actionBusy.current)apply(next);}).catch(err=>{if(active&&!actionBusy.current)setMessage(err.message);});};
    refresh();
    const timer=setInterval(refresh,15000);
    return()=>{active=false;clearInterval(timer);};
  },[request,apply,issueRevision]);
  const plannedDue=mode==="inherit"?suggestion:mode==="scheduled"?due:"";
  const futureDue=(parseNewsletterJstMinute(plannedDue)??0)>Date.now();
  const changed=!policy.valid||policy.legacy||mode!==policy.mode||(mode==="scheduled"&&due!==policy.dueJst);
  const act=async(action:"test"|"stop-test"|"schedule"|"cancel"|"save-policy")=>{
    if(disabled||actionBusy.current||stale||!status)return;
    if(action==="schedule"&&(!futureDue||!window.confirm(plannedDue.replace("T"," ")+"（日本時間）に発行するよう予約しますか？ 原稿変更で予約は解除されます。")))return;
    if(action==="test"&&!window.confirm("指定したユーザーとご自身の書棚にテスト号を表示しますか？ 正式には発行されません。"))return;
    actionBusy.current=true;setBusy(true);setMessage("");
    try{
      let revision=issueRevision;
      if(action==="schedule"||action==="save-policy"){
        const nextMode=action==="schedule"?"scheduled":mode;
        const nextDue=nextMode==="scheduled"?plannedDue:"";
        revision=await onSavePolicy(nextMode,nextDue);
        setMode(nextMode);setDue(nextDue);dateDirty.current=false;
      }
      const next=action==="save-policy"?await request():await request({action,bookId,bookRevision,issueId,issueRevision:revision,recipients:recipients.split(/[\s,、]+/).filter(Boolean),...(action==="schedule"?{dueJst:plannedDue}:{})});
      dirty.current=false;apply(next);
      setMessage(action==="test"?"テスト発行しました。":action==="stop-test"?"テスト閲覧を終了しました。":action==="schedule"?"予約を確定しました。":action==="save-policy"?"発行設定を保存しました。予約するには明示的な確定操作が必要です。":"予約を解除しました。希望日時は保持されています。");
    }catch(err){setMessage(err instanceof Error?err.message:"操作できませんでした。");}
    finally{actionBusy.current=false;setBusy(false);}
  };
  const testActive=status?.issueId===issueId&&status.testRevision===issueRevision&&!!status.testSentAt;
  const scheduled=status?.issueId===issueId&&status.scheduledIssueRevision===issueRevision?status.scheduledAt:null;
  const blocked=disabled||busy||stale||!status;
  return <div className="text-xs text-neutral-700">
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" className="min-h-9 rounded px-1.5 text-xs text-neutral-500 hover:bg-neutral-50 hover:text-neutral-800 focus-visible:outline focus-visible:outline-[#91abc5]" aria-expanded={expanded} onClick={()=>setExpanded(v=>!v)}>{expanded?"▾":"▸"} テスト発行・予約発行</button>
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
        <h3 className="font-semibold">発行設定・予約発行</h3>
        <label className="block">発行方法
          <select value={mode} onChange={e=>{
            dateDirty.current=true;
            const value=e.target.value as NewsletterPublishMode;
            setMode(value);if(value==="scheduled"&&!due)setDue(suggestion);
          }} disabled={blocked} className="mt-1 block w-full rounded border border-neutral-300 bg-white p-2">
            <option value="inherit">BOOKの設定に従う</option>
            <option value="manual">手動</option>
            <option value="scheduled">日時指定</option>
          </select>
        </label>
        {mode==="inherit"&&<p className="text-neutral-600">{!bookPolicy.valid?"BOOKの発行周期設定を確認してください。":suggestion?"次の候補日時： "+suggestion.replace("T"," ")+" JST":"BOOKは手動発行です。"}</p>}
        {mode==="scheduled"&&<label className="block">発行日時（日本時間 JST）
          <input type="datetime-local" step={60} value={due} className="mt-1 block max-w-full rounded border border-neutral-300 bg-white p-2" min={newsletterJstMinute(Date.now()+60_000)} onChange={e=>{dateDirty.current=true;setDue(e.target.value);}} disabled={blocked}/>
        </label>}
        {mode==="scheduled"&&!scheduled&&<p className="text-neutral-500">日時を保存しただけでは発行されません。予約の確定が必要です。</p>}
        <p className="text-neutral-500">予約確定時はPAGEに発行日時を保存します。原稿変更で予約は解除されます。</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={btn} disabled={blocked||!changed||(mode==="scheduled"&&!futureDue)} onClick={()=>void act("save-policy")}>発行設定を保存</button>
          <button type="button" className={btn} disabled={blocked||!futureDue} onClick={()=>void act("schedule")}>{scheduled?"予約日時を変更":"予約する"}</button>
          {scheduled&&<button type="button" disabled={blocked} className={btn} onClick={()=>void act("cancel")}>予約を解除</button>}
        </div>
      </section>
    </div>}
  </div>;
}
