"use client";
import {useEffect,useState,useRef} from "react";
import {supabase} from "@/lib/supabaseClient";
import {getEffectivePlan} from "@/lib/billing/plan";
import {LECTURE_MONTHLY_PRICE_JPY} from "@/lib/billing/lecturePricing";

type Account="loading"|"guest"|"free"|"paid"|"billing"|"error";
const RETURN="/lecture";
export default function LectureMembership({availability,requireMembership}:{availability:{mode:string;jpy:boolean};requireMembership:boolean}){

 const [account,setAccount]=useState<Account>("loading"),[message,setMessage]=useState(""),[accepted,setAccepted]=useState(false),[busy,setBusy]=useState(false),[pending,setPending]=useState(false);
 const lock=useRef(false),generation=useRef(0);
 async function refresh(sync=false){
  const ticket=++generation.current;setAccount("loading");setMessage("");
  try{
   const {data:{session}}=await supabase.auth.getSession();
   if(!session){if(ticket===generation.current)setAccount("guest");return;}
   const {data:{user},error}=await supabase.auth.getUser();
   if(error||!user||user.id!==session.user.id)throw Error("ログイン状態を確認できませんでした。");
   if(sync){const response=await fetch("/api/billing/sync",{method:"POST",headers:{Authorization:"Bearer "+session.access_token},cache:"no-store"});if(!response.ok)throw Error("契約状態を同期できませんでした。");}
   const [profile,billing]=await Promise.all([supabase.from("profiles").select("is_monitor").eq("user_id",user.id).maybeSingle(),supabase.from("user_billing").select("plan,billing_status").eq("user_id",user.id).maybeSingle()]);
   if(profile.error||billing.error)throw Error("契約状態を確認できませんでした。");
   if(ticket!==generation.current)return;

   const allowed=profile.data?.is_monitor===true||getEffectivePlan(billing.data)!=="free";
   setAccount(allowed?"paid":["past_due","unpaid","incomplete","paused"].includes(billing.data?.billing_status??"")?"billing":"free");
   if(allowed){setPending(false);sessionStorage.removeItem("parari-lecture-checkout-pending");}
  }catch(e){if(ticket===generation.current){setAccount("error");setMessage(e instanceof Error?e.message:"契約確認に失敗しました。");}}
 }
 useEffect(()=>{
  
  const outcome=new URLSearchParams(location.search).get("checkout");
  if(outcome==="cancel")sessionStorage.removeItem("parari-lecture-checkout-pending");
  const waiting=outcome==="success"||sessionStorage.getItem("parari-lecture-checkout-pending")==="1";
  if(waiting)sessionStorage.setItem("parari-lecture-checkout-pending","1");
  setPending(waiting);
  if(outcome)history.replaceState(null,"",RETURN);
  void refresh(waiting);
  return()=>{generation.current++;};
 },[requireMembership,availability.jpy]);
 async function buy(){
  if(lock.current||pending||!accepted||account!=="free"||!availability.jpy)return;
  lock.current=true;setBusy(true);setMessage("");
  try{
   const {data:{session}}=await supabase.auth.getSession();
   if(!session)throw Error("ログインしてください。");
   const response=await fetch("/api/billing/checkout",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+session.access_token},body:JSON.stringify({plan:"plus",currency:"jpy",source:"lecture-extractor",language:"ja"})});
   const result=await response.json();
   if(!response.ok||!result.url)throw Error(result.message||result.error||"決済を開始できませんでした。");
   const url=new URL(result.url);if(url.protocol!=="https:"||url.hostname!=="checkout.stripe.com")throw Error("決済URLが不正です。");
   sessionStorage.setItem("parari-lecture-checkout-pending","1");location.assign(url.href);
  }catch(e){setMessage(e instanceof Error?e.message:"決済を開始できませんでした。");}
  finally{lock.current=false;setBusy(false);}
 }
 const control=<section id="membership" className="mx-auto max-w-3xl rounded-2xl border bg-white p-5 text-sm text-neutral-700">
  <p className="text-xl font-bold text-emerald-950">月額{LECTURE_MONTHLY_PRICE_JPY}円</p>
  <p className="mt-2">FREEは端末内1作品。PARARI PLUSは作品数制限なし。既存のPLUS会員は追加料金なし。</p>
  {!requireMembership&&<p className="mt-2 text-xs">プレビュー検証中は契約なしでお試しいただけます。</p>}
  {availability.mode==="test"&&<p className="mt-2 text-xs text-amber-700">テスト決済のみ。実際の課金はありません。</p>}
  {account==="loading"&&(requireMembership||availability.jpy)&&<p className="mt-3">契約状態を確認中…</p>}
  {account==="guest"&&<a className="mt-3 inline-block underline" href={"/login?returnTo="+encodeURIComponent(RETURN)+"&lang=ja"}>ログイン・無料登録</a>}
  {account==="paid"&&<p className="mt-3">現在の契約で利用できます。</p>}
  {account==="error"&&<button className="mt-3 underline" onClick={()=>void refresh(pending)}>契約状態を再確認</button>}
  {pending&&account!=="paid"?<div className="mt-3"><p>決済の反映を確認してください。二重申込みはしないでください。</p><button className="underline" onClick={()=>void refresh(true)}>契約状態を再確認</button></div>:account==="free"&&availability.jpy?<div className="mt-3"><label className="flex gap-2"><input type="checkbox" checked={accepted} onChange={e=>setAccepted(e.target.checked)}/>解約まで毎月自動更新されるPLUS契約に申し込みます。</label><button className="mt-3 rounded-lg bg-emerald-900 px-4 py-2 text-white disabled:opacity-40" disabled={!accepted||busy} onClick={()=>void buy()}>月額{LECTURE_MONTHLY_PRICE_JPY}円で申し込む</button></div>:null}
  {!availability.jpy&&account!=="paid"&&<p className="mt-3">新規のお申し込みは準備中です。</p>}
  {message&&<p role="alert" className="mt-2 text-red-700">{message}</p>}
  <div className="mt-4 flex flex-wrap gap-4 text-xs"><a className="underline" href="/billing">契約・解約管理</a><a className="underline" href="/tokusho?lang=ja">特定商取引法に基づく表記</a><a className="underline" href="/privacy?lang=ja">プライバシー</a></div>
 </section>;
 return <main className="min-h-screen bg-[#f5f7f4] p-6"><div className="mx-auto mb-6 max-w-3xl"><header className="flex flex-wrap items-center justify-between gap-3"><a href="/" className="font-bold tracking-widest">PARARI</a><a href="/extension?lang=ja" className="text-sm underline">EXTENSIONS</a></header><h1 className="mt-6 text-4xl font-bold text-emerald-950">LECTURE</h1><img src="/lecture/opengraph-image" alt="LECTURE by PARARI — slides, audio and notes" width={1200} height={630} className="mt-5 w-full rounded-2xl"/><p className="mt-3">動画を選ぶだけ。スライド単位で講義を視聴し、メモを取れます。動画・画像・メモは端末内に保存されます。</p>{(account==="paid"||account==="free")&&<a className="mt-5 inline-block rounded-xl bg-emerald-900 px-5 py-3 font-bold text-white" href="/my/video-mixer">My LOCAL を開く</a>}</div>{control}</main>;
}
