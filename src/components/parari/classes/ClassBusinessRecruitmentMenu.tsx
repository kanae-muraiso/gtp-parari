"use client";

import ClassRecruitmentMailPreview, { type RecruitmentMailPreviewData } from "./ClassRecruitmentMailPreview";
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { classBusinessFrontPath, type recruitmentMenuItems } from "@/lib/classBusinessFront";

export type DraftRecruitmentService = { id: string; title: string; open: () => void; steps?: string[] };

type MenuItem = ReturnType<typeof recruitmentMenuItems>[number];
const row = "flex min-h-14 w-full items-center justify-between gap-4 px-4 py-3 text-left text-base font-medium text-neutral-900 hover:bg-neutral-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px]";
const list = "divide-y divide-neutral-200 rounded-2xl border border-neutral-200 bg-white";

const actors = {
  teacher: { label: "先生・運営者", color: "border-blue-200 bg-blue-50 text-blue-950" },
  student: { label: "生徒・保護者", color: "border-emerald-200 bg-emerald-50 text-emerald-950" },
  parari: { label: "PARARIの自動処理", color: "border-violet-200 bg-violet-50 text-violet-950" },
};

const applicantFields = [
  { id: "name", label: "氏名", type: "text", fixed: true },
  { id: "email", label: "メールアドレス", type: "email", fixed: true },
  { id: "phone", label: "電話番号", type: "tel", fixed: false },
  { id: "address", label: "住所", type: "text", fixed: false },
  { id: "school", label: "学校名", type: "text", fixed: false },
  { id: "guardianName", label: "保護者の氏名", type: "text", fixed: false },
  { id: "guardianEmail", label: "保護者のメールアドレス", type: "email", fixed: false },
];
type FieldMode = "required" | "optional" | "hidden";
type FieldModes = Record<string, FieldMode>;

function isApplicationStep(id: string) {
  return ["申込", "参加申込", "受講申込", "入会申込"].includes(id);
}

type StepCopy = { title: string; body: string };

function describeStep(step: string): { actor: keyof typeof actors; body: string; email?: string } {
  if (/募集ページ|入会案内/.test(step)) return { actor: "teacher", body: "募集案内を公開します。" };
  if (/説明会・体験/.test(step)) return { actor: "teacher", body: "予約した生徒・保護者に、説明会や体験を実施します。" };
  if (step === "確認画面表示") return { actor: "parari", body: "申込が完了しました。日時・場所・持ち物など、参加に必要な案内をここで確認できます。", email: "参加のご案内" };
  if (/確認|許可|判定/.test(step)) return { actor: "teacher", body: "申込内容を確認し、次の手続きに進めるか判断します。", email: "手続きのご案内" };
  if (/確定/.test(step)) return { actor: "parari", body: "必要な工程が済んだら、受付を確定します。", email: "受付確定のご案内" };
  if (/申込/.test(step)) return { actor: "student", body: "申込フォームに氏名とメールアドレスを入力します。", email: "お申し込みを受け付けました" };
  if (/予約/.test(step)) return { actor: "student", body: "参加できる日時を選びます。", email: "ご予約の案内" };
  if (/決済|支払い|払い/.test(step)) return { actor: "student", body: "料金と支払い方法を確認します。" };
  if (/規約/.test(step)) return { actor: "student", body: "規約を読み、同意して次へ進みます。" };
  if (/テスト/.test(step)) return { actor: "student", body: "案内に沿ってテストを受けます。" };
  return { actor: "student", body: "希望する開催枠を選びます。" };
}

const paymentOptions = [
  { id: "onsite", label: "現地払い・無料" },
  { id: "bank", label: "銀行振込" },
  { id: "card", label: "クレジットカード決済" },
] as const;
type Payment = typeof paymentOptions[number]["id"];
const briefingNames = ["説明会", "体験", "体験入学", "見学"] as const;
type BriefingName = typeof briefingNames[number];

function briefingText(value: string, name: BriefingName) {
  return value.replace(/説明会・体験|体験・説明会|説明会/g, () => name);
}

function timelineSteps(steps: string[]) {
  const hasFinalGuide = steps.some(isConfirmationStep);
  return steps.flatMap(step => {
    const info = describeStep(step);
    const email = hasFinalGuide && isApplicationStep(step) ? undefined : info.email;
    const entry = { id: step, actor: info.actor, title: step, body: info.body, email: false };
    if (isConfirmationStep(step)) return [
      entry,
      { id: step + ":email", actor: "parari" as const, title: "受付完了メール（参加案内）",
        body: "{%宛名} 様\n{%サービス名}のお申し込みを受け付けました。参加案内をご確認ください。\n{%手続きURL}", email: true },
      { id: step + ":staff", actor: "parari" as const, title: "担当者へ申込通知メール",
        body: "{%サービス名}にお申し込みがありました。管理画面で申込内容をご確認ください。", email: true },
      { id: step + ":records", actor: "parari" as const, title: "運営パネルに反映",
        body: "申込者を名簿に登録し、支払状況と予約状況に反映します。銀行振込と現地払いは入金確認まで未入金です。", email: false },
    ];
    return email ? [entry, { id: step + ":email", actor: "parari" as const, title: email,
      body: "{%宛名} 様\n\n{%サービス名}の「" + step + "」についてお知らせします。\n詳細は手続きページをご確認ください。\n{%手続きURL}", email: true }] : [entry];
  });
}

export function ClassServiceRecruitment({ item, preview = false }: { item: MenuItem; preview?: boolean }) {
  return <article className="mx-auto grid w-full max-w-xl gap-5">
    <h1 className="break-words text-3xl font-bold tracking-tight text-neutral-950">{item.title}の募集</h1>
    {item.introduction && <p className="whitespace-pre-wrap break-words text-neutral-700">{item.introduction}</p>}
    <ul aria-label="申込方法" className={list}>{item.options.map(option => <li key={option.href}>
      {preview ? <span className={row}>{option.label}</span> : <Link href={option.href} className={row}>{option.label}</Link>}
    </li>)}</ul>
  </article>;
}

function ParticipationGuidePreview({ guide, schedule }: { guide?: string; schedule: string[] }) {
  return <section className="grid gap-1 rounded-lg border border-neutral-200 bg-white p-3 text-sm">
    <h3 className="font-semibold">参加案内（設計の保存内容）</h3>
    {schedule.length > 0 && <ul className="grid gap-1">{schedule.map((line, index) => <li key={index}>{line}</li>)}</ul>}
    <p className="whitespace-pre-wrap break-words">{guide || "参加案内は未設定です。サービス設計で登録できます。"}</p>
  </section>;
}

function isConfirmationStep(step: string) {
  return ["確認画面表示", "受付確定", "受講確定", "参加確定", "入会確定"].includes(step);
}

function includesParticipationGuide(step: string) {
  return isConfirmationStep(step.replace(/:email$/, ""));
}

export default function ClassBusinessRecruitmentMenu({ name, introduction, schoolId, items, preview = false, selectedServiceKey = null, onSelectService, serviceItems = items, draftServices = [], onIntroductionChange, onSave, saving = false, flowSteps = {}, onOpenRecruitmentDesign, bookingSettings, bookingSlots = [], mailPreview, participationGuides = {}, participationSchedules = {} }: {
  name: string;
  introduction: string;
  schoolId: string;
  items: MenuItem[];
  selectedServiceKey?: string | null;
  onSelectService?: (key: string | null) => void;
  serviceItems?: MenuItem[];
  draftServices?: DraftRecruitmentService[];
  preview?: boolean;
  onIntroductionChange?: (value: string) => void;
  onSave?: () => void;
  saving?: boolean;
  bookingSettings?: ReactNode;
  mailPreview?: RecruitmentMailPreviewData;
  participationGuides?: Record<string, string>;
  participationSchedules?: Record<string, string[]>;
  bookingSlots?: { id: string; starts_at: string }[];
  flowSteps?: Record<string, string[]>;
  onOpenRecruitmentDesign?: (key: string) => void;
}) {
  const [mode, setMode] = useState<"flow" | "test">("flow");
  const editing = preview && mode === "flow";
  const [briefingNamesByButton, setBriefingNamesByButton] = useState<Record<string, BriefingName>>({});
  const [acceptedPayments, setAcceptedPayments] = useState<Record<string, Payment[]>>({});
  const [testPayment, setTestPayment] = useState<Payment | null>(null);
  const [testApplicant,setTestApplicant]=useState("");
  const [testBooking,setTestBooking]=useState("");
  const [testIndex, setTestIndex] = useState(0);
  const [formFields, setFormFields] = useState<Record<string, FieldModes>>({});
  const [stepCopies, setStepCopies] = useState<Record<string, StepCopy>>({});
  const [activeButton, setActiveButton] = useState<string | null>(null);
  const [labels, setLabels] = useState<Record<string, string>>({});
  const [buttonFlows, setButtonFlows] = useState<Record<string, string[]>>({});
  const flowStorageKey = "class-recruitment-button-flows:" + schoolId;
  useEffect(() => {
    if (!preview) return;
    try {
      const saved: unknown = JSON.parse(localStorage.getItem(flowStorageKey) ?? "{}");
      if (saved && typeof saved === "object" && !Array.isArray(saved)) {
        setButtonFlows(Object.fromEntries(Object.entries(saved).filter(([, steps]) =>
          Array.isArray(steps) && steps.length > 0 && steps.length <= 20 && steps.every(step => typeof step === "string"))));
      }
    } catch {
      // The editor can still be used when browser storage is unavailable.
    }
  }, [preview, flowStorageKey]);
  const [compact, setCompact] = useState(false);
  const service = preview ? serviceItems.find(item => item.key === selectedServiceKey) : undefined;
  const draft = preview ? draftServices.find(item => item.id === selectedServiceKey) : undefined;
  if (preview && onOpenRecruitmentDesign) {
    const selectedKey = draft?.id ?? service?.key ?? null;
    const title = draft?.title ?? service?.title ?? "";
    const chosenKeys = new Set(items.map(item => item.key));
    const available = [
      ...serviceItems.map(item => ({ key: item.key, title: item.title, published: true })),
      ...draftServices.filter(item => !serviceItems.some(ready => ready.key === item.id)).map(item => ({ key: item.id, title: item.title, published: false })),
    ];
    return <section className="grid gap-4">
      {selectedKey ? <>
        <button type="button" className="w-fit text-sm underline" onClick={() => onSelectService?.(null)}>‹ 事業紹介ページに戻る</button>
        <article className="grid gap-4 rounded-xl border bg-white p-4">
          <div><p className="text-sm text-neutral-600">募集対象サービス</p><h1 className="text-2xl font-bold">{title}</h1></div>
          {service?.introduction && <p className="whitespace-pre-wrap break-words">{service.introduction}</p>}
          <section className="grid gap-2 rounded-lg border border-sky-200 bg-sky-50 p-3">
            <h2 className="font-semibold">このサービスの募集手順</h2>
            {flowSteps[selectedKey]?.length ? <ol className="grid gap-1">{flowSteps[selectedKey].map((step, index) => <li key={step + index}>{index + 1}. {step}</li>)}</ol> : <p className="text-sm">募集手順はまだ作成されていません。</p>}
            <p className="text-sm text-neutral-700">手順の編集と申込者としての動作確認は、同じ募集設計のフロー図で行います。</p>
            <button type="button" className="w-fit rounded-lg bg-sky-800 px-3 py-2 font-medium text-white" onClick={() => onOpenRecruitmentDesign(selectedKey)}>募集設計で編集・動作確認</button>
          </section>
          {service?.options.length ? <section className="grid gap-2"><h2 className="font-semibold">現在公開中の申込ページ</h2>{service.options.map(option => <Link key={option.href} href={option.href} target="_blank" rel="noreferrer" className="w-fit underline">{option.label}を開く</Link>)}</section> : <p className="text-sm text-neutral-600">公開中の申込ページはありません。募集設計で内容を整えた後、公開設定を確認してください。</p>}
        </article>
      </> : <>
        <article className="grid gap-3 rounded-xl border bg-white p-4">
          <h1 className="text-2xl font-bold">{name}</h1>
          {onIntroductionChange ? <label className="grid gap-1 text-sm">事業紹介文<textarea className="w-full rounded-lg border px-3 py-2" rows={4} maxLength={3000} value={introduction} onChange={event => onIntroductionChange(event.target.value)} /></label> : <p className="whitespace-pre-wrap">{introduction}</p>}
          {onSave && <button type="button" disabled={saving} className="w-fit rounded-lg border px-3 py-2 text-sm disabled:opacity-50" onClick={onSave}>紹介文を保存</button>}
          <h2 className="mt-2 font-semibold">募集するサービス</h2>
          {!available.length && <p className="text-sm text-neutral-600">サービスを設計すると、ここに表示されます。</p>}
          <ul className="grid gap-2">{available.map(item => <li key={item.key}>
            <button type="button" className={row + " rounded-lg border"} onClick={() => onSelectService?.(item.key)}>
              <span>{item.title}</span><span className="text-sm text-neutral-600">{chosenKeys.has(item.key) ? "事業紹介に掲載" : item.published ? "掲載内容を選択できます" : "募集準備中"}　›</span>
            </button>
          </li>)}</ul>
        </article>
      </>}
    </section>;
  }
  function selectService(key: string | null) {
    setTestApplicant("");
    setTestBooking("");
    setActiveButton(null);
    setTestIndex(0);
    setTestPayment(null);
    setMode("flow");
    onSelectService?.(key);
  }
  const shell = (body: ReactNode) => <div className={compact ? "grid gap-3" : "grid gap-5"}>
    {preview && <div className="flex flex-wrap gap-2">
      {([["flow", "流れを見る・編集"], ["test", "動作テスト"]] as const).map(([id, label]) =>
        <button key={id} type="button" aria-pressed={mode === id}
          className={"rounded border px-3 py-2 text-sm font-medium " + (mode === id ? "border-sky-800 bg-sky-800 text-white" : "border-neutral-300 bg-white text-neutral-700")}
          onClick={() => { if (mode !== id) { setMode(id); setTestIndex(0); setTestPayment(null); } }}>{label}</button>)}
      {editing && <label className="flex items-center gap-2 px-2 text-sm"><input type="checkbox" checked={compact} onChange={e => setCompact(e.target.checked)} />余白を詰める</label>}
      {editing && !selectedServiceKey && onSave && <button type="button" disabled={saving} className="rounded border px-3 py-2 text-sm" onClick={onSave}>案内文を保存</button>}
    </div>}
    {preview ? <section aria-label="公開ページの表示範囲" className="rounded-xl border-2 border-neutral-400 bg-neutral-50 p-4 sm:p-6">{body}</section> : body}
  </div>;
  const labelEditor = (key: string, fallback: string) => editing && <label className="grid gap-1 px-3 pb-3 text-sm">
    ボタンの文言<input className="rounded border px-2 py-1" maxLength={120} value={labels[key] ?? fallback} onChange={e => setLabels(old => ({ ...old, [key]: e.target.value }))} />
  </label>;
  const back = <button type="button" className="w-fit text-sm underline" onClick={() => selectService(null)}>‹ 事業の募集ページに戻る</button>;
  if (draft || service) {
    const key = draft?.id ?? service?.key ?? "";
    const designed = flowSteps[key] ?? [];
    const options = service?.options ?? [{ href: key, label: "申し込む（未完成）" }];
    const routeSteps = ["説明会予約", "説明会・体験"];
    const selectable = ["テスト", "運営者の確認", "規約同意"];
    const application = designed.find(step => ["参加申込","受講申込","入会申込","申込"].includes(step)) ?? "申込";
    const direct = ["募集ページ", application, ...(designed.some(step => /決済|事前支払い/.test(step)) ? ["決済画面"] : []), "確認画面表示"];
    const standard = direct;
    const briefing = direct.flatMap(step => step === application ? [...routeSteps, step] : [step]);
    const previousDirect = designed.filter(step => !routeSteps.includes(step));
    const previousBriefing = previousDirect.flatMap(step => step === application ? [...routeSteps, step] : [step]);
    const matches = (saved: string[], template: string[]) =>
      saved.length === template.length && saved.every((step, index) => step === template[index]);
    function stepsFor(buttonKey: string) {
      const saved = buttonFlows[buttonKey];
      if (!saved || matches(saved, previousDirect) || matches(saved, ["募集ページ", "申込", "受付確定"])) return standard;
      if (matches(saved, previousBriefing)) return briefing;
      return saved;
    }
    const defaultPayments: Payment[] = direct.includes("決済画面") ? [] : ["onsite"];
    const paymentsFor = (id: string) => acceptedPayments[id] ?? defaultPayments;
    function withPayment(steps: string[], includeCard: boolean) {
      if (!steps.includes("確認画面表示")) return steps;
      const withoutCard = steps.filter(step => step !== "決済画面");
      return includeCard ? withoutCard.flatMap(step => step === "確認画面表示" ? ["決済画面", step] : [step]) : withoutCard;
    }
    const afterButton = (steps: string[]) => steps.filter(step => step !== "募集ページ" && step !== "入会案内");

    const participationSchedule = preview ? participationSchedules[key] ?? [] : [];
    const participationGuide = preview ? participationGuides[key] : undefined;
    const serviceTitle = draft?.title ?? service?.title ?? "";
    const sample = (value: string) => value.replace(/\{%([^}]+)\}/g, (token, field: string) =>
      ({ 宛名: "佐藤 花子", サービス名: serviceTitle, 手続きURL: "https://example.com/class" } as Record<string, string>)[field] ?? token);
    const mailKind = (id: string) => id === "説明会予約:email" ? "booking" as const
      : id.endsWith(":email") && includesParticipationGuide(id) ? "confirmation" as const : null;
    const testOption = mode === "test" ? options.find(option => key + "|" + option.href === activeButton) : undefined;
    if (testOption && activeButton) {
      const payments = paymentsFor(activeButton);
      const briefingName = briefingNamesByButton[activeButton] ?? "説明会";
      const chosenPayment = testPayment ?? payments[0];
      const steps = timelineSteps(afterButton(withPayment(stepsFor(activeButton), chosenPayment === "card")));
      const step = steps[testIndex];
      const formKey = step ? activeButton + "|" + step.id : "";
      const fields = formFields[formKey];
      const bookingStep = step?.id === "説明会予約";
      const applicationForm = step && isApplicationStep(step.id);
      const copy = step && (stepCopies[activeButton + "|" + step.id] ?? step);
      return shell(<section className="mx-auto grid w-full max-w-xl gap-4 rounded-lg border border-sky-200 bg-white p-4">
        <button type="button" className="w-fit text-sm underline" onClick={() => setActiveButton(null)}>‹ サービスページに戻る</button>
        <p className="text-xs font-medium text-sky-900">動作テスト · 実際の申込や決済は行いません</p>
        <h2 className="text-2xl font-bold">{copy ? sample(briefingText(copy.title, briefingName)) : "動作テスト完了"}</h2>
        {step && <p className="text-sm text-neutral-600">工程 {testIndex + 1} / {steps.length} · {draft?.title ?? service?.title}</p>}
        {step && mailKind(step.id) && <ClassRecruitmentMailPreview data={mailPreview} serviceKey={key}
          kind={mailKind(step.id)!} applicantName={testApplicant} bookingId={testBooking} />}
        {step && copy && !mailKind(step.id) && <div className={"grid gap-2 rounded-lg border p-3 " + actors[step.actor].color}>
          <p className="text-sm font-medium">{actors[step.actor].label}</p>
          {step.email && <p className="text-sm">✉ 模擬メール · 宛先：{step.id.endsWith(":staff") ? "担当者" : "佐藤 花子"}</p>}
          <p className="whitespace-pre-wrap break-words text-sm">{sample(briefingText(copy.body, briefingName))}</p>
          {includesParticipationGuide(step.id) && <ParticipationGuidePreview guide={participationGuide} schedule={participationSchedule} />}
          {step.id === "確認画面表示" && chosenPayment === "bank" && <p className="text-sm">振込先・振込期限は参加案内に表示します。（動作テスト）</p>}
        </div>}
        <form key={formKey} className="grid gap-3" onSubmit={event => {
          event.preventDefault();
          const values = new FormData(event.currentTarget);
          if (bookingStep) {
            setTestBooking(String(values.get("slot") || ""));
            setTestApplicant(String(values.get("name") || "").trim());
          }
          if (applicationForm) {
            setTestApplicant(String(values.get("name") || "").trim());
            const payment = values.get("payment");
            if (payments.some(method => method === payment)) setTestPayment(payment as Payment);
          }
          if (step) setTestIndex(index => index + 1);
        }}>
          {bookingStep && <>
            <label className="grid gap-1 text-sm">予約者の氏名
              <input name="name" required defaultValue={testApplicant} className="rounded border px-3 py-2" />
            </label>
            <label className="grid gap-1 text-sm">{briefingName}の日時（日本時間）
            <select name="slot" required defaultValue="" className="rounded border bg-white px-3 py-2">
              <option value="" disabled>日時を選ぶ</option>
              {bookingSlots.length ? bookingSlots.map(slot => <option key={slot.id} value={slot.id}>
                {new Date(slot.starts_at).toLocaleString("ja-JP", {timeZone:"Asia/Tokyo"})}
              </option>) : null}
            </select>
          </label>
          {!bookingSlots.length && <p role="status" className="text-sm">説明会予約の工程で、先に予約枠を設定してください。</p>}
          </>}
          {applicationForm && <>
            {!payments.length && <p role="status" className="text-sm text-amber-900">先に「流れを見る・編集」で支払方法を選んでください。</p>}
            {payments.length > 1 && <label className="grid gap-1 text-sm">支払方法
              <select name="payment" className="rounded border bg-white p-2" defaultValue={testPayment ?? ""} required>
                <option value="" disabled>支払方法を選ぶ</option>
                {paymentOptions.filter(option => payments.includes(option.id)).map(option => <option key={option.id} value={option.id}>{option.label}</option>)}
              </select>
            </label>}
            <p className="text-sm text-neutral-600">サンプル情報で入力を試してください。</p>
            {applicantFields.map(field => {
              const rule = field.fixed ? "required" : fields?.[field.id] ?? "hidden";
              return rule !== "hidden" && <label key={field.id} className="grid gap-1 text-sm">
                {field.label}{rule === "required" ? "（必須）" : "（任意）"}
                <input name={field.id} type={field.type} defaultValue={field.id==="name"?testApplicant:undefined} required={rule === "required"} autoComplete="off" className="rounded border px-3 py-2" />
              </label>;
            })}
          </>}
          <div className="flex flex-wrap gap-3">
            {testIndex > 0 && <button type="button" className="rounded border px-3 py-2 text-sm" onClick={() => setTestIndex(index => index - 1)}>前へ</button>}
            {step && <button type="submit" disabled={Boolean(applicationForm && !payments.length || bookingStep && !bookingSlots.length)} className="rounded bg-sky-800 px-3 py-2 text-sm text-white disabled:opacity-50">{applicationForm ? "申し込む" : step.id === "決済画面" ? "模擬決済を完了する" : testIndex + 1 === steps.length ? "テストを完了する" : "次の工程へ"}</button>}
          </div>
        </form>
      </section>);
    }
    return shell(<article className="mx-auto grid w-full max-w-xl gap-5">
      {back}
      <h1 className="break-words text-3xl font-bold">{draft?.title ?? service?.title}</h1>
      {service?.introduction && <p className="whitespace-pre-wrap break-words">{service.introduction}</p>}
      <section className="grid gap-2 rounded-lg border border-neutral-200 bg-white p-3 text-sm">
        <h2 className="font-semibold">実際の受付を確認する</h2>
        {service ? <>
          <p>公開済みの受付設定で開きます。ここで編集したフローの設計案は別途反映が必要です。</p>
          {service.options.map(option => <Link key={option.href} href={option.href} target="_blank"
            rel="noreferrer" className="w-fit rounded border px-3 py-2 font-medium">
            {option.label}の公開ページを開く（別タブ）
          </Link>)}
        </> : <p>公開済みの受付がありません。公開すると実際の申込ページを確認できます。</p>}
      </section>
      <ul className={list}>{options.map(option => {
        const buttonKey = key + "|" + option.href;
        const expanded = activeButton === buttonKey;
        const steps = stepsFor(buttonKey);
        const payments = paymentsFor(buttonKey);
        const briefingName = briefingNamesByButton[buttonKey] ?? "説明会";
        function canInsert(step: string, sequence: string[], index: number) {
          if (index < 1 || index >= sequence.length) return false;
          const before = sequence.slice(0, index);
          const after = sequence.slice(index);
          if (before.some(item => /決済|確定|確認画面表示|当日払い/.test(item))) return false;
          if (step === routeSteps[1]) return after.includes(application);
          if (step === "運営者の確認" && after.includes("テスト")) return false;
          if (step === "テスト" && before.includes("運営者の確認")) return false;
          return !after.includes(routeSteps[0]) && !(before.includes(routeSteps[0]) && after.includes(routeSteps[1]));
        }
        function moveStep(step: string, direction: number) {
          const index = steps.indexOf(step) + direction;
          const rest = steps.filter(item => item !== step);
          return canInsert(step, rest, index) ? [...rest.slice(0,index),step,...rest.slice(index)] : null;
        }
        function setSteps(next: string[]) {
          const updated = { ...buttonFlows, [buttonKey]: next };
          setButtonFlows(updated);
          try { localStorage.setItem(flowStorageKey, JSON.stringify(updated)); } catch {}
        }
        function standardOrder(selected: string[]) {
          const mandatory = direct.filter(step => !selectable.includes(step));
          const index = mandatory.findIndex(step => /決済|確定|確認画面表示|当日払い/.test(step));
          const optional = selectable.filter(step => selected.includes(step));
          if (index < 0) mandatory.push(...optional);
          else mandatory.splice(index, 0, ...optional);
          return selected.includes(routeSteps[1])
            ? mandatory.flatMap(step => step === application ? [...routeSteps, step] : [step])
            : mandatory;
        }
        const reusable = Object.entries(buttonFlows).flatMap(([sourceKey, sequence]) => {
          if (sourceKey === buttonKey) return [];
          const [serviceKey, href] = sourceKey.split("|", 2);
          const source = serviceItems.find(item => item.key === serviceKey);
          const sourceDraft = draftServices.find(item => item.id === serviceKey);
          const title = source?.title ?? sourceDraft?.title;
          if (!title) return [];
          const option = source?.options.find(item => item.href === href);
          return [{ sourceKey, sequence, title: option ? title + " · " + option.label : title }];
        });
        return <li key={option.href}>
          <button type="button" className={row} aria-expanded={expanded} onClick={() => { setTestIndex(0); setTestPayment(null); setTestApplicant(""); setTestBooking(""); setActiveButton(expanded ? null : buttonKey); }}>{labels[buttonKey]?.trim() || option.label}</button>
          {expanded && <section className="grid gap-3 border-t bg-neutral-50 p-3">
            <h2 className="font-semibold">ボタンを押した後の流れ</h2>
            {editing && <div className="flex flex-wrap gap-2">
              {([["そのまま申し込む", direct, false], ["体験・説明会を経て申し込む", briefing, true]] as const).map(([label, template, includesBriefing]) => {
                const selected = steps.includes(routeSteps[0]) === includesBriefing;
                return <button key={label} type="button" aria-pressed={selected}
                  className={"rounded border px-3 py-2 text-sm font-medium " + (selected ? "border-sky-800 bg-sky-800 text-white" : "border-neutral-300 bg-white text-neutral-700")}
                  onClick={() => setSteps(template)}>{label}</button>;
              })}

            </div>}
            {editing && steps.includes(routeSteps[0]) && <label className="grid gap-1 text-sm">
              予約する内容の名称
              <select className="rounded border bg-white p-2" value={briefingName} onChange={event => {
                const value = event.target.value as BriefingName;
                setBriefingNamesByButton(current => ({...current,[buttonKey]:value}));
              }}>
                {briefingNames.map(name => <option key={name}>{name}</option>)}
              </select>
            </label>}
            <fieldset className="grid gap-2 rounded border bg-white p-3 text-sm">
              <legend className="px-1 font-medium">受け付ける支払方法</legend>
              <div className="flex flex-wrap gap-2">
                {paymentOptions.map(method => {
                  const checked = payments.includes(method.id);
                  return <button key={method.id} type="button" aria-pressed={checked}
                    className={"rounded border px-3 py-2 " + (checked ? "border-sky-800 bg-sky-800 text-white" : "border-neutral-300 bg-white")}
                    onClick={() => setAcceptedPayments(current => ({...current,[buttonKey]:checked ? payments.filter(id => id !== method.id) : [...payments,method.id]}))}>
                    {method.label}
                  </button>;
                })}
              </div>
              {!payments.length && <p className="text-amber-900">受け付ける方法を選んでください。</p>}
            </fieldset>
            {editing && <details className="rounded border bg-white">
              <summary className="cursor-pointer px-3 py-2 text-sm font-medium">ボタンの文言</summary>
              {labelEditor(buttonKey, option.label)}
            </details>}
            {editing && <details className="rounded border bg-white">
              <summary className="cursor-pointer px-3 py-2 text-sm font-medium">必要な項目を選ぶ</summary>
              <div className="px-3 pb-3">
              <fieldset className="mt-3 grid gap-2 text-sm">
                <legend className="sr-only">追加する項目</legend>
                {[routeSteps[1], ...selectable].map(step => <label key={step} className="flex items-center gap-2">
                  <input type="checkbox" checked={steps.includes(step)} onChange={event => {
                    const selected = event.target.checked ? [...steps, step] : steps.filter(item => item !== step);
                    setSteps(standardOrder(selected));
                  }}/>
                  {step}
                </label>)}
              </fieldset>
              {reusable.length > 0 && <label className="mt-3 grid gap-1 text-sm">
                別の申込の工程を使う
                <select className="rounded border bg-white px-2 py-1" value="" onChange={event => {
                  const source = reusable.find(item => item.sourceKey === event.target.value);
                  if (source) setSteps(standardOrder(source.sequence));
                }}>
                  <option value="">申込を選ぶ</option>
                  {reusable.map(item => <option key={item.sourceKey} value={item.sourceKey}>{item.title}</option>)}
                </select>
              </label>}
              </div>
            </details>}
            <ol className="grid gap-2 text-sm">{timelineSteps(afterButton(withPayment(steps, payments.includes("card")))).map((entry,index) => {
              const copyKey = buttonKey + "|" + entry.id;
              const copy = stepCopies[copyKey] ?? entry;
              const appearance = actors[entry.actor];
              const card = <><span className="block text-xs font-semibold">{appearance.label}</span><span className="block font-medium">{entry.email ? "✉ " : ""}{briefingText(copy.title, briefingName)}{entry.id==="決済画面"&&payments.some(method=>method!=="card")?"（カード払いの場合のみ）":""}</span></>;
              const records = entry.id.endsWith(":records");
              const cardClass = "block w-full rounded-lg border px-3 py-2 " + appearance.color;
              const up = editing && selectable.includes(entry.id) ? moveStep(entry.id, -1) : null;
              const down = editing && selectable.includes(entry.id) ? moveStep(entry.id, 1) : null;
              return <li key={entry.id} className="grid gap-1">
                {index > 0 && <span aria-hidden="true" className="pl-4 text-neutral-500">↓</span>}
                {editing && !records ? <details>
                  <summary className={"cursor-pointer " + cardClass}>{card}</summary>
                  <div className="grid gap-2 rounded-b-lg border bg-white p-3">
                    {mailKind(entry.id) ? <ClassRecruitmentMailPreview data={mailPreview} serviceKey={key}
                      kind={mailKind(entry.id)!} /> : <>
                    <label className="grid gap-1">{entry.email ? "メールの件名" : "表示する見出し"}
                      <input className="rounded border p-2" maxLength={120} value={briefingText(copy.title, briefingName)}
                        onChange={event => setStepCopies(old => ({...old,[copyKey]:{...copy,title:event.target.value}}))} />
                    </label>
                    <label className="grid gap-1">{entry.email ? "メール本文" : "表示する案内文"}
                      <textarea className="rounded border p-2" rows={4} maxLength={4000} value={briefingText(copy.body, briefingName)}
                        onChange={event => setStepCopies(old => ({...old,[copyKey]:{...copy,body:event.target.value}}))} />
                    </label>
                    </>}
                    {isApplicationStep(entry.id) && <fieldset className="grid gap-2 rounded border p-3">
                      <legend className="px-1 font-semibold">申込フォームの項目</legend>
                      {applicantFields.map(field => <label key={field.id} className="flex flex-wrap items-center justify-between gap-2">
                        {field.label}
                        <select className="rounded border bg-white px-2 py-1" disabled={field.fixed}
                          value={field.fixed ? "required" : formFields[copyKey]?.[field.id] ?? "hidden"}
                          onChange={event => {
                            const value = event.target.value as FieldMode;
                            setFormFields(old => ({ ...old, [copyKey]: { ...old[copyKey], [field.id]: value } }));
                          }}>
                          <option value="required">必須</option><option value="optional">任意</option><option value="hidden">表示しない</option>
                        </select>
                      </label>)}
                    </fieldset>}
                    {!entry.email && includesParticipationGuide(entry.id) && <ParticipationGuidePreview guide={participationGuide} schedule={participationSchedule} />}
                    {entry.id === "説明会予約" && bookingSettings && <div className="grid gap-2">
                      <p className="text-sm text-neutral-600">この事業の説明会・体験で使う予約枠です。</p>
                      {bookingSettings}
                    </div>}
                    {entry.email && !mailKind(entry.id) && <p className="text-xs text-neutral-600">差し込み項目：{"{%宛名}、{%サービス名}、{%手続きURL}"}</p>}
                    {(up || down) && <div className="flex flex-wrap gap-2">
                      {up && <button type="button" className="rounded border px-2 py-1" onClick={() => setSteps(up)}>↑ ひとつ上へ</button>}
                      {down && <button type="button" className="rounded border px-2 py-1" onClick={() => setSteps(down)}>↓ ひとつ下へ</button>}
                    </div>}
                    {!entry.email && (selectable.includes(entry.id) || routeSteps.includes(entry.id)) &&
                      <button type="button" className="w-fit rounded border px-2 py-1" onClick={() => setSteps(steps.filter(item => routeSteps.includes(entry.id) ? !routeSteps.includes(item) : item !== entry.id))}>この工程を削除</button>}
                  </div>
                </details> : <div className={cardClass}>{card}<p className="mt-1 whitespace-pre-wrap break-words">{sample(copy.body)}</p>{includesParticipationGuide(entry.id) && <ParticipationGuidePreview guide={participationGuide} schedule={participationSchedule} />}</div>}
              </li>;
            })}</ol>
          </section>}
        </li>;
      })}</ul>
    </article>);
  }
  return shell(<article className="mx-auto grid w-full max-w-xl gap-5">
    <h1 className="break-words text-3xl font-bold tracking-tight text-neutral-950 sm:text-4xl">{name}</h1>
    {editing && onIntroductionChange ? <label className="grid gap-1 text-sm">案内文<textarea rows={3} className="rounded border p-2" maxLength={3000} value={introduction} onChange={e => onIntroductionChange(e.target.value)} /></label> : introduction && <p className="whitespace-pre-wrap break-words text-neutral-700">{introduction}</p>}
    {(items.length > 0 || preview && draftServices.length > 0) && <ul aria-label="募集メニュー" className={list}>
      {items.map(item => <li key={item.key}>
        {preview
          ? <button type="button" className={row} onClick={() => selectService(item.key)}>{labels[item.key]?.trim() || item.title + "の申込"} <span aria-hidden="true">›</span></button>
          : <Link href={classBusinessFrontPath(schoolId) + "/" + encodeURIComponent(item.key)} className={row}>{item.title}の申込 <span aria-hidden="true">›</span></Link>}
        {labelEditor(item.key, item.title + "の申込")}
      </li>)}
      {preview && draftServices.map(item => <li key={item.id}>
        <button type="button" className={row} onClick={() => selectService(item.id)}>{labels[item.id]?.trim() || item.title + "（下書き）を申し込む"} <span aria-hidden="true">›</span></button>
        {labelEditor(item.id, item.title + "（下書き）を申し込む")}
      </li>)}
    </ul>}
  </article>);
}
