"use client";
import {useEffect,useRef,useState} from "react";
import {supabase} from "@/lib/supabaseClient";
import {setUiLanguage} from "@/components/parari/settings/UiLanguage";
import {rememberVideoHome} from "@/lib/parari/workspace/videoHome";
import {getVideoAccess} from "@/lib/billing/videoAccess";
import { WRITERS_B_MONTHLY_PRICE_JPY } from "@/lib/billing/writersPricing";
import { PLAN_ENTITLEMENTS } from "@/lib/billing/plan";
type Availability={mode:string;jpy:boolean;usd:boolean};
type Account="loading"|"guest"|"free"|"trial"|"paid"|"monitor"|"billing"|"error";
const copy={
 en:{sign:"Sign in / Create account",open:"Open My Videos",checking:"Checking your account…",retry:"Check membership again",subscribe:"Subscribe with Stripe",checkingPayment:"Checking membership activation…",pending:"Your payment confirmation has not yet been reflected. Check your membership again. Do not purchase a second time.",billing:"Manage existing subscription",closed:"New subscriptions for VIDEO MIXER are not open yet.",test:"Test checkout only — no real payment.",failed:"Unable to check membership. Please sign in again or retry.",price:"Choose your billing currency",consent:"Monthly subscription. Renews automatically until canceled. Review pricing and cancellation terms before checkout.",currencyClosed:"International USD checkout is not open yet.",cancel:"Checkout was canceled.",ready:"Your existing membership includes VIDEO MIXER. No separate subscription is needed.",preparing:"Opening Stripe…"},
 ja:{sign:"ログイン・無料登録",open:"My Videosを開く",checking:"会員情報を確認中…",retry:"契約状態を再確認",subscribe:"Stripeで申し込む",checkingPayment:"契約の反映を確認中…",pending:"決済結果の反映を確認できていません。二重申込せず、契約状態を再確認してください。",billing:"既存契約の請求管理",closed:"VIDEO MIXERからの新規申込は準備中です。",test:"テスト決済専用です。実際の課金は行いません。",failed:"会員情報を確認できません。再ログインまたは再確認してください。",price:"決済通貨を選択",consent:"月額契約です。解約まで毎月自動更新されます。料金・解約条件を確認してからお申し込みください。",currencyClosed:"海外向け米ドル決済は準備中です。",cancel:"申込をキャンセルしました。",ready:"現在の契約でVIDEO MIXERを利用できます。追加購入は不要です。",preparing:"Stripeを準備中…"}
};
export default function VideoMembership({availability,language="en"}:{availability:Availability;language?:"en"|"ja"}){
 const t=copy[language],ja=language==="ja";
 const [trialEnd,setTrialEnd]=useState<number|null>(null);
 const [account,setAccount]=useState<Account>("loading"),[currency,setCurrency]=useState<"jpy"|"usd">(availability.jpy||!availability.usd?"jpy":"usd"),[message,setMessage]=useState(""),[busy,setBusy]=useState(false),[pending,setPending]=useState(false),[checked,setChecked]=useState(false);
 const mounted=useRef(false),lock=useRef(false),generation=useRef(0),paid=useRef(false);
 const primary="block w-full rounded-full bg-emerald-800 px-5 py-3 text-center text-sm font-bold text-white disabled:opacity-40 hover:bg-emerald-900";
 const secondary="block w-full rounded-full border border-neutral-300 px-5 py-3 text-center text-sm font-semibold disabled:opacity-40";
 const returnPath="/video-mixer?lang="+language;
 async function check(sync=false){
   const ticket=++generation.current;setAccount("loading");setMessage("");
   try{
     if(!supabase)throw Error("Unavailable");
     const {data:{session}}=await supabase.auth.getSession();
     if(!session){if(mounted.current&&ticket===generation.current)setAccount("guest");return;}
     const {data:{user},error}=await supabase.auth.getUser();
     if(error||!user||user.id!==session.user.id)throw Error("Session unavailable");
     if(sync){
       const res=await fetch("/api/billing/sync",{method:"POST",headers:{Authorization:"Bearer "+session.access_token},cache:"no-store"});
       if(!res.ok)throw Error("Billing sync failed");
     }
     const [profile,billing]=await Promise.all([supabase.from("profiles").select("is_monitor").eq("user_id",user.id).maybeSingle(),supabase.from("user_billing").select("plan,billing_status").eq("user_id",user.id).maybeSingle()]);
     if(profile.error||billing.error)throw Error("Account lookup failed");
     if(!mounted.current||ticket!==generation.current)return;
     const access=getVideoAccess(billing.data,profile.data?.is_monitor===true,user.created_at);
     const next:Account=access.allowed?access.kind:["past_due","unpaid","incomplete","paused"].includes(billing.data?.billing_status??"")?"billing":"free";
     setTrialEnd(access.kind==="trial"?access.expiresAt:null);
     paid.current=next==="paid"||next==="monitor";setAccount(next);
     if(paid.current){setPending(false);setMessage(t.ready);sessionStorage.removeItem("parari-video-checkout-pending");}
   }catch{if(mounted.current&&ticket===generation.current){setAccount("error");setMessage(t.failed);}}
 }
 useEffect(()=>{
   mounted.current=true;
   const params=new URLSearchParams(window.location.search),outcome=params.get("checkout");
   const waiting=outcome==="success"||(outcome!=="cancel"&&sessionStorage.getItem("parari-video-checkout-pending")==="1");
   setPending(waiting);
   if(waiting)sessionStorage.setItem("parari-video-checkout-pending","1");
   if(outcome==="cancel")sessionStorage.removeItem("parari-video-checkout-pending");
   if(outcome)history.replaceState(null,"",returnPath);
   void check(waiting);
   return()=>{mounted.current=false;generation.current++};
 },[]);
 async function buy(){
   if(lock.current||pending||(account!=="free"&&account!=="trial")||!checked||!availability[currency])return;
   lock.current=true;setBusy(true);setMessage("");
   try{
     const {data:{session}}=await supabase.auth.getSession();
     if(!session)throw Error(t.failed);
     setUiLanguage(language);await rememberVideoHome();
     const response=await fetch("/api/billing/checkout",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+session.access_token},body:JSON.stringify({plan:"plus",currency,source:"video-mixer",language})});
     const result=await response.json();
     if(!response.ok||!result.url)throw Error(result.message??result.error??t.failed);
     const url=new URL(result.url);
     if(url.protocol!=="https:"||url.hostname!=="checkout.stripe.com")throw Error("Invalid Checkout URL");
     sessionStorage.setItem("parari-video-checkout-pending","1");
     window.location.assign(url.href);
   }catch(e){if(mounted.current)setMessage(e instanceof Error?e.message:t.failed);}
   finally{lock.current=false;if(mounted.current)setBusy(false)}
 }
 return <div className="space-y-3">
   <p className="text-sm text-neutral-600">{ja?"登録日から30日間無料。自動課金はありません。":"Free for 30 days from account registration. No automatic charge."}</p>
   {account==="trial"&&<div className="space-y-2"><p className="text-sm font-semibold text-emerald-800">{ja?"無料体験中":"Free trial"} · {trialEnd&&new Date(trialEnd).toLocaleDateString(language)}</p><a href="/my/video-mixer" onClick={()=>setUiLanguage(language)} className={primary}>{ja?"無料で使う":"Open free trial"}</a></div>}
   {account==="free"&&!pending&&<><p className="text-sm text-neutral-600">{ja?"無料期間終了後も既存動画とバックアップは取り出せます。":"After the trial, saved videos and backups remain available."}</p><a href="/my/video-mixer" onClick={()=>setUiLanguage(language)} className={secondary}>{t.open}</a></>}
   {account==="loading"?<p role="status" className="text-sm text-neutral-600">{pending?t.checkingPayment:t.checking}</p>:account==="guest"?<a href={"/login?returnTo="+encodeURIComponent(returnPath)+"&lang="+language} className={primary}>{t.sign}</a>:account==="paid"||account==="monitor"?<a href="/my/video-mixer" onClick={()=>setUiLanguage(language)} className={primary}>{t.open}</a>:account==="error"?<><button type="button" className={secondary} onClick={()=>void check(pending)}>{t.retry}</button><a className={secondary} href={"/login?returnTo="+encodeURIComponent(returnPath)+"&lang="+language}>{t.sign}</a></>:pending?<><p className="text-sm text-amber-800">{t.pending}</p><button type="button" className={secondary} onClick={()=>void check(true)}>{t.retry}</button><a className={secondary} href="/my/video-mixer/settings">{t.billing}</a></>:account==="billing"?<a className={secondary} href="/my/video-mixer/settings">{t.billing}</a>:<>
      {availability.mode==="test"&&<p className="text-sm font-semibold text-amber-800">{t.test}</p>}
      {availability.jpy||availability.usd?<><fieldset className="space-y-2"><legend className="text-sm font-semibold">{t.price}</legend><label className="flex items-center gap-2 text-sm"><input type="radio" name="video-currency" checked={currency==="jpy"} disabled={!availability.jpy||busy} onChange={()=>setCurrency("jpy")}/> JPY ¥{WRITERS_B_MONTHLY_PRICE_JPY} / {ja?"月":"month"}</label><label className="flex items-center gap-2 text-sm"><input type="radio" name="video-currency" checked={currency==="usd"} disabled={!availability.usd||busy} onChange={()=>setCurrency("usd")}/> USD {"$"+PLAN_ENTITLEMENTS.plus.monthlyPriceUsd} / {ja?"月":"month"}{!availability.usd&&" · "+t.currencyClosed}</label></fieldset><label className="flex items-start gap-2 text-xs leading-6"><input className="mt-1" type="checkbox" checked={checked} onChange={e=>setChecked(e.target.checked)}/>{t.consent}</label><button type="button" className={primary} disabled={busy||!checked||!availability[currency]} onClick={()=>void buy()}>{busy?t.preparing:t.subscribe}</button></>:<p className="text-sm text-neutral-600">{t.closed}</p>}
   </>}
   {message&&<p role="status" aria-live="polite" className="break-words text-sm text-neutral-600">{message}</p>}
   <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-neutral-600"><a href="/my/video-mixer/settings" className="underline">{t.billing}</a><a href={"/tokusho?lang="+language} className="underline">{ja?"特定商取引法に基づく表記":"Sales & cancellation terms"}</a><a href={"/privacy?lang="+language} className="underline">{ja?"プライバシー":"Privacy"}</a></div>
 </div>;
}
