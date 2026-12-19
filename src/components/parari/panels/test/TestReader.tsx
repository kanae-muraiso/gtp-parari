"use client";
import React from "react";
import {supabase} from "@/lib/supabaseClient";
import type {TestSummary} from "@/lib/parari/test/ssot";
import type {QuizQuestion} from "@/lib/parari/stepbook/policy";
import {usePreferredUiLocale} from "@/components/parari/settings/PreferredUiLocale";
const button="rounded-md border border-neutral-200 px-3 py-1.5 text-sm hover:bg-neutral-50 disabled:opacity-40";
type Result={score:number;passed:boolean;pass:number;correct:boolean[];stepbook:boolean;feedback?:{answer:string;guide:string}[]};
type Status={count:number;pass:number;history:{score:number;passed:boolean;submitted_at:string}[];analytics?:{attempts:number;participants:number;passed:number;average:number|null;truncated:boolean}};
export function TestReader({data}:{data:TestSummary}){
 const {locale}=usePreferredUiLocale("ja"),ja=locale==="ja";
 const t=(a:string,b:string)=>ja?a:b;
 const [attempt,setAttempt]=React.useState<{id:string;pass:number;questions:QuizQuestion[]}|null>(null);
 const [answers,setAnswers]=React.useState<(string|number[])[]>([]);
 const [result,setResult]=React.useState<Result|null>(null),[status,setStatus]=React.useState<Status|null>(null),[busy,setBusy]=React.useState(false),[error,setError]=React.useState(""),[historyOpen,setHistoryOpen]=React.useState(false);
 const request=React.useCallback(async(body?:object)=>{
  const {data:{session}}=await supabase.auth.getSession();
  if(!session)return null;
  const scope={workId:data.workId,testId:data.id};
  const res=await fetch("/api/test-panel"+(body?"":"?"+new URLSearchParams(scope)),{method:body?"POST":"GET",headers:{Authorization:"Bearer "+session.access_token,...(body?{"Content-Type":"application/json"}:{})},...(body?{body:JSON.stringify({...scope,...body})}:{}),cache:"no-store"});
  return {...await res.json(),ok:res.ok};
 },[data.workId,data.id]);
 const refresh=React.useCallback(async()=>{try{const r=await request();if(r?.ok)setStatus(r);}catch{}},[request]);
 React.useEffect(()=>{void refresh();},[refresh]);
 const start=async()=>{setBusy(true);setError("");try{const r=await request({action:"start"});if(!r){window.location.href="/login?returnTo="+encodeURIComponent(window.location.pathname+window.location.search);return;}if(!r.ok){setError(r.limited?t("受験回数の上限に達しました。","Attempt limit reached."):t("テストを開始できません。","Could not start test."));return;}setAttempt(r);setAnswers(r.questions.map((q:QuizQuestion)=>q.type==="order"?[]:""));setResult(null);}catch{setError(t("通信エラー","Connection error"));}finally{setBusy(false);}};
 const submit=async()=>{if(!attempt)return;setBusy(true);setError("");try{const r=await request({action:"submit",attemptId:attempt.id,answers});if(!r?.ok){setError(t("採点できませんでした。内容の変更時はページを更新してください。","Could not grade. Refresh if the test has changed."));return;}setResult(r);await refresh();}catch{setError(t("通信エラー","Connection error"));}finally{setBusy(false);}};
 const update=(i:number,v:string|number[])=>setAnswers(a=>a.map((old,j)=>j===i?v:old));
 const limited=!!data.retry&&(status?.count??0)>=data.retry;
 return <section className="space-y-3 text-sm" data-test-panel>
 <h3 className="font-semibold">{data.title}</h3>
 <p className="text-xs text-neutral-500">{data.count} {t("問","questions")} · {t("合格","Pass")} {attempt?.pass??status?.pass??data.pass}% · {data.retry? t("最大 "+data.retry+" 回",data.retry+" attempts"):t("受験回数無制限","Unlimited attempts")}</p>
 {!attempt?<button type="button" className={button} onClick={()=>void start()} disabled={busy||limited}>{limited?t("受験回数の上限","Attempt limit reached"):t("テストを開始","Start test")}</button>:<>
 {attempt.questions.map((q,i)=><fieldset disabled={busy||!!result} key={i} className="space-y-2 border-t border-neutral-200 pt-3"><legend className="font-medium whitespace-pre-wrap">{i+1}. {q.question}</legend>
 {q.type==="choice"?q.options.map((o,j)=><label className="flex gap-2 items-start" key={j}><input type="radio" name={attempt.id+"-"+i} checked={answers[i]===String(j)} onChange={()=>update(i,String(j))}/>{o}</label>):q.type==="text"?<input aria-label={q.question} className="w-full rounded-md border p-2" value={String(answers[i]??"")} onChange={e=>update(i,e.target.value)} maxLength={4000}/>:<div className="space-y-2"><div className="flex flex-wrap gap-1">{(answers[i] as number[]??[]).map(j=><span className="bg-blue-50 rounded px-2 py-1" key={j}>{q.options[j]}</span>)}</div><div className="flex flex-wrap gap-1">{q.options.map((o,j)=><button type="button" key={j} className={button} disabled={(answers[i] as number[]??[]).includes(j)} onClick={()=>update(i,[...(answers[i] as number[]??[]),j])}>{o}</button>)}</div><button type="button" className="underline text-xs" onClick={()=>update(i,[])}>{t("やり直す","Reset")}</button></div>}
 {result&&<p className={result.correct[i]?"text-green-700":"text-red-700"}>{result.correct[i]?t("正解","Correct"):t("不正解","Incorrect")}</p>}
 {result?.feedback?.[i]&&<div className="whitespace-pre-wrap text-neutral-600">{t("正解：","Answer: ")}{result.feedback[i].answer}{result.feedback[i].guide&&<p>{result.feedback[i].guide}</p>}</div>}
 </fieldset>)}
 {!result?<button type="button" className={button} onClick={()=>void submit()} disabled={busy||attempt.questions.some((q,i)=>q.type==="order"?(answers[i] as number[]).length!==q.options.length:!String(answers[i]??"").trim())}>{t("採点する","Submit")}</button>:<div className="space-y-2"><p className="font-semibold">{result.score}% · {result.passed?t("合格","Passed"):t("不合格","Not passed")}</p>
 {result.stepbook&&result.passed&&<button type="button" className={button} onClick={()=>window.location.reload()}>{t("STEPBOOKの進行を更新","Refresh STEPBOOK progress")}</button>}
 {!limited&&<button type="button" className={button} onClick={()=>void start()} disabled={busy}>{t("再受験","Retake")}</button>}</div>}
 </>}
 {error&&<p role="alert" className="text-red-700">{error}</p>}
 {status&&<div className="text-xs text-neutral-500"><button type="button" className="underline" onClick={()=>setHistoryOpen(!historyOpen)}>{t("受験履歴","History")} ({status.count})</button>{historyOpen&&<div className="mt-2 space-y-1">{status.history.map((h,i)=><p key={i}>{new Date(h.submitted_at).toLocaleString(locale)} · {h.score}% · {h.passed?t("合格","Passed"):t("不合格","Not passed")}</p>)}{status.analytics&&<p>{t("作者用集計","Author summary")}: {status.analytics.attempts} {t("受験","attempts")} / {status.analytics.participants} {t("人","learners")} · {t("平均","Average")} {status.analytics.average??"–"}% · {t("合格回数","Passes")} {status.analytics.passed}{status.analytics.truncated?" (1000件まで)":""}</p>}</div>}</div>}
 </section>;
}
