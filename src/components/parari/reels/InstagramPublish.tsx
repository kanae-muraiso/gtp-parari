"use client";
import {useEffect,useRef,useState} from "react";
import {supabase} from "@/lib/supabaseClient";
import {usePreferredUiLocale} from "@/components/parari/settings/PreferredUiLocale";
import type {ConnectionStatus} from "@/lib/parari/instagram/connectionPolicy";
import {isTerminal,REEL_BUCKET,REEL_MAX_BYTES,type ReelJobView} from "@/lib/parari/instagram/reelJobPolicy";
import type {MessageKey} from "@/lib/parari/i18n/messages";
const secondary="rounded-full border border-neutral-300 bg-white px-4 py-2 text-sm font-semibold hover:bg-neutral-50 disabled:opacity-40";
const primary="rounded-full bg-blue-700 px-4 py-3 text-sm font-bold text-white hover:bg-blue-800 disabled:opacity-40";
type Result={ok?:boolean;code?:string;job?:ReelJobView|null;upload?:{path:string;token:string}};
const statusKey:Record<ReelJobView["status"],MessageKey>={awaiting_upload:"reelPost.awaiting",uploaded:"reelPost.uploading",creating:"reelPost.creating",processing:"reelPost.processing",ready:"reelPost.ready",publishing:"reelPost.publishing",published:"reelPost.published",uncertain:"reelPost.uncertain",failed:"reelPost.failed",cancelled:"reelPost.cancelled",expired:"reelPost.expired"};
const errorKey:Record<string,MessageKey>={login:"reel.login",notPublic:"reel.notPublic",paid:"reel.paid",tokenExpired:"instagram.expired",accountChanged:"reelPost.accountChanged",activeJob:"reelPost.activeJob",rateLimit:"reelPost.rateLimit",videoInvalid:"reelPost.videoInvalid",noPhotos:"reel.noPhotos"};
function safePermalink(value:string|null){try{const u=new URL(value??"");return u.protocol==="https:"&&(u.hostname==="www.instagram.com"||u.hostname==="instagram.com")&&!u.username&&!u.password&&!u.port&&!u.search&&!u.hash&&/^\/(?:reel|p)\/[A-Za-z0-9_-]+\/?$/.test(u.pathname)?u.href:null;}catch{return null;}}
export default function InstagramPublish({workId,file,duration,connection,onEnabled,onLock}:{workId:string;file:File|null;duration:number;connection:ConnectionStatus|null;onEnabled:(enabled:boolean)=>void;onLock:(locked:boolean)=>void}){
  const {t}=usePreferredUiLocale("ja");
  const [enabled,setEnabled]=useState(false),[job,setJob]=useState<ReelJobView|null>(null),[caption,setCaption]=useState(""),[feed,setFeed]=useState(false),[confirm,setConfirm]=useState(false),[error,setError]=useState<MessageKey|null>(null),[busy,setBusy]=useState(false);
  const running=useRef(false),mounted=useRef(true),intent=useRef<{id:string;file:File;caption:string;feed:boolean;username:string}|null>(null);
  const connected=connection?.connected&&!connection.connected.expired&&!connection.pending?connection.connected:null;
  const continuing=!!job&&!isTerminal(job.status),locked=busy||continuing||job?.status==="uncertain";
  useEffect(()=>{onLock(locked);return ()=>onLock(false);},[locked,onLock]);
  useEffect(()=>{onEnabled(enabled);return ()=>onEnabled(false);},[enabled,onEnabled]);
  useEffect(()=>{setConfirm(false);intent.current=null;},[file,connected?.username,caption,feed]);
  async function request(input?:object,signal?:AbortSignal):Promise<Result|null>{
    if(!supabase)throw Error("unavailable");const {data:{session}}=await supabase.auth.getSession();if(!session?.access_token)throw Error("login");
    const r=await fetch("/api/instagram/reel-jobs"+(input?"":"?workId="+encodeURIComponent(workId)),{method:input?"POST":"GET",headers:{Authorization:"Bearer "+session.access_token,...(input?{"Content-Type":"application/json"}:{})},...(input?{body:JSON.stringify(input)}:{}),cache:"no-store",credentials:"same-origin",signal});
    if(r.status===404&&!input)return null;
    const data=await r.json() as Result;if(!r.ok||!data.ok)throw Error(data.code??"unavailable");return data;
  }
  function showError(e:unknown){if(mounted.current)setError(errorKey[e instanceof Error?e.message:""]??"reelPost.requestFailed");}
  useEffect(()=>{
    mounted.current=true;const stop=new AbortController();setEnabled(false);setJob(null);setError(null);setConfirm(false);intent.current=null;
    void(async()=>{try{const r=await request(undefined,stop.signal);if(!stop.signal.aborted&&r){setEnabled(true);setJob(r.job??null);}}catch(e){if(!stop.signal.aborted)showError(e);}})();
    return()=>{stop.abort();mounted.current=false;};
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[workId]);
  async function jobAction(action:"advance"|"cancel",id:string){if(running.current)return;running.current=true;setBusy(true);setError(null);
    try{const r=await request({action,jobId:id});if(mounted.current&&r)setJob(r.job??null);}catch(e){showError(e);}finally{running.current=false;if(mounted.current)setBusy(false);}}
  // An awaiting-upload job needs the user's local file; do not automatically
  // consume it on refresh. Active Meta jobs resume from durable status only.
  useEffect(()=>{if(!enabled||!job||isTerminal(job.status)||job.status==="awaiting_upload"||busy)return;const timer=window.setTimeout(()=>void jobAction("advance",job.id),job.status==="ready"?800:15000);return()=>window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[enabled,job,busy]);
  async function begin(){
    if(running.current||!file||!connected||!confirm||file.size>REEL_MAX_BYTES||duration<3||duration>60||continuing||job?.status==="uncertain")return;
    running.current=true;setBusy(true);setError(null);setConfirm(false);
    const saved=intent.current;
    const key=saved&&saved.file===file&&saved.caption===caption&&saved.feed===feed&&saved.username===connected.username?saved.id:crypto.randomUUID();
    intent.current={id:key,file,caption,feed,username:connected.username};
    try{
      if(!supabase)throw Error("unavailable");
      const digest=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",await file.arrayBuffer())),n=>n.toString(16).padStart(2,"0")).join("");
      const r=await request({action:"create",workId,idempotencyKey:key,sha256:digest,bytes:file.size,caption,shareToFeed:feed,username:connected.username,confirmed:true});
      if(!r?.job)throw Error("unavailable");if(mounted.current)setJob(r.job);
      if(r.job.status!=="awaiting_upload")return;
      if(r.upload){const {error:uploadError}=await supabase.storage.from(REEL_BUCKET).uploadToSignedUrl(r.upload.path,r.upload.token,file,{contentType:"video/mp4",upsert:false});if(uploadError)throw Error("uploadFailed");}
      // An existing object may follow an interrupted prior response. The server
      // verifies its full byte count, digest and MP4 structure before Meta sees it.
      const next=await request({action:"advance",jobId:r.job.id});if(mounted.current&&next)setJob(next.job??null);
    }catch(e){showError(e);try{const r=await request();if(mounted.current&&r)setJob(r.job??null);}catch{/* retain current job; never automatically resubmit */}}
    finally{running.current=false;if(mounted.current)setBusy(false);}
  }
  if(!enabled)return null;
  const canStart=!!file&&!!connected&&file.size<=REEL_MAX_BYTES&&duration>=3&&duration<=60&&!busy&&!continuing&&job?.status!=="uncertain";
  const link=job&&safePermalink(job.permalink);
  return <section className="rounded-2xl bg-white p-4 shadow-sm space-y-3" aria-label={t("reelPost.title")}>
    <h2 className="font-bold text-neutral-900">{t("reelPost.title")}</h2>
    <p className="text-sm text-neutral-600">{t("reelPost.hint")}</p>
    {error&&<p role="alert" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">{t(error)}</p>}
    {job&&<div className="space-y-2 rounded-xl border border-neutral-200 p-3" aria-live="polite">
      <p role="status" className={job.status==="published"?"font-semibold text-green-800":"font-semibold text-neutral-800"}>{t(statusKey[job.status])}</p>
      <p className="text-sm break-all">@{job.username}</p><p className="whitespace-pre-wrap break-words text-sm text-neutral-600">{job.caption}</p>
      {link&&<a className="inline-block font-semibold text-blue-800 underline" href={link} target="_blank" rel="noopener noreferrer">{t("reelPost.openInstagram")}</a>}
      {isTerminal(job.status)&&<p className="text-xs text-neutral-600">{t(job.mediaRemoved?"reelPost.removed":"reelPost.cleanupPending")}</p>}
      {job.status==="uncertain"&&<p className="text-sm text-amber-800">{t("reelPost.unknownHint")}</p>}
      {!isTerminal(job.status)&&<div className="flex flex-wrap gap-2"><button type="button" className={secondary} disabled={busy} onClick={()=>void jobAction("advance",job.id)}>{t("reelPost.check")}</button>{["awaiting_upload","uploaded","processing","ready"].includes(job.status)&&<button type="button" disabled={busy} className={secondary} onClick={()=>void jobAction("cancel",job.id)}>{t("reel.cancel")}</button>}</div>}
    </div>}
    {!continuing&&job?.status!=="uncertain"&&<>
      {!connected?<p className="text-sm text-neutral-600">{t("reelPost.connectFirst")}</p>:<p className="text-sm font-semibold">@{connected.username}</p>}
      {!file?<p className="text-sm text-neutral-600">{t("reelPost.generateFirst")}</p>:file.size>REEL_MAX_BYTES||duration<3||duration>60?<p className="text-sm text-amber-800">{t("reelPost.videoInvalid")}</p>:<>
        <label className="block text-sm font-semibold">{t("reelPost.caption")}<textarea className="mt-1 w-full rounded-lg border border-neutral-300 p-2 text-sm" rows={3} maxLength={2200} value={caption} disabled={busy} onChange={e=>setCaption(e.target.value)}/></label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={feed} disabled={busy} onChange={e=>setFeed(e.target.checked)}/>{t("reelPost.feed")}</label>
        {!confirm?<button className={primary} type="button" disabled={!canStart} onClick={()=>setConfirm(true)}>{t("reelPost.review")}</button>:<div className="space-y-2 rounded-xl border border-blue-300 bg-blue-50 p-3"><p className="text-sm font-bold">{t("reelPost.confirmHint")} @{connected?.username}</p><p className="whitespace-pre-wrap break-words text-sm">{caption}</p><p className="text-xs">{t(feed?"reelPost.feed":"reelPost.reelOnly")}</p><div className="flex flex-wrap gap-2"><button className={primary} type="button" disabled={!canStart} onClick={()=>void begin()}>{t("reelPost.publish")}</button><button className={secondary} type="button" disabled={busy} onClick={()=>setConfirm(false)}>{t("reel.cancel")}</button></div></div>}
      </>}
    </>}
    {busy&&<p role="status" className="text-sm text-neutral-600">{t("reelPost.working")}</p>}
  </section>;
}
