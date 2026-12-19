"use client";
import {useEffect,useState,useCallback} from "react";
import {supabase} from "@/lib/supabaseClient";
import {useParticipations} from "@/components/parari/navigation/ParticipationProvider";
import MyAreaHeader from "@/components/parari/navigation/MyAreaHeader";
import MyPrimaryTabs from "@/components/parari/navigation/MyPrimaryTabs";
import type {Assignment,Progress} from "@/lib/parari/learning/server";

type Named={id:string;name:string};
type Work={id:string;title:string|null;visibility:string};
type Options={kind:"work"|"stepbook";tests:{id:string;title:string;pass:number}[]};
type Dashboard={works:Work[];members:Named[];classes:Named[];courses:Named[];assignments:Assignment[];truncated:boolean};
type StudentItem=Progress&{id:string;workId:string;title:string;school:string;completion:Assignment["completion"];startsAt:string;dueAt:string|null};
type ScoreRow=Progress&{id:string;name:string};
const field="w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-sm";
const primary="rounded-md bg-sky-800 px-4 py-2 text-sm font-medium text-white disabled:opacity-50";
const secondary="rounded-md border border-neutral-300 bg-white px-3 py-2 text-sm disabled:opacity-50";
const completionNames={read:"読了確認",test:"TEST受験",pass:"TEST合格",stepbook:"STEPBOOK完了"};
const targetNames={school:"教室全体",course:"コース",class:"クラス",student:"生徒個人"};
function date(v:string|null){return v?new Date(v).toLocaleString("ja-JP",{dateStyle:"medium",timeStyle:"short"}):"—";}
async function request<T>(query="",body?:object,signal?:AbortSignal):Promise<T>{
 const token=(await supabase?.auth.getSession())?.data.session?.access_token;
 if(!token)throw Error("ログインが必要です。");
 const res=await fetch("/api/learning"+query,{method:body?"POST":"GET",headers:{Authorization:"Bearer "+token,...(body?{"Content-Type":"application/json"}:{})},body:body?JSON.stringify(body):undefined,cache:"no-store",signal});
 const data=await res.json();if(!res.ok||!data.ok)throw Error(data.message??"処理できませんでした。");return data;
}
function Status({p}:{p:Progress}){return <span className={`inline-block rounded-full px-2 py-1 text-xs font-medium ${p.state==="完了"?"bg-emerald-50 text-emerald-800":p.state==="受講中"?"bg-sky-50 text-sky-800":"bg-neutral-100 text-neutral-600"}`}>{p.state}{p.late?"・期限超過":""}</span>;}
export default function LearningPage(){
 const {userId}=useParticipations();
 // Key resets all assignment, roster and score state across account changes.
 return <main className="min-h-screen bg-neutral-50"><div className="mx-auto max-w-5xl px-4 py-6 sm:px-6"><MyAreaHeader title="ENGLISH TEACHER" area="studio" navigation={<MyPrimaryTabs active={null} embedded/>}/>{userId?<LearningDashboard key={userId}/>:<div className="mt-6 rounded-xl border bg-white p-5"><a className="underline" href="/login?returnTo=%2Fmy%2Flearning">ログインして教材・課題を開く</a></div>}</div></main>;
}
function LearningDashboard(){
 const [mode,setMode]=useState<"teacher"|"student">("teacher"),[school,setSchool]=useState(""),[schools,setSchools]=useState<Named[]>([]),[studentSchool,setStudentSchool]=useState("");
 const [ready,setReady]=useState(false),[dashboard,setDashboard]=useState<Dashboard|null>(null),[items,setItems]=useState<StudentItem[]>([]),[truncated,setTruncated]=useState(false),[error,setError]=useState(""),[busy,setBusy]=useState(false),[loading,setLoading]=useState(false),[refresh,setRefresh]=useState(0);
 const [work,setWork]=useState(""),[title,setTitle]=useState(""),[target,setTarget]=useState<Assignment["target_kind"]>("school"),[targetId,setTargetId]=useState(""),[completion,setCompletion]=useState<Assignment["completion"]>("read"),[options,setOptions]=useState<Options|null>(null),[testId,setTestId]=useState(""),[starts,setStarts]=useState(""),[due,setDue]=useState(""),[workSearch,setWorkSearch]=useState("");
 const [selected,setSelected]=useState(""),[rows,setRows]=useState<ScoreRow[]>([]),[total,setTotal]=useState(0),[page,setPage]=useState(0),[scoreLoading,setScoreLoading]=useState(false);
 const showError=useCallback((e:unknown)=>setError(e instanceof Error?e.message:"処理できませんでした。"),[]);
 useEffect(()=>{
  const ctl=new AbortController(),p=new URLSearchParams(location.search),requested=p.get("school")??"",student=p.get("view")==="student";
  request<{schools:Named[]}>("?teacher=1",undefined,ctl.signal).then(r=>{if(!ctl.signal.aborted){setSchools(r.schools);setSchool(r.schools.some(s=>s.id===requested)?requested:r.schools[0]?.id??"");setMode(student||!r.schools.length?"student":"teacher");setStudentSchool(student?requested:"");setReady(true);}}).catch(e=>{if(!ctl.signal.aborted){showError(e);setReady(true);}});
  return()=>ctl.abort();
 },[showError]);
 useEffect(()=>{
  if(!ready)return;const ctl=new AbortController();setLoading(true);setError("");setDashboard(null);setItems([]);
  const task=mode==="teacher"&&school?request<Dashboard>("?teacher=1&school="+encodeURIComponent(school),undefined,ctl.signal).then(r=>{if(!ctl.signal.aborted)setDashboard(r);}):mode==="student"?request<{items:StudentItem[];truncated:boolean}>(studentSchool?"?school="+encodeURIComponent(studentSchool):"",undefined,ctl.signal).then(r=>{if(!ctl.signal.aborted){setItems(r.items);setTruncated(r.truncated);}}):Promise.resolve();
  task.catch(e=>{if(!ctl.signal.aborted)showError(e);}).finally(()=>{if(!ctl.signal.aborted)setLoading(false);});
  return()=>ctl.abort();
 },[ready,mode,school,studentSchool,refresh,showError]);
 useEffect(()=>{
  setOptions(null);setTestId("");if(!work||!school||mode!=="teacher")return;
  const ctl=new AbortController();request<{options:Options}>("?teacher=1&school="+school+"&work="+work,undefined,ctl.signal).then(r=>{if(!ctl.signal.aborted){setOptions(r.options);setCompletion(r.options.kind==="stepbook"?"stepbook":"read");setTestId(r.options.tests[0]?.id??"");}}).catch(e=>{if(!ctl.signal.aborted)showError(e);});
  return()=>ctl.abort();
 },[work,school,mode,showError]);
 useEffect(()=>{
  setRows([]);setTotal(0);if(!selected||!school||mode!=="teacher")return;
  const ctl=new AbortController();setScoreLoading(true);request<{rows:ScoreRow[];total:number}>("?teacher=1&school="+school+"&assignment="+selected+"&page="+page,undefined,ctl.signal).then(r=>{if(!ctl.signal.aborted){setRows(r.rows);setTotal(r.total);}}).catch(e=>{if(!ctl.signal.aborted)showError(e);}).finally(()=>{if(!ctl.signal.aborted)setScoreLoading(false);});
  return()=>ctl.abort();
 },[selected,school,mode,page,refresh,showError]);
 function changeSchool(id:string){setSchool(id);setDashboard(null);setWork("");setTitle("");setOptions(null);setSelected("");setRows([]);setTarget("school");setTargetId("");setWorkSearch("");}
 async function action(body:object,reset=false){setBusy(true);setError("");try{await request("",body);if(reset){setWork("");setTitle("");setOptions(null);setStarts("");setDue("");}setRefresh(n=>n+1);}catch(e){showError(e);}finally{setBusy(false);}}
 const targets=target==="course"?dashboard?.courses:target==="class"?dashboard?.classes:dashboard?.members;
 const selectedAssignment=dashboard?.assignments.find(a=>a.id===selected);
 function targetLabel(a:Assignment){return a.target_kind==="school"?targetNames.school:(a.target_kind==="course"?dashboard?.courses:a.target_kind==="class"?dashboard?.classes:dashboard?.members)?.find(m=>m.id===a.target_id)?.name??targetNames[a.target_kind];}
 return <>
  <div className="mt-6 flex flex-wrap items-center justify-between gap-3"><div className="flex gap-2"><button className={mode==="teacher"?primary:secondary} onClick={()=>setMode("teacher")}>教師用</button><button className={mode==="student"?primary:secondary} onClick={()=>setMode("student")}>生徒用</button></div><button className={secondary} disabled={loading||busy} onClick={()=>setRefresh(n=>n+1)}>更新</button></div>
  {error&&<p role="alert" className="mt-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
  {!ready||loading?<p className="mt-4 text-sm text-neutral-500">読み込み中…</p>:null}
  {ready&&mode==="teacher"&&(!schools.length?<section className="mt-5 rounded-xl border bg-white p-5"><h2 className="font-semibold">CLASSの教室と連携</h2><p className="my-3 text-sm text-neutral-600">教室と生徒の登録はCLASSで行います。</p><a href="/my/class-onboarding" className="underline">CLASSを開く</a></section>:<>
   <div className="mt-4 flex items-center gap-3"><label className="flex-1 text-sm">教室<select className={field} value={school} onChange={e=>changeSchool(e.target.value)}>{schools.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label><a href={"/my/class-onboarding?business="+school} className="mt-5 text-sm underline">CLASSへ戻る</a></div>
   {dashboard&&<>
    <form className="mt-5 space-y-4 rounded-xl border bg-white p-4 sm:p-5" onSubmit={e=>{e.preventDefault();void action({action:"create",school,work,title,target,targetId,completion,testId,startsAt:starts?new Date(starts).toISOString():null,dueAt:due?new Date(due).toISOString():null},true);}}>
     <h2 className="text-lg font-semibold">教材・宿題を割り当てる</h2>
     <div className="grid gap-3 sm:grid-cols-2"><label className="text-sm sm:col-span-2">教材
      <input className={field+" mb-1"} value={workSearch} placeholder="作品名で検索" onChange={e=>setWorkSearch(e.target.value)}/>
      <select required className={field} value={work} onChange={e=>{const id=e.target.value;setWork(id);setTitle(dashboard.works.find(w=>w.id===id)?.title??"");}}><option value="">PAGE・BOOK・STEPBOOKを選択</option>{dashboard.works.filter(w=>w.id===work||(w.title??"").toLowerCase().includes(workSearch.toLowerCase())).map(w=><option key={w.id} value={w.id}>{w.title||"無題"}（{w.visibility==="private"?"非公開":w.visibility==="public"?"公開":"限定公開"}）</option>)}</select>
     </label><label className="text-sm sm:col-span-2">課題名<input className={field} required maxLength={200} value={title} onChange={e=>setTitle(e.target.value)}/></label>
     <label className="text-sm">対象<select className={field} value={target} onChange={e=>{setTarget(e.target.value as Assignment["target_kind"]);setTargetId("");}}>{Object.entries(targetNames).map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></label>
     {target!=="school"&&<label className="text-sm">{targetNames[target]}<select required className={field} value={targetId} onChange={e=>setTargetId(e.target.value)}><option value="">選択</option>{targets?.map(m=><option key={m.id} value={m.id}>{m.name}</option>)}</select></label>}
     <label className="text-sm">完了条件<select className={field} value={completion} onChange={e=>setCompletion(e.target.value as Assignment["completion"])} disabled={!options}>{options?.kind==="stepbook"?<option value="stepbook">STEPBOOK完了</option>:<><option value="read">読了確認</option>{!!options?.tests.length&&<><option value="test">TEST受験</option><option value="pass">TEST合格</option></>}</>}</select></label>
     {["test","pass"].includes(completion)&&<label className="text-sm">TEST<select className={field} required value={testId} onChange={e=>setTestId(e.target.value)}>{options?.tests.map(t=><option key={t.id} value={t.id}>{t.title}（合格 {t.pass}%）</option>)}</select></label>}
     <label className="text-sm">開始日時（空欄なら今すぐ）<input type="datetime-local" className={field} value={starts} onChange={e=>setStarts(e.target.value)}/></label>
     <label className="text-sm">提出期限（任意）<input type="datetime-local" className={field} value={due} onChange={e=>setDue(e.target.value)}/></label></div>
     <p className="text-xs leading-relaxed text-neutral-600">対象の本人アカウントで受講できます。非公開作品は割当中のみアクセス可能です。期限後も取り組めます。TESTは開始日時以降の提出、STEPBOOKは既存の受講履歴を使用します。</p>
     <button className={primary} disabled={busy||!options||!work||!title.trim()||(target!=="school"&&!targetId)}>割り当てる</button>
    </form>
    <section className="mt-5 rounded-xl border bg-white p-4 sm:p-5"><h2 className="text-lg font-semibold">割当中の課題</h2>{dashboard.truncated&&<p className="text-sm text-amber-800">表示上限に達しています。</p>}
    {!dashboard.assignments.length?<p className="mt-3 text-sm text-neutral-500">まだ課題はありません。</p>:dashboard.assignments.map(a=><div key={a.id} className="flex flex-wrap items-center justify-between gap-2 border-t py-3 first:mt-3"><div className="min-w-0"><a href={"/p/"+a.work_id} className="font-medium underline">{a.title}</a><p className="text-xs text-neutral-600">{targetLabel(a)} · {completionNames[a.completion]} · {Date.parse(a.starts_at)>Date.now()?"開始予定 "+date(a.starts_at):"公開中"}{a.due_at?" · 期限 "+date(a.due_at):""}</p></div><div className="flex gap-3"><button type="button" className={secondary} onClick={()=>{setSelected(a.id);setPage(0);}}>進捗・成績</button><button type="button" disabled={busy} className="text-xs text-neutral-500 underline" onClick={()=>{if(confirm("この割当を解除しますか？受講・成績の記録は削除されません。")){if(selected===a.id)setSelected("");void action({action:"archive",school,id:a.id});}}}>解除</button></div></div>)}
    </section>
    {selectedAssignment&&<section className="mt-5 rounded-xl border bg-white p-4 sm:p-5" aria-live="polite"><div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-lg font-semibold">{selectedAssignment.title}：進捗・成績</h2><button className="text-sm underline" onClick={()=>setSelected("")}>閉じる</button></div>{scoreLoading?<p className="mt-3 text-sm">取得中…</p>:!rows.length?<p className="mt-3 text-sm text-neutral-500">対象の本人アカウントが紐づいた在籍生徒がいません。</p>:<div className="mt-3 overflow-x-auto"><table className="w-full min-w-[480px] text-left text-sm"><thead><tr className="border-b text-neutral-600"><th className="py-2">生徒</th><th>状態</th><th>得点・回数</th><th>完了日時</th></tr></thead><tbody>{rows.map(r=><tr key={r.id} className="border-b"><td className="py-3">{r.name}</td><td><Status p={r}/>{r.steps&&<p className="text-xs">{r.steps} STEP</p>}</td><td>{r.score===null?"—":r.score+"点"}{r.attempts!==null?" / "+r.attempts+"回":""}</td><td className="text-xs">{date(r.completedAt)}</td></tr>)}</tbody></table></div>}{total>30&&<div className="mt-3 flex items-center gap-3 text-sm"><button className={secondary} disabled={page===0||scoreLoading} onClick={()=>setPage(p=>p-1)}>前へ</button>{page*30+1}–{Math.min(total,(page+1)*30)} / {total}<button className={secondary} disabled={(page+1)*30>=total||scoreLoading} onClick={()=>setPage(p=>p+1)}>次へ</button></div>}</section>}
   </>}
  </>)}
  {ready&&mode==="student"&&<section className="mt-5 space-y-3"><div className="flex items-center justify-between"><h2 className="text-lg font-semibold">教材・課題</h2>{studentSchool&&<button className="text-sm underline" onClick={()=>setStudentSchool("")}>すべての教室</button>}</div>{truncated&&<p className="text-sm text-amber-800">最新100件を表示しています。</p>}{!loading&&!items.length&&<div className="rounded-xl border bg-white p-5 text-sm text-neutral-600">現在取り組める課題はありません。生徒本人のアカウントでログインしてください。</div>}{items.map(a=><article key={a.id} className="rounded-xl border bg-white p-4"><div className="flex items-start justify-between gap-3"><div><p className="text-xs text-neutral-500">{a.school}</p><h3 className="mt-1 font-semibold">{a.title}</h3></div><Status p={a}/></div><p className="mt-2 text-sm text-neutral-600">{completionNames[a.completion]}{a.dueAt?" · 期限 "+date(a.dueAt):""}{a.steps?" · "+a.steps+" STEP":""}{a.score!==null?" · 最新 "+a.score+"点":""}</p><div className="mt-3 flex flex-wrap items-center gap-3"><a className={primary} href={"/p/"+a.workId}>教材を開く</a>{a.completion==="read"&&a.state!=="完了"&&<button disabled={busy} className={secondary} onClick={()=>{if(confirm("教材を読み終えましたか？"))void action({action:"confirm",id:a.id});}}>読了を確認</button>}</div></article>)}</section>}
 </>;
}
