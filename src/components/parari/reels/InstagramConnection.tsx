"use client";
// src/components/parari/reels/InstagramConnection.tsx
// 2026-12-23 JST — PART: owner confirms the account before any later posting.
import {useEffect,useRef,useState} from "react";
import {supabase} from "@/lib/supabaseClient";
import {usePreferredUiLocale} from "@/components/parari/settings/PreferredUiLocale";
import type {ConnectionStatus} from "@/lib/parari/instagram/connectionPolicy";
import type {MessageKey} from "@/lib/parari/i18n/messages";
const button="rounded-full border border-neutral-300 bg-white px-4 py-2 text-sm font-semibold text-neutral-800 hover:bg-neutral-50 disabled:opacity-40";
export default function InstagramConnection({workId,callback,disabled,onStatus,postingEnabled=false}:{workId:string;callback:string|null;disabled:boolean;onStatus?:(status:ConnectionStatus|null)=>void;postingEnabled?:boolean}){
  const {locale,t}=usePreferredUiLocale("ja");
  const [status,setStatus]=useState<ConnectionStatus|null>(null),[busy,setBusy]=useState(true),[error,setError]=useState<MessageKey|null>(null),[confirmDisconnect,setConfirmDisconnect]=useState(false);
  const running=useRef(false),mounted=useRef(true);
  function resultError(code?:string):MessageKey{
    return code==="deletionPending"?"instagram.deletionPending":code==="login"?"reel.login":code==="unconfigured"?"instagram.unconfigured":code==="tokenExpired"?"instagram.expired":code==="permission"?"instagram.permission":"instagram.failed";
  }
  async function request(action?:string,signal?:AbortSignal){
    if(!supabase)throw Error("unavailable");
    const {data:{session}}=await supabase.auth.getSession();
    if(!session?.access_token){if(mounted.current)setError("reel.login");return null;}
    const response=await fetch("/api/instagram/connection",{
      method:action?"POST":"GET",headers:{Authorization:"Bearer "+session.access_token,...(action?{"Content-Type":"application/json"}:{})},
      ...(action?{body:JSON.stringify({action,workId,locale})}:{}),credentials:"same-origin",cache:"no-store",signal,
    });
    const result=await response.json() as {ok?:boolean;code?:string;status?:ConnectionStatus;url?:string};
    if(!response.ok||!result.ok){if(mounted.current&&!signal?.aborted)setError(resultError(result.code));return null;}
    return result;
  }
  useEffect(()=>{
    mounted.current=true;
    const controller=new AbortController();setStatus(null);setBusy(true);setError(null);
    void (async()=>{try{const result=await request(undefined,controller.signal);if(!controller.signal.aborted&&result?.status)setStatus(result.status);}
      catch{if(!controller.signal.aborted)setError("instagram.failed");}finally{if(!controller.signal.aborted)setBusy(false);}})();
    return()=>{controller.abort();mounted.current=false;};
  // Re-load only when opening a different work. Status contains no auth tokens.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[workId]);
  async function action(name:"start"|"confirm"|"disconnect"|"reload"){
    if(running.current||disabled)return;
    running.current=true;setBusy(true);setError(null);
    try{
      const result=await request(name==="reload"?undefined:name);
      if(!mounted.current||!result)return;
      if(name==="start"&&result.url){
        // Never follow arbitrary URLs even if the server response is corrupted.
        const url=new URL(result.url);
        if(url.origin!=="https://www.facebook.com"||url.pathname!=="/dialog/oauth"||url.username||url.password)throw Error("invalid");
        window.location.assign(url.href);return;
      }
      if(result.status)setStatus(result.status);
      setConfirmDisconnect(false);
      if(name==="confirm"||name==="disconnect"){
        const url=new URL(window.location.href);url.searchParams.delete("instagram");window.history.replaceState(null,"",url.href);
      }
    }catch{if(mounted.current)setError("instagram.failed");}
    finally{running.current=false;if(mounted.current)setBusy(false);}
  }
  useEffect(()=>{onStatus?.(status);},[status,onStatus]);
  const canAct=!disabled&&!busy&&!status?.deletionPending;
  const connected=status?.connected,pending=status?.pending;
  const callbackNotice=callback==="cancelled"?"instagram.cancelled":callback==="failed"||callback==="invalid"?"instagram.failed":null;
  return <section className="rounded-2xl bg-white p-4 shadow-sm space-y-3" aria-label={t("instagram.title")}>
    <div className="flex items-start justify-between gap-3"><div className="space-y-1"><h2 className="font-bold text-neutral-900">{t("instagram.title")}</h2><p className="text-sm text-neutral-600">{t("instagram.connectHint")}</p></div>
    {connected&&!connected.expired&&<span className="shrink-0 text-sm font-semibold text-green-800">{t("instagram.connected")}</span>}</div>
    {busy&&!status&&<p role="status" className="text-sm text-neutral-600">{t("instagram.loading")}</p>}
    {callbackNotice&&<p role="status" className="text-sm text-amber-800">{t(callbackNotice)}</p>}
    {error&&<p role="alert" className="text-sm text-amber-800">{t(error)}</p>}
    {status&&!status.configured&&<p className="rounded-lg bg-neutral-50 p-3 text-sm text-neutral-600">{t("instagram.unconfigured")}</p>}
    {status?.deletionPending&&<p role="status" className="text-sm text-amber-800">{t("instagram.deletionPending")}</p>}
    {status?.configured&&!status.deletionPending&&<>
      {pending&&<div className="rounded-xl border border-blue-300 bg-blue-50 p-3 space-y-2"><p className="text-sm font-semibold text-neutral-900">{t("instagram.confirmHint")}</p><p className="break-all text-lg font-bold">@{pending.username}</p><button type="button" disabled={!canAct} className="rounded-full bg-blue-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-40" onClick={()=>void action("confirm")}>{t("instagram.confirm")}</button></div>}
      {connected&&<div className="space-y-2"><p className="break-all text-lg font-bold text-neutral-900">@{connected.username}</p><p className="text-sm text-neutral-600">{connected.expired?t("instagram.expired"):t("instagram.validUntil")+" "+new Date(connected.expiresAt).toLocaleDateString(locale)}</p></div>}
      <div className="flex flex-wrap gap-2">
        <button type="button" className={button} disabled={!canAct} onClick={()=>void action("start")}>{t(connected||pending?"instagram.reconnect":"instagram.connect")}</button>
        {(connected||pending)&&!confirmDisconnect&&<button type="button" className={button} disabled={!canAct} onClick={()=>setConfirmDisconnect(true)}>{t("instagram.disconnect")}</button>}
      </div>
      {confirmDisconnect&&<div className="rounded-xl border border-neutral-200 p-3 space-y-2"><p className="text-sm text-neutral-700">{t("instagram.disconnectHint")}</p><div className="flex gap-2"><button type="button" className={button} disabled={!canAct} onClick={()=>void action("disconnect")}>{t("instagram.disconnect")}</button><button type="button" className={button} disabled={!canAct} onClick={()=>setConfirmDisconnect(false)}>{t("reel.cancel")}</button></div></div>}
      {!postingEnabled&&<p className="text-xs text-neutral-500">{t("instagram.noPostYet")}</p>}
    </>}
    <a className="inline-block text-sm underline text-neutral-700" href={"/privacy/instagram-data-deletion?lang="+(locale==="ja"?"ja":"en")}>{t("instagram.dataDeletion")}</a>
    {(error||status&&!status.configured||status?.deletionPending)&&<button type="button" className={button} disabled={disabled||busy} onClick={()=>void action("reload")}>{t("reel.reload")}</button>}
  </section>;
}
