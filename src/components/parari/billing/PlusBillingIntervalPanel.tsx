"use client";
import {useEffect,useRef,useState} from "react";
import {supabase} from "@/lib/supabaseClient";
import {useUiLanguage} from "@/components/parari/settings/UiLanguage";
type Interval="month"|"year";
type State={eligible:boolean;interval:Interval;currency:"jpy"|"usd";amount:number;periodEnd:number;target:Interval;targetAmount:number;canChange:boolean;pending:{interval:Interval;at:number;amount:number}|null;canCancel:boolean};
export default function PlusBillingIntervalPanel(){
 const {t,language}=useUiLanguage();
 const [state,setState]=useState<State|null>(null),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState("");
 const serial=useRef(0),lock=useRef(false);
 const format=(value:number,currency:State["currency"])=>new Intl.NumberFormat(language==="ja"?"ja-JP":"en-US",{style:"currency",currency:currency.toUpperCase(),maximumFractionDigits:currency==="jpy"?0:2}).format(currency==="jpy"?value:value/100);
 const date=(value:number)=>new Intl.DateTimeFormat(language==="ja"?"ja-JP":"en-US",{dateStyle:"long",timeStyle:"short"}).format(value*1000);
 const label=(value:Interval)=>value==="year"?t("年払い","Annual"):t("月払い","Monthly");
 async function request(body?:object){
  const {data:{session}}=await supabase.auth.getSession();if(!session)return {eligible:false};
  const response=await fetch("/api/billing/plus-interval",{method:body?"POST":"GET",cache:"no-store",headers:{Authorization:"Bearer "+session.access_token,...(body?{"Content-Type":"application/json"}:{})},...(body?{body:JSON.stringify(body)}:{})});
  const data=await response.json();if(!response.ok)throw Error(data.error||"CHANGE_FAILED");return data;
 }
 async function load(){const n=++serial.current;setLoading(true);setError("");try{const d=await request();if(n===serial.current)setState(d);}catch{if(n===serial.current){setState(null);setError(t("契約情報を確認できませんでした。","Could not verify the subscription."));}}finally{if(n===serial.current)setLoading(false);}}
 useEffect(()=>{void load();return()=>{serial.current++;};},[]);
 async function change(cancel:boolean){
  if(!state||lock.current)return;
  const text=cancel?t("支払い周期の変更予約だけを取り消します。現在のPLUS契約は継続します。","Cancel the scheduled change only. Your PLUS subscription will continue."):t(date(state.periodEnd)+"から"+label(state.target)+"（"+format(state.targetAmount,state.currency)+"）に切り替えます。今すぐの追加請求はありません。", "Switch to "+label(state.target)+" ("+format(state.targetAmount,state.currency)+") on "+date(state.periodEnd)+". No additional charge now.");
  if(!window.confirm(text))return;
  lock.current=true;setBusy(true);setError("");
  try{await request(cancel?{action:"cancel",expectedEnd:state.periodEnd,expectedAt:state.pending?.at}:{action:"schedule",expectedEnd:state.periodEnd,interval:state.target,amount:state.targetAmount});await load();}
  catch{setError(t("変更を確認できませんでした。再読み込みして予約状態を確認してください。","Could not confirm the change. Reload to check its status."));}
  finally{lock.current=false;setBusy(false);}
 }
 if(loading&&!state)return null;
 if(!state?.eligible&&!error)return null;
 const btn="rounded-lg border border-neutral-300 bg-white px-4 py-2 text-sm font-semibold disabled:opacity-50";
 return <section className="space-y-3 rounded-3xl border border-neutral-200 bg-white p-5">
  <h2 className="font-bold">{t("PLUSの支払い周期","PLUS billing period")}</h2>
  {state?.eligible&&<><p className="text-sm">{t("現在","Current")}: {label(state.interval)} · {format(state.amount,state.currency)} / {state.interval==="year"?t("年","year"):t("月","month")}</p><p className="text-sm text-neutral-600">{t("現在の契約期間終了","Current period ends")}: {date(state.periodEnd)}</p>
  {state.pending?<div className="space-y-2 rounded-xl bg-emerald-50 p-3 text-sm"><p className="font-semibold">{t("切替予約済み","Change scheduled")}</p><p>{date(state.pending.at)} → {label(state.pending.interval)} · {format(state.pending.amount,state.currency)}</p>{state.canCancel&&<button type="button" className={btn} disabled={busy||loading} onClick={()=>void change(true)}>{t("切替予約を取り消す","Cancel scheduled change")}</button>}</div>:state.canChange?<><p className="text-sm">{date(state.periodEnd)} → {label(state.target)} · {format(state.targetAmount,state.currency)}</p><button type="button" className={btn} disabled={busy||loading} onClick={()=>void change(false)}>{t("次回更新日から"+label(state.target)+"に変更","Switch to "+label(state.target)+" at renewal")}</button><p className="text-xs text-neutral-600">{t("現在の契約はそのまま継続します。追加請求・日割り返金はありません。","Your current subscription continues. No immediate charge or prorated refund.")}</p></>:<p className="text-xs text-neutral-600">{t("この契約は自動切替の対象外です。請求管理をご確認ください。","This subscription is not eligible for automatic switching. Check billing management.")}</p>}</>}
  {error&&<p role="alert" className="text-sm text-red-700">{error}</p>}
  <button type="button" className="text-xs underline" disabled={busy||loading} onClick={()=>void load()}>{t("契約状態を再確認","Refresh subscription status")}</button>
 </section>;
}
