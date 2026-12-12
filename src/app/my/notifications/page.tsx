"use client";
import {useCallback,useEffect,useRef,useState} from "react";
import {useRouter} from "next/navigation";
import MyAreaHeader from "@/components/parari/navigation/MyAreaHeader";
import {usePreferredUiLocale} from "@/components/parari/settings/PreferredUiLocale";
import {supabase} from "@/lib/supabaseClient";
import {NOTIFICATION_CHANGED} from "@/components/parari/notifications/NotificationBell";
type Item={id:string;source:string;kind:string;book_id:string|null;page_id:string|null;thread_id:string|null;message_id:string|null;created_at:string;read_at:string|null};
const sources=["collaboration","messages"] as const;
const sourceLabels={collaboration:"COLLABORATION",messages:"MESSAGES"};
export default function NotificationsPage(){
 const {t,locale}=usePreferredUiLocale("ja"),router=useRouter();
 const [items,setItems]=useState<Item[]>([]),[unread,setUnread]=useState(0),[onlyUnread,setOnlyUnread]=useState(false),[prefs,setPrefs]=useState<Record<string,boolean>>({}),[error,setError]=useState(false),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[hasMore,setHasMore]=useState(false);
 const [letters,setLetters]=useState<{id:string;book:string;title:string;kind:string}[]>([]);
 const seq=useRef(0);
 const api=useCallback(async(body?:object,query="")=>{
  const {data:{session}}=await supabase.auth.getSession();if(!session)throw Error("auth");
  const r=await fetch("/api/notifications"+query,{method:body?"POST":"GET",headers:{Authorization:"Bearer "+session.access_token,...(body?{"Content-Type":"application/json"}:{})},...(body?{body:JSON.stringify(body)}:{}),cache:"no-store"});
  const j=await r.json();if(!r.ok||!j.ok)throw Error("notification");return j;
 },[]);
 const load=useCallback(async(offset=0)=>{
  const ticket=++seq.current;if(!offset)setLoading(true);setError(false);
  try{const j=await api(undefined,"?unread="+(onlyUnread?"1":"0")+"&offset="+offset);if(ticket!==seq.current)return;if(!offset)setLetters(j.letters||[]);setItems(old=>offset?[...old,...j.items]:j.items);setUnread(j.unread);setPrefs(j.preferences);setHasMore(j.items.length===50);}
  catch{if(ticket===seq.current)setError(true);}finally{if(ticket===seq.current)setLoading(false);}
 },[api,onlyUnread]);
 useEffect(()=>{void load();return()=>{seq.current++;};},[load]);
 async function change(body:object){
  if(busy)return false;setBusy(true);setError(false);
  try{await api(body);window.dispatchEvent(new Event(NOTIFICATION_CHANGED));await load();return true;}catch{setError(true);return false;}finally{setBusy(false);}
 }
 async function open(item:Item){
  if(busy)return;
  if(item.source==="messages"&&item.thread_id){router.push("/my/messages?threadId="+encodeURIComponent(item.thread_id));return;}
  if(item.source==="collaboration"&&item.book_id&&item.page_id){if(!item.read_at&&!(await change({action:"read",id:item.id})))return;router.push("/collaboration/book/"+encodeURIComponent(item.book_id)+"#entry-"+encodeURIComponent(item.page_id));}
 }
 return <main className="min-h-screen bg-[#f5f7f4] px-4 py-6"><div className="mx-auto max-w-3xl space-y-5">
  <MyAreaHeader title={t("notification.title")} area="library"/>
  <section className="rounded-2xl border bg-white p-4"><div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-lg font-bold">{t("notification.title")} <span className="text-sm font-normal text-neutral-500">({unread})</span></h2><button disabled={busy||!unread} onClick={()=>void change({action:"readAll"})} className="rounded-lg border px-3 py-2 text-sm disabled:opacity-40">{t("notification.readAll")}</button></div>
  <div className="mt-3 flex gap-2"><button aria-pressed={!onlyUnread} onClick={()=>setOnlyUnread(false)} className={"rounded-full px-3 py-2 text-sm "+(!onlyUnread?"bg-neutral-900 text-white":"bg-neutral-100")}>{t("notification.all")}</button><button aria-pressed={onlyUnread} onClick={()=>setOnlyUnread(true)} className={"rounded-full px-3 py-2 text-sm "+(onlyUnread?"bg-neutral-900 text-white":"bg-neutral-100")}>{t("notification.unread")}</button><button onClick={()=>void load()} className="ml-auto rounded-lg border px-3 py-2">↻</button></div>
  {error&&<p role="alert" className="mt-4 text-sm text-red-700">{t("notification.error")}</p>}
  {!loading&&letters.map(n=><button key={n.id} disabled={busy} className="mt-2 block w-full break-words rounded-lg bg-blue-50 p-3 text-left" onClick={async()=>{
   if(await change({action:"dismissLetter",id:n.id}))router.push(n.kind==="failed"?"/my/newsletters":"/letters/"+n.book+(n.kind==="test"?"/test/"+n.id:"?issue="+n.id))
  }}><small>NEWSLETTER　{n.kind==="test"?"TEST":n.kind==="failed"?"予約発行に失敗しました":"新着"}</small><div className="font-bold">{n.title}</div></button>)}
  {loading?<p className="py-5">…</p>:items.length===0?letters.length?null:<p className="py-8 text-center text-sm text-neutral-500">{t("notification.empty")}</p>:<div className="mt-3 divide-y">{items.map(item=><button key={item.id} disabled={busy} onClick={()=>void open(item)} className={"block w-full rounded-lg p-3 text-left "+(item.read_at?"":"bg-emerald-50")}><div className="flex items-center justify-between gap-2"><span className="text-xs text-neutral-500">{item.source==="messages"?"MESSAGES":"COLLABORATION"}</span><time className="text-xs text-neutral-500">{new Date(item.created_at).toLocaleString(locale)}</time></div><div className={"mt-1 "+(item.read_at?"":"font-bold")}>{t(item.source==="messages"?"notification.messageReceived":"notification.delivered")}{!item.read_at&&<span aria-hidden="true" className="ml-2 text-emerald-700">●</span>}</div><p className="mt-1 text-sm text-neutral-600">{t(item.source==="messages"?"notification.openMessage":"notification.openBook")}</p></button>)}</div>}
  {hasMore&&!loading&&<button disabled={busy} onClick={()=>void load(items.length)} className="mt-3 rounded-lg border px-3 py-2 text-sm">{t("notification.more")}</button>}</section>
  <section className="rounded-2xl border bg-white p-4"><h2 className="font-bold">{t("notification.preferences")}</h2><p className="mt-2 text-sm text-neutral-500">{t("notification.inAppOnly")}</p>{sources.map(s=><label key={s} className="mt-3 flex items-center justify-between border-t pt-3 text-sm"><span>{sourceLabels[s]}</span><input type="checkbox" checked={prefs[s]!==false} disabled={loading||busy||!(s in prefs)} onChange={e=>void change({action:"preference",source:s,enabled:e.target.checked})}/></label>)}</section>
 </div></main>;
}
