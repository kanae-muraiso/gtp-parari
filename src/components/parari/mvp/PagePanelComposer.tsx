// src/components/parari/mvp/PagePanelComposer.tsx
// 2026-06-24 JST
// PARARI MVP: PAGE内パネル合成器

"use client";

import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { parseBlocks } from "@/lib/parari/ssot-v2/parseBlocks";
import { serializeBlocks } from "@/lib/parari/ssot-v2/serializeBlocks";
import { deleteEditorPanelSource, isImplicitEmptyTextPanel } from "@/lib/parari/ssot-v2/editorTextPanels";
import type {
  SsotBlock,
  TextBlock,
} from "@/lib/parari/ssot-v2/panelTypes";
import { PanelBlockCard } from "@/components/parari/editor-v2/PanelBlockCard";
import { RichTextPanelEditor } from "@/components/parari/panels/richText/RichTextPanelEditor";
import { PanelFrame } from "@/components/parari/panels/shared/PanelFrame";
import { PanelStyleControls } from "@/components/parari/panels/shared/PanelStyleControls";
import {
  parsePanelVisualStyle,
  withPanelVisualStyleAttrs,
  type PanelVisualStyle,
} from "@/lib/parari/ssot-v2/panelStyle";
import PageBodyPanelRenderer from "./PageBodyPanelRenderer";
import {
  PanelInsertSlot,
  type PanelInsertItem,
} from "./PanelInsertSlot";
import {
  getPlanEntitlements,
  type PlanEntitlements,
} from "@/lib/billing/plan";
import {
  parseTextReadingSupportAttrs,
  serializeTextReadingSupportAttrs,
  type TextReadingSupportOptions,
} from "@/lib/parari/richText/textReadingSupport";

import { readPanelSet, writePanelSet, panelInSet, type PanelSet } from "@/lib/parari/authoring/panelSets";
import { PanelSetControls } from "@/components/parari/editor-v2/PanelSetControls";

type PagePanelComposerProps = {
  bookPage?: boolean;
  hideLeadingInsertSlot?: boolean;
  authoringSet?: PanelSet;
  value: string;
  onChange: (nextValue: string) => void;
  textPlaceholder?: string;
  pageLimit?: number | null;
  onLimitMessage?: (message: string) => void;
  publicBasePath?: string;
  classPanelSchoolId?: string;
  mode?: "page" | "card";
  entitlements?: PlanEntitlements;
  onExtractSelectionToPage?: (payload: {
    selectedText: string;
  }) => Promise<boolean>;
  onInsertBookChapter?: PagePanelComposerProps["onSplitPageToBook"];
  onSplitPageToBook?: (payload: {
    beforeBodySsot: string;
    afterBodySsot: string;
  }) => Promise<boolean>;
};

import { createTablePanel } from "@/components/parari/panels/table/tableSsot";

const EMPTY_TEXT_BLOCK_ID = "__parari_empty_rich_text_panel__";

function isPageInfoBlock(block: SsotBlock | undefined): boolean {
  if (!block || block.kind !== "panel") {
    return false;
  }

  const tag = block.tag.trim().toUpperCase();
  return tag === "PAGE" || tag === "PAGEINFO";
}

function countPagePanels(ssot: string): number {
  return String(ssot ?? "")
    .replace(/\r\n/g, "\n")
    .split("\n")
    .filter((line) =>
      /^\s*\[(PAGE|PAGEINFO)(?::[^\]]+)?\](?:\s|$)/i.test(line),
    )
    .length;
}

const CONTENT_INSERT_ITEMS: PanelInsertItem[] = [
  { tag: "TEXT", label: "文章" },
  { tag: "IMAGE", label: "画像" },
  { tag: "YOUTUBE", label: "YouTube" },
  { tag: "INSTAGRAM", label: "Instagram" },
  { tag: "AUDIO", label: "音声" },
  { tag: "NOTICE", label: "お知らせ" },
  { tag: "LIST", label: "リスト" },
  { tag: "TABLE", label: "表" },
  { tag: "MARKDOWN", label: "コード挿入" },
  { tag: "BUTTON", label: "ボタン" },
  { tag: "ACCORDION", label: "開閉" },
  { tag: "LINKS", label: "リンク" },
  { tag: "QA", label: "QA" },
  { tag: "CAROUSEL", label: "カルーセル" },

  { tag: "FORM", label: "申込フォーム" },
  { tag: "APPLICATION", label: "申込・決済" },
  { tag: "CALENDAR", label: "予約カレンダー" },
  { tag: "MEMBERSHIP", label: "MEMBERSHIP" },
  { tag: "CLASSCOMM", label: "通信・許可" },
];

const CARD_CONTENT_INSERT_ITEMS: PanelInsertItem[] = [
  { tag: "TEXT", label: "文章" },
  { tag: "IMAGE", label: "画像" },
  { tag: "BUTTON", label: "ボタン" },
];

const CLASS_CARD_CONTENT_INSERT_ITEMS: PanelInsertItem[] = [
  ...CARD_CONTENT_INSERT_ITEMS,
  { tag: "FORM", label: "申込フォーム" },
  { tag: "CALENDAR", label: "予約カレンダー" },
  { tag: "APPLICATION", label: "申込・決済" },
  { tag: "CLASSCOMM", label: "通信・許可" },
];

const STRUCTURE_INSERT_ITEMS: PanelInsertItem[] = [
  { tag: "CHAPTER", label: "章" },
  { tag: "PAGE", label: "節（PAGE）" },
  { tag: "BLANK_PAGE", label: "白紙PAGE" },
];

const FIRST_STRUCTURE_INSERT_ITEMS: PanelInsertItem[] = [
  { tag: "BOOK", label: "BOOK" },
  ...STRUCTURE_INSERT_ITEMS,
];

const STANDALONE_PAGE_STRUCTURE_ITEMS: PanelInsertItem[] = [
  { tag: "PAGE", label: "PAGE分割" },
];

function createEmptyTextBlock(): TextBlock {
  return {
    id: EMPTY_TEXT_BLOCK_ID,
    kind: "text",
    start: 0,
    end: 0,
    raw: "\u200B",
  };
}

function normalizePageHeadersFromTitle(ssot: string): string {
  const lines = ssot.replace(/\r\n/g, "\n").split("\n");
  const nextLines = [...lines];

  for (let index = 0; index < nextLines.length; index += 1) {
    const line = nextLines[index] ?? "";
    const pageMatched = line
      .trim()
      .match(/^\[(PAGE|PAGEINFO)(?::[^\]]+)?\]\s*(.*)$/i);

    if (!pageMatched) {
      continue;
    }

    const headerTitle = String(pageMatched[2] ?? "").trim();
    let title = "";

    for (let cursor = index + 1; cursor < nextLines.length; cursor += 1) {
      const candidate = nextLines[cursor] ?? "";
      const trimmed = candidate.trim();

      if (/^\[[A-Za-z][A-Za-z0-9_]*(?::[^\]]+)?\]/.test(trimmed)) {
        break;
      }

      const titleMatched = trimmed.match(/^title\s*:\s*(.*)$/i);

      if (titleMatched) {
        title = String(titleMatched[1] ?? "").trim();
        break;
      }
    }

    const resolvedTitle = title || headerTitle;

    if (!resolvedTitle) {
      continue;
    }

    nextLines[index] = `[PAGE] ${resolvedTitle}`;
  }

  return nextLines.join("\n");
}


export function PagePanelComposer({
  bookPage = false,
  hideLeadingInsertSlot = false,
  value,
  authoringSet,
  onChange,
  textPlaceholder = "ここから本文",
  pageLimit,
  onLimitMessage,
  publicBasePath,
  classPanelSchoolId,
  mode = "page",
  entitlements = getPlanEntitlements("free"),
  onExtractSelectionToPage,
  onInsertBookChapter,
  onSplitPageToBook,
}: PagePanelComposerProps) {
  const panelSet = authoringSet ?? readPanelSet(value);
  const showPanelSetControls =
    !bookPage &&
    mode === "page" &&
    (Boolean(authoringSet) || /^\s*\[(BOOK|PAGE)\b/.test(value));
  const [structureVersion, setStructureVersion] = useState(0);
  const deletionVersionRef = useRef(0);
  const deletionVersion = deletionVersionRef.current;
  const [codeInsertEnabled,setCodeInsertEnabled]=useState(false);
  useEffect(()=>{try{setCodeInsertEnabled(window.localStorage.getItem("parari:code-insert-enabled")==="true");}catch{}},[]);
  const toggleCodeInsertion=(enabled:boolean)=>{setCodeInsertEnabled(enabled);try{window.localStorage.setItem("parari:code-insert-enabled",String(enabled));}catch{}};
  const [isMutating, setIsMutating] = useState(false);
  const isMutatingRef = useRef(false);
  const visibleContentInsertItems = useMemo(
    () =>
      CONTENT_INSERT_ITEMS.filter((item) => {
        if (!panelInSet(item.tag, panelSet)) return false;
        if(item.tag==="MARKDOWN"&&!codeInsertEnabled)return false;
        if(item.tag==="CLASSCOMM"&&!classPanelSchoolId)return false;
        switch (item.tag) {
          case "FORM":
            return entitlements.canManageForms;
          case "CALENDAR":
            return entitlements.canManageCalendar;
          case "MEMBERSHIP":
            return entitlements.canManageMembership;
          default:
            return true;
        }
      }),
    [entitlements, panelSet, codeInsertEnabled, classPanelSchoolId],
  );
const waitForNextPaint = () =>
    new Promise<void>((resolve) => {
      requestAnimationFrame(() => {
        window.setTimeout(resolve, 0);
      });
    });

  const preserveWindowScrollForNextRender = () => {
    if (typeof window === "undefined") {
      return;
    }

    const scrollX = window.scrollX;
    const scrollY = window.scrollY;

    // 構造変更による再マウント後に、元の閲覧位置へ戻す。
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        window.scrollTo({
          left: scrollX,
          top: scrollY,
          behavior: "auto",
        });
      });
    });
  };

  const runLockedMutation = async (task: () => void | Promise<void>) => {
    if (isMutatingRef.current) {
      return;
    }

    isMutatingRef.current = true;
    setIsMutating(true);

    try {
      await waitForNextPaint();
      await task();
    } finally {
      isMutatingRef.current = false;
      setIsMutating(false);
    }
  };
    const blocks = parseBlocks(value);
    const meaningfulBlocks = sanitizeBlocks(blocks).filter(
      (block) => !isImplicitEmptyTextPanel(value, block),
    );
    const serialized = serializeBlocks(meaningfulBlocks);
    const isSerializedSame = serialized === value;

    const renderBlocks: SsotBlock[] =
      meaningfulBlocks.length > 0
        ? meaningfulBlocks
        : [createEmptyTextBlock()];
    
    const replaceBlockRaw = (blockId: string, nextRaw: string) => {
        // Ignore delayed Lexical updates from an editor invalidated by deletion.
        if (deletionVersion !== deletionVersionRef.current) return;
        if (blockId === EMPTY_TEXT_BLOCK_ID) {
          onChange(nextRaw);
          return;
        }
      
    const nextBlocks = blocks.map((block) => {
      if (block.id !== blockId) {
        return block;
      }

      return {
        ...block,
        raw: nextRaw,
      } as SsotBlock;
    });

      onChange(normalizePageHeadersFromTitle(serializeBlocks(sanitizeBlocks(nextBlocks))));
  };

  const splitPageFromTextBlock = async (
    blockId: string,
    beforeTextSsot: string,
    afterTextSsot: string,
  ) => {
    if (!onSplitPageToBook) {
      return;
    }

    const targetIndex = blocks.findIndex(
      (block) =>
        block.id === blockId &&
        block.kind === "text",
    );

    if (targetIndex < 0) {
      return;
    }

    const beforeBlocks = blocks
      .slice(0, targetIndex)
      .filter(
        (block) =>
          !isDocumentStructurePanel(block),
      );

    const afterBlocks = blocks
      .slice(targetIndex + 1)
      .filter(
        (block) =>
          !isDocumentStructurePanel(block),
      );

    const targetBlock = blocks[targetIndex];

    if (!targetBlock || targetBlock.kind !== "text") {
      return;
    }

    const firstHalf: TextBlock = {
      ...targetBlock,
      id: `${targetBlock.id}-page-before`,
      raw: beforeTextSsot,
    };
    const secondHalf: TextBlock = {
      ...targetBlock,
      id: `${targetBlock.id}-page-after`,
      raw: afterTextSsot,
    };

    const beforeBodySsot =
      serializeBlocks(
        sanitizeBlocks([
          ...beforeBlocks,
          firstHalf,
        ]),
      );
    const afterBodySsot =
      serializeBlocks(
        sanitizeBlocks([
          secondHalf,
          ...afterBlocks,
        ]),
      );

    await onSplitPageToBook({
      beforeBodySsot,
      afterBodySsot,
    });
  };

  const splitTextBlock = (
    blockId: string,
    beforeTextSsot: string,
    afterTextSsot: string,
  ) => {
    preserveWindowScrollForNextRender();

    const nextBlocks: SsotBlock[] = [];

    for (const block of blocks) {
      if (
        block.id !== blockId ||
        block.kind !== "text"
      ) {
        nextBlocks.push(block);
        continue;
      }

      nextBlocks.push(
        {
          ...block,
          id: `${block.id}-before`,
          raw: beforeTextSsot,
        },
        {
          ...block,
          id: `${block.id}-after`,
          raw: afterTextSsot,
        },
      );
    }

    onChange(
      normalizePageHeadersFromTitle(
        serializeBlocks(
          sanitizeBlocks(nextBlocks),
        ),
      ),
    );
    setStructureVersion(
      (current) => current + 1,
    );
  };

  const replaceTextPanelStyle = (
    blockId: string,
    next: PanelVisualStyle,
  ) => {
    const nextBlocks = blocks.map((block) => {
      if (block.id !== blockId || block.kind !== "text") {
        return block;
      }

      return {
        ...block,
        attrs: withPanelVisualStyleAttrs(block.attrs, next),
      } as SsotBlock;
    });

    onChange(
      normalizePageHeadersFromTitle(
        serializeBlocks(sanitizeBlocks(nextBlocks)),
      ),
    );
  };

  const replaceTextReadingSupport = (
    blockId: string,
    next: TextReadingSupportOptions,
  ) => {
    const nextBlocks = blocks.map((block) => {
      if (block.id !== blockId || block.kind !== "text") {
        return block;
      }

      return {
        ...block,
        attrs: serializeTextReadingSupportAttrs(block.attrs, next),
      } as SsotBlock;
    });

    onChange(
      normalizePageHeadersFromTitle(
        serializeBlocks(sanitizeBlocks(nextBlocks)),
      ),
    );
  };

  const replaceBlockWithSsot = (blockId: string, replacementSsot: string) => {
    preserveWindowScrollForNextRender();
      const replacementBlocks = sanitizeBlocks(parseBlocks(replacementSsot));

    if (blockId === EMPTY_TEXT_BLOCK_ID) {
      onChange(serializeBlocks(replacementBlocks));
      setStructureVersion((value) => value + 1);
      return;
    }

    const nextBlocks: SsotBlock[] = [];

    for (const block of blocks) {
      if (block.id === blockId) {
        nextBlocks.push(...replacementBlocks);
      } else {
        nextBlocks.push(block);
      }
    }

      onChange(normalizePageHeadersFromTitle(serializeBlocks(sanitizeBlocks(nextBlocks))));
    setStructureVersion((value) => value + 1);
  };

  const deleteBlock = (blockId: string) => {
    if (deletionVersion !== deletionVersionRef.current) return;
    const targetBlock = renderBlocks.find((block) => block.id === blockId);
    if (!targetBlock || blockId === EMPTY_TEXT_BLOCK_ID) return;

    // Only content-bearing TEXT and other panel types need confirmation.
    if (!(targetBlock.kind === "text" && !isMeaningfulRaw(targetBlock.raw)) &&
        !window.confirm("このパネルを削除します。よろしいですか？")) return;

    const nextSsot = deleteEditorPanelSource(value, targetBlock) ??
      serializeBlocks(sanitizeBlocks(renderBlocks.filter((block) => block.id !== blockId)));

    deletionVersionRef.current += 1;
    setStructureVersion((current) => current + 1);
    onChange(normalizePageHeadersFromTitle(nextSsot));
  };

    const isBookInfoBlock = (block: SsotBlock | undefined): boolean => {
      if (!block || block.kind !== "panel") {
        return false;
      }

      const tag = block.tag.trim().toUpperCase();

      return tag === "BOOK" || tag === "BOOKINFO";
    };

    const hasBookInfo = renderBlocks.some((block) => isBookInfoBlock(block));
    const firstBlockIsBookInfo = isBookInfoBlock(renderBlocks[0]);
    const canInsertLeadingPageInfo =
      mode === "page" && !bookPage && !hasBookInfo && !renderBlocks.some(isPageInfoBlock);
    
    const insertPanelAt = async (
      insertIndex: number,
      tag: PanelInsertItem["tag"],
    ) => {
      preserveWindowScrollForNextRender();

      // Adding missing PAGEINFO at index 0 is not a PAGE split.
      const addingLeadingPageInfo =
        tag === "PAGE" && insertIndex === 0 && canInsertLeadingPageInfo;
      const insertBookStructure =
        tag === "CHAPTER" ? onInsertBookChapter : tag === "PAGE" && !addingLeadingPageInfo ? onSplitPageToBook : undefined;

      if (mode === "page" && insertBookStructure) {
        const baseBlocks =
          meaningfulBlocks.length > 0
            ? meaningfulBlocks
            : [];

        const safeIndex = Math.min(
          Math.max(insertIndex, 0),
          baseBlocks.length,
        );

        const beforeBodySsot =
          serializeBlocks(
            sanitizeBlocks(
              baseBlocks
                .slice(0, safeIndex)
                .filter(
                  (block) =>
                    !isDocumentStructurePanel(block),
                ),
            ),
          );

        const afterBodySsot =
          serializeBlocks(
            sanitizeBlocks(
              baseBlocks
                .slice(safeIndex)
                .filter(
                  (block) =>
                    !isDocumentStructurePanel(block),
                ),
            ),
          );

        if (
          tag === "PAGE" && !isMeaningfulRaw(beforeBodySsot)
        ) {
          window.alert(
            "PAGEの先頭では分割できません。",
          );
          return;
        }

        await insertBookStructure({
          beforeBodySsot,
          afterBodySsot,
        });
        return;
      }
      // BOOKINFOは作品内に1つだけ、先頭にのみ挿入できる。
      if (tag === "BOOK") {
        if (insertIndex !== 0 || hasBookInfo) {
          return;
        }
      }

      // BOOKINFOが先頭にある場合、その上には何も挿入しない。
      if (insertIndex === 0 && firstBlockIsBookInfo) {
        return;
      }

      if (
        (tag === "PAGE" || tag === "BLANK_PAGE") &&
        typeof pageLimit === "number"
      ) {
        const currentPageCount = countPagePanels(value);

        if (currentPageCount >= pageLimit) {
          onLimitMessage?.(
            `このプランでは、1作品につき最大${pageLimit}ページまで作成できます。`,
          );
          return;
        }

        onLimitMessage?.("");
      }

      const nextRaw = createInitialPanelSsot(tag);

      if (!isMeaningfulRaw(nextRaw)) {
        return;
      }

      const insertedBlocks = sanitizeBlocks(parseBlocks(nextRaw));

      if (insertedBlocks.length === 0) {
        return;
      }

      const baseBlocks =
        meaningfulBlocks.length > 0 ? meaningfulBlocks : [];

      const safeIndex = Math.min(
        Math.max(insertIndex, 0),
        baseBlocks.length,
      );

      const nextBlocks = [...baseBlocks];
      nextBlocks.splice(safeIndex, 0, ...insertedBlocks);

      if (shouldAppendWritingContinuation(tag)) {
        const continuationIndex = safeIndex + insertedBlocks.length;
        const hasFollowingBlock = continuationIndex < nextBlocks.length;

        if (!hasFollowingBlock) {
          nextBlocks.splice(continuationIndex, 0, createWritingContinuationBlock());
        }
      }

      const nextSsot = serializeBlocks(sanitizeBlocks(nextBlocks));

      setStructureVersion((value) => value + 1);
      onChange(normalizePageHeadersFromTitle(nextSsot));
    };
    
    const insertRawAfterBlockIndex = (blockIndex: number, rawToInsert: string) => {
      preserveWindowScrollForNextRender();
      const normalizedRaw = rawToInsert.trim();

      if (!normalizedRaw) {
        return;
      }

      const insertedBlocks = parseBlocks(normalizedRaw);

      if (insertedBlocks.length === 0) {
        return;
      }

      const nextBlocks = meaningfulBlocks.flatMap((block, index) => {
        if (index !== blockIndex) {
          return [block];
        }

        return [block, ...insertedBlocks];
      });

      onChange(normalizePageHeadersFromTitle(serializeBlocks(sanitizeBlocks(nextBlocks))));
    };
    
    function isDocumentStructurePanel(
      block: SsotBlock,
    ): boolean {
      if (block.kind !== "panel") {
        return false;
      }

      const tag =
        block.tag.trim().toUpperCase();

      return (
        tag === "BOOK" ||
        tag === "BOOKINFO" ||
        tag === "CHAPTER" ||
        tag === "CHAPTERINFO" ||
        tag === "PAGE" ||
        tag === "PAGEINFO" ||
        tag === "SECTION" ||
        tag === "SECTIONINFO"
      );
    }

    function isMeaningfulRaw(raw: string): boolean {
      return raw
        .replace(/\u200B/g, "")
        .replace(/\uFEFF/g, "")
        .trim().length > 0;
    }
    
    function isMeaningfulBlock(block: SsotBlock): boolean {
      if (block.kind === "text") {
        // 編集中の空TEXTパネルは消さない。
        return true;
      }

      return block.raw
        .replace(/\u200B/g, "")
        .trim()
        .length > 0;
    }
    
    
    function sanitizeBlocks(blocksToSanitize: SsotBlock[]): SsotBlock[] {
      return blocksToSanitize.filter(isMeaningfulBlock);
    }
    
    function createWritingContinuationBlock(): TextBlock {
      return {
        id: `__parari_writing_continuation_${Date.now()}__`,
        kind: "text",
        start: 0,
        end: 0,
        raw: "\u200B",
      };
    }

    function shouldAppendWritingContinuation(tag: PanelInsertItem["tag"]): boolean {
      return !(
        tag === "TEXT" ||
        tag === "BOOK" ||
        tag === "CHAPTER" ||
        tag === "PAGE" ||
        tag === "BLANK_PAGE"
      );
    }

    function createInitialPanelSsot(tag: PanelInsertItem["tag"]): string {
      switch (tag) {
          case "TEXT":
            return "[T]\n\u200B";
              
          case "BOOK":
            return [
              "[BOOK]",
              "title:",
              "subtitle:",
              "author:",
              "workType: page",
              "",
            ].join("\n");
         
          case "CHAPTER":
            return [
              "[CHAPTER] 新しい章",
              "number:",
              "title: 新しい章",
              "subtitle:",
              "mainImage:",
              "showInToc: true",
              "",
            ].join("\n");

          case "PAGE":
            return [
              "[PAGE] 新しいページ",
              "title: 新しいページ",
              "subtitle:",
              "mainImage:",
              "",
            ].join("\n");
              
          case "BLANK_PAGE":
            return [
              "[PAGE]",
              "blank: true",
              "",
            ].join("\n");
              
        case "IMAGE":
          return [
        "[IMAGE]",
        "url:",
        "caption:",
        "imageWidth: normal",
          ].join("\n");
              
        case "YOUTUBE":
          return [
            "[YOUTUBE]",
            "[TITLE] YouTube動画",
            "[YOUTUBE_WIDTH] 100",
          ].join("\n");

        case "INSTAGRAM":
          return [
            "[INSTAGRAM] https://www.instagram.com/p/",
            "[TITLE] Instagram投稿",
            "[INSTAGRAM_WIDTH] 100",
          ].join("\n");

        case "AUDIO":
          return [
            "[AUDIO] https://example.com/audio.mp3",
            "[TITLE] 音声",
            "[AUDIO_WIDTH] 100",
          ].join("\n");
              
        case "NOTICE":
          return "[NOTICE]\nお知らせ\n\nここに内容を書きます";

        case "TABLE":
          return createTablePanel();

        case "MARKDOWN":
          return "[MARKDOWN]\n\n[/MARKDOWN]";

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
              
          case "CAROUSEL":
            return [
              "[CAROUSEL]",
              "",
              "[CARD]",
              "",
              "[T]",
              "カードの内容を書いてください。",
              "",
              "[/CARD]",
              "",
              "[/CAROUSEL]",
            ].join("\n");

          case "FORM":
            return "[FORM]";

          case "APPLICATION":
            return "[APPLICATION]";

          case "CALENDAR":
            return "[CALENDAR]";

          case "CLASSCOMM":
            return [
              `[CLASSCOMM id: ${crypto.randomUUID()}]`,
              classPanelSchoolId ? `schoolId: ${classPanelSchoolId}` : "schoolId:",
              "requestLabel: 以上の条件で許可を求める",
              "pendingText: 主催者からの回答をお待ちください。",
              "approvedText: 許可されました。次の手続きに進んでください。",
              "deniedText: 今回は許可されませんでした。",
              "",
              "[REQUEST]",
              "この条件で許可を申請します。",
              "[/REQUEST]",
              "",
              "[AFTER]",
              "[T]",
              "許可後に表示する内容をここに設計します。",
              "[/AFTER]",
              "[/CLASSCOMM]",
            ].join("\n");
                        
          case "MEMBERSHIP":
            return "[MEMBERSHIP]";

          default:
            return "";
      }
    }

  return (
    <div className={`relative space-y-0 ${bookPage ? "[&_[data-page-info-title]]:text-lg" : ""}`}>
      {mode==="page" ? <details className="mb-1 text-right text-xs text-neutral-500"><summary className="inline-flex cursor-pointer select-none px-2 py-1">編集オプション</summary><label className="mt-1 flex items-center justify-end gap-2 rounded-lg bg-neutral-50 px-3 py-2"><input type="checkbox" checked={codeInsertEnabled} onChange={e=>toggleCodeInsertion(e.target.checked)}/> ＋メニューに「コード挿入」を表示する</label></details> : null}
      {showPanelSetControls ? <PanelSetControls value={panelSet} source={value} onChange={authoringSet ? undefined : next => onChange(writePanelSet(value, next))} /> : null}
                   {isMutating ? (
                     <div className="absolute inset-0 z-50 flex items-start justify-center rounded-3xl bg-white/70 pt-10 backdrop-blur-sm">
                       <div className="rounded-2xl border border-neutral-200 bg-white px-5 py-4 text-sm font-bold text-neutral-700 shadow-lg">
                         処理中です。しばらくお待ちください…
                       </div>
                     </div>
                   ) : null}
<div className={showPanelSetControls ? "mt-5 space-y-0" : "space-y-0"}>
          {!hideLeadingInsertSlot &&
          mode === "page" &&
          isPageInfoBlock(renderBlocks[0]) &&
          !hasBookInfo ? (
            <div className="relative z-10 h-3">
              <button
                type="button"
                onClick={() => {
                  if (!window.confirm("PAGEINFOの前にBOOKINFOパネルを挿入します。よろしいですか？")) {
                    return;
                  }
                  void runLockedMutation(() => insertPanelAt(0, "BOOK"));
                }}
                className="pointer-events-auto absolute left-1/2 top-1/2 grid h-6 w-6 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border border-violet-200 bg-violet-50 text-sm leading-none text-violet-700 shadow-sm transition hover:border-violet-400 hover:bg-violet-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-500"
                aria-label="BOOKINFOパネルを追加"
                title="BOOKINFOパネルを先頭に追加"
              >
                ＋
              </button>
            </div>
          ) : null}
          {!hideLeadingInsertSlot && canInsertLeadingPageInfo ? (
            <PanelInsertSlot
              classMode={Boolean(classPanelSchoolId)}
              placement="leading"
              items={visibleContentInsertItems}
              structureItems={[{ tag: "PAGE", label: "PAGEINFO" }]}
              onSelect={(tag) => {
                void runLockedMutation(() => insertPanelAt(0, tag));
              }}
            />
          ) : null}
          {!hideLeadingInsertSlot &&
          mode === "card" &&
          !firstBlockIsBookInfo ? (
            <PanelInsertSlot
              classMode={Boolean(classPanelSchoolId)}
              placement="leading"
              items={classPanelSchoolId ? CLASS_CARD_CONTENT_INSERT_ITEMS : CARD_CONTENT_INSERT_ITEMS}
              onSelect={(tag) => {
                void runLockedMutation(() => insertPanelAt(0, tag));
              }}
            />
          ) : null}
                     {renderBlocks.map((block, index) => {
                         const stableKey = `${structureVersion}-${block.kind}-${index}`;
                         const textPanelStyle =
                           block.kind === "text"
                             ? parsePanelVisualStyle(block.attrs)
                             : null;

                       return (
                         <Fragment key={stableKey}>


                               {block.kind === "text" ? (
                                 <div className="w-full">
                                   <PanelFrame
                                     style={textPanelStyle ?? undefined}
                                     defaultWidth="text"
                                     suppressGap
                                   >
                                     <RichTextPanelEditor
                                       framed={bookPage}
                                       toolbarControls={textPanelStyle ? (
                                         <PanelStyleControls
                                           compact
                                           value={textPanelStyle}
                                           onChange={(next) => replaceTextPanelStyle(block.id, next)}
                                         />
                                       ) : undefined}
                                       panelSet={panelSet}
                                       ssotText={block.raw}
                                       placeholder={textPlaceholder}
                                       readingSupport={parseTextReadingSupportAttrs(block.attrs)}
                                       onChangeReadingSupport={(next) =>
                                         replaceTextReadingSupport(block.id, next)
                                       }
                                       onChangeSsotText={(nextSsotText) =>
                                         replaceBlockRaw(
                                           block.id,
                                           nextSsotText.trim().length > 0 ? nextSsotText : "\u200B",
                                         )
                                       }
                                       onReplacePanel={(result) =>
                                         replaceBlockWithSsot(block.id, result.replacementSsot)
                                       }
                                       onSplitText={({
                                         beforeTextSsot,
                                         afterTextSsot,
                                       }) =>
                                         splitTextBlock(
                                           block.id,
                                           beforeTextSsot,
                                           afterTextSsot,
                                         )
                                       }
                                       onSplitPageAtCursor={
                                         mode === "page" && onSplitPageToBook
                                           ? ({
                                               beforeTextSsot,
                                               afterTextSsot,
                                             }) =>
                                               splitPageFromTextBlock(
                                                 block.id,
                                                 beforeTextSsot,
                                                 afterTextSsot,
                                               )
                                           : undefined
                                       }
                                       onExtractSelectionToPage={
                                         mode === "page" && onExtractSelectionToPage
                                           ? async ({ selectedText }) => {
                                               await onExtractSelectionToPage({
                                                 selectedText,
                                               });
                                             }
                                           : undefined
                                       }
                                       onDelete={
                                         renderBlocks.length > 1 ? () => deleteBlock(block.id) : undefined
                                       }
                                     />
                                   </PanelFrame>

                                 </div>
                               ) : (
                                    <PanelBlockCard
                                      block={block}
                                      compactSpacing
                                      publicBasePath={publicBasePath}
                                      renderNestedPanelEditor={
                                        mode === "page"
                                          ? ({ value: nestedValue, onChange: nestedOnChange }) => (
                                              <PagePanelComposer
                                                value={nestedValue}
                                                onChange={nestedOnChange}
                                                textPlaceholder="カードの内容"
                                                publicBasePath={publicBasePath}
                                                classPanelSchoolId={classPanelSchoolId}
                                                mode="card"
                                                authoringSet={panelSet}
                                                entitlements={entitlements}
                                              />
                                            )
                                          : undefined
                                      }
                                      renderNestedPanelViewer={
                                        mode === "page"
                                          ? (nestedSsot) => (
                                              <PageBodyPanelRenderer
                                                bodySsot={nestedSsot}
                                              />
                                            )
                                          : undefined
                                      }
                                      onReplaceWithSsot={(nextSsot)=>replaceBlockWithSsot(block.id,nextSsot)}
                                      onChangeRaw={(nextRaw) => {
                                        if (block.tag === "TABLE") replaceBlockRaw(block.id, nextRaw);
                                        else void runLockedMutation(() => replaceBlockRaw(block.id, nextRaw));
                                      }}
                                      onDelete={
                                        bookPage && /^(PAGE|PAGEINFO)$/.test(block.tag)
                                          ? undefined
                                          : () => void runLockedMutation(() => deleteBlock(block.id))
                                      }
                                      onInsertAfter={(raw) => {
                                        void runLockedMutation(() => insertRawAfterBlockIndex(index, raw));
                                      }}
                                    />
                                    )}

                               <PanelInsertSlot
                  classMode={Boolean(classPanelSchoolId)}
                                 items={
                mode === "card"
                  ? CARD_CONTENT_INSERT_ITEMS
                  : visibleContentInsertItems
              }
                                 structureItems={
                                  mode === "card"
                                    ? []
                                    : onInsertBookChapter
                                      ? [
                                          ...STANDALONE_PAGE_STRUCTURE_ITEMS,
                                          { tag: "CHAPTER", label: index < renderBlocks.length - 1 && index > 0 ? "PAGEを分けて章扉を挿入" : "章扉を挿入" },
                                        ]
                                      : onSplitPageToBook
                                      ? STANDALONE_PAGE_STRUCTURE_ITEMS
                                      : STRUCTURE_INSERT_ITEMS
                                }
                                 onSelect={(tag) => {
                                   void runLockedMutation(() => insertPanelAt(index + 1, tag));
                                 }}
                               />
                         </Fragment>
                       );
                     })}
                   </div>
    </div>
  );
}
