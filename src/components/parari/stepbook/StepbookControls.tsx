"use client";
// 2026-12-19 JST — controls attached to the shared BOOK and PAGE; no new viewer.
import React from "react";
import {STEPBOOK_RULES,STEP_DEFAULT,hasStepRule,type StepPolicy,type StepReaderState} from "@/lib/parari/stepbook/policy";
import {stepbookRequest} from "@/lib/parari/stepbook/client";
import {usePreferredUiLocale} from "@/components/parari/settings/PreferredUiLocale";
const button="rounded-md border border-neutral-300 px-3 py-1.5 text-sm hover:bg-neutral-100 disabled:opacity-50";
export function StepbookRuleControls({value,onChange,allowInherit=false,disabled=false}:{value:StepPolicy|null;onChange:(p:StepPolicy|null)=>void;allowInherit?:boolean;disabled?:boolean}){
 const {locale}=usePreferredUiLocale("ja"),ja=locale==="ja",p=value??STEP_DEFAULT;
 return <div className="space-y-2 text-xs" data-stepbook-rule>
  <label className="flex items-center gap-2">{ja?"進行方式":"Progression"} <select aria-label={ja?"進行方式":"Progression"} disabled={disabled} className="rounded border p-1" value={value?.rule??(allowInherit?"inherit":p.rule)} onChange={e=>onChange(e.target.value==="inherit"?null:{...p,rule:e.target.value as StepPolicy["rule"]})}>
   {allowInherit&&<option value="inherit">{ja?"BOOKに従う":"Inherit BOOK"}</option>}
   {STEPBOOK_RULES.map(r=><option key={r} value={r}>{r.split("-").map(x=>x==="time"?ja?"時間":"TIME":x==="read"?ja?"読了":"READ":ja?"テスト":"TEST").join(" + ")}</option>)}
  </select></label>
  {value&&hasStepRule(value,"time")&&<label className="flex items-center gap-2">{ja?"次までの間隔（時間）":"Hours until next"} <input type="number" min={1} max={8760} defaultValue={p.hours} disabled={disabled} key={"h"+p.hours} className="w-20 rounded border p-1" onBlur={e=>{const h=Number(e.target.value);if(Number.isInteger(h)&&h>=1&&h<=8760&&h!==p.hours)onChange({...p,hours:h});}}/></label>}
  {value&&hasStepRule(value,"test")&&<label className="flex items-center gap-2">{ja?"合格点（%）":"Pass score (%)"} <input type="number" min={1} max={100} defaultValue={p.pass} disabled={disabled} key={"p"+p.pass} className="w-20 rounded border p-1" onBlur={e=>{const pass=Number(e.target.value);if(Number.isInteger(pass)&&pass>=1&&pass<=100&&pass!==p.pass)onChange({...p,pass});}}/></label>}
  {value&&hasStepRule(value,"test")&&<p className="text-neutral-500">{ja?"PAGE直下のQAをテストとして採点します。":"Top-level QA panels are graded."}</p>}
 </div>;
}
export type StepAnalytics={enrolled:number;totalEnrollments:number;completed:number;truncated:boolean;steps:{pageId:string;number:number;title:string;complete:number;unlocked:number}[]};
export function useStepbookAnalytics(id:string,enabled:boolean,revision?:number){
 const [value,setValue]=React.useState<StepAnalytics|null>(null);
 React.useEffect(()=>{if(!enabled)return;let live=true;void stepbookRequest("?author=1&bookId="+encodeURIComponent(id)).then(r=>{if(live&&r.response.ok)setValue(r.data.analytics);}).catch(()=>{});return()=>{live=false;};},[id,enabled,revision]);
 return value;
}
export function StepbookAnalytics({data}:{data:StepAnalytics|null}){
 const {locale}=usePreferredUiLocale("ja"),ja=locale==="ja";
 return <div className="mt-3 space-y-2 border-t pt-3 text-xs">
 <p className="font-medium">{ja?"受講状況":"Enrollment"}　{data?data.enrolled:"—"} / {ja?"完了":"Completed"}　{data?data.completed:"—"}</p>
 {data?.totalEnrollments? <p className="text-neutral-500">{ja?"受講開始後は順序と進行条件を固定します。":"Sequence and progression rules are fixed after enrollment."}</p>:null}
 {data?.truncated&&<p>{ja?"一部の集計のみ表示":"Partial analytics"}</p>}
 {data?.steps.map(s=><div key={s.pageId} className="flex gap-2 justify-between"><span className="truncate">STEP {s.number}　{s.title}</span><span className="shrink-0">{s.complete} / {s.unlocked}</span></div>)}
 </div>;
}
export function StepbookProgress({bookId,state}:{bookId:string;state:StepReaderState}){
 const {locale}=usePreferredUiLocale("ja"),ja=locale==="ja";
 const [busy,setBusy]=React.useState(false),[error,setError]=React.useState(false),[notify,setNotify]=React.useState(state.notifications);
 const n=state.steps.filter(s=>s.complete).length;
 async function join(){setBusy(true);setError(false);try{const r=await stepbookRequest("","POST",{bookId,action:"join"});if(!r.session){window.location.href="/login?returnTo="+encodeURIComponent("/p/"+bookId);return;}if(!r.response.ok)throw Error();window.location.href="/p/"+bookId;}catch{setError(true);}finally{setBusy(false);}}
 return <section className="mx-auto mb-5 max-w-3xl rounded-xl border border-neutral-200 px-4 py-3 text-sm" data-stepbook-progress>
  <div className="flex items-center justify-between gap-3"><strong>STEPBOOK</strong><span>{state.owner?(ja?"作者プレビュー":"Author preview"):n+" / "+state.steps.length}</span></div>
  {!state.owner&&<div className="my-2 h-1.5 bg-neutral-100 rounded-full"><div className="h-full rounded-full bg-[#75a995]" style={{width:(state.steps.length?n/state.steps.length*100:0)+"%"}}/></div>}
  <details open={!state.enrolled&&!state.owner}><summary className="cursor-pointer text-xs text-neutral-500">{ja?"STEP一覧":"Steps"}</summary><ol className="mt-2 space-y-1">{state.steps.map(s=><li key={s.pageId} className={"flex items-center gap-2 "+(s.unlocked?"":"text-neutral-400")}><span aria-hidden>{s.complete?"✓":s.unlocked?"○":"🔒"}</span><span>STEP {s.number}　{s.title}</span>{state.enrolled&&!s.unlocked&&s.dueAt&&Date.parse(s.dueAt)>Date.now()&&<span className="ml-auto text-xs">{new Date(s.dueAt).toLocaleString(locale)}</span>}</li>)}</ol></details>
  {!state.owner&&!state.enrolled&&<button disabled={busy||!state.canEnroll} type="button" className="mt-3 rounded-md bg-[#526f91] px-4 py-2 text-white disabled:opacity-50" onClick={()=>void join()}>{state.canEnroll?(ja?"受講を開始する":"Start learning"):(ja?"準備中":"Not available")}</button>}
  {state.enrolled&&<div className="mt-3 flex flex-wrap gap-3 items-center text-xs"><button type="button" className="underline text-neutral-500" onClick={()=>window.location.reload()}>{ja?"進捗を更新":"Refresh progress"}</button>{state.notificationsAvailable!==false&&<label className="flex items-center gap-1"><input type="checkbox" checked={notify} disabled={busy} onChange={async e=>{const enabled=e.target.checked;setBusy(true);try{const r=await stepbookRequest("","POST",{bookId,action:"notifications",enabled});if(r.response.ok)setNotify(enabled);else setError(true);}catch{setError(true);}finally{setBusy(false);}}}/>{ja?"STEP公開時に通知":"Notify when a STEP unlocks"}</label>}{notify&&<a href="/my/notifications" className="underline">{ja?"端末の通知設定":"Device notifications"}</a>}</div>}
  {error&&<p role="alert" className="text-red-700">{ja?"受講登録できませんでした。":"Enrollment failed."}</p>}
 </section>;
}
export function StepbookPageEnd({bookId,step}:{bookId:string;step:StepReaderState["steps"][number]}){
 const {locale}=usePreferredUiLocale("ja"),ja=locale==="ja";
 const [answers,setAnswers]=React.useState<unknown[]>(()=>step.quiz?.map(q=>q.type==="order"?[]:"")??[]),[busy,setBusy]=React.useState(false),[error,setError]=React.useState(""),[read,setRead]=React.useState(step.read),[passed,setPassed]=React.useState(step.passed);
 const update=(i:number,value:unknown)=>setAnswers(a=>a.map((v,n)=>n===i?value:v));
 async function action(kind:"confirm"|"test"){
  setBusy(true);setError("");try{
   const r=await stepbookRequest("","POST",{bookId,pageId:step.pageId,revision:step.revision,action:kind,answers:kind==="test"?answers:undefined});
   if(!r.response.ok)throw Error();
   if(kind==="confirm"){setRead(true);window.location.reload();return;}
   if(r.data.passed){setPassed(true);window.location.reload();return;}
   setError((ja?"得点：":"Score: ")+String(r.data.score)+"% / "+step.policy.pass+"%");
  }catch{setError(ja?"保存できませんでした。更新して再試行してください。":"Could not save. Refresh and try again.");}finally{setBusy(false);}
 }
 const showConfirm=!hasStepRule(step.policy,"test")||hasStepRule(step.policy,"read");
 if(!showConfirm&&!step.quiz?.length)return null;
 return <section className="mt-8 space-y-4 rounded-xl border border-neutral-200 p-4" data-stepbook-end>
 {step.quiz&&step.quiz.length>0&&<div className="space-y-3"><h3 className="text-sm font-semibold">{ja?"確認テスト":"Quiz"}　{step.policy.pass}%</h3>
 {passed?<p className="text-sm text-[#568477]">{ja?"合格済み":"Passed"}</p>:<>
 {step.quiz.map((q,i)=><fieldset key={i} disabled={busy} className="space-y-2 text-sm"><legend className="font-medium">{i+1}. {q.question}</legend>
 {q.type==="choice"?q.options.map((o,j)=><label key={j} className="flex gap-2"><input type="radio" name={"quiz-"+step.pageId+"-"+i} checked={answers[i]===String(j)} onChange={()=>update(i,String(j))}/>{o}</label>):q.type==="text"?<input aria-label={q.question} className="w-full rounded border p-2" value={String(answers[i]??"")} onChange={e=>update(i,e.target.value)}/>:<div className="space-y-2"><div className="flex flex-wrap gap-1">{(answers[i] as number[]??[]).map(j=><span key={j} className="rounded bg-blue-50 px-2 py-1">{q.options[j]}</span>)}</div><div className="flex flex-wrap gap-1">{q.options.map((o,j)=><button type="button" className={button} disabled={(answers[i] as number[]??[]).includes(j)} key={j} onClick={()=>update(i,[...(answers[i] as number[]??[]),j])}>{o}</button>)}</div><button type="button" className="text-xs underline" onClick={()=>update(i,[])}>{ja?"やり直す":"Reset"}</button></div>}
 </fieldset>)}
 <button className={button} disabled={busy} type="button" onClick={()=>void action("test")}>{ja?"採点する":"Submit quiz"}</button></>}
 </div>}
 {showConfirm&&<div className="text-center">{read?<p className="text-sm text-neutral-500">{ja?"読了確認済み":"Reading confirmed"}</p>:<button type="button" className={button} disabled={busy} onClick={()=>void action("confirm")}>{ja?"読了確認":"Confirm reading"}</button>}</div>}
 {error&&<p role="alert" className="text-sm text-red-700">{error}</p>}
 </section>;
}
export function StepbookShelf(){
 const {locale}=usePreferredUiLocale("ja"),ja=locale==="ja";
 const [books,setBooks]=React.useState<{id:string;title:string;completed:number;total:number;nextAt:string|null}[]>([]),[failed,setFailed]=React.useState(false);
 const refresh=React.useCallback(()=>{void stepbookRequest().then(r=>{if(r.response.ok)setBooks(r.data.books);else setFailed(true);}).catch(()=>setFailed(true));},[]);
 React.useEffect(()=>refresh(),[refresh]);
 return <section className="space-y-3"><h2 className="font-semibold">{ja?"受講中のSTEPBOOK":"My STEPBOOKs"}</h2>{failed?<p className="text-sm text-neutral-500">{ja?"受講情報を取得できませんでした。":"Could not load courses."}</p>:!books.length?<p className="text-sm text-neutral-500">{ja?"受講中のSTEPBOOKはありません。":"No enrolled STEPBOOKs."}</p>:books.map(book=><div key={book.id} className="rounded-xl border p-4 flex justify-between gap-3"><a href={"/p/"+book.id} className="min-w-0"><strong>{book.title}</strong><p className="text-xs text-neutral-500">{book.completed} / {book.total} STEP</p>{book.nextAt&&Date.parse(book.nextAt)>Date.now()&&<p className="text-xs text-neutral-500">{new Date(book.nextAt).toLocaleString(locale)}</p>}</a><button type="button" className="text-xs underline" onClick={async()=>{if(!window.confirm(ja?"受講を停止しますか？":"Stop enrollment?"))return;const r=await stepbookRequest("","DELETE",{bookId:book.id});if(r.response.ok)refresh();}}>{ja?"停止":"Stop"}</button></div>)}</section>;
}
