// src/app/privacy/instagram-data-deletion/DeletionControls.tsx
// 2026-12-23 JST — PART: signed-in owner deletion with explicit confirmation.
"use client";
import {useEffect,useRef,useState} from "react";
import {supabase} from "@/lib/supabaseClient";
type State="loading"|"login"|"available"|"empty"|"pending"|"error";
export default function DeletionControls({ja}:{ja:boolean}){
  const t=(jp:string,en:string)=>ja?jp:en;
  const [state,setState]=useState<State>("loading"),[busy,setBusy]=useState(false),[confirm,setConfirm]=useState(false),[notice,setNotice]=useState("");
  const running=useRef(false);
  async function request(remove=false,signal?:AbortSignal){
    if(!supabase)throw Error("unavailable");
    const {data:{session}}=await supabase.auth.getSession();
    if(!session?.access_token)return {state:"login" as State};
    const r=await fetch("/api/instagram/data-deletion",{method:remove?"POST":"GET",headers:{Authorization:"Bearer "+session.access_token,...(remove?{"Content-Type":"application/json"}:{})},...(remove?{body:JSON.stringify({action:"deleteInstagramData",confirmed:true})}:{}),cache:"no-store",credentials:"same-origin",signal});
    if(r.status===401)return {state:"login" as State};
    const body=await r.json();
    if(r.status===409&&body.code==="busy")return {state:"available" as State,busy:true};
    if(!r.ok||!body.ok||!["available","empty","pending"].includes(body.status))throw Error("unavailable");
    return {state:body.status as State};
  }
  useEffect(()=>{
    const controller=new AbortController();
    void request(false,controller.signal).then(r=>{if(!controller.signal.aborted)setState(r.state);}).catch(()=>{if(!controller.signal.aborted)setState("error");});
    return()=>controller.abort();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[]);
  async function perform(remove=false){
    if(running.current||remove&&!confirm)return;
    running.current=true;setBusy(true);setNotice("");
    try{
      const result=await request(remove);
      setState(result.state);setConfirm(false);
      if(result.busy)setNotice(t("投稿処理中のため削除できません。投稿結果を確認し、処理終了後に再度お試しください。","A posting operation is in progress. Check its result and try again after it finishes."));
    }catch{setState("error");setNotice(t("処理状況を確認できませんでした。もう一度確認してください。","Could not confirm the operation. Check status again."));}
    finally{running.current=false;setBusy(false);}
  }
  const button="rounded-full border border-neutral-300 bg-white px-4 py-2 text-sm font-semibold hover:bg-neutral-50 disabled:opacity-50";
  const loginUrl="/login?returnTo="+encodeURIComponent("/privacy/instagram-data-deletion?lang="+(ja?"ja":"en"))+"&lang="+(ja?"ja":"en");
  return <section className="space-y-4 rounded-2xl border border-neutral-200 bg-neutral-50 p-5">
    <h2 className="text-lg font-bold">{t("Instagram連携データの削除","Delete Instagram integration data")}</h2>
    {state==="loading"&&<p role="status">{t("確認中…","Checking…")}</p>}
    {state==="login"&&<><p>{t("PARARIにログインして本人確認を行ってください。作品を公開する必要はありません。","Sign in to PARARI to verify your identity. You do not need to publish a work.")}</p><a className={button+" inline-block"} href={loginUrl}>{t("ログイン","Sign in")}</a></>}
    {state==="empty"&&<p role="status" className="text-green-800">{t("保存された連携データはなく、削除待ちの処理もありません。","No integration records or pending deletion are present.")}</p>}
    {state==="pending"&&<p role="status" className="text-amber-900">{t("削除を受け付けました。認証情報と投稿履歴は消去済みです。一時動画の再アップロード防止のため、期限付きURLの失効後まで最終確認を行います。削除待ちの間は再連携できません。通常4時間経過後の定期確認で完了します。","Deletion accepted. Local authorization and posting records have been removed. We will recheck temporary media after signed upload URLs expire. Reconnection is blocked until the final sweep, normally on the next scheduled check after four hours.")}</p>}
    {state==="error"&&<p role="alert" className="text-amber-900">{t("削除状況を確認できません。再試行してください。","Deletion status is unavailable. Please try again.")}</p>}
    {notice&&<p role="alert" className="text-amber-900">{notice}</p>}
    {(state==="available"||state==="empty")&&<div className="space-y-3">
      {!confirm?<button type="button" className={button} disabled={busy} onClick={()=>setConfirm(true)}>{t("連携データを削除する","Delete integration data")}</button>:<div className="rounded-xl border border-red-200 bg-white p-4 space-y-3">
        <p className="font-semibold">{t("削除を確定しますか？","Confirm permanent deletion?")}</p>
        <p>{t("Instagramの接続情報・投稿履歴・一時動画が削除対象になります。元の作品、写真、PARARIのアカウント、Instagram上の公開投稿は削除されません。","This removes local Instagram connection details, publishing records and temporary videos. Your works, original photos, PARARI account and published Instagram posts are not deleted.")}</p>
        <div className="flex flex-wrap gap-2"><button type="button" disabled={busy} className="rounded-full bg-red-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-50" onClick={()=>void perform(true)}>{t("削除を確定","Confirm deletion")}</button><button type="button" className={button} disabled={busy} onClick={()=>setConfirm(false)}>{t("キャンセル","Cancel")}</button></div>
      </div>}
    </div>}
    {state!=="login"&&state!=="loading"&&<button type="button" className={button} disabled={busy} onClick={()=>void perform()}>{busy?t("処理中…","Working…"):t("状況を更新","Check status")}</button>}
  </section>;
}
