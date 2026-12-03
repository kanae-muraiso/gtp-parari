"use client";
import {useState} from "react";
import {applicationFields} from "@/lib/classBriefingWorkflow";
import {flowFieldIds,formRules,type StepConfig,type FlowStep,type FlowDraft,type FlowTarget,type FieldRule} from "@/lib/classRecruitmentFlowDesign";
const field="min-h-11 w-full min-w-0 rounded-lg border border-neutral-300 bg-white px-3 py-2 text-base";
type Props={step:FlowStep;target:FlowTarget;draft:FlowDraft;onChange:(patch:Partial<FlowDraft>)=>void;onCommon:()=>void};
export default function ClassRecruitmentStepEditor({step,target,draft,onChange,onCommon}:Props){
 const c=draft.config?.[step]??{};
 const [simulationValues,setSimulationValues]=useState<Record<string,string>>({});
 const [simulationClass,setSimulationClass]=useState("");
 const [simulationResult,setSimulationResult]=useState<{values:Record<string,string>;className:string}|null>(null);
 const set=(patch:StepConfig)=>onChange({config:{...draft.config,[step]:{...c,...patch}}});
 const text=(key:"title"|"subject"|"location"|"url",label:string,placeholder="")=><label className="grid gap-1 text-base">{label}<input className={field} value={c[key]??""} placeholder={placeholder} maxLength={key==="url"?2000:300} onChange={e=>set({[key]:e.target.value})}/></label>;
 const area=(label:string)=><label className="grid gap-1 text-base">{label}<textarea className={field} rows={3} maxLength={4000} value={c.body??draft.notes[step]??""} onChange={e=>set({body:e.target.value})}/></label>;
 const select=(key:"mode"|"method",label:string,options:[string,string][],fallback:string)=><label className="grid gap-1 text-base">{label}<select className={field} value={c[key]??fallback} onChange={e=>set({[key]:e.target.value})}>{options.map(([id,title])=><option key={id} value={id}>{title}</option>)}</select></label>;
 const number=(key:"duration"|"maxScore"|"passScore"|"capacity",label:string,min:number,max:number)=><label className="grid gap-1 text-base">{label}<input className={field} type="number" min={min} max={max} step={1} value={c[key]??""} onChange={e=>set({[key]:e.target.value===""?undefined:Number(e.target.value)})}/></label>;
 const notify=<label className="flex min-h-11 items-center gap-2 text-base"><input type="checkbox" checked={c.notify??true} onChange={e=>set({notify:e.target.checked})}/> 結果・案内の通知を送る（設計案）</label>;
 const emailDefaults = {
  result: ["テスト結果のご案内", "{%宛名} 様\n{%サービス名}のテスト結果をご確認ください。\n{%手続きURL}"],
  approval: ["承認後のお手続き", "{%宛名} 様\n{%サービス名}へのお申し込みを承認しました。\n次のリンクからお手続きください。\n{%手続きURL}"],
  confirmation: ["受付確定のご案内", "{%宛名} 様\n{%サービス名}の受付が確定しました。\n参加のご案内をご確認ください。\n{%手続きURL}"],
 };
 const emailStep=step==="result"||step==="approval"||step==="confirmation"?step:null;
 const defaultEmail=emailStep?emailDefaults[emailStep]:null;
 const emailBody=c.body??draft.notes[step]??"";
 const templateVariables=["宛名","生徒名","保護者名","サービス名","手続きURL"];
 const simulationClasses=target.classNames?.length?target.classNames:[target.title];
 const renderSimulationTemplate=(value:string,values:Record<string,string>,className:string)=>value.replace(/\{%([^}]+)\}/g,(token,key:string)=>{
  const replacements:Record<string,string>={
   "宛名":values.guardianName||values.name||"",
   "生徒名":values.name||"",
   "保護者名":values.guardianName||values.name||"",
   "サービス名":className&&className!==target.title?target.title+" / "+className:target.title,
   "手続きURL":"シミュレーションのため発行なし",
  };
  return Object.prototype.hasOwnProperty.call(replacements,key)?replacements[key]:token;
 });
 const email=defaultEmail&&c.notify!==false&&<div className="grid gap-3 rounded-lg border border-violet-200 bg-violet-50 p-3">
  <h4 className="font-semibold">案内メール（設計案）</h4>
  <label className="grid gap-1">文面<select className={field} value={c.method==="email_custom"||c.method!=="email_standard"&&Boolean(c.body||c.subject)?"custom":"standard"} onChange={e=>{
   if(e.target.value==="standard")set({method:"email_standard"});
   else set({method:"email_custom",subject:c.subject??defaultEmail[0],body:c.body??draft.notes[step]??defaultEmail[1]});
  }}><option value="standard">標準を使う</option><option value="custom">標準をもとに編集する</option></select></label>
  {(c.method==="email_custom"||c.method!=="email_standard"&&Boolean(c.body||c.subject))&&<>
   {text("subject","件名")}{area("本文")}
   <label className="grid gap-1">本文に差し込み項目を追加<select className={field} value="" onChange={e=>{
    const token=e.target.value;
    if(token&&emailBody.length+token.length<=4000)set({body:emailBody+token});
   }}><option value="">差し込み項目を選ぶ</option>{templateVariables.map(key=><option key={key} value={"{%"+key+"}"}>{key}</option>)}</select></label>
  </>}
  <details className="rounded-lg border bg-white p-3">
   <summary className="cursor-pointer font-medium">メールの差し込み項目</summary>
   <p className="mt-2 font-semibold">{c.method==="email_standard"?defaultEmail[0]:c.subject??defaultEmail[0]}</p>
   <p className="whitespace-pre-wrap break-words">{c.method==="email_standard"?defaultEmail[1]:c.body??draft.notes[step]??defaultEmail[1]}</p>
   <p className="mt-2 text-sm text-neutral-600">申込者名はここでは仮置きしません。申込シミュレーションで実際に入力してから、入力値を反映したメール文面を確認できます。</p>
  </details>
 </div>;
 const applicant=target.audience??c.audience??"adult";
 const rules=formRules(c,applicant);
 const form=<div className="grid gap-3">
  {target.audience?<p className="text-base">設計で決めた対象：{target.audience==="minor"?"未成年":"成人"}</p>:<label className="grid gap-1 text-base">申込者の対象<select className={field} value={applicant} onChange={e=>set({audience:e.target.value as "adult"|"minor"})}><option value="adult">成人向け</option><option value="minor">未成年向け</option></select></label>}
  <div className="grid gap-2"><p className="font-bold">申込フォームの項目</p>{flowFieldIds.filter(key=>applicant==="minor"||!key.startsWith("guardian")).map(key=>{
   const fixed=key==="name"||key==="email"||applicant==="minor"&&key.startsWith("guardian");
   return <label key={key} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-center gap-2 border-b border-neutral-100 py-1 text-base"><span>{applicationFields[key]}</span><select aria-label={applicationFields[key]+"の入力設定"} className={field} value={rules[key]} disabled={fixed} onChange={e=>set({rules:{...rules,[key]:e.target.value as FieldRule}})}><option value="required">必須</option><option value="optional">任意</option><option value="hidden">表示しない</option></select></label>;
  })}</div>
  <details className="rounded-lg border border-emerald-200 bg-emerald-50/60 p-3" open>
   <summary className="min-h-11 cursor-pointer py-2 font-semibold">申込フォームを操作して、完了画面までシミュレーション</summary>
   <div className="grid gap-3 pt-3">
    <p className="text-sm text-neutral-700">入力した内容だけを使って画面を切り替えます。申込記録の保存、メール送信、決済は行いません。</p>
    {simulationResult? <section className="grid gap-3 rounded-lg border border-emerald-300 bg-white p-4" aria-live="polite">
     <div><p className="text-sm font-semibold text-emerald-800">申込完了画面（シミュレーション）</p><h4 className="mt-1 text-xl font-bold">{simulationResult.values.name||simulationResult.values.guardianName||"申込者"} 様、お申し込みを受け付けました。</h4></div>
     <dl className="grid gap-2 text-base sm:grid-cols-2"><div><dt className="font-semibold">お申し込み</dt><dd>{target.title}</dd></div><div><dt className="font-semibold">希望するクラス</dt><dd>{simulationResult.className}</dd></div>{target.priceText&&<div><dt className="font-semibold">料金</dt><dd>{target.priceText}</dd></div>}<div><dt className="font-semibold">申込者</dt><dd>{simulationResult.values.name||"未入力"}</dd></div>{simulationResult.values.email&&<div><dt className="font-semibold">メールアドレス</dt><dd>{simulationResult.values.email}</dd></div>}{simulationResult.values.guardianName&&<div><dt className="font-semibold">保護者</dt><dd>{simulationResult.values.guardianName}</dd></div>}</dl>
     {draft.config?.confirmation?.notify!==false&&<div className="grid gap-2 rounded-lg border border-violet-200 bg-violet-50 p-3"><h5 className="font-semibold">受付メールの内容（送信しません）</h5><p className="font-semibold">宛先：{simulationResult.values.guardianEmail||simulationResult.values.email||"入力されたメールアドレス"}</p><p className="font-semibold">{renderSimulationTemplate(draft.config?.confirmation?.method==="email_standard"?emailDefaults.confirmation[0]:draft.config?.confirmation?.subject??emailDefaults.confirmation[0],simulationResult.values,simulationResult.className)}</p><p className="whitespace-pre-wrap break-words">{renderSimulationTemplate(draft.config?.confirmation?.method==="email_standard"?emailDefaults.confirmation[1]:draft.config?.confirmation?.body??draft.notes.confirmation??emailDefaults.confirmation[1],simulationResult.values,simulationResult.className)}</p></div>}
     <div className="flex flex-wrap gap-2"><button type="button" className={field+" w-fit"} onClick={()=>setSimulationResult(null)}>入力内容を修正する</button><button type="button" className={field+" w-fit"} onClick={()=>{setSimulationResult(null);setSimulationValues({});setSimulationClass("");}}>入力を消して最初から試す</button></div>
     <p className="text-sm text-neutral-600">この結果はこの画面だけのシミュレーションです。申込記録やメールは作成していません。</p>
    </section> : <form className="grid gap-3" onSubmit={event=>{event.preventDefault();setSimulationResult({values:{...simulationValues},className:simulationClass});}}>
     <label className="grid gap-1 text-base">申し込むクラス（必須）<select className={field} required value={simulationClass} onChange={event=>setSimulationClass(event.target.value)}><option value="">クラスを選んでください</option>{simulationClasses.map((name,index)=><option key={name+index} value={name}>{name}</option>)}</select></label>
     {flowFieldIds.filter(key=>rules[key]!=="hidden"&&(applicant==="minor"||!key.startsWith("guardian"))).map(key=><label key={key} className="grid gap-1 text-base">{applicationFields[key]}{rules[key]==="required"?"（必須）":"（任意）"}<input className={field} type={key==="email"||key==="guardianEmail"?"email":key==="phone"||key==="guardianPhone"?"tel":"text"} required={rules[key]==="required"} maxLength={300} value={simulationValues[key]??""} onChange={event=>{setSimulationValues(values=>({...values,[key]:event.target.value}));setSimulationResult(null);}} /></label>)}
     {(c.body??draft.notes[step])&&<p className="whitespace-pre-wrap rounded-lg bg-white p-3 text-base">{c.body??draft.notes[step]}</p>}
     <button type="submit" className="min-h-11 w-fit rounded-lg bg-emerald-800 px-4 py-2 text-base font-semibold text-white">申込ボタンを押して結果を確認</button>
     <p className="text-sm text-neutral-600">氏名・連絡先などを入力できます。送信先・データ保存先はなく、実申込は発生しません。</p>
    </form>}
   </div>
  </details>
 </div>;
 const reservation=<>
  {select("mode","予約方法",[["manual","運営者と個別調整"],["scheduled","候補日時を指定"]],"manual")}
  {c.mode==="scheduled"&&<div className="grid gap-2 sm:grid-cols-2"><label className="grid gap-1">候補日<input className={field} type="date" value={c.date??""} onChange={e=>set({date:e.target.value})}/></label><label className="grid gap-1">開始時刻<input className={field} type="time" value={c.time??""} onChange={e=>set({time:e.target.value})}/></label></div>}
  {text("location","会場・実施場所")}
  {area("予約時の案内（任意）")}
 </>;
 if(step==="common")return <div className="grid gap-2"><p>事業共通の入会手続きを利用します。入会済みの場合は繰り返さない設計です。</p><button type="button" className={field+" w-fit"} onClick={onCommon}>共通の入会手続きを開く</button></div>;
 if(step==="page")return <>{text("title","ページのタイトル")}{area("紹介文")}{select("mode","募集ページの構成",[["service","サービス紹介と申込ボタン"],["page","PARARI PAGEの紹介と申込ボタン"]],"service")}
  <details className="rounded-lg border p-3"><summary className="min-h-11 cursor-pointer py-2 font-medium">プレビュー</summary><div className="grid gap-3 rounded-lg bg-neutral-50 p-4">
   <h4 className="text-xl font-bold">{c.title?.trim()||target.title}</h4>
   <p className="whitespace-pre-wrap break-words text-base">{c.body??draft.notes[step]??""}</p>
   {target.priceText&&<p className="font-medium">{target.priceText}</p>}
   {target.classNames?.map((name,i)=><p key={i}>{name}</p>)}
   <button type="button" disabled className="min-h-11 rounded-lg bg-emerald-800 px-3 py-2 font-medium text-white opacity-70">申し込む</button>
   <p className="text-sm text-neutral-600">設計確認用です。実際の申込・公開は行いません。</p>
  </div></details>
  <p className="text-sm text-neutral-600">料金・開催枠は設計から引き継ぎます。新しい導線の公開は未接続です。既存ページの編集・公開設定は下から確認できます。</p></>;
 if(step==="application")return <>{form}{area("申込時の補足案内（任意）")}</>;
 if(step==="booking"||step==="testBooking")return <>{reservation}{form}</>;
 if(step==="briefing"||step==="test")return <>
  {select("method","実施方法",[["onsite","対面"],["online","オンライン"],["hybrid","対面・オンライン"]],"onsite")}
  {text("location","実施場所・接続案内")}{number("duration","所要時間（分）",1,480)}
  {area(step==="test"?"テストの内容・実施方法":"説明会・体験の内容")}
 </>;
 if(step==="result")return <>
  {select("mode","合否の判定方法",[["manual","運営者が合否を記録"],["score","点数を基準に判定"]],"manual")}
  {c.mode==="score"&&<div className="grid grid-cols-2 gap-2">{number("maxScore","満点",1,1000000)}{number("passScore","合格点",0,c.maxScore??1000000)}</div>}
  {notify}{email}
 </>;
 if(step==="approval")return <><p className="text-base">運営者が申込内容を確認し、承認・保留・不承認を記録します。</p>{select("mode","確認方法",[["review","申込内容を確認"],["interview","面談して確認"]],"review")}{notify}{email}</>;
 if(step==="terms")return <><label className="grid gap-1 text-base">同意する規約<textarea className={field} rows={5} maxLength={8000} value={draft.terms} onChange={e=>onChange({terms:e.target.value})}/></label><p className="text-base">申込者の同意を必須にします。</p></>;
 if(step==="class")return <>{select("mode","開催枠の選択方法",[["choose","申込者が選択"],["assigned","運営者が指定"]],"choose")}<div className="grid gap-1"><strong>設計済みの開催枠</strong>{target.classNames?.map((name,i)=><p key={i}>{name}</p>)}{!target.classNames?.length&&<p>開催枠を設計で追加してください。</p>}</div>{area("選択時の案内（任意）")}</>;
 if(step==="payment"||step==="onsite")return <>
  <p className="text-base font-medium">設計済みの料金：{target.priceText??"未設定"}</p>
  {step==="payment"?select("method","決済方法",[["parari","PARARI内決済（接続予定）"],["external","外部決済URL"],["transfer","銀行振込"]],"parari"):select("method","当日の支払方法",[["cash","現金"],["card","カード等の現地決済"]],"cash")}
  {step==="payment"&&c.method==="external"&&text("url","決済ページURL","https://")}
  {area("支払い案内（任意）")}
 </>;
 if(step==="confirmation")return <><p className="text-base">選択した必要手続きがすべて完了した時点で確定する設計です。</p>{notify}{email}</>;
 return <p>参加資格は設計画面から引き継ぎます。</p>;
}
