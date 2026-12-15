"use client";
// 2026-12-15 JST | Structured issues in the ordinary BOOK editor.
import { useState, useId } from "react";
import { issuePage, readIssue } from "@/lib/parari/newsletter/workDraft";
import { field } from "@/lib/parari/newsletter/manual";
import { type Draft, standard } from "@/lib/parari/newsletter/edition";
import { CoverChoices } from "./WritingDesk";
import { PanelEditor } from "./PanelEditor";
import { ContentsSettings } from "./Contents";
import { photo } from "./photo";

export function BookIssue({
  value,
  change,
  parent,
}: {
  value: string;
  change: (s: string) => void;
  parent: string;
}) {
  const articleId = useId();
  const [problem, warn] = useState("");
  const [busy, wait] = useState(false);
  let draft: Draft;
  try {
    draft = readIssue(value);
  } catch {
    return <p role="alert">誌面を読み込めません。原稿は変更されていません。</p>;
  }
  const design = draft.design ?? standard;
  function update(p: Partial<Draft>) {
    try {
      change(
        issuePage(
          { ...draft, ...p },
          field(value, "originBookId") || parent,
          value,
        ),
      );
      warn("");
    } catch {
      warn(
        "文字数・画像数・パネルの内容を確認してください。この変更は保存されていません。",
      );
    }
  }
  const choose = async (f: File, done: (s: string) => void, cover = false) => {
    wait(true);
    try {
      done(await photo(f, cover));
    } catch (e) {
      warn((e as Error).message);
    } finally {
      wait(false);
    }
  };
  return (
    <fieldset disabled={busy} className="min-w-0 space-y-4 p-3">
      <label className="block text-sm">
        特集タイトル
        <input
          className="block w-full border-b py-2 text-xl"
          value={draft.title}
          maxLength={120}
          onChange={(e) => update({ title: e.target.value })}
        />
      </label>
      <label className="block text-sm">
        執筆者
        <input
          className="block w-full border-b py-2"
          value={draft.author}
          maxLength={100}
          onChange={(e) => update({ author: e.target.value })}
        />
      </label>
      <details>
        <summary>表紙と目次</summary>
        <img src={draft.cover} alt="今号の表紙" className="mx-auto max-h-60" />
        <CoverChoices draft={draft} photo={choose} update={update} part="art" />
        <ContentsSettings
          design={design}
          hasEntries={
            !!draft.panels?.some(
              (p) => (p.kind === "article" || p.kind === "headline") && p.toc,
            )
          }
          change={(design) => update({ design })}
          structure={() =>
            document.getElementById(articleId)?.scrollIntoView()
          }
        />
      </details>
      {problem && <p role="alert">{problem}</p>}
      <div id={articleId}>
        <PanelEditor
          style={design.article}
          panels={draft.panels!}
          onChange={(panels) => update({ panels })}
          chooseImage={choose}
        />
      </div>
    </fieldset>
  );
}
