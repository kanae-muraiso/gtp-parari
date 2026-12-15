"use client";
// 2026-12-15 JST | Compose the same writing panels in a standalone PAGE or BOOK.
import { useMemo, useState, useRef, type ReactNode } from "react";
import type { PlanEntitlements } from "@/lib/billing/plan";
import { issuePage, readIssue } from "@/lib/parari/newsletter/workDraft";
import { field } from "@/lib/parari/newsletter/manual";
import { layout, standard, type Draft } from "@/lib/parari/newsletter/edition";
import { useOutsideClick } from "../hooks/useOutsideClick";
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
  book?: { title: string; publisher: string; number: number; manage?: string };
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
  const [info, setInfo] = useState<"BOOK" | "PAGE" | null>(null);
  const controls = useRef<HTMLDivElement>(null);
  const infoBody = useRef<HTMLDivElement>(null);
  useOutsideClick(controls, () => setInfo(null), infoBody, Boolean(info));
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
          {focus.quiet && (
            <button
              type="button"
              aria-label="編集メニュー"
              aria-expanded={focus.toolsOpen}
              className="grid size-9 place-items-center"
              onClick={() => {
                setInfo(null);
                focus.showTools(!focus.toolsOpen);
              }}
            >
              <svg
                aria-hidden="true"
                width="20"
                height="20"
                viewBox="0 0 20 20"
                fill="currentColor"
              >
                <circle cx="4" cy="10" r="1.6" />
                <circle cx="10" cy="10" r="1.6" />
                <circle cx="16" cy="10" r="1.6" />
              </svg>
            </button>
          )}
          {(!focus.quiet || focus.toolsOpen) && (
            <>
              <div ref={controls} className="flex gap-1">
                {(["BOOK", "PAGE"] as const).map((key) =>
                  key === "BOOK" && !book ? null : (
                    <button
                      type="button"
                      key={key}
                      aria-expanded={info === key}
                      onClick={() => setInfo(info === key ? null : key)}
                      className="min-h-7 px-1 hover:text-neutral-800"
                    >
                      {info === key ? "▾" : "▸"} {key}
                    </button>
                  ),
                )}
              </div>
              {toolbar}
              {focus.menu}
              {prefix}
              {info && (
                <div ref={infoBody} className="order-last w-full border-t py-3">
                  {info === "BOOK" && book ? (
                    <div className="space-y-2 text-sm">
                      <b>誌名　{book.title}</b>
                      <p>発行者　{book.publisher || "未設定"}</p>
                      <p>
                        第{book.number}号　{draft.title || "特集タイトル未設定"}
                      </p>
                      {book.manage && (
                        <a
                          className="inline-block underline"
                          href={book.manage}
                        >
                          BOOK設定・発行管理を開く
                        </a>
                      )}
                    </div>
                  ) : (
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
                  )}
                </div>
              )}
            </>
          )}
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
          onPointerDown={() => {
            if (focus.toolsOpen) focus.showTools(false);
          }}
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
