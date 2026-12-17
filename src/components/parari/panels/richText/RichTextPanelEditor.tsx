// src/components/parari/panels/richText/RichTextPanelEditor.tsx
// src/components/parari/panels/richText/RichTextPanelEditor.tsx
// 2026-06-29 22:35 JST
// PART: RichText TEXT view/edit/summary
// コメント:
// - TEXTパネルも view / edit / summary を持つ
// - 初期状態は view
// - viewでは普通の本文として表示する
// - クリックでRichText編集に入る
// - edit中だけ操作ボタンを表示する

"use client";
import {usePreferredUiLocale} from "@/components/parari/settings/PreferredUiLocale";
import {translatePanelLabel} from "@/lib/parari/i18n/panelLabels";

import { useMemo, useRef, useState } from "react";
import { useEnglishAuthoring } from "@/components/parari/english/EnglishAuthoringProvider";
import { EnglishAuthoringMenu } from "@/components/parari/english/EnglishAuthoringMenu";
import {
  hasTextReadingSupport,
  type TextReadingSupportOptions,
} from "@/lib/parari/richText/textReadingSupport";
import {
  panelizeMarkedText,
  type PanelizeTag,
} from "@/lib/parari/ssot-v2/patchBlocks";
import {
  RichTextField,
  type RichTextPanelizePayload,
} from "./RichTextField";
import type { RichTextPanelReplaceResult } from "./richTextPanelTypes";
import RichTextRenderer from "@/components/parari/richText/RichTextRenderer";
import RichTextReadingSupportRenderer from "@/components/parari/richText/RichTextReadingSupportRenderer";
import { parseRichText } from "@/lib/parari/richText/parseRichText";

type RichTextPanelMode = "view" | "edit";

const LONG_TEXT_THRESHOLD = 30000;
// 長文もRichTextFieldで編集する。
// 旧textarea fallbackは緊急退避用としてコードだけ残す。
// const LONG_TEXT_THRESHOLD = Number.POSITIVE_INFINITY;

import { focusTextPresentation, insertFocusPanelAtMarker } from "@/lib/parari/ssot-v2/editorTextPanels";
import { panelInSet, type PanelSet } from "@/lib/parari/authoring/panelSets";

type RichTextPanelEditorProps = {
  framed?: boolean;
  /** Referenced PAGEs use BOOK outline callbacks, never inline structure tags. */
  allowInlineStructure?: boolean;
  focusWriting?: boolean;
  lastText?: boolean;
  compactFocus?: boolean;
  onBackspaceAtStart?: (currentText:string)=>boolean;
  joinCaretOffset?: number;
  editControls?: import("react").ReactNode;
  toolbarControls?: import("react").ReactNode;
  panelSet?: PanelSet;
  ssotText: string;
  placeholder?: string;
  onChangeSsotText: (nextSsotText: string) => void;
  onReplacePanel?: (result: RichTextPanelReplaceResult) => void;
  onDelete?: () => void;
  readingSupport?: TextReadingSupportOptions;
  onChangeReadingSupport?: (next: TextReadingSupportOptions) => void;
  panelizeActions?: Array<{
    tag: PanelizeTag;
    label: string;
  }>;
  onExtractSelectionToPage?: (payload: {
    selectedText: string;
  }) => void | Promise<void>;
  onSplitText?: (payload: {
    beforeTextSsot: string;
    afterTextSsot: string;
  }) => void;
  onSplitPageAtCursor?: (payload: {
    beforeTextSsot: string;
    afterTextSsot: string;
  }) => void | Promise<void>;
};

const DEFAULT_PANELIZE_ACTIONS: Array<{
  tag: PanelizeTag;
  label: string;
}> = [
  { tag: "CHAPTER", label: "章" },
  { tag: "PAGE", label: "PAGE" },

  { tag: "VIDEO", label: "動画" },
  { tag: "AUDIO", label: "音声" },
  { tag: "YOUTUBE", label: "YouTube" },

  { tag: "ACCORDION", label: "開閉" },
  { tag: "NOTICE", label: "お知らせ" },
  { tag: "LIST", label: "リスト" },
  { tag: "LINKS", label: "リンク" },
  { tag: "QA", label: "QA" },
  { tag: "BUTTON", label: "ボタン" },
];

export function RichTextPanelEditor({
  framed = false,
  allowInlineStructure = true,
  focusWriting = false,
  lastText = false,
  compactFocus = false,
  onBackspaceAtStart,
  joinCaretOffset,
  editControls,
  toolbarControls,
  ssotText,
  panelSet = "standard",
  placeholder: suppliedPlaceholder,
  onChangeSsotText,
  onReplacePanel,
  onDelete,
  readingSupport,
  onChangeReadingSupport,
  panelizeActions = DEFAULT_PANELIZE_ACTIONS,
  onExtractSelectionToPage,
  onSplitText,
  onSplitPageAtCursor,
}: RichTextPanelEditorProps) {
  const {t,locale}=usePreferredUiLocale("ja");
  const placeholder=suppliedPlaceholder??t("editor.bodyPlaceholder");
  const [mode, setMode] = useState<RichTextPanelMode>("view");
  const [englishMenuContainer, setEnglishMenuContainer] = useState<HTMLDivElement | null>(null);
  const englishAuthoring = useEnglishAuthoring();

  const availablePanelizeActions = panelizeActions.filter(action => panelInSet(action.tag, panelSet) &&
    (allowInlineStructure || (action.tag !== "CHAPTER" && (action.tag !== "PAGE" || Boolean(onSplitPageAtCursor || onExtractSelectionToPage))))).map(action=>({...action,label:translatePanelLabel(locale,action.label)}));
  const resolvedPanelizeActions = onExtractSelectionToPage
    ? availablePanelizeActions.map((action) =>
        action.tag === "PAGE"
          ? { ...action, label: t("panel.derivedPage") }
          : action,
      )
    : availablePanelizeActions;

  const handlePanelizeSelection = (payload: RichTextPanelizePayload) => {
    if (!allowInlineStructure && (payload.tag === "CHAPTER" ||
      (payload.tag === "PAGE" && (payload.selected.trim() ? !onExtractSelectionToPage : !onSplitPageAtCursor)))) {
      return;
    }
    if (
      payload.tag === "PAGE" &&
      onSplitPageAtCursor &&
      payload.selected.trim().length === 0
    ) {
      const markerIndex =
        payload.markedRaw.indexOf(payload.marker);

      if (markerIndex < 0) {
        window.alert(
          t("panel.splitError"),
        );
        return;
      }

      const beforeTextSsot =
        payload.markedRaw
          .slice(0, markerIndex)
          .trimEnd();
      const afterTextSsot =
        payload.markedRaw
          .slice(
            markerIndex + payload.marker.length,
          )
          .trimStart();

      if (
        !hasVisibleRichText(beforeTextSsot) ||
        !hasVisibleRichText(afterTextSsot)
      ) {
        window.alert(
          t("panel.splitHint"),
        );
        return;
      }

      void onSplitPageAtCursor({
        beforeTextSsot,
        afterTextSsot,
      });
      return;
    }

    if (
      payload.tag === "PAGE" &&
      onExtractSelectionToPage &&
      payload.selected.trim().length > 0
    ) {
      void onExtractSelectionToPage({
        selectedText: payload.selected,
      });
      return;
    }

    if (payload.selected.trim().length === 0) {
      const insertedPanelSsot = createInitialInlinePanelSsot(payload.tag);

      if (insertedPanelSsot.trim().length === 0) {
        return;
      }

      if (focusWriting) {
        const replacementSsot = insertFocusPanelAtMarker(payload.markedRaw, payload.marker, insertedPanelSsot);
        if (replacementSsot !== null) onReplacePanel?.({ replacementSsot });
        return;
      }

      onReplacePanel?.({
        replacementSsot: payload.markedRaw.replace(
          payload.marker,
          `\n\n${insertedPanelSsot}\n\n[T]\n`,
        ),
      });

      return;
    }

    const result = panelizeMarkedText({
      tag: payload.tag,
      markedRaw: payload.markedRaw,
      marker: payload.marker,
      selected: payload.selected,
    });

    if (!result.ok) {
      onChangeSsotText(
        removeParariPanelMarkers(
          payload.markedRaw.replace(payload.marker, payload.selected),
        ),
      );
      window.alert(getPanelizeErrorMessage(result));
      return;
    }

    onReplacePanel?.({
      replacementSsot: result.ssot,
    });
  };

  if(focusWriting){
    return <RichTextField quiet quietToolbar value={focusTextPresentation(ssotText)} onChange={onChangeSsotText} placeholder={placeholder}
      minHeightClassName="min-h-[1lh]" writingRunway onBackspaceAtStart={onBackspaceAtStart} joinCaretOffset={joinCaretOffset} readingSupport={readingSupport} onChangeReadingSupport={onChangeReadingSupport}
      panelizeActions={resolvedPanelizeActions} onPanelizeSelection={handlePanelizeSelection} onSplitText={onSplitText} toolbarControls={toolbarControls}/>;
  }

  if (mode === "view") {
    return (
      <div className="relative">
        {onDelete && !hasVisibleRichText(ssotText) ? (
          <button
            type="button"
            onClick={onDelete}
            aria-label={t("panel.deleteEmpty")}
            className="absolute right-2 top-2 z-10 rounded-full bg-white px-3 py-1 text-xs font-bold text-neutral-500 ring-1 ring-neutral-200 hover:bg-rose-50 hover:text-rose-600"
          >
            {t("works.delete")}
          </button>
        ) : null}
      <div
        role="button"
        tabIndex={0}
        onClick={() => setMode("edit")}
        onKeyDown={(event) => {
          if (event.target !== event.currentTarget) return;
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            setMode("edit");
          }
        }}
        className={`cursor-text rounded-xl bg-white py-3 text-base leading-8 text-neutral-900 transition hover:bg-neutral-50/60 ${framed ? "border border-neutral-200 px-4" : "px-0"}`}
        title={t("panel.clickEdit")}
      >
        {framed ? <div className="mb-1 text-xs font-semibold text-neutral-500">{t("panel.textLabel")}</div> : null}
        {hasVisibleRichText(ssotText) ? (
          <div className="px-0 py-0">
            {readingSupport && hasTextReadingSupport(readingSupport) ? (
              <RichTextReadingSupportRenderer
                document={parseRichText(normalizeRichTextPreviewSource(ssotText))}
                options={readingSupport}
              />
            ) : (
              <RichTextRenderer
                document={parseRichText(normalizeRichTextPreviewSource(ssotText))}
              />
            )}
          </div>
        ) : (
          <div className="text-neutral-300">{placeholder}</div>
        )}
      </div>
      </div>
    );
  }

  return (
          <div className="rounded-xl border border-transparent bg-white p-3 shadow-sm">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className="rounded-full bg-neutral-100 px-2 py-0.5 text-[10px] font-bold text-neutral-500">
            TEXT
          </span>

          <span className="min-w-0 truncate text-[12px] font-semibold text-neutral-600">
            {t("panel.editingText")}
          </span>
        </div>

        <div className="relative flex shrink-0 items-center gap-1.5">
          {englishAuthoring?.enabled ? (
            ssotText.length > LONG_TEXT_THRESHOLD ? (
              <EnglishAuthoringMenu readingSupport={readingSupport} onChangeReadingSupport={onChangeReadingSupport} />
            ) : <div ref={setEnglishMenuContainer} />
          ) : null}

          <button
            type="button"
            onClick={() => setMode("view")}
            className="rounded-full bg-neutral-900 px-3 py-1 text-[10px] font-bold text-white transition hover:bg-neutral-700"
          >
            {t("panel.done")}
          </button>
          
          {onDelete ? (
            <button
              type="button"
              onClick={onDelete}
              className="rounded-full bg-white px-3 py-1 text-[10px] font-bold text-neutral-400 ring-1 ring-neutral-200 transition hover:bg-rose-50 hover:text-rose-600 hover:ring-rose-100"
            >
              {t("works.delete")}
            </button>
          ) : null}
          
        </div>
      </div>

      <div className="min-h-[260px] bg-white">
        {ssotText.length > LONG_TEXT_THRESHOLD ? (
          <LongTextFallbackEditor
            ssotText={ssotText}
            placeholder={placeholder}
            onChangeSsotText={onChangeSsotText}
          />
        ) : (
          <RichTextField
            englishMenuContainer={englishMenuContainer}
            readingSupport={readingSupport}
            onChangeReadingSupport={onChangeReadingSupport}
            value={ssotText}
            onChange={onChangeSsotText}
            placeholder={placeholder}
            panelizeActions={resolvedPanelizeActions}
            onPanelizeSelection={handlePanelizeSelection}
            onSplitText={onSplitText}
            toolbarControls={toolbarControls}
          />
        )}
      </div>
      {editControls}
    </div>
  );
}



function normalizeRichTextPreviewSource(value: string): string {
  return value
    .replace(/\r\n/g, "\n")
    .split("\n")
    .filter((line) => !/^\s*\[T\]\s*$/i.test(line.trim()))
    .join("\n")
    .replace(/\u200B/g, "")
    .replace(/\uFEFF/g, "")
    .trim();
}

function hasVisibleRichText(value: string): boolean {
  return value
    .replace(/\u200B/g, "")
    .replace(/\uFEFF/g, "")
    .trim()
    .length > 0;
}

function createInitialInlinePanelSsot(tag: PanelizeTag): string {
  switch (tag) {
      case "CHAPTER":
        return [
          "[CHAPTER] 新しい章",
          "title: 新しい章",
          "number:",
          "subtitle:",
          "mainImage:",
        ].join("\n");

      case "PAGE":
        return [
          "[PAGE] 新しいページ",
          "title: 新しいページ",
          "subtitle:",
          "mainImage:",
        ].join("\n");

    case "IMAGE":
      return [
        "[IMAGE]",
        "url:",
        "caption:",
        "imageWidth: normal",
      ].join("\n");

    case "NOTICE":
      return "[NOTICE]\nお知らせ\n\nここに内容を書きます";

    case "LIST":
      return "[LIST]\nリスト\n\n- 項目1\n- 項目2";

    case "BUTTON":
      return "[BUTTON] ボタン | https://example.com";

    case "ACCORDION":
      return "[ACCORDION]\n開閉タイトル\n\nここに内容を書きます";

    case "LINKS":
      return "[LINKS]\nリンク | https://example.com";

    case "QA":
      return "[QA]\nQ. 質問\n\nA. 回答";

    case "VIDEO":
      return "[VIDEO]\nhttps://example.com/video.mp4";

    case "AUDIO":
      return "[AUDIO]\nhttps://example.com/audio.mp3";

    case "YOUTUBE":
      return [
        "[YOUTUBE]",
        "[TITLE] YouTube動画",
        "[YOUTUBE_WIDTH] 100",
      ].join("\n");

    default:
      return "";
  }
}


function removeParariPanelMarkers(value: string): string {
  return String(value ?? "").replace(
    /@@PARARI_PANEL_MARKER_\d+_[A-Za-z0-9_-]+@@/g,
    "",
  );
}


function getPanelizeErrorMessage(result: unknown): string {
  if (
    typeof result === "object" &&
    result !== null &&
    "message" in result &&
    typeof result.message === "string"
  ) {
    return result.message;
  }

  if (
    typeof result === "object" &&
    result !== null &&
    "reason" in result &&
    typeof result.reason === "string"
  ) {
    return result.reason;
  }

  return "パネル化できませんでした。";
}

function LongTextFallbackEditor({
  ssotText,
  placeholder,
  onChangeSsotText,
}: {
  ssotText: string;
  placeholder?: string;
  onChangeSsotText: (nextValue: string) => void;
}) {
  const {t}=usePreferredUiLocale("ja");
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const splitAtCursor = () => {
    const textarea = textareaRef.current;

    if (!textarea) {
      return;
    }

    const cursor = textarea.selectionStart ?? 0;
    const before = ssotText.slice(0, cursor).trimEnd();
    const after = ssotText.slice(cursor).trimStart();

    const defaultTitle = "新しいページ";

    const pageBlock = [
      "[PAGE] " + defaultTitle,
      "title: " + defaultTitle,
      "subtitle:",
      "mainImage:",
      "",
    ].join("\n");

    const nextValue = [before, pageBlock, after]
      .filter((part) => part.trim().length > 0)
      .join("\n\n");

    onChangeSsotText(nextValue);

    window.setTimeout(() => {
      const nextTextarea = textareaRef.current;
      if (!nextTextarea) return;

      const nextCursor = before.length + 2 + pageBlock.length + 2;
      nextTextarea.focus();
      nextTextarea.setSelectionRange(nextCursor, nextCursor);
    }, 0);
  };

  return (
    <div className="rounded-2xl border border-orange-200 bg-orange-50 p-3">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="text-xs font-bold text-orange-800">
            {t("panel.longMode")}
          </div>
          <p className="mt-1 text-[11px] leading-5 text-orange-700">
            {t("panel.longHint")}
          </p>
        </div>

        <button
          type="button"
          onClick={splitAtCursor}
          className="rounded-xl border border-orange-300 bg-white px-3 py-2 text-xs font-bold text-orange-800 shadow-sm hover:bg-orange-100"
        >
          {t("panel.splitHere")}
        </button>
      </div>

      <textarea
        ref={textareaRef}
        value={ssotText}
        onChange={(event) => onChangeSsotText(event.target.value)}
        placeholder={placeholder}
        className="min-h-[70vh] w-full resize-y rounded-xl border border-orange-200 bg-white px-4 py-3 font-mono text-sm leading-7 text-neutral-900 outline-none focus:border-orange-400"
        spellCheck={false}
      />
    </div>
  );
}
