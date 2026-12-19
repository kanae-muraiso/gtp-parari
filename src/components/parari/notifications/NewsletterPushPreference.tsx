// 2026-12-16 JST — explicit opt-in for this browser, integrated in notification preferences.
"use client";
import {useEffect,useRef,useState} from "react";
import {supabase} from "@/lib/supabaseClient";
const path="/api/newsletter/push";
async function api(body?:object){
 const {data:{session}}=await supabase.auth.getSession();if(!session)throw Error("auth");
 const res=await fetch(path,{method:body?"POST":"GET",headers:{Authorization:"Bearer "+session.access_token,...(body?{"Content-Type":"application/json"}:{})},...(body?{body:JSON.stringify(body)}:{}),cache:"no-store"});
 const result=await res.json();if(!res.ok||!result.ok)throw Object.assign(Error(result.code||"request"),{providerStatus:result.providerStatus});return result;
}
function statusCode(value:unknown){return typeof value==="number"&&Number.isInteger(value)&&value>=100&&value<=599?value:null;}
function decode(value:string):Uint8Array<ArrayBuffer>{
 const base64=value.replace(/-/g,"+").replace(/_/g,"/").padEnd(Math.ceil(value.length/4)*4,"=");
 return Uint8Array.from(atob(base64),s=>s.charCodeAt(0));
}
export default function NewsletterPushPreference({locale,muted}:{locale:string;muted:boolean}){
 const ja=locale==="ja",label=(j:string,e:string)=>ja?j:e;
 const [ready,setReady]=useState(false),[enabled,setEnabled]=useState(false),[available,setAvailable]=useState(false),[supported,setSupported]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState(""),[denied,setDenied]=useState(false);
 const [testResult,setTestResult]=useState<{phase:"sending"|"accepted"|"failed";code?:string;status?:number|null}|null>(null);
 const [receipt,setReceipt]=useState<"received"|"display-failed"|null>(null),[waitingLong,setWaitingLong]=useState(false);
 const testIdRef=useRef<string|null>(null);
 useEffect(()=>{
  if(!("serviceWorker" in navigator))return;
  function receive(event:MessageEvent){
   if(event.data?.type==="PARARI_PUSH_TEST_RECEIPT"&&testIdRef.current&&event.data.testId===testIdRef.current&&typeof event.data.displayRequested==="boolean"){
    setReceipt(event.data.displayRequested?"received":"display-failed");
   }
  }
  navigator.serviceWorker.addEventListener("message",receive);
  return()=>navigator.serviceWorker.removeEventListener("message",receive);
 },[]);
 useEffect(()=>{
  if(testResult?.phase!=="accepted"||receipt)return;
  const timer=window.setTimeout(()=>setWaitingLong(true),15000);
  return()=>window.clearTimeout(timer);
 },[testResult,receipt]);
 const reg=useRef<ServiceWorkerRegistration|null>(null),key=useRef<string|null>(null);
 useEffect(()=>{
  let active=true;
  async function load(){
   const support="serviceWorker" in navigator&&"PushManager" in window&&"Notification" in window;
   setSupported(support);
   if(!support){setReady(true);return;}
   setDenied(Notification.permission==="denied");
   try{
    const cfg=await api();if(!active)return;
    setAvailable(cfg.available);key.current=cfg.publicKey;
    if(!cfg.available)return;
    // Register only the push worker, without any fetch/caching handler.
    const worker=await navigator.serviceWorker.register("/newsletter-push-sw.js",{scope:"/"});
    if(!active)return;reg.current=worker;
    const sub=await worker.pushManager.getSubscription();
    if(sub&&Notification.permission==="granted"){
     const state=await api({action:"status",endpoint:sub.endpoint});if(active)setEnabled(state.enabled===true);
    }
   }catch{if(active)setMessage(label("通知設定を取得できませんでした。","Could not load notification settings."));}
   finally{if(active)setReady(true);}
  }
  void load();return()=>{active=false;};
 },[locale]); // No property from another account is considered a device grant.
 async function toggle(){
  if(busy||!reg.current||!key.current)return;
  setBusy(true);setMessage("");
  try{
   if(enabled){
    const sub=await reg.current.pushManager.getSubscription();
    if(sub){await api({action:"disable",endpoint:sub.endpoint});await sub.unsubscribe();}
    setEnabled(false);return;
   }
   // Permission is requested only in the explicit enable click, never on page load.
   const permission=await Notification.requestPermission();
   setDenied(permission==="denied");
   if(permission!=="granted"){setMessage(label("通知が許可されていません。","Notification permission was not granted."));return;}
   const worker=await navigator.serviceWorker.ready;
   let sub=await worker.pushManager.getSubscription();
   const publicKey=decode(key.current);
   if(sub&&sub.options.applicationServerKey&&new Uint8Array(sub.options.applicationServerKey).some((v,i)=>v!==publicKey[i])){
    await sub.unsubscribe();sub=null;
   }
   sub??=await worker.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:publicKey});
   await api({action:"enable",subscription:sub.toJSON()});setEnabled(true);
  }catch(e){
   setMessage(e instanceof Error&&e.message==="device-limit"?label("登録できる端末は10台までです。","Up to 10 devices may be registered."):label("通知設定を変更できませんでした。再度お試しください。","Could not change notifications. Please try again."));
  }finally{setBusy(false);}
 }
 async function test(){
  if(busy||!enabled||!reg.current)return;
  setBusy(true);setMessage("");setTestResult({phase:"sending"});setReceipt(null);setWaitingLong(false);
  try{
   const testId=crypto.randomUUID();testIdRef.current=testId;
   const sub=await reg.current.pushManager.getSubscription();if(!sub)throw Error("device");
   const result=await api({action:"test",endpoint:sub.endpoint,testId});
   setTestResult({phase:"accepted",status:statusCode(result.providerStatus)});
  }catch(e){
   const code=e instanceof Error?e.message:"request";
   if(code==="expired")setEnabled(false);
   setTestResult({phase:"failed",code,status:statusCode((e as {providerStatus?:unknown})?.providerStatus)});
  }finally{setBusy(false);}
 }
 return <div className="mt-4 border-t pt-4 text-sm">
   <h3 className="font-semibold">{label("NEWSLETTER / STEPBOOK プッシュ通知","NEWSLETTER / STEPBOOK push notifications")}</h3>
   <p className="mt-2 text-xs text-neutral-600">{label("この端末で受け取ります。発行時・24時間後・48時間後の最大3回。読了確認または購読解除後は停止します。","Receive on this device: at publication, after 24 hours and 48 hours (up to three attempts). Stops after reading confirmation or unsubscribe.")}</p>
   {!ready?<p className="mt-2 text-xs">…</p>:!supported?<p className="mt-2 text-xs text-neutral-600">{label("このブラウザは非対応です。iPhone/iPadではホーム画面に追加して、そこからPARARIを開いてください。","This browser does not support push. On iPhone/iPad, add PARARI to the Home Screen and open it there.")}</p>:!available?<p className="mt-2 text-xs text-neutral-600">{label("この環境では端末通知がまだ有効になっていません。","Push is not enabled in this environment.")}</p>:<>
     {denied&&<p className="mt-2 text-xs text-neutral-600">{label("通知がブロックされています。ブラウザのサイト設定で許可してください。","Notifications are blocked. Allow them in browser site settings.")}</p>}
     {muted&&<p className="mt-2 text-xs text-neutral-600">{label("NEWSLETTER通知がOFFのため、新号の通知は停止しています。","NEWSLETTER notifications are off, so issue notifications are paused.")}</p>}
     <div className="mt-3 flex flex-wrap items-center gap-2">
       <button type="button" className="rounded-lg border px-3 py-2 disabled:opacity-40" disabled={busy||(!enabled&&denied)} onClick={()=>void toggle()}>{enabled?label("この端末の通知を解除","Disable on this device"):label("この端末で通知を受け取る","Enable on this device")}</button>
       {enabled&&<button type="button" className="rounded-lg border px-3 py-2 disabled:opacity-40" disabled={busy} onClick={()=>void test()}>{busy&&testResult?.phase==="sending"?label("送信中…","Sending…"):label("テスト通知","Send test notification")}</button>}
     </div>
   </>}
   {testResult&&<div role="status" aria-live="polite" className="mt-3 rounded-lg border bg-neutral-50 px-3 py-3 text-sm">
     <p className="font-semibold">{label("テスト通知の結果","Test notification result")}</p>
     <p className="mt-2">{testResult.phase==="sending"?label("送信中…","Sending…"):testResult.phase==="accepted"?label("送信：配信サービスが受理しました。","Send: accepted by the push service."):testResult.code==="retry"?label("テスト通知は1分間に1回です。","Wait one minute between tests."):testResult.code==="expired"?label("送信：端末の登録が失効しました。再登録してください。","Send: device registration expired. Re-enable notifications."):label("送信：失敗しました。","Send: failed.")}{testResult.status?" (HTTP "+testResult.status+")":""}</p>
     <p className="mt-1">{receipt==="received"?label("端末受信：ブラウザで受信し、通知表示を要求しました。","Device: browser received the push and requested notification display."):receipt==="display-failed"?label("端末受信：受信しましたが、通知表示の要求に失敗しました。","Device: received, but the notification display request failed."):waitingLong?label("端末受信：15秒経過しましたが、まだ受信確認がありません。","Device: no receipt confirmation after 15 seconds."):testResult.phase==="failed"?label("端末受信：未確認。","Device: not confirmed."):label("端末受信：確認待ち。この画面を開いたままお待ちください。","Device: waiting for receipt. Keep this page open.")}</p>
   </div>}
   {message&&<p className="mt-2 text-xs text-neutral-600" role="status">{message}</p>}
 </div>;
}
