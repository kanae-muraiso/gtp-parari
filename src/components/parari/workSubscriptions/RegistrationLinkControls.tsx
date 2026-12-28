// 2026-12-29 JST — PART: separate ordinary registration and private work access authoring.
// Both still use the existing BUTTON URL/label SSOT serialization.
"use client";
import {useEffect,useState} from "react";
import type {UiLocale} from "@/lib/parari/i18n/locale";
import {registrationHref} from "@/lib/parari/workSubscriptions/links";
import {workSubscriptionCopy} from "@/lib/parari/workSubscriptions/copy";
import {ACCESS_BUTTON_PAGE_SIZE,accessButtonHref,parseAccessButtonChoice,parseAccessButtonSetup,type AccessButtonChoice,type AccessButtonSetup} from "@/lib/parari/workAccess/buttonChoices";
import {accessButtonCopy} from "@/lib/parari/workAccess/buttonCopy";
import {useSubscriptionSession} from "@/components/parari/workSubscriptions/useSubscriptionSession";

const style="rounded-md border border-neutral-300 px-2 py-1.5 text-xs font-medium hover:bg-neutral-50";

export function RegistrationLinkControls({locale,onChoose}:{locale:UiLocale;onChoose:(url:string,label:string)=>void}){
 const copy=workSubscriptionCopy(locale);
 return <button type="button" className={style} onClick={()=>{const url=registrationHref("register");if(url)onChoose(url,copy.register);}}>{copy.register}</button>;
}

export function AccessLinkControls({locale,onChoose,currentUrl}:{locale:UiLocale;onChoose:(url:string,label:string)=>void;currentUrl?:string}){
 const copy=workSubscriptionCopy(locale),access=accessButtonCopy[locale];
 const {token,isCurrent}=useSubscriptionSession();
 const [offset,setOffset]=useState(0),[revision,setRevision]=useState(0);
 const [view,setView]=useState<{token:string;offset:number;revision:number;rows:AccessButtonChoice[];setup:AccessButtonSetup[];more:boolean}|null>(null);
 const [status,setStatus]=useState<"loading"|"ready"|"error">("loading");
 useEffect(()=>{
  if(token===undefined)return;
  setView(null);setStatus("loading");
  if(!token){setStatus("error");return;}
  let active=true;const controller=new AbortController();
  void (async()=>{
   try{
    const response=await fetch("/api/works/access-link-choices?offset="+offset,{headers:{Authorization:"Bearer "+token},cache:"no-store",signal:controller.signal});
    const data=await response.json();
    if(!active||!isCurrent(token))return;
    if(!response.ok||!data?.ok||!Array.isArray(data.choices))throw Error();
    const rows=data.choices.map(parseAccessButtonChoice).filter((row:AccessButtonChoice|null):row is AccessButtonChoice=>row!==null);
    // Old deploys may not have setup rows during a rolling release.
    const setup=Array.isArray(data.setup)?data.setup.map(parseAccessButtonSetup).filter((row:AccessButtonSetup|null):row is AccessButtonSetup=>row!==null):[];
    setView({token,offset,revision,rows,setup,more:data.more===true});setStatus("ready");
   }catch{if(active&&isCurrent(token))setStatus("error");}
  })();
  return()=>{active=false;controller.abort();};
 },[token,offset,revision]);
 const current=view&&view.token===token&&view.offset===offset&&view.revision===revision?view:null;
 const select=(choice:AccessButtonChoice)=>{
  if(!current||!token||!isCurrent(token)||!current.rows.includes(choice))return;
  const href=accessButtonHref(choice);
  if(href)onChoose(href,choice.kind==="purchase"?access.purchase:copy.subscribe);
 };
 const setupClick=(event:React.MouseEvent<HTMLAnchorElement>)=>{if(!current||!token||!isCurrent(token))event.preventDefault();};
 const refresh=()=>{setView(null);setStatus("loading");setRevision(v=>v+1);};
 return <section className="space-y-2 text-xs" aria-label={access.choose}>
  <p className="text-neutral-600">{access.privateOnly}</p>
  {token===undefined||status==="loading"||(!current&&status==="ready")?<p role="status">{copy.loading}</p>:status==="error"?<p role="alert">{copy.failed}</p>:<>
   {!current?.rows.length&&!current?.setup.length&&<p>{access.none}</p>}
   {current?.rows.map(row=><div key={row.workId} className="rounded border border-neutral-200 p-2">
    <button type="button" className="block w-full rounded p-1 text-left hover:bg-neutral-50 aria-pressed:bg-sky-50" aria-pressed={currentUrl===accessButtonHref(row)} onClick={()=>select(row)}>{row.title||copy.work} · {row.kind==="purchase"?access.forSale:copy.privateMode}</button>
   </div>)}
   {!!current?.setup.length&&<>
    <p className="text-neutral-600">{access.setupNeeded}</p>
    {current.setup.map(row=><div key={row.workId} className="space-y-1.5 rounded border border-neutral-200 p-2">
     <p className="break-words font-medium">{row.title||copy.work}</p>
     <div className="flex flex-wrap gap-2">
      {row.subscription&&<a className="text-sky-700 underline" href={"/my/works/"+row.workId+"/subscription"} target="_blank" rel="noopener noreferrer" onClick={setupClick}>{copy.settings}</a>}
      {row.purchase&&<a className="text-sky-700 underline" href={"/my/sales?workId="+row.workId+"#work-sale-form"} target="_blank" rel="noopener noreferrer" onClick={setupClick}>{access.salesSettings}</a>}
     </div>
    </div>)}
   </>}
  </>}
  <div className="flex flex-wrap gap-2">
   {offset>0&&<button type="button" className={style} disabled={status==="loading"} onClick={()=>setOffset(Math.max(0,offset-ACCESS_BUTTON_PAGE_SIZE))}>{copy.previous}</button>}
   {current?.more&&<button type="button" className={style} onClick={()=>setOffset(offset+ACCESS_BUTTON_PAGE_SIZE)}>{copy.next}</button>}
   <button type="button" className={style} disabled={token===undefined||!token||status==="loading"} onClick={refresh}>{access.refresh}</button>
  </div>
 </section>;
}
