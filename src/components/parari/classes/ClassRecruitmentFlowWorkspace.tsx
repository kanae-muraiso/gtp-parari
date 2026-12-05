"use client";
import {useEffect,useState,type ReactNode} from "react";
import ClassSalesPanel from "./ClassSalesPanel";
const emptySalesAnswers:string[]=[];
import ClassRecruitmentStepEditor from "./ClassRecruitmentStepEditor";
import ClassRecruitmentStepSimulator, { type ClassRecruitmentSimulationResult } from "./ClassRecruitmentStepSimulator";
import ClassRecruitmentMailPreview, { type RecruitmentMailPreviewData } from "./ClassRecruitmentMailPreview";
import {availableFlowSteps,flowOrder,flowOrderIssue,flowKey,initialFlow,moveFlowStep,parseFlowDraft,requiredFlowSteps,stepConfigIssue,stepLabel,type FlowTarget,type FlowDraft,type FlowStep} from "@/lib/classRecruitmentFlowDesign";
const field="min-h-11 w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-base";
const btn="min-h-11 rounded-lg border border-neutral-300 bg-white px-3 py-2 text-base font-medium";
const rowKey=(t:FlowTarget)=>t.kind+":"+t.id;
export function ClassServiceQualification({schoolId,target,membership}:{schoolId:string;target:FlowTarget;membership:boolean}){
 const [draft,setDraft]=useState<FlowDraft>(()=>initialFlow(target));
 const [message,setMessage]=useState("");
 useEffect(()=>{try{setDraft(parseFlowDraft(sessionStorage.getItem(flowKey(schoolId,target)),target));}catch{setDraft(initialFlow(target));}setMessage("");},[schoolId,target.kind,target.id]);
 const invalid=draft.audience==="members_only"&&!membership;
 return <section className="grid gap-3 rounded-xl border border-emerald-200 bg-emerald-50/50 p-4">
 <h3 className="text-lg font-bold">参加資格（設計案）</h3>
 <p className="text-base text-neutral-700">{target.title}に誰が参加できるかを決めます。募集画面はこの条件を引き継ぎます。</p>
 <label className="grid gap-1 text-base">参加対象<select className={field} value={draft.audience} onChange={e=>{setDraft(old=>({...old,audience:e.target.value as FlowDraft["audience"]}));setMessage("");}}><option value="everyone">一般の方も参加可能</option><option value="members_only" disabled={!membership}>事業への入会者限定</option></select></label>
 {invalid&&<p className="text-base text-red-800">入会制度を設けない事業では会員限定にできません。</p>}
 <button type="button" className={btn} disabled={invalid} onClick={()=>{try{const current=parseFlowDraft(sessionStorage.getItem(flowKey(schoolId,target)),target);sessionStorage.setItem(flowKey(schoolId,target),JSON.stringify({...current,audience:draft.audience}));setMessage("このブラウザ内に参加資格の設計案を保存しました。");}catch{setMessage("保存できませんでした。");}}}>参加資格の設計案を保存</button>
 {message&&<p role="status" className="text-base">{message}</p>}
 </section>;
}
const flowActors = {
 teacher: { label: "先生・運営者", color: "border-blue-200 bg-blue-50 text-blue-950" },
 student: { label: "生徒・保護者", color: "border-emerald-200 bg-emerald-50 text-emerald-950" },
 parari: { label: "PARARIの自動処理", color: "border-violet-200 bg-violet-50 text-violet-950" },
};

const flowActions: Record<FlowStep, { actor: keyof typeof flowActors; action: string }> = {
 page: { actor: "teacher", action: "募集案内を公開する" },
 common: { actor: "student", action: "共通の入会手続きを行う" },
 eligibility: { actor: "parari", action: "会員資格を確認する" },
 booking: { actor: "student", action: "説明会の日時を予約する" },
 briefing: { actor: "teacher", action: "説明会・体験を実施する" },
 application: { actor: "student", action: "募集案内を読み、申込フォームを送る" },
 testBooking: { actor: "student", action: "テストを申し込む" },
 test: { actor: "student", action: "テストを受ける" },
 result: { actor: "teacher", action: "合否を判定する" },
 approval: { actor: "teacher", action: "申込内容を確認し、承認する" },
 terms: { actor: "student", action: "規約を確認し、同意する" },
 class: { actor: "student", action: "受講する開催枠を選ぶ" },
 payment: { actor: "student", action: "料金を支払う" },
 confirmation: { actor: "parari", action: "必要な手続きが完了したら受付を確定する" },
 onsite: { actor: "student", action: "当日に料金を支払う" },
};

type FlowChannel="web"|"email"|"operator"|"session"|"system";
const channelView:Record<FlowChannel,{label:string;color:string;rail:string}>={
 web:{label:"Web画面 · 生徒・保護者",color:"border-emerald-800 bg-emerald-700 text-white",rail:"border-l-emerald-700"},
 email:{label:"メール · 生徒・保護者",color:"border-amber-800 bg-amber-700 text-white",rail:"border-l-amber-700"},
 operator:{label:"運営画面 · 先生・運営者",color:"border-blue-800 bg-blue-700 text-white",rail:"border-l-blue-700"},
 session:{label:"対面・オンライン",color:"border-orange-800 bg-orange-700 text-white",rail:"border-l-orange-700"},
 system:{label:"PARARI自動処理",color:"border-violet-800 bg-violet-700 text-white",rail:"border-l-violet-700"},
};
function flowChannels(step:FlowStep,draft:FlowDraft):FlowChannel[]{
 const base:Record<FlowStep,FlowChannel[]>={
  page:["web"],common:["web"],eligibility:["system"],booking:["web","email"],briefing:["session"],
  application:["web"],testBooking:["web"],test:["session"],result:["operator"],approval:["operator"],
  terms:["web"],class:["web"],payment:["web"],confirmation:["system"],onsite:["session"],
 };
 const result=[...base[step]];
 if(draft.config?.[step]?.notify!==false&&["result","approval","confirmation"].includes(step))result.push("email");
 return result;
}
const materialLocations:Partial<Record<FlowStep,string>>={
 page:"募集ページに掲載する案内・資料",
 booking:"予約画面に載せる事前案内・持ち物",
 briefing:"説明会・体験で使う資料",
 application:"申込フォームに添える説明・提出書類",
 testBooking:"テスト予約時に見せる事前案内",
 test:"テスト中に参照する資料",
 result:"結果通知に添える説明・資料",
 approval:"承認後に案内する必要書類",
 terms:"申込中に規約を読み、同意するWeb画面",
 class:"開催枠選択時に見せる案内",
 payment:"支払い画面・振込案内",
 confirmation:"受付確定メールに入れる参加案内・初回日・持ち物",
 onsite:"当日受付で見せる案内",
};
function flowNotification(step: FlowStep, draft: FlowDraft) {
 if (draft.config?.[step]?.notify === false) return null;
 if (step === "approval") return "承認後の手続き案内を生徒・保護者へ送る";
 if (step === "result") return "結果の案内を生徒・保護者へ送る";
 if (step === "confirmation") return "確定後の案内を生徒・保護者へ送る";
 return null;
}

type Publication = { id: string; title: string; path?: string; status: string };

export default function ClassRecruitmentFlowWorkspace({schoolId,targets,membership,onOpenLegacy,onOpenDesign,getPublication,overviewHeader,preview,initialDraftsJson,onSaveDrafts,bookingSettings,mailPreview,focusTargetKey,onFocusTargetHandled}:{bookingSettings?:ReactNode;mailPreview?:RecruitmentMailPreviewData;schoolId:string;targets:FlowTarget[];membership:boolean;onOpenLegacy:(target:FlowTarget,step:FlowStep)=>void;onOpenDesign:(target:FlowTarget)=>void;getPublication:(target:FlowTarget)=>Publication[];overviewHeader?:ReactNode;preview:boolean;initialDraftsJson:string;onSaveDrafts:(drafts:Record<string,FlowDraft>)=>Promise<void>;focusTargetKey?:string|null;onFocusTargetHandled?:()=>void}){
 const [drafts,setDrafts]=useState<Record<string,FlowDraft>>({});
 const [selection,setSelection]=useState<{id:string;step?:FlowStep}|null>(null);
 const [stepMode,setStepMode]=useState<"simulate"|"edit">("simulate");
 const [simulationResults,setSimulationResults]=useState<Record<string,ClassRecruitmentSimulationResult>>({});
 const [checklist,setChecklist]=useState<string|null>(null);
 const [checked,setChecked]=useState<FlowStep[]>([]);
 const [paymentChoice,setPaymentChoice]=useState<"local_or_free"|"transfer"|"card">("local_or_free");
 const [message,setMessage]=useState("");
 const [ready,setReady]=useState(false);
 const [saving,setSaving]=useState(false);
 const [overviewPanel,setOverviewPanel]=useState<"intake"|"service"|null>(null);
 const [intakeName,setIntakeName]=useState("");
 const [choosingIntakeFor,setChoosingIntakeFor]=useState<string|null>(null);
 const [returnService,setReturnService]=useState<{target:FlowTarget;checked:FlowStep[]|null}|null>(null);
 const [drag,setDrag]=useState<{row:string;step:FlowStep}|null>(null);
 const identity=targets.map(rowKey).join("|");
 const policyFingerprint=targets.map(t=>[t.kind,t.id,t.applicationRoute,t.reviewPolicy,t.testPolicy,t.termsRequired,t.defaultPayment,t.paid,(t.paymentMethods??[]).join(","),t.termsText??""].join(":")).join("|");
 const shared:FlowTarget={kind:"membership",id:schoolId,title:"共通の入会手続き"};
 const sharedKey=rowKey(shared);
 const allTargets=[shared,...targets.filter(t=>t.kind!=="membership")];
 const intakeTargets=Object.keys(drafts).filter(key=>key.startsWith("membership:")&&(key!==sharedKey||membership||drafts[key].order?.length)).map((key):FlowTarget=>({
  kind:"membership",id:key.slice("membership:".length),title:drafts[key].config?.common?.title??shared.title,
 }));
 const serviceTargets=targets.filter(t=>t.kind!=="membership");
 const visibleTargets=[...intakeTargets,...serviceTargets];
 const completedIntakes=intakeTargets.filter(t=>{
  const order=drafts[rowKey(t)].order;
  return order?.length&&!flowOrderIssue(t,order,false,true);
 });
 useEffect(()=>{
  const next:Record<string,FlowDraft>={};
  let saved:Record<string,unknown>={};
  if(!preview)try{const parsed=JSON.parse(initialDraftsJson||"{}");if(parsed&&typeof parsed==="object"&&!Array.isArray(parsed))saved=parsed;}catch{}
  const prefix=flowKey(schoolId,{kind:"membership",id:""});
  let intakeKeys=Object.keys(saved).filter(key=>key.startsWith("membership:"));
  if(preview)try{
   intakeKeys=Object.keys(sessionStorage).filter(key=>key.startsWith(prefix)).map(key=>"membership:"+key.slice(prefix.length));
  }catch{}
  const additional=intakeKeys.filter(key=>key!==sharedKey).map((key):FlowTarget=>({kind:"membership",id:key.slice("membership:".length),title:"入会受付"}));
  for(const t of [...allTargets,...additional]){
   const key=rowKey(t);
   try{
    const raw=preview?sessionStorage.getItem(flowKey(schoolId,t)):typeof saved[key]==="string"?saved[key] as string:JSON.stringify(saved[key]??null);
    const parsed=parseFlowDraft(raw,t);
    if(t.kind!=="membership"&&parsed.order?.includes("common")){
     parsed.order=parsed.order.filter(item=>item!=="common");
     parsed.config={...parsed.config,common:{...parsed.config?.common,mode:shared.id}};
    }
    next[key]=parsed;
   }catch{next[key]=initialFlow(t);}
  }
  setDrafts(next);setReady(true);setSelection(old=>old&&next[old.id]?old:null);
 },[schoolId,identity,policyFingerprint,preview,initialDraftsJson]);
 const target=visibleTargets.find(t=>rowKey(t)===selection?.id);
 const draft=target?drafts[rowKey(target)]??initialFlow(target):null;
 const step=selection?.step??"page";
 const editCourseDesignStep=target?.kind==="course"&&["approval","testBooking","test","result","terms","class","payment","onsite"].includes(step);
 const configuring=visibleTargets.find(t=>rowKey(t)===checklist);
 useEffect(()=>{
  if(!ready||!focusTargetKey)return;
  const focused=serviceTargets.find(t=>(t.kind==="course"?"product:":"event:")+t.id===focusTargetKey);
  if(!focused)return;
  setChecklist(null);setSelection({id:rowKey(focused)});setStepMode("simulate");setMessage("");
  onFocusTargetHandled?.();
 },[ready,focusTargetKey,identity,onFocusTargetHandled]);
 function openChecklist(t:FlowTarget){
  const d=drafts[rowKey(t)]??initialFlow(t);
  const current=flowOrder(t,d,false);
  const required=requiredFlowSteps(t);
  setChecked(required.every(s=>current.includes(s))?current:availableFlowSteps(t,false).filter(s=>current.includes(s)||required.includes(s)));
  const method=t.paymentMethods?.[0]??d.config?.payment?.method;
  setPaymentChoice(!t.paid||t.defaultPayment==="onsite"?"local_or_free":method==="bank_transfer"||method==="transfer"?"transfer":"card");
  setChecklist(rowKey(t));setSelection(null);setMessage("");
 }
 function openFlow(t:FlowTarget, step?:FlowStep){
  const d=drafts[rowKey(t)];
  if(t.kind==="membership"&&!d?.order?.length){openChecklist(t);return;}
  setChecklist(null);setSelection({id:rowKey(t),step});setStepMode("simulate");setMessage("");
 }
 async function persist(t:FlowTarget,d:FlowDraft){
  if(t.kind==="course"&&t.designReady===false){setMessage("申込経路・確認方法・テスト・規約・決済方法を先にコース設計で確認して保存してください。");return false;}
  const next={...drafts,[rowKey(t)]:d};
  setSaving(true);
  try{
   if(preview)sessionStorage.setItem(flowKey(schoolId,t),JSON.stringify(d));
   else await onSaveDrafts(next);
   setDrafts(next);return true;
  }catch(cause){setMessage(cause instanceof Error?cause.message:"募集フローを保存できませんでした。");return false;}
  finally{setSaving(false);}
 }
 async function saveStandardFlow(){
  if(!target||!draft||saving)return;
  if(choosingIntakeFor===target.id&&!draft.config?.common?.mode){setMessage("使う入会手続きを選んでください。");return;}
  const order=flowOrder(target,draft,false);
  const issue=flowOrderIssue(target,order,false,true);
  if(issue){setMessage(issue);return;}
  if(await persist(target,{...draft,order})){
   setMessage(preview?"標準の申込フローをこのブラウザに保存しました。":"申込フローを事業設定に保存しました。");
  }
 }
 async function createIntake(){
  const title=intakeName.trim();
  if(!title||saving)return;
  const t:FlowTarget={kind:"membership",id:crypto.randomUUID(),title};
  const next={...initialFlow(t),config:{common:{title}}};
  if(await persist(t,next)){setIntakeName("");openChecklist(t);}
 }
 async function saveChecklist(){
  if(!configuring)return;
  const t=configuring,d=drafts[rowKey(t)]??initialFlow(t);
  if(t.kind!=="membership"&&choosingIntakeFor===t.id&&!d.config?.common?.mode){setMessage("使う入会手続きを選んでください。");return;}
  if(!membership&&d.audience==="members_only"){setMessage("設計で参加資格を見直してください。");return;}
  const selected=new Set(checked.filter(s=>!["payment","onsite"].includes(s)));
  let paymentStep:FlowStep|null=null;
  if(t.paid===true&&paymentChoice==="local_or_free"){paymentStep="onsite";selected.add(paymentStep);}
  else if(t.paid!==false&&paymentChoice!=="local_or_free"){paymentStep="payment";selected.add(paymentStep);}
  const order=availableFlowSteps(t,false).filter(s=>selected.has(s));
  const issue=flowOrderIssue(t,order,false,true);
  if(issue){setMessage(issue);return;}
  const payment=paymentStep==="onsite"?"onsite":paymentStep==="payment"?(paymentChoice==="transfer"?"before":t.defaultPayment==="recurring"?"recurring":"before"):"free";
  const paymentConfig=paymentStep==="payment"?{...d.config?.payment,method:paymentChoice==="transfer"?"transfer":"parari"}:d.config?.payment;
  const next:FlowDraft={...d,order,route:order.includes("briefing")?"briefing":"direct",test:order.includes("test"),confirmation:order.includes("approval")?"review":"automatic",payment,config:{...d.config,...(paymentConfig?{payment:paymentConfig}:{})}};
  if(await persist(t,next)){setChecklist(null);setSelection({id:rowKey(t),step:undefined});setStepMode("simulate");setMessage(preview?"このブラウザに設計案を保存しました。":"事業設定にフローを保存しました。");}
 }
 function update(patch:Partial<FlowDraft>){
  if(!target||!draft)return;
  setDrafts(old=>({...old,[rowKey(target)]:{...draft,...patch}}));
  setSimulationResults(old=>{const next={...old};delete next[rowKey(target)+":"+step];return next;});
  setMessage("未保存の変更があります。");
 }
 async function save(){
  if(!target||!draft)return;
  if(!membership&&draft.audience==="members_only"){setMessage("設計で参加資格を見直してください。");return;}
  const issue=flowOrderIssue(target,flowOrder(target,draft,false),false,true);
  if(issue){setMessage(issue);return;}
  const configIssue=stepConfigIssue(step,draft.config?.[step]??{});
  if(configIssue){setMessage(configIssue);return;}
  if(step==="terms"&&!draft.terms.trim()){setMessage("同意する規約を入力してください。");return;}
  if(await persist(target,draft)){setStepMode("simulate");setMessage(preview?"このブラウザに設計案を保存しました。":"事業設定にフローを保存しました。");}
 }
 async function reorder(t:FlowTarget,from:FlowStep,to:FlowStep){
  const d=drafts[rowKey(t)]??initialFlow(t);
  const order=moveFlowStep(flowOrder(t,d,false),from,to);
  const issue=flowOrderIssue(t,order,false,true);
  if(issue){setMessage(issue);return;}
  if(await persist(t,{...d,order})){setMessage(preview?"このブラウザに設計案を保存しました。":"事業設定にフローを保存しました。");}
 }
 const primary="min-h-11 rounded-lg bg-emerald-800 px-4 py-2 text-base font-semibold text-white disabled:opacity-50";
 const currentFlow = configuring ?? target;
 function backToOverview(){
  setSelection(null);setChecklist(null);setMessage("");setReturnService(null);
 }
 return <section className="min-w-0 grid gap-4">
  <nav aria-label="現在の場所" className="text-sm text-neutral-700">
   <ol className="flex flex-wrap items-center gap-x-2 gap-y-1">
    {currentFlow ? <>
     <li><button type="button" className="min-h-9 text-sky-800 hover:underline" disabled={saving} onClick={backToOverview}>募集</button></li>
     <li aria-hidden="true">›</li><li aria-current="page">{currentFlow.title}</li>
    </> : <><li>募集</li><li aria-hidden="true">›</li><li aria-current="page">募集の構成図</li></>}
   </ol>
  </nav>
  {!configuring&&!target&&<><section className="grid gap-3 rounded-xl border border-sky-200 bg-sky-50 p-4" aria-labelledby="recruitment-map-heading">
    <h2 id="recruitment-map-heading" className="text-xl font-bold">募集の構成図</h2>
    <p className="text-sm text-neutral-700">募集案内から申込完了までを、ひとつの画面で設計・動作確認します。募集ページの内容も、フロー図の「募集ページ」から編集できます。</p>
    {overviewHeader}
    {serviceTargets.length>0&&<ul className="ml-3 grid gap-2 border-l border-sky-300 pl-3">
     {serviceTargets.map(service=>{
      const serviceDraft=drafts[rowKey(service)]??initialFlow(service);
      const summary=flowOrder(service,serviceDraft,false).map(step=>stepLabel(step,service,serviceDraft)).join(" → ");
      return <li key={rowKey(service)} className="relative flex flex-wrap items-center gap-2 rounded-lg border border-sky-200 bg-white p-2 before:absolute before:-left-3 before:top-5 before:w-3 before:border-t before:border-sky-300">
      <span className="min-w-0 flex-1 break-words font-semibold">{service.title}{service.kind==="lesson"?" · 個人レッスン":""}</span>
      <button type="button" className={btn} disabled={!ready} onClick={()=>{setOverviewPanel("service");openFlow(service,"page");}}>募集設計を開く</button>
      <p className="w-full text-sm text-neutral-700">{summary}</p>
     </li>;})}
    </ul>}
   </section>
   <h2 className="text-xl font-bold">まず、申込の流れを選びます</h2>
   <p className="text-sm text-neutral-700">サービスごとに申込方法を決めます。申込前に体験・説明会・テストなどの入会手続きが必要なら、入会受付を作ってサービスに結び付けます。</p></>}
  <p className="text-sm text-neutral-600">{preview?"ブラウザ内の設計案です。実際の受付・公開・決済は変更しません。":"フロー設計は事業設定に保存されます。申込受付・募集公開・決済への反映は別途接続が必要です。"}</p>
  {!configuring&&!target&&<div className="grid gap-3 sm:grid-cols-2" aria-label="申込の流れを選ぶ">
   <button type="button" className={"grid min-h-24 content-start gap-2 rounded-xl border p-4 text-left "+(overviewPanel==="service"?"border-sky-700 bg-sky-50":"border-sky-200 bg-white")}
     aria-expanded={overviewPanel==="service"} aria-controls="class-recruitment-service"
     onClick={()=>setOverviewPanel("service")}>
    <span className="font-bold">サービスの申込方法を決める</span>
    <span className="text-sm text-neutral-700">直接申し込むか、入会手続き後に申し込むかをサービスごとに選びます。</span>
    <span className="text-sm font-semibold text-sky-900">まずはこちら ›</span>
   </button>
   <button type="button" className={"grid min-h-24 content-start gap-2 rounded-xl border p-4 text-left "+(overviewPanel==="intake"?"border-sky-700 bg-sky-50":"border-neutral-200 bg-white")}
     aria-expanded={overviewPanel==="intake"} aria-controls="class-recruitment-intake"
     onClick={()=>setOverviewPanel("intake")}>
    <span className="font-bold">入会受付を作る</span>
    <span className="text-sm text-neutral-700">体験・説明会・テストなど、サービス申込より前に必要な手続きを設計します。</span>
    <span className="text-sm font-semibold text-sky-900">入会手続きが必要な場合 ›</span>
   </button>
  </div>}
  {!configuring&&!target&&<p className="text-sm text-neutral-600">サービスごとに異なる申込方法を設定できます。入会受付が必要なサービスは、受付を作ってから各サービスに結び付けます。</p>}
  {!configuring&&!target&&overviewPanel&&<section id={"class-recruitment-"+overviewPanel} className="min-w-0 grid gap-4 rounded-2xl border border-emerald-200 bg-emerald-50 p-4">
  <h3 className="text-lg font-bold">{overviewPanel==="intake"?"入会受付":"サービス手続き"}</h3>
  {overviewPanel==="intake"&&  <form className="flex flex-wrap gap-2" onSubmit={event=>{event.preventDefault();void createIntake();}}>
   <label className="grid grow gap-1 text-sm">入会受付の名前<input className={field} placeholder="例：入会手続きA" maxLength={120} required value={intakeName} onChange={event=>setIntakeName(event.target.value)}/></label>
   <button type="submit" className={btn+" self-end"} disabled={!ready||saving||!intakeName.trim()}>＋ 入会受付を作る</button>
  </form>}
  {(overviewPanel==="intake"?intakeTargets:targets.filter(t=>t.kind!=="membership")).map(t=>{
   const d=drafts[rowKey(t)]??initialFlow(t);
   const order=flowOrder(t,d,false);
   const configured=!!d.order?.length;
   return <div key={rowKey(t)} className="min-w-0 grid gap-2 border-b border-emerald-200 pb-4 last:border-0 last:pb-0">
    <button type="button" className="min-h-11 text-left text-lg font-bold text-emerald-950" onClick={()=>openFlow(t)}>{t.title}　›</button>
    <p className="text-sm text-neutral-600">{configured?`設定済み · ${order.length}工程`:t.kind==="membership"?"必要な工程を選んでください。":"標準の申込フローを用意しています。"}</p>

    {configured&&flowOrderIssue(t,order,false,true)&&<p className="text-sm text-red-800">{flowOrderIssue(t,order,false,true)}</p>}
   </div>;
  })}
  {overviewPanel==="service"&&!targets.some(t=>t.kind!=="membership")&&<p className="text-base">設計でサービスを作ると、ここに募集の導線が表示されます。</p>}
  </section>}
  {(configuring||target)&&<div className="flex items-center gap-3"><button type="button" className={btn} onClick={()=>{setSelection(null);setChecklist(null);setMessage("");setReturnService(null);}}>‹ 導線一覧に戻る</button><h2 className="flex-1 text-xl font-bold">{(configuring??target)?.title}</h2></div>}
  {returnService&&(target??configuring)?.kind==="membership"&&
   <button type="button" className={btn+" w-fit"} disabled={saving} onClick={()=>{
    const {target:service,checked:serviceSteps}=returnService;
    setReturnService(null);
    if(serviceSteps){openChecklist(service);setChecked(serviceSteps);}
    else if(drafts[rowKey(service)]?.order?.length){setChecklist(null);setSelection({id:rowKey(service)});setMessage("");}
    else openFlow(service);
   }}>‹ {returnService.target.title}の申込設定に戻る</button>}
  {(target??configuring)&&(()=>{
   const service=(target??configuring)!;
   if(service.kind==="membership")return null;
   const serviceDraft=drafts[rowKey(service)]??initialFlow(service);
   const linkedId=serviceDraft.config?.common?.mode??"";
   const linked=intakeTargets.find(item=>item.id===linkedId);
   const needsIntake=Boolean(linkedId)||choosingIntakeFor===service.id;
   const complete=completedIntakes.some(item=>item.id===linkedId);
   async function saveLink(mode:string){
    const next={...serviceDraft,config:{...serviceDraft.config,common:{...serviceDraft.config?.common,mode}}};
    if(await persist(service,next))setMessage("申込方法を保存しました。");
   }
   return <fieldset className="grid gap-3 rounded-xl border border-sky-200 bg-sky-50 p-4" disabled={saving||!ready}>
    <legend className="px-1 text-lg font-bold">このサービスの申込方法</legend>
    <label className="flex min-h-10 items-center gap-2">
     <input type="radio" name="service-application-route" checked={!needsIntake} onChange={()=>{
      setChoosingIntakeFor(null);if(linkedId)void saveLink("");
     }}/> 直接申込
    </label>
    <label className="flex min-h-10 items-center gap-2">
     <input type="radio" name="service-application-route" checked={needsIntake} onChange={()=>setChoosingIntakeFor(service.id)}/> 入会手続き後に申込
    </label>
    {needsIntake&&<>
     <label className="grid gap-1">使う入会手続き
      <select className={field} value={linkedId} onChange={event=>void saveLink(event.target.value)}>
       <option value="" disabled>入会手続きを選ぶ</option>
       {linkedId&&!linked&&<option value={linkedId} disabled>以前の入会受付（設定を確認）</option>}
       {intakeTargets.map(item=><option key={item.id} value={item.id}>{item.title}{completedIntakes.some(saved=>saved.id===item.id)?"":"（準備中）"}</option>)}
      </select>
     </label>
     {!intakeTargets.length&&<p className="text-sm">申込導線の一覧にある「入会受付」で、先に手続きを作ってください。</p>}
     {linked&&<div className="grid gap-2 text-sm">
      {complete?<><p>未完了の方 → {linked.title} → {service.title}</p><p>完了済みの方 → {service.title}へ直接申込</p></>:<p>この入会手続きは準備中です。必要な工程を選んで保存してください。</p>}
      <button type="button" className={btn+" w-fit"} onClick={()=>{
       setReturnService({target:service,checked:configuring?checked:null});
       if(complete){setChecklist(null);setSelection({id:rowKey(linked)});setMessage("");}
       else openChecklist(linked);
      }}>{complete?"入会手続きを編集":"入会手続きを設定する"}</button>
     </div>}
    </>}
   </fieldset>;
  })()}
  {(target??configuring)&&((target??configuring)?.kind!=="membership"||(target??configuring)?.id===schoolId)&&(()=>{
   const service=(target??configuring)!;
   const pages=getPublication(service);
   return <section className="grid gap-3 rounded-xl border border-sky-200 bg-sky-50 p-4">
    <h3 className="text-lg font-bold">{service.kind==="lesson"?"個人レッスンの募集案内":"生徒・保護者に送る募集ページのURL"}</h3>
    {service.kind==="lesson"?<p className="text-sm text-neutral-700">個人レッスンの募集ページ公開は未接続です。この画面では申込導線とプレビューを設計できます。</p>:!pages.length&&<p className="text-sm">未公開</p>}
    {pages.map(page=><div key={page.id} className="grid gap-2">
     <p className="font-medium">{page.title} · {page.status}</p>
     {page.path&&<div className="flex flex-wrap items-center gap-2">
      <a className="break-all underline" href={page.path} target="_blank" rel="noreferrer">{typeof window==="undefined"?page.path:window.location.origin+page.path}</a>
      <button type="button" className={btn} onClick={async()=>{
       try{await navigator.clipboard.writeText(new URL(page.path!,window.location.origin).href);setMessage("募集ページのURLをコピーしました。");}
       catch{setMessage("募集ページを開いてアドレスバーからURLをコピーしてください。");}
      }}>URLをコピー</button>
     </div>}
    </div>)}
    <div className="flex flex-wrap gap-2">
     {target&&<button type="button" className={btn} onClick={()=>setSelection({id:rowKey(service),step:"page"})}>募集ページの下書き・プレビュー</button>}
     <button type="button" className={btn} onClick={()=>onOpenLegacy(service,"page")}>
      {service.kind==="event"||service.kind==="workshop"?"PARARI PAGEの編集・公開設定":"受付・公開設定"}
     </button>
    </div>
   </section>;
  })()}
  {target&&draft&&<details className="rounded-xl border bg-white p-4">
   <summary className="cursor-pointer font-bold">生徒・保護者が見るページとメール</summary>
   <ul className="mt-3 grid gap-2">
    {flowOrder(target,draft,false).flatMap(s=>{
     const entries:{title:string;kind:string}[]=[];
     if(["page","booking","application","testBooking","terms","class","payment"].includes(s))entries.push({title:stepLabel(s,target,draft),kind:"ページ"});
     if(flowNotification(s,draft))entries.push({title:stepLabel(s,target,draft)+"の案内",kind:"メール"});
     return entries.map(entry=><li key={s+":"+entry.kind}>
      <button type="button" className={btn+" text-left"} onClick={()=>{setSelection({id:rowKey(target),step:s});setStepMode("simulate");}}>{entry.kind} · {entry.title} を動作確認</button>
     </li>);
    })}
   </ul>
  </details>}
  {configuring&&<section className="grid gap-3 rounded-xl border border-neutral-200 bg-white p-4">
   <h3 className="text-lg font-bold">最初に申込フローを選びます</h3>
   {configuring.kind==="course"&&configuring.designReady===false&&<div className="grid gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3"><p>このコースには募集条件の新しい設計値がまだ保存されていません。既存の案を引き継いでいる場合も、コース設計で内容を確認して保存するとフロー図に反映されます。</p><button type="button" className={btn+" w-fit"} onClick={()=>onOpenDesign(configuring)}>コース設計で確認する</button></div>}
    <fieldset className="grid gap-2 rounded-xl border border-sky-200 bg-sky-50 p-3">
     <legend className="px-1 font-bold">① 申込の経路</legend>
     {configuring.kind==="course"?<p className="text-sm">{configuring.applicationRoute==="briefing_then_apply"?"体験・説明会を経て申し込む":"募集案内から直接申し込む"} · 設計で設定済み</p>:<><label className="flex min-h-11 items-center gap-3"><input type="radio" name="recruitment-route" checked={!checked.includes("briefing")} onChange={()=>{
      const selected=new Set(checked);selected.delete("booking");selected.delete("briefing");
      setChecked(availableFlowSteps(configuring,false).filter(s=>selected.has(s)));setMessage("");
     }}/><span>直接申し込む</span></label>
     <label className="flex min-h-11 items-center gap-3"><input type="radio" name="recruitment-route" checked={checked.includes("briefing")} onChange={()=>{
      const selected=new Set(checked);selected.add("booking");selected.add("briefing");
      setChecked(availableFlowSteps(configuring,false).filter(s=>selected.has(s)));setMessage("");
     }}/><span>体験・説明会を経て申し込む</span></label></>}
    </fieldset>
    <fieldset className="grid gap-2 rounded-xl border border-sky-200 bg-sky-50 p-3">
     <legend className="px-1 font-bold">② 決済方法</legend>
     {configuring.kind==="course"?<p className="text-sm text-neutral-700">{configuring.paid===false?"無料":configuring.paymentMethods?.[0]==="bank_transfer"?"銀行振込":configuring.paymentMethods?.[0]==="credit_card"?"クレジットカード決済":configuring.paymentMethods?.[0]==="onsite"?"現地払い":"決済方法の確認が必要です"} · コース設計から反映</p>:<>
     <p className="text-sm text-neutral-700">{configuring.paid===true?"料金の受け取り方法を選んでください。":"このサービスは無料設定です。銀行振込・クレジットカード決済を使う場合は、先にサービス設計で料金を設定してください。"}</p>
     {([
      ["local_or_free","現地払い／無料",true],
      ["transfer","銀行振込",configuring.paid!==false],
      ["card","クレジットカード決済",configuring.paid!==false],
     ] as const).map(([value,label,enabled])=><label key={value} className={"flex min-h-11 items-center gap-3"+(enabled?"":" text-neutral-400")}>
      <input type="radio" name="recruitment-payment-choice" disabled={!enabled} checked={paymentChoice===value} onChange={()=>{setPaymentChoice(value);setMessage("");}}/>
      <span>{label}{value==="local_or_free"&&configuring.paid===true?"（当日、会場で受取）":value==="card"?"（PARARI内決済）":""}</span>
     </label>)}
     </>}
    </fieldset>
    <fieldset className="grid gap-2 rounded-xl border border-neutral-200 p-3">
     <legend className="px-1 font-bold">③ 追加する工程</legend>
     <p className="text-sm text-neutral-700">{configuring.kind==="course"?"必須工程は設計から反映されます。運営者の確認など、追加の工程を選べます。":"必要なものだけ選んでください。"}</p>
     <label className="flex min-h-11 items-center gap-3 border-b border-neutral-100 px-1 text-base">
      <input className="h-5 w-5" type="checkbox" checked={checked.includes("test")} disabled={configuring.kind==="course"} onChange={event=>{
       const selected=new Set(checked);
       if(event.target.checked){selected.add("testBooking");selected.add("test");}
       else{selected.delete("testBooking");selected.delete("test");selected.delete("result");}
       setChecked(availableFlowSteps(configuring,false).filter(s=>selected.has(s)));setMessage("");
      }}/>
      テスト
     </label>
     {availableFlowSteps(configuring,false).filter(s=>!["page","booking","briefing","application","testBooking","test","payment","onsite","confirmation"].includes(s)).map(s=>{
      const required=requiredFlowSteps(configuring).includes(s);
      const d=drafts[rowKey(configuring)]??initialFlow(configuring);
      return <label key={s} className="flex min-h-11 items-center gap-3 border-b border-neutral-100 px-1 text-base"><input className="h-5 w-5" type="checkbox" checked={checked.includes(s)} disabled={required} onChange={e=>{const next=e.target.checked?[...checked,s]:checked.filter(x=>x!==s);if(e.target.checked){const available=availableFlowSteps(configuring,false);const position=checked.findIndex(x=>available.indexOf(x)>available.indexOf(s));if(position>=0){next.pop();next.splice(position,0,s);}}setChecked(next);setMessage("");}}/>{stepLabel(s,configuring,d)}{required&&<span className="ml-auto text-sm text-neutral-500">必須</span>}</label>;
     })}
    </fieldset>
    <div className="flex flex-wrap gap-2">{configuring.kind==="course"&&<button type="button" className={btn} disabled={saving} onClick={()=>onOpenDesign(configuring)}>申込方法・決済などをコース設計で変更</button>}<button type="button" className={primary} disabled={saving||!ready} onClick={()=>void saveChecklist()}>{saving?"保存中…":"フロー図を作成・更新する"}</button></div>
  </section>}
  {target&&draft&&<section className="min-w-0 grid gap-4 rounded-2xl border border-neutral-200 bg-white p-4 sm:p-5" aria-label="選択中の募集工程">
   <div className="min-w-0 grid gap-2">
    <div className="flex flex-wrap items-center justify-between gap-2">
     <p className="font-bold">{draft.order?.length?"募集フロー":"標準の申込フロー"}</p>
     <div className="flex flex-wrap gap-2">
      {target.kind!=="membership"&&!draft.order?.length&&<button type="button" className={primary} disabled={saving||!ready} onClick={()=>void saveStandardFlow()}>この流れで保存</button>}
      <button type="button" className={btn} onClick={()=>openChecklist(target)}>流れを変更する</button>
     </div>
    </div>
    <p className="text-sm text-neutral-600">上から順に進みます。工程を開くと設定を編集できます。</p>
    <div className="grid gap-2 rounded-xl border border-neutral-200 bg-white p-3"><p className="font-semibold">画面・案内の色分け</p><div className="flex flex-wrap gap-2">{(["web","email","operator","session","system"] as FlowChannel[]).map(channel=><span key={channel} className={"rounded-full border px-2 py-1 text-xs font-medium "+channelView[channel].color}>{channelView[channel].label}</span>)}</div></div>
   <ol className="grid gap-3" aria-label="募集案内から参加までの流れ">
     {flowOrder(target,draft,false).map((s,i,order)=>{
      const {actor,action}=flowActions[s];
      const appearance=flowActors[actor];
      const expanded=selection?.id===rowKey(target)&&selection?.step===s;
      const simulationResult=simulationResults[rowKey(target)+":"+s];
      const notification=flowNotification(s,draft);
      const channels=flowChannels(s,draft);
       const primaryChannel=channels[0];
      const nextFlowStep=order[i+1];
      const applicantValues=simulationResults[rowKey(target)+":application"]?.values;
      const previouslySelectedClass=simulationResults[rowKey(target)+":class"]?.className;
      const materialLocation=materialLocations[s];
      const stepConfig=draft.config?.[s]??{};
      const materialSummary=s==="terms"?(draft.terms.trim()?"規約本文を設定済み":"規約本文が未入力"):stepConfig.resourceTitle||(stepConfig.resourceUrl?"資料リンクを設定済み":stepConfig.body||draft.notes[s]?"案内文を設定済み":"まだ資料・案内を設定していません");
      return <li key={s} className="grid gap-2">
       {i>0&&<span aria-hidden="true" className="pl-4 text-neutral-500">↓</span>}
       <div className={"rounded-xl border-2 border-l-8 "+appearance.color+" "+channelView[primaryChannel].rail+(expanded?" ring-2 ring-sky-700 ring-offset-2":"")}>
        <button type="button" draggable={!saving} aria-expanded={expanded} aria-controls={expanded?"class-flow-step-editor":undefined} disabled={saving}
         onDragStart={e=>{e.dataTransfer.effectAllowed="move";e.dataTransfer.setData("text/plain",s);setDrag({row:rowKey(target),step:s});}}
         onDragEnd={()=>setDrag(null)}
         onDragOver={e=>{if(drag?.row===rowKey(target)){e.preventDefault();e.dataTransfer.dropEffect="move";}}}
         onDrop={e=>{e.preventDefault();if(!saving&&drag?.row===rowKey(target))void reorder(target,drag.step,s);setDrag(null);}}
         onClick={()=>{setSelection({id:rowKey(target),step:s});setStepMode("simulate");}}
         className="flex w-full cursor-grab items-center justify-between gap-3 p-3 text-left active:cursor-grabbing">
         <span className="grid gap-1">
          <span className="text-xs font-medium">{appearance.label}</span>
          <span className="flex flex-wrap gap-1">{channels.map(channel=><span key={channel} className={"rounded-full border px-2 py-0.5 text-xs font-medium "+channelView[channel].color}>{channelView[channel].label}</span>)}</span>
          <span className="font-semibold">{stepLabel(s,target,draft)}</span>
          <span className="text-sm">{action}</span>
           {s==="payment"&&<span className="text-sm font-medium">支払方法：{draft.config?.payment?.method==="transfer"?"銀行振込":draft.config?.payment?.method==="parari"?"クレジットカード決済":"未設定"}</span>}
           {s==="onsite"&&<span className="text-sm font-medium">支払方法：現地払い</span>}
           {simulationResult&&<span className="text-sm font-semibold text-emerald-800">動作確認済み · {simulationResult.applicantName||simulationResult.className||simulationResult.summary}</span>}
         </span>
         <span className="grid shrink-0 justify-items-end gap-1 text-sm"><span aria-hidden="true" className="text-lg leading-none">⠿</span><span className="text-xs">ドラッグで移動</span><span>{expanded?(stepMode==="simulate"?"動作確認中":"編集中"):"動作確認"}</span></span>
        </button>
        {materialLocation&&<div className="mx-3 mb-3 grid gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
         <div><p className="font-semibold">案内・資料の差し込み場所：{materialLocation}</p><p>{materialSummary}</p></div>
         <button type="button" className="min-h-10 rounded-lg border border-amber-300 bg-white px-3 py-2 font-medium" onClick={()=>{setSelection({id:rowKey(target),step:s});setStepMode("edit");}}>ここに入れる案内を編集</button>
        </div>}
        {expanded&&<div id="class-flow-step-editor" className="grid gap-3 rounded-b-xl border-t border-neutral-200 bg-white p-3 text-neutral-950 sm:p-4">
         <div className="flex flex-wrap gap-2">
          <button type="button" className={btn+" disabled:opacity-30"} disabled={saving||i===0} onClick={()=>void reorder(target,s,order[i-1])}>↑ 上へ</button>
          <button type="button" className={btn+" disabled:opacity-30"} disabled={saving||i===order.length-1} onClick={()=>void reorder(target,s,order[i+1])}>↓ 下へ</button>
         </div>
   {stepMode==="edit"&&target.kind!=="membership"&&step==="page"&&<div className="grid gap-2 text-base"><p>参加資格：{draft.audience==="members_only"?"事業への入会者限定":"一般の方も参加可能"}</p>{target.priceText&&<p>設計で決めた料金：{target.priceText}</p>}<button type="button" className={btn+" w-fit"} onClick={()=>onOpenDesign(target)}>設計で変更する</button></div>}
   {stepMode==="edit"&&editCourseDesignStep&&<div className="grid gap-2 rounded-lg border border-sky-200 bg-sky-50 p-3"><p>申込条件・規約・開催クラスはコース設計を正本として表示しています。変更すると募集フローにも反映されます。</p><button type="button" className={btn+" w-fit"} onClick={()=>onOpenDesign(target)}>コース設計で編集</button></div>}
   {stepMode==="edit"&&step==="booking"&&<>
     {bookingSettings}
     <ClassRecruitmentMailPreview data={mailPreview} serviceKey={(target.kind==="course"?"product":target.kind==="lesson"?"lesson":"event")+":"+target.id} kind="booking"/>
   </>}
   {stepMode==="edit"&&step==="confirmation"&&target.kind!=="membership"&&<ClassRecruitmentMailPreview data={mailPreview}
     serviceKey={(target.kind==="course"?"product":target.kind==="lesson"?"lesson":"event")+":"+target.id} kind="confirmation"/>}
   {stepMode==="simulate"?<ClassRecruitmentStepSimulator key={rowKey(target)+":"+step+":sim"} step={step} target={target} draft={draft} result={simulationResults[rowKey(target)+":"+step]} applicantValues={applicantValues} initialClassName={previouslySelectedClass} nextStep={nextFlowStep} onComplete={result=>setSimulationResults(old=>({...old,[rowKey(target)+":"+step]:result}))} onReset={()=>setSimulationResults(old=>Object.fromEntries(Object.entries(old).filter(([key])=>!key.startsWith(rowKey(target)+":"))))} onNavigate={nextStep=>{setSelection({id:rowKey(target),step:nextStep});setStepMode("simulate");}}/>:<>
    {!editCourseDesignStep&&<ClassRecruitmentStepEditor key={rowKey(target)+":"+step+":edit"} step={step} target={target} draft={draft} onChange={update} onCommon={()=>openChecklist(shared)}/>}
    {step!=="common"&&!editCourseDesignStep&&<div className="flex flex-wrap gap-2"><button type="button" className={primary} disabled={saving} onClick={()=>void save()}>{saving?"保存中…":"変更を保存して動作確認へ戻る"}</button></div>}
    {step==="page"&&<details className="rounded-lg border p-3"><summary className="min-h-11 cursor-pointer py-2 text-base font-medium">募集内容を改善する（16項目）</summary><ClassSalesPanel key={rowKey(target)+":sales"} schoolId={schoolId} answers={emptySalesAnswers} revision={0} onSaved={()=>{}} draftKey={"class-page-sales:"+schoolId+":"+rowKey(target)} pageTitle={target.title}/></details>}
    {!preview&&target.kind==="course"&&step==="page"&&<button type="button" className={btn+" w-fit"} onClick={()=>onOpenLegacy(target,step)}>実際の受付設定を開く</button>}
    {target.kind!=="lesson"&&step!=="common"&&(target.kind!=="membership"||target.id===schoolId)&&(preview||target.kind!=="course"||step!=="page")&&<details className="text-sm text-neutral-600"><summary className="min-h-11 cursor-pointer py-2">{step==="page"?"既存ページの編集・公開設定":"移行前の設定を確認する"}</summary><button type="button" className={btn} onClick={()=>onOpenLegacy(target,step)}>既存の設定を開く</button></details>}
   </>}
        </div>}
       </div>
       {notification&&<div className="ml-4 grid gap-2 rounded-lg border border-l-8 border-amber-700 border-l-amber-700 bg-amber-50 p-3 text-sm text-amber-950">
        <p className="font-semibold">メール · 生徒・保護者に届く案内</p>
        <p>PARARIから送る設計です：{notification}</p>
        <button type="button" className="min-h-10 w-fit rounded-lg border border-amber-300 bg-white px-3 py-2 font-medium" onClick={()=>{setSelection({id:rowKey(target),step:s});setStepMode("edit");}}>メール文面を編集</button>
       </div>}
      </li>;
     })}
     <li className="grid gap-2">
      <span aria-hidden="true" className="pl-4 text-neutral-500">↓</span>
      <div className={"rounded-xl border p-3 "+flowActors.student.color}>
       <p className="text-xs font-medium">{flowActors.student.label}</p>
       <p className="font-semibold">{target.kind==="membership"?"入会後の案内を確認する":"日時・場所を確認して参加する"}</p>
      </div>
     </li>
    </ol>
   </div>
  </section>}
  {message&&<p role="status" className="rounded-lg bg-neutral-50 p-3 text-base">{message}</p>}
 </section>;
}
