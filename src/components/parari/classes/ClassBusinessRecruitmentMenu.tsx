"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { classBusinessFrontPath, type recruitmentMenuItems } from "@/lib/classBusinessFront";

export type DraftRecruitmentService = { id: string; title: string; open: () => void; steps?: string[] };

type MenuItem = ReturnType<typeof recruitmentMenuItems>[number];
const row = "flex min-h-14 w-full items-center justify-between gap-4 px-4 py-3 text-left text-base font-medium text-neutral-900 hover:bg-neutral-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px]";
const list = "divide-y divide-neutral-200 rounded-2xl border border-neutral-200 bg-white";

export function ClassServiceRecruitment({ item, preview = false }: { item: MenuItem; preview?: boolean }) {
  return <article className="mx-auto grid w-full max-w-xl gap-5">
    <h1 className="break-words text-3xl font-bold tracking-tight text-neutral-950">{item.title}の募集</h1>
    {item.introduction && <p className="whitespace-pre-wrap break-words text-neutral-700">{item.introduction}</p>}
    <ul aria-label="申込方法" className={list}>{item.options.map(option => <li key={option.href}>
      {preview ? <span className={row}>{option.label}</span> : <Link href={option.href} className={row}>{option.label}</Link>}
    </li>)}</ul>
  </article>;
}

export default function ClassBusinessRecruitmentMenu({ name, introduction, schoolId, items, preview = false, draftServices = [], onIntroductionChange, onSave, saving = false, flowSteps = {} }: {
  name: string;
  introduction: string;
  schoolId: string;
  items: MenuItem[];
  draftServices?: DraftRecruitmentService[];
  preview?: boolean;
  onIntroductionChange?: (value: string) => void;
  onSave?: () => void;
  saving?: boolean;
  flowSteps?: Record<string, string[]>;
}) {
  const [mode, setMode] = useState<"test" | "flow" | "edit">("test");
  const editing = mode === "edit";
  const [testIndex, setTestIndex] = useState(0);
  const [activeButton, setActiveButton] = useState<string | null>(null);
  const [labels, setLabels] = useState<Record<string, string>>({});
  const [buttonFlows, setButtonFlows] = useState<Record<string, string[]>>({});
  const [compact, setCompact] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const service = preview ? items.find(item => item.key === selected) : undefined;
  const draft = preview ? draftServices.find(item => item.id === selected) : undefined;
  const shell = (body: ReactNode) => <div className={compact ? "grid gap-3" : "grid gap-5"}>
    {preview && <div className="flex flex-wrap gap-2 border-b border-neutral-200 pb-3">
      {([["test", "見え方・動作テスト"], ["flow", "流れを見る"], ["edit", "編集"]] as const).map(([id, label]) =>
        <button key={id} type="button" aria-pressed={mode === id}
          className={"rounded border px-3 py-2 text-sm font-medium " + (mode === id ? "border-sky-800 bg-sky-800 text-white" : "border-neutral-300 bg-white text-neutral-700")}
          onClick={() => { setMode(id); setActiveButton(null); setTestIndex(0); }}>{label}</button>)}
      {editing && <label className="flex items-center gap-2 px-2 text-sm"><input type="checkbox" checked={compact} onChange={e => setCompact(e.target.checked)} />余白を詰める</label>}
      {editing && !selected && onSave && <button type="button" disabled={saving} className="rounded border px-3 py-2 text-sm" onClick={onSave}>案内文を保存</button>}
    </div>}
    {body}
  </div>;
  const labelEditor = (key: string, fallback: string) => editing && <label className="grid gap-1 px-3 pb-3 text-sm">
    ボタンの文言<input className="rounded border px-2 py-1" maxLength={120} value={labels[key] ?? fallback} onChange={e => setLabels(old => ({ ...old, [key]: e.target.value }))} />
  </label>;
  const back = <button type="button" className="w-fit text-sm underline" onClick={() => { setSelected(null); setActiveButton(null); }}>‹ 事業の募集ページに戻る</button>;
  if (draft || service) {
    const key = draft?.id ?? service?.key ?? "";
    const standard = flowSteps[key] ?? ["募集ページ", "申込", "受付確定"];
    const options = service?.options ?? [{ href: key, label: "申し込む（未完成）" }];
    const routeSteps = ["説明会予約", "説明会・体験"];
    const selectable = ["テスト", "運営者の確認", "規約同意"];
    const application = standard.find(step => ["参加申込","受講申込","入会申込","申込"].includes(step)) ?? "申込";
    const direct = standard.filter(step => !routeSteps.includes(step));
    const briefing = direct.flatMap(step => step === application ? [...routeSteps, step] : [step]);
    const testOption = mode === "test" ? options.find(option => key + "|" + option.href === activeButton) : undefined;
    if (testOption && activeButton) {
      const steps = (buttonFlows[activeButton] ?? standard).slice(1);
      const step = steps[testIndex];
      return shell(<section className="mx-auto grid w-full max-w-xl gap-4 rounded-lg border border-sky-200 bg-white p-4">
        <button type="button" className="w-fit text-sm underline" onClick={() => setActiveButton(null)}>‹ サービスページに戻る</button>
        <p className="text-xs font-medium text-sky-900">動作テスト · 実際の申込や決済は行いません</p>
        <h2 className="text-2xl font-bold">{step ?? "動作テスト完了"}</h2>
        {step && <p className="text-sm text-neutral-600">工程 {testIndex + 1} / {steps.length} · {draft?.title ?? service?.title}</p>}
        <div className="flex flex-wrap gap-3">
          {testIndex > 0 && <button type="button" className="rounded border px-3 py-2 text-sm" onClick={() => setTestIndex(index => index - 1)}>前へ</button>}
          {step && <button type="button" className="rounded bg-sky-800 px-3 py-2 text-sm text-white" onClick={() => setTestIndex(index => index + 1)}>{testIndex + 1 === steps.length ? "テストを完了する" : "次の工程へ"}</button>}
        </div>
      </section>);
    }
    return shell(<article className="mx-auto grid w-full max-w-xl gap-5">
      {back}
      <h1 className="break-words text-3xl font-bold">{draft?.title ?? service?.title}</h1>
      {service?.introduction && <p className="whitespace-pre-wrap break-words">{service.introduction}</p>}
      <ul className={list}>{options.map(option => {
        const buttonKey = key + "|" + option.href;
        const expanded = activeButton === buttonKey;
        const steps = buttonFlows[buttonKey] ?? standard;
        function setSteps(next: string[]) {
          setButtonFlows(current => ({...current, [buttonKey]:next}));
        }
        return <li key={option.href}>
          <button type="button" className={row} aria-expanded={expanded} onClick={() => { setTestIndex(0); setActiveButton(expanded ? null : buttonKey); }}>{labels[buttonKey]?.trim() || option.label}</button>
          {expanded && <section className="grid gap-3 border-t bg-neutral-50 p-3">
            {labelEditor(buttonKey, option.label)}
            <h2 className="font-semibold">ボタンを押した後の流れ</h2>
            {editing && <div className="flex flex-wrap gap-2">
              <button type="button" className="rounded border bg-white px-3 py-2 text-sm" onClick={() => setSteps(direct)}>そのまま申し込む</button>
              <button type="button" className="rounded border bg-white px-3 py-2 text-sm" onClick={() => setSteps(briefing)}>体験・説明会を経て申し込む</button>
            </div>}
            <ol className="grid gap-2 text-sm">{steps.map((step,index) => <li key={step} className="flex items-center justify-between gap-2">
              <span className="min-w-0 flex-1 rounded border bg-white px-3 py-2">{index > 0 && <span aria-hidden="true" className="mr-2 text-neutral-500">↓</span>}{step}</span>
              {editing && (selectable.includes(step) || routeSteps.includes(step)) && <button type="button" className="rounded border px-2 py-1" aria-label={step + "を削除"} onClick={() => setSteps(steps.filter(item => routeSteps.includes(step) ? !routeSteps.includes(item) : item !== step))}>削除</button>}
            </li>)}</ol>
            {editing && <label className="grid gap-1 text-sm">工程を追加
              <select className="rounded border bg-white px-2 py-1" value="" onChange={event => {
                const step = event.target.value;
                if (!step) return;
                if (step === routeSteps[1]) {
                  setSteps(steps.flatMap(item => item === application ? [...routeSteps,item] : [item]));
                  return;
                }
                const insertAt = steps.findIndex(item => /決済|確定|当日払い/.test(item));
                const index = insertAt < 0 ? steps.length : insertAt;
                setSteps([...steps.slice(0,index),step,...steps.slice(index)]);
              }}>
                <option value="">工程を選ぶ</option>
                {[routeSteps[1],...selectable].filter(step => !steps.includes(step)).map(step => <option key={step} value={step}>{step}</option>)}
              </select>
            </label>}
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
          ? <button type="button" className={row} onClick={() => setSelected(item.key)}>{labels[item.key]?.trim() || item.title + "の申込"} <span aria-hidden="true">›</span></button>
          : <Link href={classBusinessFrontPath(schoolId) + "/" + encodeURIComponent(item.key)} className={row}>{item.title}の申込 <span aria-hidden="true">›</span></Link>}
        {labelEditor(item.key, item.title + "の申込")}
      </li>)}
      {preview && draftServices.map(item => <li key={item.id}>
        <button type="button" className={row} onClick={() => setSelected(item.id)}>{labels[item.id]?.trim() || item.title + "（下書き）を申し込む"} <span aria-hidden="true">›</span></button>
        {labelEditor(item.id, item.title + "（下書き）を申し込む")}
      </li>)}
    </ul>}
  </article>);
}
