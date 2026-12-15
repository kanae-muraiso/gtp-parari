"use client";
// 2026-12-15 JST | Compose the same writing panels in a standalone PAGE or BOOK.
import { useMemo, useState, useRef, type ReactNode } from "react";
import type { PlanEntitlements } from "@/lib/billing/plan";
import { issuePage, readIssue } from "@/lib/parari/newsletter/workDraft";
import { field } from "@/lib/parari/newsletter/manual";
import { layout, standard, type Draft } from "@/lib/parari/newsletter/edition";
import { ArticlePlan } from "./ArticlePanels";
import { Cover, CoverSettings, ArticleSettings } from "./Cover";
import { ContentsSettings } from "./Contents";
import { CoverChoices, Line, Pages, type PickPhoto } from "./WritingDesk";
import { WritingPanel, useWritingPanels } from "./WritingPanel";
import { looks } from "./paper";
import { photo } from "./photo";
import css from "./desk.module.css";

type Props = {
  value: string;
  onChange: (value: string) => void;
  book?: { title: string; publisher: string; number: number };
  toolbar?: ReactNode;
  prefix?: ReactNode;
  entitlements?: PlanEntitlements;
};
export function IssuePanels(props: Props) {
  const draft = useMemo(() => {
    try {
      return readIssue(props.value);
    } catch {
      return null;
    }
  }, [props.value]);
  if (!draft)
    return <p role="alert">誌面を読み込めません。原稿は変更されていません。</p>;
  return <IssueContent {...props} draft={draft} />;
}
function IssueContent({
  value,
  onChange,
  book,
  toolbar,
  prefix,
  entitlements,
  draft: stored,
}: Props & { draft: Draft }) {
  const [warning, warn] = useState("");
  const [busy, wait] = useState(false);
  // Keep an in-progress trailing space while the canonical header is trimmed.
  // Any different incoming SSOT (including undo) takes precedence.
  const [input, setInput] = useState<{ source: string; draft: Draft } | null>(
    null,
  );
  const draft = input?.source === value ? input.draft : stored;
  const latest = useRef(value);
  latest.current = value;
  const panels = draft.panels!;
  const design = draft.design ?? standard;
  const hasToc = layout(panels).toc.length > 0;
  const focus = useWritingPanels([
    "cover",
    ...(hasToc ? ["toc"] : []),
    ...panels.map((_, i) => String(i)),
  ]);
  const identity = {
    title: book?.title ?? "",
    publisher: book?.publisher ?? "",
    last_number: Math.max(0, (book?.number ?? 1) - 1),
  };
  const [, ink, paper, serif] = looks[design.theme];
  function update(patch: Partial<Draft>) {
    if (latest.current !== value) {
      warn(
        "原稿が更新されたため、この変更は保存されませんでした。もう一度お試しください。",
      );
      return;
    }
    try {
      const next = { ...draft, ...patch };
      const source = issuePage(next, field(value, "originBookId"), value);
      setInput({ source, draft: next });
      if (source !== value) onChange(source);
      warn("");
    } catch {
      warn(
        "この変更は未保存です。文字数、画像数、パネルの内容を確認してください。",
      );
    }
  }
  const choose: PickPhoto = async (file, done, cover) => {
    wait(true);
    try {
      done(await photo(file, cover));
    } catch (e) {
      warn((e as Error).message);
    } finally {
      wait(false);
    }
  };
  const feature = (
    <Line
      label="特集タイトル"
      design={design}
      text={draft.title}
      change={(title) => update({ title })}
    />
  );
  const cover = (
    <Cover
      book={identity}
      design={design}
      src={draft.cover}
      number={identity.last_number + 1}
      feature={draft.title || "特集タイトル"}
      author={draft.author}
      edit={(key) => (key === "feature" ? feature : undefined)}
    />
  );
  const toc = (
    <ContentsSettings
      design={design}
      hasEntries={hasToc}
      change={(design) => update({ design })}
      structure={() => {
        const first = panels.findIndex(
          (p) => p.kind === "article" || p.kind === "headline",
        );
        if (first >= 0) focus.change(String(first), "edit");
      }}
    />
  );
  return (
    <ArticlePlan.Provider value={entitlements}>
      <div className={css.studio} data-newsletter-page="">
        <div
          className="flex flex-wrap items-center gap-2 border-b bg-white text-xs text-neutral-500"
          data-focus-toolbar
        >
          {toolbar}
          {focus.menu}
          {prefix}
          <details className="w-full">
            <summary className="cursor-pointer py-2">今号の設定</summary>
            <div className={css.inputs}>
              <label>
                特集タイトル
                <input
                  maxLength={120}
                  value={draft.title}
                  onChange={(e) => update({ title: e.target.value })}
                />
              </label>
              <label>
                執筆者
                <input
                  maxLength={100}
                  value={draft.author}
                  onChange={(e) => update({ author: e.target.value })}
                />
              </label>
              <ArticleSettings
                value={design}
                change={(design) => update({ design })}
              />
              {!hasToc && toc}
            </div>
          </details>
        </div>
        {warning && (
          <p
            className="sticky top-12 z-40 bg-amber-50 p-2 text-sm text-amber-900"
            role="alert"
          >
            {warning}
          </p>
        )}
        <fieldset
          disabled={busy}
          className={css.paper}
          style={{
            minWidth: 0,
            color: ink,
            background: paper,
            fontFamily: serif ? "serif" : "sans-serif",
          }}
        >
          <WritingPanel
            id="cover"
            name="COVER"
            focus={focus}
            settings={
              <>
                {cover}
                <CoverSettings
                  value={design}
                  change={(design) => update({ design })}
                />
                <details>
                  <summary>表紙のレイアウト・画像</summary>
                  <CoverChoices
                    book={identity}
                    draft={draft}
                    update={update}
                    photo={choose}
                  />
                </details>
                <details>
                  <summary>配色・書体</summary>
                  <CoverChoices
                    styles
                    draft={draft}
                    update={update}
                    photo={choose}
                  />
                </details>
              </>
            }
          >
            {cover}
          </WritingPanel>
          <div className={css.body}>
            <Pages
              focus={focus}
              publisher={identity.publisher}
              design={design}
              list={panels}
              style={design.article}
              update={(panels) => update({ panels })}
              photo={choose}
              tocSettings={toc}
            />
          </div>
        </fieldset>
      </div>
    </ArticlePlan.Provider>
  );
}
