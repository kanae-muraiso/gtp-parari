"use client";

import type { PanelEditorProps } from "../panelDefinitionTypes";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import type { ClassCommunicationData } from "./classCommunicationTypes";
import { serializeClassCommunicationPanel } from "./classCommunicationTypes";

type BusinessOption = { id: string; name: string };

export function ClassCommunicationPanelEditor({
  data,
  onChangeRaw,
  renderNestedPanelEditor,
}: PanelEditorProps<ClassCommunicationData>) {
  const [businesses, setBusinesses] = useState<BusinessOption[]>([]);
  const [loadError, setLoadError] = useState("");
  useEffect(() => {
    let active = true;
    void (async () => {
      if (!supabase) return;
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) return;
      const response = await fetch("/api/classes?businesses=1", { headers: { Authorization: `Bearer ${session.access_token}` }, cache: "no-store" });
      const body = await response.json().catch(() => null);
      if (!active) return;
      if (!response.ok || !body?.ok) { setLoadError(body?.message || "CLASS事業を取得できませんでした。"); return; }
      setBusinesses((body.businesses ?? []).filter((row: unknown): row is BusinessOption =>
        Boolean(row && typeof row === "object" && typeof (row as BusinessOption).id === "string" && typeof (row as BusinessOption).name === "string")));
    })().catch(() => { if (active) setLoadError("CLASS事業を取得できませんでした。"); });
    return () => { active = false; };
  }, []);
  const change = (patch: Partial<ClassCommunicationData>) =>
    onChangeRaw?.(serializeClassCommunicationPanel({ ...data, ...patch }));
  const updateChoice = (id: string, patch: Partial<ClassCommunicationData["choices"][number]>) =>
    change({ choices: data.choices.map(choice => choice.id === id ? { ...choice, ...patch } : choice) });

  return (
    <section className="space-y-4 rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4">
      <header>
        <h3 className="font-bold text-emerald-950">通信・許可と次の手続き</h3>
        <p className="mt-1 text-sm leading-6 text-neutral-600">
          生徒の選択で自動的に進めるか、主催者の回答を待つかを選び、後続の内容まで一続きで設計します。
        </p>
      </header>

      <label className="block text-sm font-semibold text-neutral-800">
        この通信を使う事業
        <select value={data.schoolId} onChange={(event) => change({ schoolId: event.target.value })}
          className="mt-1 w-full rounded-xl border border-neutral-200 bg-white px-3 py-2 font-normal">
          <option value="">事業を選択してください</option>
          {businesses.map((business) => <option key={business.id} value={business.id}>{business.name}</option>)}
        </select>
        {loadError ? <span className="mt-1 block text-xs font-normal text-rose-700">{loadError}</span> : null}
      </label>

      <label className="block text-sm font-semibold text-neutral-800">
        回答方法
        <select value={data.mode} onChange={(event) => change({ mode: event.target.value === "choice" ? "choice" : "approval" })}
          className="mt-1 w-full rounded-xl border border-neutral-200 bg-white px-3 py-2 font-normal">
          <option value="choice">選択肢から選ぶ（主催者への連絡なし）</option>
          <option value="approval">主催者に許可を求める</option>
        </select>
        <span className="mt-1 block text-xs font-normal text-neutral-600">
          自動分岐では、選んだ生徒だけに対応する内容を表示します。主催者への通知は送られません。
        </span>
      </label>

      <label className="block text-sm font-semibold text-neutral-800">
        生徒に見せる説明
        <textarea
          value={data.prompt}
          onChange={(event) => change({ prompt: event.target.value })}
          className="mt-1 min-h-24 w-full rounded-xl border border-neutral-200 bg-white p-3 font-normal leading-6"
          placeholder="申請の条件や、確認してほしい内容を書きます。"
        />
      </label>

      {data.mode === "approval" ? <div className="grid gap-3 sm:grid-cols-2">
        {([
          ["requestLabel", "申請ボタン"],
          ["pendingText", "回答待ちの表示"],
          ["approvedText", "許可されたときの表示"],
          ["deniedText", "許可されなかったときの表示"],
        ] as const).map(([key, label]) => (
          <label key={key} className="block text-sm font-semibold text-neutral-800">
            {label}
            <input
              value={data[key]}
              onChange={(event) => change({ [key]: event.target.value } as Partial<ClassCommunicationData>)}
              className="mt-1 w-full rounded-xl border border-neutral-200 bg-white px-3 py-2 font-normal"
            />
          </label>
        ))}
      </div> : null}

      {data.mode === "approval" ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3">
          <div className="mb-2 font-semibold text-amber-950">許可後に開く内容</div>
          <p className="mb-3 text-sm leading-6 text-neutral-700">次のPAGEに載せる案内や、次の申請・フォームなどをここに組み立てます。</p>
          {renderNestedPanelEditor ? renderNestedPanelEditor({ value: data.afterSsot, onChange: afterSsot => change({ afterSsot }) }) :
            <textarea value={data.afterSsot} onChange={event => change({ afterSsot: event.target.value })} className="min-h-32 w-full rounded-xl border border-neutral-200 bg-white p-3 font-mono text-xs leading-6" placeholder="次の手続きの内容" />}
        </div>
      ) : (
        <div className="space-y-3 rounded-xl border border-sky-200 bg-sky-50 p-3">
          <div>
            <div className="font-semibold text-sky-950">選択肢と、選んだ後に表示する内容</div>
            <p className="mt-1 text-sm leading-6 text-neutral-700">選択肢ごとに案内や次のパネルを設計できます。生徒の選択は本人の通信状況として保存されます。</p>
          </div>
          {data.choices.map((choice, index) => (
            <article key={choice.id} className="space-y-2 rounded-xl border border-sky-200 bg-white p-3">
              <div className="flex items-center justify-between gap-2">
                <strong className="text-sm">選択肢 {index + 1}</strong>
                <button type="button" className="min-h-9 rounded-lg border px-2 text-sm" onClick={() => change({ choices: data.choices.filter(item => item.id !== choice.id) })}>削除</button>
              </div>
              <label className="block text-sm font-semibold">表示する選択肢
                <input value={choice.label} onChange={event => updateChoice(choice.id, { label: event.target.value })} className="mt-1 w-full rounded-lg border px-3 py-2 font-normal" placeholder="例：体験レッスンを希望する" />
              </label>
              <div className="rounded-lg bg-sky-50 p-2">
                <div className="mb-2 text-sm font-semibold">この回答を選んだ後の内容</div>
                {renderNestedPanelEditor ? renderNestedPanelEditor({ value: choice.bodySsot, onChange: bodySsot => updateChoice(choice.id, { bodySsot }) }) :
                  <textarea value={choice.bodySsot} onChange={event => updateChoice(choice.id, { bodySsot: event.target.value })} className="min-h-28 w-full rounded-lg border p-2 font-mono text-xs" />}
              </div>
            </article>
          ))}
          <button type="button" className="min-h-10 w-full rounded-lg border border-dashed border-sky-400 bg-white font-semibold text-sky-900" onClick={() => change({ choices: [...data.choices, { id: crypto.randomUUID(), label: "新しい選択肢", bodySsot: "[T]\n選択後に表示する内容" }] })}>＋ 選択肢を追加</button>
        </div>
      )}
    </section>
  );
}
