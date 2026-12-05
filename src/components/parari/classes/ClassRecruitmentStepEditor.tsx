"use client";
import {applicationFields} from "@/lib/classBriefingWorkflow";
import {flowFieldIds,formRules,type StepConfig,type FlowStep,type FlowDraft,type FlowTarget,type FieldRule} from "@/lib/classRecruitmentFlowDesign";
const field="min-h-11 w-full min-w-0 rounded-lg border border-neutral-300 bg-white px-3 py-2 text-base";
type Props={step:FlowStep;target:FlowTarget;draft:FlowDraft;onChange:(patch:Partial<FlowDraft>)=>void;onCommon:()=>void};
export default function ClassRecruitmentStepEditor({step,target,draft,onChange,onCommon}:Props){
 const c=draft.config?.[step]??{};
 const set=(patch:StepConfig)=>onChange({config:{...draft.config,[step]:{...c,...patch}}});
 const text=(key:"title"|"subject"|"resourceTitle"|"resourceUrl"|"location"|"url",label:string,placeholder="")=><label className="grid gap-1 text-base">{label}<input className={field} value={c[key]??""} placeholder={placeholder} maxLength={key==="url"||key==="resourceUrl"?2000:300} onChange={e=>set({[key]:e.target.value})}/></label>;
 const area=(label:string)=><label className="grid gap-1 text-base">{label}<textarea className={field} rows={3} maxLength={4000} value={c.body??draft.notes[step]??""} onChange={e=>set({body:e.target.value})}/></label>;
 const resourceLabels:Partial<Record<FlowStep,string>>={page:"募集ページに載せる資料・参加案内",terms:"規約全文・補足資料",booking:"予約時に見せる事前案内・持ち物",testBooking:"テスト予約時の事前案内",briefing:"説明会・体験で使う資料",application:"申込時の補足案内・提出書類",test:"テスト中に参照する資料",result:"結果と一緒に送る資料",approval:"承認後に案内する資料・必要書類",class:"開催枠の案内",payment:"支払い方法・振込案内",confirmation:"受付確定後に送る参加案内・持ち物",onsite:"当日に見せる案内"};
 const resourceLabel=resourceLabels[step];
 const resource=resourceLabel&&<section className="grid gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3"><h4 className="font-semibold">案内・資料の差し込み場所</h4><p className="text-sm text-neutral-700">{resourceLabel}を、この工程の画面または案内に表示します。</p>{text("resourceTitle","資料名・案内の見出し")}{text("resourceUrl","資料のURL（任意）","https://")}</section>;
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
  <p className="text-sm text-neutral-700">ここでは申込項目と必須・任意・非表示を設定します。申込者としての入力と結果確認は「動作確認」で行います。</p>
  {target.audience?<p className="text-base">設計で決めた対象：{target.audience==="minor"?"未成年":"成人"}</p>:<label className="grid gap-1 text-base">申込者の対象<select className={field} value={applicant} onChange={e=>set({audience:e.target.value as "adult"|"minor"})}><option value="adult">成人向け</option><option value="minor">未成年向け</option></select></label>}
  <div className="grid gap-2"><p className="font-bold">申込フォームの項目</p>{flowFieldIds.filter(key=>applicant==="minor"||!key.startsWith("guardian")).map(key=>{
   const fixed=key==="name"||key==="email"||applicant==="minor"&&key.startsWith("guardian");
   return <label key={key} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-center gap-2 border-b border-neutral-100 py-1 text-base"><span>{applicationFields[key]}</span><select aria-label={applicationFields[key]+"の入力設定"} className={field} value={rules[key]} disabled={fixed} onChange={e=>set({rules:{...rules,[key]:e.target.value as FieldRule}})}><option value="required">必須</option><option value="optional">任意</option><option value="hidden">表示しない</option></select></label>;
  })}</div>
 </div>;
 const reservation=<>
  {select("mode","予約方法",[["manual","運営者と個別調整"],["scheduled","候補日時を指定"]],"manual")}
  {c.mode==="scheduled"&&<div className="grid gap-2 sm:grid-cols-2"><label className="grid gap-1">候補日<input className={field} type="date" value={c.date??""} onChange={e=>set({date:e.target.value})}/></label><label className="grid gap-1">開始時刻<input className={field} type="time" value={c.time??""} onChange={e=>set({time:e.target.value})}/></label></div>}
  {text("location","会場・実施場所")}
  {area("予約時の案内（任意）")}
 </>;
 if(step==="common")return <div className="grid gap-2"><p>事業共通の入会手続きを利用します。入会済みの場合は繰り返さない設計です。</p><button type="button" className={field+" w-fit"} onClick={onCommon}>共通の入会手続きを開く</button></div>;
 if(step==="page"&&target.kind==="membership")return <>{text("title","ページのタイトル")}{area("紹介文")}<div className="rounded-lg border bg-neutral-50 p-3"><h4 className="font-bold">{c.title?.trim()||target.title}</h4><p className="mt-2 whitespace-pre-wrap">{c.body??draft.notes.page??""}</p><p className="mt-2 text-sm text-neutral-600">設計確認用です。実際の申込・公開は行いません。</p></div>{resource}</>;
 if(step==="page")return <section className="grid gap-3 rounded-lg border border-sky-200 bg-sky-50 p-3">
  <h4 className="font-semibold">サービス設計の説明を募集ページに表示</h4>
  <div className="rounded-lg bg-white p-3"><h5 className="font-bold">{target.title}</h5>
   <p className="mt-2 whitespace-pre-wrap break-words">{target.description?.trim()||"サービス設計に説明文を入力すると、ここに表示されます。"}</p>
   {target.participationGuide&&<p className="mt-2 whitespace-pre-wrap break-words">{target.participationGuide}</p>}
   {target.participationSchedule?.length ? <div className="mt-2 grid gap-1"><strong>日時・時間帯</strong>{target.participationSchedule.map((item,i)=><p key={i}>{item}</p>)}</div> : null}
   {target.priceText&&<p className="mt-2 font-medium">{target.priceText}</p>}
   {target.classNames?.map((name,i)=><p key={i}>{name}</p>)}
  </div>
  <p className="text-sm text-neutral-700">この説明文はコース／イベントのサービス設計を正本として、事業紹介ページと申込者向け募集ページで共通に使います。文面は上の「設計で変更する」から編集できます。</p>
  {resource}
 </section>;
 if(step==="application")return <>{form}{area("申込時の補足案内（任意）")}{resource}</>;
 if(step==="booking"||step==="testBooking")return <>{reservation}{form}{resource}</>;
 if(step==="briefing"||step==="test")return <>
  {select("method","実施方法",[["onsite","対面"],["online","オンライン"],["hybrid","対面・オンライン"]],"onsite")}
  {text("location","実施場所・接続案内")}{number("duration","所要時間（分）",1,480)}
  {area(step==="test"?"テストの内容・実施方法":"説明会・体験の内容")}{resource}
 </>;
 if(step==="result")return <>
  {select("mode","合否の判定方法",[["manual","運営者が合否を記録"],["score","点数を基準に判定"]],"manual")}
  {c.mode==="score"&&<div className="grid grid-cols-2 gap-2">{number("maxScore","満点",1,1000000)}{number("passScore","合格点",0,c.maxScore??1000000)}</div>}
  {notify}{email}{resource}
 </>;
 if(step==="approval")return <><p className="text-base">運営者が申込内容を確認し、承認・保留・不承認を記録します。</p>{select("mode","確認方法",[["review","申込内容を確認"],["interview","面談して確認"]],"review")}{notify}{email}{resource}</>;
 if(step==="terms")return <><label className="grid gap-1 text-base">申込者に読んでもらう規約本文<textarea className={field} rows={5} maxLength={8000} value={draft.terms} onChange={e=>onChange({terms:e.target.value})}/></label><p className="text-base">この規約は申込中のWeb画面に表示し、申込者が同意してから次へ進む設計です。</p>{resource}</>;
 if(step==="class")return <>{select("mode","開催枠の選択方法",[["choose","申込者が選択"],["assigned","運営者が指定"]],"choose")}<div className="grid gap-1"><strong>設計済みの開催枠</strong>{target.classNames?.map((name,i)=><p key={i}>{name}</p>)}{!target.classNames?.length&&<p>開催枠を設計で追加してください。</p>}</div>{area("選択時の案内（任意）")}{resource}</>;
 if(step==="payment"||step==="onsite")return <>
  <p className="text-base font-medium">設計済みの料金：{target.priceText??"未設定"}</p>
  {step==="payment"?select("method","決済方法",[["parari","クレジットカード決済（PARARI内・接続予定）"],["external","外部決済URL"],["transfer","銀行振込"]],"parari"):select("method","当日の支払方法",[["cash","現金"],["card","カード等の現地決済"]],"cash")}
  {step==="payment"&&c.method==="external"&&text("url","決済ページURL","https://")}
  {area("支払い案内・振込先の説明（任意）")}{resource}
 </>;
 if(step==="confirmation")return <><p className="text-base">選択した必要手続きがすべて完了した時点で確定する設計です。</p>{notify}{email}{resource}</>;
 return <p>参加資格は設計画面から引き継ぎます。</p>;
}
