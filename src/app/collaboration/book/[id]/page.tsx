"use client";
import {useCallback,useEffect,useRef,useState} from "react";
import {useParams,useRouter} from "next/navigation";
import Link from "next/link";
import NotificationBell from "@/components/parari/notifications/NotificationBell";
import {BookWritingHint} from "@/components/parari/panels/bookinfo/BookWritingHint";
import {supabase} from "@/lib/supabaseClient";
import {usePreferredUiLocale} from "@/components/parari/settings/PreferredUiLocale";
import {CalendarPageHeader,useCalendarPageLabels} from "@/components/parari/book/CalendarPageHeader";
import {localCalendarStamp,calendarTitle,type CalendarStamp} from "@/lib/parari/page/calendarPage";

type Entry={id:string;title:string;authorName:string;stamp:CalendarStamp;canEdit:boolean;deliveredAt:string|null};
type View={ok:true;title:string;active:boolean;canActivate?:boolean;available?:boolean;entries?:Entry[];isOwner?:boolean};
export default function ContributionBookPage(){
 const {id}=useParams<{id:string}>(),router=useRouter(),{t}=usePreferredUiLocale("ja"),labels=useCalendarPageLabels();
 const [view,setView]=useState<View|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(""),[loading,setLoading]=useState(true);
 const [username,setUsername]=useState(""),[inviteStatus,setInviteStatus]=useState("");
 const requestRef=useRef<{id:string;stamp:CalendarStamp}|null>(null),inFlight=useRef(false);
 const fetchApi=useCallback(async(body?:object)=>{
  const {data:{session}}=await supabase.auth.getSession();
  if(!session?.access_token)throw Error("auth");
  const response=await fetch("/api/collaboration/contributions"+(body?"":"?bookId="+encodeURIComponent(id)),{method:body?"POST":"GET",headers:{Authorization:"Bearer "+session.access_token,...(body?{"Content-Type":"application/json"}:{})},...(body?{body:JSON.stringify(body)}:{}),cache:"no-store"});
  const result=await response.json();if(!response.ok||!result.ok)throw Error(result.code??"unavailable");return result;
 },[id]);
 const load=useCallback(async()=>{setLoading(true);setError("");try{setView(await fetchApi());}catch{setView(null);setError("unavailable");}finally{setLoading(false);}},[fetchApi]);
 useEffect(()=>{void load();},[load]);
 async function activate(){
  if(inFlight.current)return;inFlight.current=true;setBusy(true);setError("");
  try{await fetchApi({action:"activate",bookId:id});await load();}catch(e){setError(e instanceof Error?e.message:"unavailable");}finally{inFlight.current=false;setBusy(false);}
 }
 async function append(){
  if(inFlight.current)return;inFlight.current=true;setBusy(true);setError("");
  const pending=requestRef.current??{id:crypto.randomUUID(),stamp:localCalendarStamp()};requestRef.current=pending;
  try{const result=await fetchApi({action:"append",bookId:id,requestId:pending.id,...pending.stamp});requestRef.current=null;router.push("/writing/"+encodeURIComponent(result.pageId));}
  catch(e){setError(e instanceof Error?e.message:"unavailable");}finally{inFlight.current=false;setBusy(false);}
 }
 async function invite(){
  if(!view?.isOwner||!username.trim()||inFlight.current)return;inFlight.current=true;setBusy(true);setInviteStatus("");setError("");
  try{
   const {data:{session}}=await supabase.auth.getSession();if(!session)throw Error("auth");
   const r=await fetch("/api/collaboration/add",{method:"POST",headers:{Authorization:"Bearer "+session.access_token,"Content-Type":"application/json"},body:JSON.stringify({workId:id,username:username.trim().replace(/^@/,"")})});
   const j=await r.json().catch(()=>null);if(!r.ok||!j?.ok)throw Error("invite");
   setUsername("");setInviteStatus(t("diary.invited"));
  }catch{setInviteStatus(t("diary.inviteFailed"));}finally{inFlight.current=false;setBusy(false);}
 }
 const entries=[...(view?.entries??[])].sort((a,b)=>calendarTitle(b.stamp).localeCompare(calendarTitle(a.stamp)));
 useEffect(()=>{if(!loading&&view?.active&&window.location.hash.startsWith("#entry-"))document.getElementById(window.location.hash.slice(1))?.scrollIntoView({block:"center"});},[loading,view]);
 const errorLabel=error==="CONTRIBUTION_BOOK_LIMIT"||error==="CONTRIBUTION_WRITER_LIMIT"?t("collaboration.limitReached"):t("collaboration.unavailable");
 return <main className="min-h-screen bg-[#f5f7f4] text-[#18332b]"><div className="mx-auto max-w-3xl px-4 py-6">
  <header className="flex flex-wrap items-center justify-between gap-3"><Link href="/my/works" className="text-sm font-bold tracking-wide">PARARI</Link><span className="text-sm font-bold">COLLABORATION</span><NotificationBell/><button type="button" onClick={()=>void load()} className="rounded-lg border px-3 py-2 text-sm" disabled={loading||busy}>↻</button></header>
  <h1 className="mt-8 text-3xl font-bold">{view?.title||"COLLABORATION"}</h1>
  {loading?<p className="mt-4 text-neutral-500">…</p>:null}
  {error&&<p role="alert" className="mt-4 rounded-xl bg-rose-50 p-3 text-sm text-rose-800">{errorLabel}</p>}
  {!loading&&view&&!view.active&&<section className="mt-6 rounded-2xl border bg-white p-5">
   <h2 className="text-lg font-bold">{t("collaboration.activateBook")}</h2>
   <p className="mt-2 leading-7">{t("collaboration.activationNotice")}</p>
   {view.canActivate?<button type="button" disabled={busy} onClick={()=>void activate()} className="mt-4 rounded-xl bg-[#18332b] px-4 py-3 font-bold text-white disabled:opacity-50">{t("collaboration.activateBook")}</button>:<p className="mt-3 text-sm text-neutral-500">{t("collaboration.unavailable")}</p>}
  </section>}
  {view&&<section className="mt-5 rounded-2xl border bg-white p-4"><div className="text-xs font-bold tracking-widest text-neutral-500">BOOKINFO</div><BookWritingHint mode="exchange"/></section>}
  {view?.active&&<section className="mt-6 space-y-5">
   {view.isOwner&&<section className="rounded-xl border bg-white p-4"><h2 className="font-bold">{t("diary.inviteTitle")}</h2><form onSubmit={e=>{e.preventDefault();void invite();}} className="mt-3 flex flex-wrap gap-2"><input value={username} onChange={e=>setUsername(e.target.value)} placeholder="@username" aria-label={t("diary.inviteTitle")} maxLength={100} className="min-w-0 flex-1 rounded-lg border px-3 py-2"/><button disabled={busy||!username.trim()} className="rounded-lg bg-[#18332b] px-3 py-2 text-sm font-bold text-white disabled:opacity-40">{t("diary.inviteTitle")}</button></form>{inviteStatus&&<p role="status" className="mt-2 text-sm text-neutral-600">{inviteStatus}</p>}</section>}
   <p className="text-sm text-neutral-600">{t("collaboration.contributionDescription")}</p>
   <div className="flex flex-wrap gap-3"><Link href={"/p/"+encodeURIComponent(id)} className="rounded-xl border bg-white px-4 py-3 font-bold">{t("works.view")}</Link>{view.isOwner&&<Link href="/my/works" className="rounded-xl border bg-white px-4 py-3 font-bold">{t("collaboration.manage")}</Link>}</div>
   {entries.length>0?<CalendarPageHeader stamp={entries[0].stamp} entries={entries.map(e=>({id:e.id,stamp:e.stamp}))} showTitle={false} onNavigate={entryId=>document.getElementById("entry-"+entryId)?.scrollIntoView({block:"center",behavior:"smooth"})} onCreate={()=>void append()} disabled={busy}/>:<button type="button" disabled={busy} onClick={()=>void append()} className="w-full rounded-xl bg-[#18332b] p-4 text-lg font-bold text-white disabled:opacity-50">＋ {t("diary.addEntry")}</button>}
   {entries.map(e=><article key={e.id} id={"entry-"+e.id} className="scroll-mt-4 rounded-xl border bg-white p-4"><div className="flex items-center justify-between gap-4"><div><h2 className="font-bold">{calendarTitle(e.stamp)}</h2><p className="mt-1 text-sm text-neutral-600">{e.authorName}{!e.deliveredAt&&" · "+t("notification.draft")}</p></div>{e.canEdit?<Link href={"/writing/"+encodeURIComponent(e.id)} className="rounded-lg border px-3 py-2 text-sm font-bold">{t("works.edit")}</Link>:<span className="text-xs text-neutral-500">🔒</span>}</div></article>)}
  </section>}
 </div></main>;
}
