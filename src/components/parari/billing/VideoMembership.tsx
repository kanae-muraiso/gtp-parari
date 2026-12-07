"use client";
import {useEffect,useRef,useState} from "react";
import {supabase} from "@/lib/supabaseClient";
import {setUiLanguage} from "@/components/parari/settings/UiLanguage";
import {rememberVideoHome} from "@/lib/parari/workspace/videoHome";
import {isVideoMixerMonitor} from "@/lib/billing/productMonitor";
import {getEffectivePlan,PLAN_ENTITLEMENTS} from "@/lib/billing/plan";
import {videoCurrencyForLanguage,videoPriceAmount,type PlusInterval} from "@/lib/billing/videoMixerPricing";
type Availability={mode:string;jpy:boolean;usd:boolean};
type Account="loading"|"guest"|"free"|"paid"|"monitor"|"billing"|"error";
const copy={
 en:{sign:"Sign in / Create account",open:"Open My LOCAL",checking:"Checking your account…",retry:"Check membership again",subscribe:"Subscribe",checkingPayment:"Checking membership activation…",pending:"Your payment confirmation has not yet been reflected. Check your membership again. Do not purchase a second time.",billing:"Manage existing subscription",closed:"Subscriptions are not open yet.",test:"Test checkout only — no real payment.",failed:"Unable to check membership. Please sign in again or retry.",price:"Choose your billing currency",consent:"Monthly subscription. Renews automatically until canceled. Review pricing and cancellation terms before checkout.",currencyClosed:"International USD checkout is not open yet.",cancel:"Checkout was canceled.",ready:"Your existing membership includes VIDEO MIXER. No separate subscription is needed.",preparing:"Opening Stripe…"},
 ja:{sign:"ログイン・無料登録",open:"My LOCALを開く",checking:"会員情報を確認中…",retry:"契約状態を再確認",subscribe:"PLUSに申し込む",checkingPayment:"契約の反映を確認中…",pending:"決済結果の反映を確認できていません。二重申込せず、契約状態を再確認してください。",billing:"既存契約の請求管理",closed:"有料申込は準備中です。",test:"テスト決済専用です。実際の課金は行いません。",failed:"会員情報を確認できません。再ログインまたは再確認してください。",price:"決済通貨を選択",consent:"月額契約です。解約まで毎月自動更新されます。料金・解約条件を確認してからお申し込みください。",currencyClosed:"海外向け米ドル決済は準備中です。",cancel:"申込をキャンセルしました。",ready:"現在の契約でVIDEO MIXERを利用できます。追加購入は不要です。",preparing:"Stripeを準備中…"}
};
export default function VideoMembership({availability,language="en",source="video-mixer",annual={jpy:false,usd:false}}:{availability:Availability;language?:"en"|"ja";source?:"video-mixer"|"lecture-extractor"|"writers";annual?:{jpy:boolean;usd:boolean}}){
 const t=copy[language],ja=language==="ja";
 const currency=videoCurrencyForLanguage(language);
 const [interval,setInterval]=useState<PlusInterval>("month");
 const available=interval==="year"?annual[currency]:availability[currency];
 const [account,setAccount]=useState<Account>("loading"),[message,setMessage]=useState(""),[busy,setBusy]=useState(false),[pending,setPending]=useState(false),[checked,setChecked]=useState(false);
 const mounted=useRef(false),lock=useRef(false),generation=useRef(0),paid=useRef(false);
 const secondary="block w-full rounded-full border border-neutral-300 px-5 py-3 text-center text-sm font-semibold disabled:opacity-40";
 const lecture=source==="lecture-extractor",writers=source==="writers";
 const returnPath=(lecture?"/lecture":writers?"/packages":"/video-mixer")+"?lang="+language;
 const signUpHref="/login?returnTo="+encodeURIComponent(returnPath+"&intent=subscribe&interval="+interval)+"&lang="+language;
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
     const next:Account=(profile.data?.is_monitor===true||(!lecture&&!writers&&isVideoMixerMonitor(user.app_metadata)))?"monitor":getEffectivePlan(billing.data)!=="free"?"paid":["past_due","unpaid","incomplete","paused"].includes(billing.data?.billing_status??"")?"billing":"free";
     paid.current=next==="paid"||next==="monitor";setAccount(next);
     if(paid.current){setPending(false);setMessage(writers?(ja?"現在の契約でWRITERS Bをご利用いただけます。":"Your existing membership includes WRITERS B."):lecture?(ja?"現在の契約でLECTUREを利用できます。追加購入は不要です。":"Your existing membership includes LECTURE. No separate subscription is needed."):t.ready);sessionStorage.removeItem("parari-video-checkout-pending");}
   }catch{if(mounted.current&&ticket===generation.current){setAccount("error");setMessage(t.failed);}}
 }
 useEffect(()=>{
   mounted.current=true;
   const params=new URLSearchParams(window.location.search),outcome=params.get("checkout");
   if(params.get("interval")==="year"&&annual[currency])setInterval("year");
   if(params.get("intent")==="subscribe")document.getElementById("membership")?.scrollIntoView();
   const waiting=outcome==="success"||(outcome!=="cancel"&&sessionStorage.getItem("parari-video-checkout-pending")==="1");
   setPending(waiting);
   if(waiting)sessionStorage.setItem("parari-video-checkout-pending","1");
   if(outcome==="cancel")sessionStorage.removeItem("parari-video-checkout-pending");
   if(outcome)history.replaceState(null,"",returnPath);
   void check(waiting);
   return()=>{mounted.current=false;generation.current++};
 },[]);
 async function buy(){
   if(lock.current||pending||account!=="free"||!checked||!available)return;
   lock.current=true;setBusy(true);setMessage("");
   try{
     const {data:{session}}=await supabase.auth.getSession();
     if(!session)throw Error(t.failed);
     setUiLanguage(language);if(!writers)await rememberVideoHome();
     const response=await fetch("/api/billing/checkout",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+session.access_token},body:JSON.stringify({plan:"plus",currency,source,language,interval})});
     const result=await response.json();
     if(!response.ok||!result.url)throw Error(result.message??result.error??t.failed);
     const url=new URL(result.url);
     if(url.protocol!=="https:"||url.hostname!=="checkout.stripe.com")throw Error("Invalid Checkout URL");
     sessionStorage.setItem("parari-video-checkout-pending","1");
     window.location.assign(url.href);
   }catch(e){if(mounted.current)setMessage(e instanceof Error?e.message:t.failed);}
   finally{lock.current=false;if(mounted.current)setBusy(false)}
 }
 const name=lecture?"LECTURE":"VIDEO MIXER";
 const paidAccess=account==="paid"||account==="monitor";
 const workspaceHref=writers?"/my/start-studio":"/my/video-mixer?lang="+language;
 const openLabel=writers?(ja?"作品をつくる":"Create works"):t.open;
 const signInHref="/login?returnTo="+encodeURIComponent(returnPath)+"&lang="+language;
 const inactive=account==="loading"||account==="error"||pending||account==="billing";
 const features=lecture?(ja?["講義動画からスライド・音声を抽出","スライド単位の移動・速度変更","メモの保存・ZIPバックアップ","画像・音声は端末内に保存"]:["Extract slides and audio from lectures","Navigate slides and change playback speed","Save notes and export ZIP backups","Keep slides and audio on your device"]):(ja?["2本の動画・音源の同期","8種類のレイアウト・鏡像反転","MP4書き出し","端末内保存・バックアップ"]:["Sync two videos with audio","Eight layouts and mirror controls","Export MP4","Local storage and backups"]);
 const plusFeatures=writers?writerFeatures("plus",ja):ja?[name+"の1作品制限を解除","他の対応PLUSツールも追加料金なし","PARARI共通の作品作成枠を拡大"]:["Remove the one-work limit for "+name,"Other eligible PLUS tools at no extra charge","Higher PARARI work allowance"];
 const freeFeatures=writers?writerFeatures("free",ja):[ja?name+" 1作品":"One "+name+" work",...features];
 const actionStyle="flex min-h-12 w-full items-center justify-center rounded-lg px-4 py-3 text-center text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50";
 const outline=actionStyle+" border border-emerald-800 bg-white text-emerald-900 hover:bg-emerald-50";
 const solid=actionStyle+" bg-emerald-900 text-white hover:bg-emerald-800";
 const freeAction=inactive?<button type="button" disabled className={outline}>{account==="loading"?t.checking:ja?"利用状態を確認中":"Check account status"}</button>:account==="guest"?<a href={signInHref} className={outline}>{ja?"無料で始める":"Start for free"}</a>:<a href={workspaceHref} onClick={()=>setUiLanguage(language)} className={outline}>{openLabel}</a>;
 const plusAction=inactive?<button type="button" disabled className={solid}>{account==="loading"?t.checking:t.subscribe}</button>:paidAccess?<a href={workspaceHref} onClick={()=>setUiLanguage(language)} className={solid}>{openLabel}</a>:!available?<button type="button" disabled className={solid}>{t.closed}</button>:account==="guest"?<a href={signUpHref} className={solid}>{t.subscribe}</a>:<button type="button" className={solid} disabled={busy||!checked} onClick={()=>void buy()}>{busy?t.preparing:t.subscribe}</button>;
 return <div className="space-y-5">
   {annual[currency]&&<div className="flex justify-center"><div role="group" aria-label={ja?"支払い周期":"Billing period"} className="inline-flex rounded-full bg-neutral-100 p-1">{(["month","year"] as const).map(value=><button key={value} type="button" aria-pressed={interval===value} disabled={busy||pending} onClick={()=>{setInterval(value);setChecked(false);}} className={"rounded-full px-4 py-2 text-sm font-semibold "+(interval===value?"bg-white text-neutral-950 shadow-sm":"text-neutral-600")}>{value==="month"?(ja?"月払い":"Monthly"):(ja?"年払い（2ヶ月分お得）":"Yearly · save 2 months")}</button>)}</div></div>}
   <div className="grid grid-cols-1 gap-4 md:grid-cols-2" data-pricing-layout="comparison">
    <article className="flex min-w-0 flex-col rounded-2xl border border-neutral-200 bg-white p-6 sm:p-8" data-plan="free">
     <h3 className="text-xl font-bold text-neutral-950">{writers?"WRITERS A · FREE":"FREE"}</h3>
     <p className="mt-2 min-h-12 text-sm leading-6 text-neutral-600">{writers?(ja?"無料で作品づくりを始める。":"Start creating for free."):ja?"まずは1作品から。":"Start with one project."}</p>
     <p className="mt-3 flex items-baseline gap-2"><span className="text-4xl font-bold tracking-tight text-neutral-950">{ja?"¥0":"$0"}</span><span className="text-sm text-neutral-500">/ {ja?"月":"month"}</span></p>
     <p className="mt-2 min-h-6 text-xs text-neutral-500">{ja?"利用期限なし":"No time limit"}</p>
     <div className="mt-5">{freeAction}</div>
     <div className="mt-6 border-t border-neutral-200 pt-5"><h4 className="text-sm font-bold">{ja?"含まれる機能":"Included features"}</h4><ul className="mt-4 space-y-3 text-sm leading-6 text-neutral-700">{freeFeatures.map(item=><li key={item} className="flex gap-3"><span aria-hidden="true" className="font-bold text-emerald-800">✓</span><span>{item}</span></li>)}</ul></div>
    </article>
    <article className="flex min-w-0 flex-col rounded-2xl border-2 border-emerald-800 bg-emerald-50/40 p-6 sm:p-8" data-plan="plus">
     <h3 className="text-xl font-bold text-neutral-950">{writers?"WRITERS B · PLUS":"PLUS"}</h3>
     <p className="mt-2 min-h-12 text-sm leading-6 text-neutral-600">{ja?"複数の作品と、さらに多くの道具を。":"More projects, more tools."}</p>
     <p className="mt-3 flex items-baseline gap-2"><span className="text-4xl font-bold tracking-tight text-neutral-950">{ja?"¥"+videoPriceAmount(currency,interval).toLocaleString("ja-JP"):"$"+videoPriceAmount(currency,interval)/100}</span><span className="text-sm text-neutral-500">/ {interval==="year"?(ja?"年":"year"):(ja?"月":"month")}</span></p>
     <p className="mt-2 min-h-6 text-xs text-neutral-500">{interval==="year"?(ja?"年額一括払い・年ごとに自動更新":"Billed annually · renews yearly"):(ja?"月額契約・いつでも解約可能":"Monthly subscription · cancel anytime")}</p>
     <div className="mt-5">{plusAction}</div>
     <div className="mt-6 border-t border-emerald-900/15 pt-5"><h4 className="text-sm font-bold">{ja?"FREEの全機能に加えて":"Everything in FREE, plus"}</h4><ul className="mt-4 space-y-3 text-sm leading-6 text-neutral-700">{plusFeatures.map(item=><li key={item} className="flex gap-3"><span aria-hidden="true" className="font-bold text-emerald-800">✓</span><span>{item}</span></li>)}</ul></div>
     {account==="free"&&!pending&&available&&<label className="mt-5 flex items-start gap-2 border-t border-emerald-900/15 pt-4 text-xs leading-6"><input className="mt-1" type="checkbox" checked={checked} onChange={e=>setChecked(e.target.checked)}/>{interval==="year"?(ja?"年額一括払いです。解約まで毎年自動更新されます。販売・解約条件をご確認ください。":"Annual payment in full. Renews every year until canceled. Review the sales and cancellation terms."):t.consent}</label>}
    </article>
   </div>
   <p className="text-xs leading-6 text-neutral-600">{ja?"既存のPLUS・WRITERS B会員は追加購入不要。PARARI共通の作品数上限と端末の保存容量による制限が適用されます。CLASSなどの別契約は含みません。":"Existing PLUS / WRITERS B members need no additional subscription. General PARARI work limits and device storage capacity apply. Separate CLASS subscriptions are not included."}</p>
   {availability.mode==="test"&&<p className="text-sm font-semibold text-amber-800">{t.test}</p>}
   {account==="loading"?<p role="status" className="text-sm text-neutral-600">{pending?t.checkingPayment:t.checking}</p>:account==="error"?<div className="flex flex-wrap gap-3"><button type="button" className={secondary} onClick={()=>void check(pending)}>{t.retry}</button><a className={secondary} href={signInHref}>{t.sign}</a></div>:pending?<div className="space-y-2"><p className="text-sm text-amber-800">{t.pending}</p><button type="button" className={secondary} onClick={()=>void check(true)}>{t.retry}</button></div>:account==="billing"?<a className={secondary} href="/my/video-mixer/settings">{t.billing}</a>:null}
   {message&&<p role="status" aria-live="polite" className="break-words text-sm text-neutral-600">{message}</p>}
   <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-neutral-600"><a href="/my/video-mixer/settings" className="underline">{t.billing}</a><a href={"/tokusho?lang="+language} className="underline">{ja?"特定商取引法に基づく表記":"Sales & cancellation terms"}</a><a href={"/privacy?lang="+language} className="underline">{ja?"プライバシー":"Privacy"}</a></div>
 </div>;
}

function writerFeatures(plan:"free"|"plus",ja:boolean){const p=PLAN_ENTITLEMENTS[plan];return ja?[ "単独PAGE・WEB："+p.workLimit+"作品","BOOK："+p.bookLimit+"冊","公開作品："+p.publishedWorkLimit+"作品","1 BOOK："+p.pageLimitPerWork+" PAGE","画像保存："+(plan==="free"?"100MB":"1GB"),"作品販売手数料："+p.salesFeeBps/100+"%",...(plan==="plus"?["EPUB3出力・共同編集","対応PLUSツールも追加料金なし"]:[])]:["Standalone PAGE/WEB: "+p.workLimit,"Books: "+p.bookLimit,"Published works: "+p.publishedWorkLimit,"Pages per book: "+p.pageLimitPerWork,"Image storage: "+(plan==="free"?"100MB":"1GB"),"Sales fee: "+p.salesFeeBps/100+"%",...(plan==="plus"?["EPUB3 export and collaboration","Eligible PLUS tools included"]:[])];}
