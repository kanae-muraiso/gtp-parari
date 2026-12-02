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
  const [editing, setEditing] = useState(false);
  const [showFlow, setShowFlow] = useState(false);
  const [labels, setLabels] = useState<Record<string, string>>({});
  const [optionalSteps, setOptionalSteps] = useState<Record<string, string[]>>({});
  const [compact, setCompact] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const service = preview ? items.find(item => item.key === selected) : undefined;
  const draft = preview ? draftServices.find(item => item.id === selected) : undefined;
  const shell = (body: ReactNode) => <div className={compact ? "grid gap-3" : "grid gap-5"}>
    {preview && <div className="flex flex-wrap gap-2 border-b border-neutral-200 pb-3">
      <button type="button" aria-pressed={!editing} className="rounded border px-3 py-2 text-sm" onClick={() => { setEditing(false); setShowFlow(false); }}>見え方</button>
      <button type="button" aria-pressed={editing} className="rounded border px-3 py-2 text-sm" onClick={() => setEditing(true)}>編集</button>
      {editing && <label className="flex items-center gap-2 px-2 text-sm"><input type="checkbox" checked={compact} onChange={e => setCompact(e.target.checked)} />余白を詰める</label>}
      {editing && onSave && <button type="button" disabled={saving} className="rounded border px-3 py-2 text-sm" onClick={onSave}>案内文を保存</button>}
    </div>}
    {body}
  </div>;
  const labelEditor = (key: string, fallback: string) => editing && <label className="grid gap-1 px-3 pb-3 text-sm">
    ボタンの文言<input className="rounded border px-2 py-1" maxLength={120} value={labels[key] ?? fallback} onChange={e => setLabels(old => ({ ...old, [key]: e.target.value }))} />
  </label>;
  const back = <button type="button" className="w-fit text-sm underline" onClick={() => { setSelected(null); setShowFlow(false); }}>‹ 事業の募集ページに戻る</button>;
  if (draft || service) {
    const key = draft?.id ?? service?.key ?? "";
    const steps = flowSteps[key] ?? ["募集ページ", "申込", "受付確定"];
    const extras = optionalSteps[key] ?? [];
    const composedSteps = [...steps.slice(0, -1), ...extras.filter(step => !steps.includes(step)), ...steps.slice(-1)];
    const options = service?.options ?? [{ href: key, label: "申し込む（未完成）" }];
    return shell(<article className="mx-auto grid w-full max-w-xl gap-5">
      {back}
      <h1 className="break-words text-3xl font-bold">{draft?.title ?? service?.title}</h1>
      {service?.introduction && <p className="whitespace-pre-wrap break-words">{service.introduction}</p>}
      <ul className={list}>{options.map(option => <li key={option.href}>
        <button type="button" className={row} onClick={() => setShowFlow(value => !value)}>{labels[option.href]?.trim() || option.label}</button>
        {labelEditor(option.href, option.label)}
      </li>)}</ul>
      {showFlow && <section className="grid gap-2 rounded-lg border bg-white p-3">
        <h2 className="font-semibold">申込フロー</h2>
        <p className="text-sm">{composedSteps.join(" → ")}</p>
        {editing && <fieldset className="grid gap-2 text-sm"><legend className="font-medium">追加する工程（試作）</legend>
          {["説明会", "テスト", "規約同意"].map(step => <label key={step} className="flex items-center gap-2">
            <input type="checkbox" checked={steps.includes(step) || extras.includes(step)} disabled={steps.includes(step)} onChange={event => setOptionalSteps(old => ({ ...old, [key]: event.target.checked ? [...extras, step] : extras.filter(item => item !== step) }))} />{step}
          </label>)}
        </fieldset>}
        {draft && <p className="text-sm">受付を始めるには、このサービスの募集設定が必要です。</p>}
      </section>}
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
