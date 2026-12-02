"use client";

import Link from "next/link";
import { useState } from "react";
import { classBusinessFrontPath, type recruitmentMenuItems } from "@/lib/classBusinessFront";

export type DraftRecruitmentService = { id: string; title: string; open: () => void };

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

export default function ClassBusinessRecruitmentMenu({ name, introduction, schoolId, items, preview = false, draftServices = [] }: {
  name: string;
  introduction: string;
  schoolId: string;
  items: MenuItem[];
  draftServices?: DraftRecruitmentService[];
  preview?: boolean;
}) {
  const [selected, setSelected] = useState<string | null>(null);
  const service = preview ? items.find(item => item.key === selected) : undefined;
  const draft = preview ? draftServices.find(item => item.id === selected) : undefined;
  if (draft) return <article className="mx-auto grid w-full max-w-xl gap-5">
    <button type="button" className="w-fit text-sm underline" onClick={() => setSelected(null)}>‹ 事業の募集ページに戻る</button>
    <h1 className="break-words text-3xl font-bold tracking-tight text-neutral-950">{draft.title}</h1>
    <button type="button" className={list + " " + row} onClick={draft.open}>申し込む（未完成） <span aria-hidden="true">›</span></button>
    <p className="text-sm text-neutral-600">「申し込む（未完成）」を押すと、このサービスの受付設定を開けます。</p>
  </article>;
  if (service) return <div className="grid gap-5">
    <button type="button" className="mx-auto w-fit text-sm underline" onClick={() => setSelected(null)}>‹ 事業の募集ページに戻る</button>
    <ClassServiceRecruitment item={service} preview />
  </div>;
  return <article className="mx-auto grid w-full max-w-xl gap-5">
    <h1 className="break-words text-3xl font-bold tracking-tight text-neutral-950 sm:text-4xl">{name}</h1>
    {introduction && <p className="whitespace-pre-wrap break-words text-neutral-700">{introduction}</p>}
    {(items.length > 0 || preview && draftServices.length > 0) && <ul aria-label="募集メニュー" className={list}>
      {items.map(item => <li key={item.key}>
        {preview
          ? <button type="button" className={row} onClick={() => setSelected(item.key)}>{item.title}の申込 <span aria-hidden="true">›</span></button>
          : <Link href={classBusinessFrontPath(schoolId) + "/" + encodeURIComponent(item.key)} className={row}>{item.title}の申込 <span aria-hidden="true">›</span></Link>}
      </li>)}
      {preview && draftServices.map(item => <li key={item.id}>
        <button type="button" className={row} onClick={() => setSelected(item.id)}>{item.title}（下書き）を申し込む <span aria-hidden="true">›</span></button>
      </li>)}
    </ul>}
  </article>;
}
