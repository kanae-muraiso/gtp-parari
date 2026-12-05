"use client";

import { useState } from "react";
import { applicationFields } from "@/lib/classBriefingWorkflow";
import { flowFieldIds, flowOrder, formRules, type FlowDraft, type FlowStep, type FlowTarget } from "@/lib/classRecruitmentFlowDesign";

export type ClassRecruitmentSimulationResult = {
  summary: string;
  applicantName?: string;
  className?: string;
  values?: Record<string, string>;
};

type Props = {
  step: FlowStep;
  target: FlowTarget;
  draft: FlowDraft;
  result?: ClassRecruitmentSimulationResult;
  applicantValues?: Record<string, string>;
  initialClassName?: string;
  nextStep?: FlowStep;
  onComplete: (result: ClassRecruitmentSimulationResult) => void;
  onReset: () => void;
  onNavigate: (step: FlowStep) => void;
};

const control = "min-h-11 w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-base";
const button = "min-h-11 rounded-lg border border-neutral-300 bg-white px-4 py-2 text-base font-medium";

const emailDefaults = {
  result: ["テスト結果のご案内", "{%宛名} 様\n{%サービス名}のテスト結果をご確認ください。"],
  approval: ["承認後のお手続き", "{%宛名} 様\n{%サービス名}へのお申し込みを承認しました。"],
  confirmation: ["受付確定のご案内", "{%宛名} 様\n{%サービス名}の受付が確定しました。\n参加のご案内をご確認ください。"],
} as const;

export default function ClassRecruitmentStepSimulator({ step, target, draft, result, applicantValues, initialClassName, nextStep, onComplete, onReset, onNavigate }: Props) {
  const [values, setValues] = useState<Record<string, string>>(applicantValues ?? {});
  const [className, setClassName] = useState(initialClassName ?? "");
  const [agreed, setAgreed] = useState(false);
  const config = draft.config?.[step] ?? {};
  let resourceHref: string | null = null;
  try { const url = new URL(config.resourceUrl ?? ""); if (url.protocol === "https:" && !url.username && !url.password) resourceHref = url.href; } catch {}
  const resourceLink = resourceHref && <a className="w-fit text-sky-800 underline" href={resourceHref} target="_blank" rel="noreferrer">{config.resourceTitle || "案内・資料を開く"}</a>;
  const mailConfig = step === "application" ? draft.config?.confirmation ?? {} : config;
  const audience = target.audience ?? config.audience ?? "adult";
  const rules = formRules(config, audience);
  const classes = target.classNames?.length ? target.classNames : [target.title];
  const order=flowOrder(target,draft,false);
  const testSkipIndex=order.findIndex(item=>item==="result");
  const afterOptionalTest=order.slice(testSkipIndex>=0?testSkipIndex+1:order.indexOf("test")+1)
    .find(item=>!(["testBooking","test","result"] as FlowStep[]).includes(item))??"confirmation";
  const label = step === "application" ? "申込" : step === "booking" ? "説明会予約" : step === "testBooking" ? target.testPolicy==="optional"?"希望者のテスト申込":"テスト申込" : step;
  const renderValues = result?.values ?? applicantValues ?? values;
  const resetSimulation = () => {
    setValues({});
    setClassName("");
    setAgreed(false);
    onReset();
  };
  const complete = (summary: string, extra: Partial<ClassRecruitmentSimulationResult> = {}) =>
    onComplete({ summary, ...extra });
  const render = (template: string) => template.replace(/\{%([^}]+)\}/g, (_token, key: string) => {
    const map: Record<string, string> = {
      "宛名": renderValues.guardianName || renderValues.name || "",
      "生徒名": renderValues.name || "",
      "保護者名": renderValues.guardianName || "",
      "サービス名": target.title + (className && className !== target.title ? " / " + className : ""),
      "手続きURL": "（シミュレーションのため発行なし）",
    };
    return map[key] ?? _token;
  });
  const mailStep = step === "application" ? "confirmation" : step;
  const defaultMail = mailStep === "result" || mailStep === "approval" || mailStep === "confirmation" ? emailDefaults[mailStep] : null;
  const subject = mailConfig.method === "email_standard" || !mailConfig.subject ? defaultMail?.[0] ?? "" : mailConfig.subject;
  const body = mailConfig.method === "email_standard" || !mailConfig.body ? defaultMail?.[1] ?? mailConfig.body ?? draft.notes[mailStep] ?? "" : mailConfig.body;

  return <section className="grid gap-4 rounded-xl border border-sky-200 bg-sky-50/50 p-4" aria-label="募集工程の動作確認">
    <div>
      <h4 className="text-lg font-bold">{label}の動作確認</h4>
      <p className="text-sm text-neutral-700">入力内容を使って画面表示を確認します。受付記録の保存、メール送信、決済は行いません。</p>
      {resourceLink}
    </div>
    {step !== "application" && applicantValues && Object.keys(applicantValues).length > 0 && <section className="grid gap-2 rounded-lg border border-sky-200 bg-white p-3" aria-label="申込者が入力した内容">
      <h5 className="font-semibold">申込内容を引き継いで表示</h5>
      <dl className="grid gap-2 text-sm sm:grid-cols-2">
        {Object.entries(applicantValues).filter(([, value]) => value.trim()).map(([key, value]) => <div key={key}>
          <dt className="font-medium text-neutral-600">{applicationFields[key as keyof typeof applicationFields] ?? key}</dt>
          <dd className="break-words">{value}</dd>
        </div>)}
        {initialClassName && <div><dt className="font-medium text-neutral-600">希望するクラス</dt><dd>{initialClassName}</dd></div>}
      </dl>
    </section>}
    {result ? <div className="grid gap-3 rounded-lg border border-emerald-300 bg-white p-4" aria-live="polite">
      <div><p className="font-semibold text-emerald-800">シミュレーション結果</p><h5 className="text-xl font-bold">{result.summary}</h5></div>
      {step === "application" && <dl className="grid gap-2 text-base sm:grid-cols-2">
        <div><dt className="font-semibold">お申し込み</dt><dd>{target.title}</dd></div>
        {result.className && <div><dt className="font-semibold">希望するクラス</dt><dd>{result.className}</dd></div>}
        {target.priceText && <div><dt className="font-semibold">料金</dt><dd>{target.priceText}</dd></div>}
        {Object.entries(result.values ?? {}).map(([key, value]) => <div key={key}><dt className="font-semibold">{applicationFields[key as keyof typeof applicationFields] ?? key}</dt><dd>{value}</dd></div>)}
      </dl>}
      {(step === "application" || defaultMail) && mailConfig.notify !== false && <div className="grid gap-2 rounded-lg border border-violet-200 bg-violet-50 p-3">
        <h6 className="font-semibold">案内メールの表示（送信しません）</h6>
        <p>宛先：{result.values?.guardianEmail || result.values?.email || "（メールアドレス未入力）"}</p>
        <p className="font-semibold">{render(subject || "受付確定のご案内")}</p>
        <p className="whitespace-pre-wrap break-words">{render(body)}</p>
      </div>}
      <div className="flex flex-wrap gap-2">
        <button type="button" className={button} onClick={resetSimulation}>もう一度動作確認</button>
        {nextStep && <button type="button" className="min-h-11 rounded-lg bg-emerald-800 px-4 py-2 font-semibold text-white" onClick={() => onNavigate(nextStep)}>次の工程へ：{stepLabelText(nextStep)}</button>}
      </div>
    </div> : step === "application" || step === "booking" || step === "testBooking" ? <form className="grid gap-3" onSubmit={event => {
      event.preventDefault();
      const name = values.name || values.guardianName || "申込者";
      complete(name + " 様のお申し込みを受け付けました。", { applicantName: name, className: className || undefined, values: { ...values } });
    }}>
      {(step === "booking" || step === "testBooking") && <p className="rounded-lg bg-white p-3">予約日時：{config.date || "未設定"} {config.time || ""}　場所：{config.location || "未設定"}</p>}
      {flowFieldIds.filter(key => rules[key] !== "hidden" && (audience === "minor" || !key.startsWith("guardian"))).map(key =>
        <label key={key} className="grid gap-1 text-base">{applicationFields[key]}{rules[key] === "required" ? "（必須）" : "（任意）"}
          <input className={control} type={key === "email" || key === "guardianEmail" ? "email" : key === "phone" || key === "guardianPhone" ? "tel" : "text"}
            required={rules[key] === "required"} maxLength={300} value={values[key] ?? ""} onChange={event => setValues(current => ({ ...current, [key]: event.target.value }))} />
        </label>
      )}
      {(config.body || draft.notes[step]) && <p className="whitespace-pre-wrap rounded-lg bg-white p-3">{config.body || draft.notes[step]}</p>}
      <button type="submit" className="min-h-11 w-fit rounded-lg bg-emerald-800 px-4 py-2 font-semibold text-white">{step === "application" ? "申込内容を確認する" : "予約内容を確認する"}</button>
      {step==="testBooking"&&target.testPolicy==="optional"&&<button type="button" className={button} onClick={()=>onNavigate(afterOptionalTest)}>テストを受けずに次へ進む</button>}
    </form> : step === "page" ? <div className="grid gap-3 rounded-lg border bg-white p-4">
      <h5 className="text-xl font-bold">{target.title}</h5>
      <p className="whitespace-pre-wrap">{target.description?.trim() || "サービス設計に説明文を入力すると、ここに表示されます。"}</p>
      {target.priceText && <p className="font-medium">{target.priceText}</p>}
      {target.classNames?.map((name, index) => <p key={name + index}>{name}</p>)}
      <button type="button" className="min-h-11 w-fit rounded-lg bg-emerald-800 px-4 py-2 font-semibold text-white" onClick={() => onNavigate(nextStep ?? "application")}>{nextStep === "application" || !nextStep ? "申し込む" : stepLabelText(nextStep) + "へ進む"}</button>
    </div> : step === "terms" ? <div className="grid gap-3 rounded-lg border bg-white p-4">
      <h5 className="font-bold">同意事項を確認</h5><p className="whitespace-pre-wrap">{draft.terms || "同意する規約がまだ設定されていません。"}</p>
      <label className="flex items-start gap-3"><input className="mt-1 h-5 w-5" type="checkbox" required checked={agreed} onChange={event => setAgreed(event.target.checked)} />規約に同意します</label>
      <button type="button" className={button} disabled={!agreed} onClick={() => complete("規約への同意を確認しました。")}>同意して次へ</button>
    </div> : step === "class" ? <div className="grid gap-3 rounded-lg border bg-white p-4">
      <label className="grid gap-1">受講する開催枠<select className={control} required value={className} onChange={event => setClassName(event.target.value)}><option value="">選択してください</option>{classes.map((name, index) => <option key={name + index} value={name}>{name}</option>)}</select></label>
      <button type="button" className={button} disabled={!className} onClick={() => complete(className + "を選択しました。", { className })}>この開催枠を選ぶ</button>
    </div> : <div className="grid gap-3 rounded-lg border bg-white p-4">
      <p className="font-semibold">{config.title || target.title} · {stepLabelText(step)}</p>
      {(config.body || draft.notes[step]) && <p className="whitespace-pre-wrap">{config.body || draft.notes[step]}</p>}
      {(step === "payment" || step === "onsite") && <p>料金：{target.priceText || "未設定"} · {target.paymentMethods?.[0]==="bank_transfer"||config.method==="transfer"?"銀行振込":target.paymentMethods?.[0]==="credit_card"||config.method==="parari"?"クレジットカード決済":target.paymentMethods?.[0]==="onsite"||config.method==="cash"||config.method==="card"?"現地払い":config.method||"支払い方法未設定"}</p>}
      {defaultMail && <div className="rounded-lg border border-violet-200 bg-violet-50 p-3"><p className="font-semibold">{render(subject)}</p><p className="whitespace-pre-wrap">{render(body)}</p></div>}
      <button type="button" className={button} onClick={() => complete(stepLabelText(step) + "の内容を確認しました。")}>この工程を確認する（シミュレーション）</button>
    </div>}
  </section>;
}

function stepLabelText(step: FlowStep) {
  const labels: Partial<Record<FlowStep, string>> = {
    page: "募集ページ", application: "申込", booking: "説明会予約", testBooking: "テスト申込", briefing: "説明会・体験", test: "テスト",
    result: "合否判定", approval: "運営者の確認", terms: "規約同意", class: "開催枠選択", payment: "事前決済", onsite: "当日払い", confirmation: "受付確定", common: "共通の入会手続き", eligibility: "会員資格確認",
  };
  return labels[step] ?? step;
}
