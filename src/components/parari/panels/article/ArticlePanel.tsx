"use client";

// 2026-12-15 JST — PART: ARTICLE content only. The existing PanelBlockCard owns
// the editor mode, frame, actions and onChangeRaw; the nested composer owns TEXT/IMAGE/BUTTON.
import { useEffect, useState, type ReactNode } from "react";
import { usePreferredUiLocale } from "@/components/parari/settings/PreferredUiLocale";
import type { PanelEditorProps, PanelRendererProps } from "../panelDefinitionTypes";
import { isSupportedArticleBody, serializeArticlePanel, type ArticlePanelData } from "./articleSsot";

export function ArticleContent({ title, children, headingId }: { title: string; children?: ReactNode; headingId?: string }) {
  return <article className="min-w-0 break-words">
    {title && <h2 id={headingId} className={"mb-3 text-xl font-semibold leading-snug" + (headingId ? " scroll-mt-24" : "")}>{title}</h2>}
    {children}
  </article>;
}

export function ArticlePanelRenderer({ data, renderNestedPanelViewer, headingId }: PanelRendererProps<ArticlePanelData>) {
  if (!data.valid) return null;
  return <ArticleContent title={data.title} headingId={headingId}>
    {data.bodySsot && renderNestedPanelViewer?.(data.bodySsot)}
  </ArticleContent>;
}

export function ArticlePanelEditor({ data, onChangeRaw, renderNestedPanelEditor }: PanelEditorProps<ArticlePanelData>) {
  const { t, locale } = usePreferredUiLocale("ja");
  const [title, setTitle] = useState(data.title);
  const [unsupported, setUnsupported] = useState(false);
  useEffect(() => setTitle(data.title), [data.title]);
  const unsupportedMessage = locale === "ja"
    ? "この記事の編集に対応していないPANELが含まれています。SSOTは変更していません。"
    : "This article contains an unsupported panel. The SSOT has not been changed.";
  if (!data.valid) return <p role="alert" className="text-sm text-neutral-600">{unsupportedMessage}</p>;
  const commit = (nextTitle: string, bodySsot: string) => {
    if (!isSupportedArticleBody(bodySsot)) { setUnsupported(true); return; }
    setUnsupported(false);
    onChangeRaw?.(serializeArticlePanel({ title: nextTitle, bodySsot, valid: true }));
  };
  return <article className="min-w-0 break-words">
    <input
      aria-label={locale === "ja" ? "記事タイトル" : "Article title"}
      placeholder={t("studio.title")}
      value={title}
      onChange={(event) => setTitle(event.currentTarget.value)}
      onBlur={(event) => { if (event.currentTarget.value.trim() !== data.title) commit(event.currentTarget.value, data.bodySsot); }}
      className="mb-3 w-full border-0 bg-transparent p-0 text-xl font-semibold leading-snug outline-none placeholder:text-neutral-400"
    />
    {renderNestedPanelEditor?.({
      value: data.bodySsot,
      onChange: (bodySsot) => commit(title, bodySsot),
      inheritFocus: true,
    })}
    {unsupported && <p role="alert" className="text-sm text-neutral-600">{unsupportedMessage}</p>}
  </article>;
}
