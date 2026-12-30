// src/components/parari/mvp/PagePanelComposer.tsx
// 2026-06-24 JST
// PARARI MVP: PAGE内パネル合成器

"use client";

import { createTestPanel } from "@/lib/parari/test/ssot";
import {serializeButtonPanel} from "@/components/parari/panels/button/serializeButtonPanel";
import {accessButtonTarget} from "@/lib/parari/workAccess/buttonReadLink";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPageTocState } from "@/lib/parari/reader/readerToc";
import { parseBlocks } from "@/lib/parari/ssot-v2/parseBlocks";
import { LegacyPanelAudienceNotice } from "@/components/parari/panels/shared/PanelAudienceControls";
import { readPanelAudience, inheritPanelAudience } from "@/lib/parari/ssot-v2/panelAudience";
import { serializeBlocks } from "@/lib/parari/ssot-v2/serializeBlocks";
import { deleteEditorPanelSource, joinAdjacentEditorTextPanels, isImplicitEmptyTextPanel, editorRenderBlocks, insertEditorBlocks } from "@/lib/parari/ssot-v2/editorTextPanels";
import type {
  SsotBlock,
  TextBlock,
} from "@/lib/parari/ssot-v2/panelTypes";
import {useLectureExtension,useFortuneExtension,useGameExtension,useNewsletterExtension,useStepbookExtension} from "@/components/parari/settings/LectureExtensionOption";
import {allFocusPanelModes,focusPanelMode,overrideFocusPanelMode,selectAllFocusPanelMode,type FocusPanelMode} from "@/lib/parari/ssot-v2/focusPanelModes";
import {FocusPanelControls} from "./FocusPanelControls";
import {FocusEditorToolbar,useCodeInsertion} from "./FocusEditorToolbar";
import {FocusPanelMenu} from "./FocusPanelMenu";
import {BookEditorSettings,BookEditorTitle} from "@/components/parari/panels/bookinfo/BookEditorSettings";
import {BookInfoPanelEditor} from "@/components/parari/panels/bookinfo/BookInfoPanelEditor";
import {bookInfoDefinition} from "@/components/parari/panels/bookinfo/bookInfoDefinition";
import {getMetaValue,parseMetaFields} from "@/components/parari/panels/shared/metaFields";
import {linksAccordionCopy} from "@/components/parari/panels/shared/linksAccordionCopy";
import {usePreferredUiLocale} from "@/components/parari/settings/PreferredUiLocale";

import { VideoMixerPanelEditor } from "@/components/parari/panels/videoMixer/VideoMixerPanel";
import { getPanelDefinition } from "@/components/parari/panels/registry";
import { PanelBlockCard } from "@/components/parari/editor-v2/PanelBlockCard";
import { RichTextPanelEditor } from "@/components/parari/panels/richText/RichTextPanelEditor";
import { PanelFrame, resolveGapClass } from "@/components/parari/panels/shared/PanelFrame";
import {resolvePanelGap} from "@/components/parari/panels/shared/panelGap";
import { PanelStyleControls } from "@/components/parari/panels/shared/PanelStyleControls";
import {
  parsePanelVisualStyle,
  resolvePanelVisualStyle,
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
  allowSimulator?: boolean;
  /** The legacy inline BOOK retains its single manuscript and save path. */
  inlineBookToolbar?: boolean;
  focusWriting?: boolean;
  /** ARTICLE/SUBSCRIBE body uses ordinary compatible panels; CAROUSEL retains its established small card palette. */
  newsletterBody?: boolean;
  /** Only nested SUBSCRIBE content inherits the fixed reader audience. */
  fixedNonSubscriberAudience?: boolean;
  embeddedFocus?: {
    mode: FocusPanelMode;
    showBoundaries: boolean;
    panelKey: string;
    reportModes: (panelKey: string, modes: readonly FocusPanelMode[] | null) => void;
  };
  /** A BOOK toolbar controls its mounted PAGEs without replacing their editors. */
  sharedFocus?: {
    mode: FocusPanelMode;
    showBoundaries: boolean;
    version: number;
    panelKey: string;
    reportModes: (panelKey: string, modes: readonly FocusPanelMode[] | null) => void;
  };
  sharedCodeInsertion?: boolean;
  focusPrefix?: ReactNode;
  focusToolbar?: ReactNode;
  focusPageActions?: ReactNode;
  pageLocalizationEligible?: boolean;
  onOpenPageTranslations?: () => void;
  renderCalendarPageHeader?: () => ReactNode;
  allowVideoMixer?: boolean;
  onRequestVideoMixerPrivate?: () => Promise<void>;
  videoTitleDisabled?: boolean;
  hideLeadingInsertSlot?: boolean;
  authoringSet?: PanelSet;
  value: string;
  onChange: (nextValue: string) => void;
  textPlaceholder?: string;
  pageLimit?: number | null;
  onLimitMessage?: (message: string) => void;
  publicBasePath?: string;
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

import { initialLectureSettings,serializeLecture } from "@/lib/parari/lecture/lectureSsot";
import { initialVideoMixerSettings,serializeVideoMixer } from "@/lib/parari/video-mixer/videoMixerSsot";
import { SimulatorCreateDialog } from "@/components/parari/panels/simulator/SimulatorPanelEditor";
import { serializeSimulatorPanel } from "@/lib/parari/simulator/ssot";
import type { SimulatorConfig } from "@/lib/parari/simulator/model";
import { createGameConfig, serializeGamePanel } from "@/components/parari/panels/game/gameConfig";
import { createFortunePanel } from "@/components/parari/panels/fortune/fortuneSsot";
import {createEmptyEtTextPanelData,serializeEtTextPanelData} from "@/components/parari/panels/ettext/etTextSsot";
import { createCoverPanel } from "@/components/parari/panels/cover/coverSsot";
import { createSubscribePanel, newsletterUuid } from "@/lib/parari/newsletter/subscribeSsot";
import { subscribeCopy } from "@/lib/parari/newsletter/subscribeCopy";
import { createArticlePanel, canNestNewsletterPanel } from "@/components/parari/panels/article/articleSsot";
import { useEnglishExtension } from "@/components/parari/english/useEnglishExtension";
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
  { tag: "VIDEO", label: "動画" },
  { tag: "YOUTUBE", label: "YouTube" },
  { tag: "INSTAGRAM", label: "Instagram" },
  { tag: "AUDIO", label: "音声" },
  { tag: "VIDEO_MIXER", label: "VIDEO MIXER" },
  { tag: "LECTURE", label: "LECTURE" },
  { tag: "NOTICE", label: "お知らせ" },
  { tag: "LIST", label: "リスト" },
  { tag: "TABLE", label: "表" },
  { tag: "ARTICLE", label: "ARTICLE" },
  { tag: "COVER", label: "COVER" },
  { tag: "SUBSCRIBE", label: "SUBSCRIBE" },
  { tag: "TOC", label: "TOC" },
  { tag: "FORTUNE", label: "FORTUNE" },
  { tag: "GAME", label: "GAME" },
  { tag: "SIMULATOR", label: "SIMULATOR" },
  { tag: "MARKDOWN", label: "コード挿入" },
  { tag: "BUTTON", label: "ボタン" },
  { tag: "ACCORDION", label: "開閉" },
  { tag: "LINKS", label: "リンク" },
  { tag: "MENU", label: "メニュー" },
  { tag: "ETTEXT", label: "ETTEXT" },
  { tag: "QA", label: "QA" },
  { tag: "TEST", label: "TEST" },
  { tag: "CAROUSEL", label: "カルーセル" },

  { tag: "FORM", label: "FORM" },
  { tag: "APPLICATION", label: "APPLICATION" },
  { tag: "CALENDAR", label: "CALENDAR" },
  { tag: "MEMBERSHIP", label: "MEMBERSHIP" },
];

const CARD_CONTENT_INSERT_ITEMS: PanelInsertItem[] = [
  { tag: "TEXT", label: "文章" },
  { tag: "IMAGE", label: "画像" },
  { tag: "BUTTON", label: "ボタン" },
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
  allowSimulator = true,
  inlineBookToolbar = false,
  focusWriting = false,
  fixedNonSubscriberAudience = false,
  newsletterBody = false,
  embeddedFocus,
  sharedFocus,
  sharedCodeInsertion,
  focusPrefix,
  focusToolbar,
  focusPageActions,
  pageLocalizationEligible = false,
  onOpenPageTranslations,
  renderCalendarPageHeader,
  allowVideoMixer = false,
  onRequestVideoMixerPrivate,
  videoTitleDisabled = false,
  hideLeadingInsertSlot = false,
  value,
  authoringSet,
  onChange,
  textPlaceholder: suppliedPlaceholder,
  pageLimit,
  onLimitMessage,
  publicBasePath,
  mode = "page",
  entitlements = getPlanEntitlements("free"),
  onExtractSelectionToPage,
  onInsertBookChapter,
  onSplitPageToBook,
}: PagePanelComposerProps) {
  const {t,locale}=usePreferredUiLocale("ja");
  const [simulatorInsert,setSimulatorInsert]=useState<{index:number;source:string}|null>(null);
  const { enabled: englishExtensionEnabled } = useEnglishExtension();
  const textPlaceholder=suppliedPlaceholder??t("editor.bodyPlaceholder");
  const {enabled:lectureEnabled}=useLectureExtension();
  const {enabled:newsletterEnabled,loading:newsletterLoading}=useNewsletterExtension();
  const {enabled:stepbookEnabled,loading:stepbookLoading}=useStepbookExtension();
   const {enabled:fortuneEnabled,loading:fortuneLoading}=useFortuneExtension();
   const {enabled:gameEnabled,loading:gameLoading}=useGameExtension();
   const gameAvailable=!gameLoading&&gameEnabled;
  const panelSet = authoringSet ?? readPanelSet(value);
  // A newsletter preset limits the PAGE menu, not the body inside ARTICLE/SUBSCRIBE.
  const bodyPanelSet=newsletterBody&&panelSet==="newsletter"?"standard":panelSet;
  const showPanelSetControls =
    !bookPage &&
    mode === "page" &&
    (Boolean(authoringSet) || /^\s*\[(BOOK|PAGE)\b/.test(value));
  const [structureVersion, setStructureVersion] = useState(0);
  const [joinCaret,setJoinCaret]=useState<{version:number;index:number;offset:number}|null>(null);
  const inheritedFocus=embeddedFocus??sharedFocus;
  const [focusStates,setFocusStates]=useState(()=>inheritedFocus
    ? {...allFocusPanelModes(inheritedFocus.mode),showBoundaries:inheritedFocus.showBoundaries}
    : allFocusPanelModes("view"));
  const [focusCommandVersion,setFocusCommandVersion]=useState(0);
  const appliedSharedVersion=useRef(sharedFocus?.version);
  const sharedVersion=sharedFocus?.version, sharedMode=sharedFocus?.mode, sharedGuides=sharedFocus?.showBoundaries;
  useEffect(()=>{
    if(sharedVersion===undefined||appliedSharedVersion.current===sharedVersion)return;
    appliedSharedVersion.current=sharedVersion;
    setFocusStates({...allFocusPanelModes(sharedMode??"view"),showBoundaries:!!sharedGuides});
    setFocusCommandVersion(version=>version+1);
  },[sharedVersion,sharedMode,sharedGuides]);
  const [nestedFocusModes,setNestedFocusModes]=useState<Record<string,readonly FocusPanelMode[]>>({});
  const reportNestedFocusModes=useCallback((key:string,modes:readonly FocusPanelMode[]|null)=>{
    setNestedFocusModes(previous=>{
      const current=previous[key];
      if(modes===null){
        if(!current)return previous;
        const next={...previous};delete next[key];return next;
      }
      if(current?.length===modes.length&&current.every((mode,index)=>mode===modes[index]))return previous;
      return {...previous,[key]:modes};
    });
  },[]);
  const setFocusState=(key:string,next:FocusPanelMode)=>setFocusStates(prev=>overrideFocusPanelMode(prev,key,next));
  const deletionVersionRef = useRef(0);
  const deletionVersion = deletionVersionRef.current;
  const codeInsertion=useCodeInsertion();
  const codeInsertEnabled=sharedCodeInsertion??codeInsertion.enabled;
  const toggleCodeInsertion=codeInsertion.toggle;
  const [isMutating, setIsMutating] = useState(false);
  const isMutatingRef = useRef(false);
  const videoBlocks=parseBlocks(value).filter(b=>b.kind!=="text"||b.raw.replace(/[\u200B\uFEFF]/g,"").trim());
  const hasMixer=videoBlocks.some(b=>b.kind==="panel"&&b.tag==="VIDEO_MIXER");
  const mixerEligiblePage=!bookPage&&mode==="page"&&videoBlocks.length===1&&videoBlocks[0].kind==="panel"&&videoBlocks[0].tag==="PAGE";
  const canInsertMixer=allowVideoMixer&&mixerEligiblePage;
  const canSelectMixer=mixerEligiblePage&&(allowVideoMixer||!!onRequestVideoMixerPrivate);
  const visibleContentInsertItems = useMemo(
    () =>
      CONTENT_INSERT_ITEMS.filter((item) => {
        if(hasMixer)return false;
        if(item.tag==="ETTEXT"&&!englishExtensionEnabled)return false;
        if(item.tag==="TEST"&&(mode!=="page"||newsletterBody))return false;
        if(mode==="card"&&!newsletterBody)return CARD_CONTENT_INSERT_ITEMS.some(entry=>entry.tag===item.tag);
        if(newsletterBody&&!canNestNewsletterPanel(item.tag))return false;
        if(item.tag==="VIDEO_MIXER")return canSelectMixer&&panelInSet(item.tag,panelSet);
        if(item.tag==="ARTICLE"||item.tag==="SUBSCRIBE")return ((!newsletterLoading&&newsletterEnabled)||(item.tag==="SUBSCRIBE"&&!stepbookLoading&&stepbookEnabled))&&focusWriting&&mode==="page"&&panelInSet(item.tag,panelSet);
        if(item.tag==="TOC"||item.tag==="COVER")return focusWriting&&(mode==="page"||newsletterBody)&&panelInSet(item.tag,bodyPanelSet);
        if(item.tag==="SIMULATOR")return allowSimulator&&mode==="page"&&!newsletterBody&&panelSet==="standard";
        if(item.tag==="GAME")return gameAvailable&&(newsletterBody||(!bookPage&&mode==="page"))&&panelInSet(item.tag,bodyPanelSet);
        if(item.tag==="FORTUNE")return !fortuneLoading&&fortuneEnabled&&panelInSet(item.tag,bodyPanelSet);
        if(item.tag==="LECTURE")return lectureEnabled&&!bookPage&&mode==="page"&&panelInSet(item.tag,panelSet);
        if (!panelInSet(item.tag, bodyPanelSet)) return false;
        if(item.tag==="MARKDOWN"&&!codeInsertEnabled)return false;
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
    [entitlements, allowSimulator, panelSet, bodyPanelSet, codeInsertEnabled,hasMixer,canSelectMixer,bookPage,mode,focusWriting,newsletterBody,newsletterEnabled,newsletterLoading,stepbookEnabled,stepbookLoading,lectureEnabled,fortuneEnabled,fortuneLoading,gameAvailable,englishExtensionEnabled],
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

    const renderBlocks = editorRenderBlocks(meaningfulBlocks, createEmptyTextBlock);
    const firstBlock=renderBlocks[0];
    const toolbarBook=inlineBookToolbar&&focusWriting&&firstBlock?.kind==="panel"&&/^(BOOK|BOOKINFO)$/.test(firstBlock.tag)?firstBlock:null;
    const toolbarBookData=toolbarBook?bookInfoDefinition.parse(toolbarBook.raw.replace(/^(\s*\[)BOOKINFO(?=[:\s\]])/i,"$1BOOK"),toolbarBook):null;
    const pageTocEntries = meaningfulBlocks.some(block => block.kind === "panel" && block.tag === "TOC")
      ? createPageTocState(meaningfulBlocks, "parari-editor-toc").entries : undefined;
    const joinPreviousText=(index:number,currentText:string):boolean=>{
      if(!focusWriting||deletionVersion!==deletionVersionRef.current||index<1)return false;
      const previous=renderBlocks[index-1],current=renderBlocks[index];
      if(!previous||!current||previous.kind!=="text"||current.kind!=="text"||previous.id===EMPTY_TEXT_BLOCK_ID||current.id===EMPTY_TEXT_BLOCK_ID)return false;
      if(readPanelAudience(previous.attrs)!==readPanelAudience(current.attrs))return false;
      const joined=joinAdjacentEditorTextPanels(value,previous,current,currentText);
      if(!joined)return false;
      if((previous.attrs??"").trim()!==(current.attrs??"").trim()&&!window.confirm(locale==="ja"?"前のTEXTのスタイルに合わせて結合しますか？":"Merge using the previous TEXT panel’s style?"))return false;
      deletionVersionRef.current+=1;
      setJoinCaret({version:structureVersion+1,index:index-1,offset:joined.caretOffset});
      setStructureVersion(v=>v+1);
      onChange(joined.source);
      return true;
    };
    const focusPanelKeys=renderBlocks.flatMap((block,index)=>block.kind==="panel"&&block!==toolbarBook?[`${structureVersion}-${block.kind}-${index}`]:[]);
    const nestedModesInUse=focusPanelKeys.flatMap(key=>nestedFocusModes[key]??[]);
    const setAllFocusStates=(next:FocusPanelMode,guides?:boolean)=>{
      setFocusStates(prev=>guides===undefined&&next==="view"&&nestedModesInUse.some(mode=>mode!=="view")
        ? allFocusPanelModes("view")
        : selectAllFocusPanelMode(prev,next,focusPanelKeys,guides));
      setFocusCommandVersion(version=>version+1);
    };
    const focusModesInUse=renderBlocks.flatMap((block,index)=>block.kind==="panel"&&block!==toolbarBook?[focusPanelMode(focusStates,`${structureVersion}-${block.kind}-${index}`)]:[]);
    // The one PAGE-level toolbar also reflects individually opened embedded panels.
    const reportModes=inheritedFocus?.reportModes;
    const embeddedPanelKey=inheritedFocus?.panelKey;
    useEffect(()=>{
      if(embeddedPanelKey&&reportModes)reportModes(embeddedPanelKey,[...focusModesInUse,...nestedModesInUse]);
    });
    useEffect(()=>()=>{
      if(embeddedPanelKey&&reportModes)reportModes(embeddedPanelKey,null);
    },[embeddedPanelKey,reportModes]);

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
        const audience=readPanelAudience(block.attrs);
        nextBlocks.push(...(audience==="public"?replacementBlocks:replacementBlocks.map(replacement=>inheritPanelAudience(replacement,audience==="invalid"?"paid":audience))));
      } else {
        nextBlocks.push(block);
      }
    }

      onChange(normalizePageHeadersFromTitle(serializeBlocks(sanitizeBlocks(nextBlocks))));
    setStructureVersion((value) => value + 1);
  };

  const deleteBlock = (blockId: string) => {
    if (hasMixer) return; // A video composition retains its PAGE and local asset identity.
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
    
    const insertPanelAt = async (
      insertIndex: number,
      tag: PanelInsertItem["tag"],
      accessButton?:{url:string;label:string},
      bookInvitation?:{bookId:string|null;label:string},
      simulator?:SimulatorConfig,
    ) => {
      // No placeholder or new tag is saved while the work is being selected.
      if(accessButton&&(tag!=="BUTTON"||!accessButtonTarget(accessButton.url)||!visibleContentInsertItems.some(item=>item.tag==="BUTTON")))return;
      if(bookInvitation&&(tag!=="SUBSCRIBE"||!visibleContentInsertItems.some(item=>item.tag==="SUBSCRIBE")||(bookInvitation.bookId!==null&&!newsletterUuid.test(bookInvitation.bookId))))return;
      if (tag === "ETTEXT" && !englishExtensionEnabled) return;
      preserveWindowScrollForNextRender();

      const insertBookStructure =
        tag === "CHAPTER" ? onInsertBookChapter : tag === "PAGE" ? onSplitPageToBook : undefined;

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
      // A referenced PAGE has its own SSOT; the BOOK outline owns page/chapter structure.
      if (bookPage && ["BOOK", "CHAPTER", "PAGE", "BLANK_PAGE"].includes(tag)) return;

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

      if(tag==="VIDEO_MIXER"){
        if(!canSelectMixer)return;
        if(!canInsertMixer){await onRequestVideoMixerPrivate?.();return;}
        const header=videoBlocks[0].raw.trimEnd();
        const privateHeader=/^visibility:.*$/im.test(header)?header.replace(/^visibility:.*$/im,"visibility: private"):header+"\nvisibility: private";
        setStructureVersion(v=>v+1);
        onChange(privateHeader+"\n\n"+serializeVideoMixer(initialVideoMixerSettings())+"\n");
        return;
      }
      if(hasMixer)return;
      if(tag==="SIMULATOR"){
        if(!visibleContentInsertItems.some(item=>item.tag==="SIMULATOR"))return;
        if(!simulator){setSimulatorInsert({index:insertIndex,source:value});return;}
      }
      if((mode==="card"||tag==="ARTICLE"||tag==="SUBSCRIBE"||tag==="GAME"||tag==="FORTUNE"||tag==="LECTURE"||tag==="ETTEXT")&&!visibleContentInsertItems.some(item=>item.tag===tag))return;
      const nextRaw = tag==="SIMULATOR"&&simulator ? serializeSimulatorPanel(simulator) : accessButton
        ? serializeButtonPanel({raw:"",label:accessButton.label,url:accessButton.url,align:"left",target:"same"})
        : bookInvitation ? createSubscribePanel(bookInvitation.label,bookInvitation.bookId) : createInitialPanelSsot(tag);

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

      const nextBlocks = insertEditorBlocks(baseBlocks, safeIndex, insertedBlocks,
        !focusWriting && shouldAppendWritingContinuation(tag) ? createWritingContinuationBlock : undefined);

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
              
        case "VIDEO":
          return "[VIDEO]\n[TITLE] 動画\n[VIDEO_WIDTH] 100";
        case "MENU":
          return "[MENU] メニュー | #";
        case "ETTEXT":
          return serializeEtTextPanelData(createEmptyEtTextPanelData());
        case "YOUTUBE":
          return "[YOUTUBE]";

        case "INSTAGRAM":
          return "[INSTAGRAM]";

        case "LECTURE": return serializeLecture(initialLectureSettings());
        case "VIDEO_MIXER": return serializeVideoMixer(initialVideoMixerSettings());
        case "AUDIO":
          return [
            "[AUDIO] https://example.com/audio.mp3",
            "[TITLE] 音声",
            "[AUDIO_WIDTH] 100",
          ].join("\n");
              
        case "NOTICE":
          return "[NOTICE]\nお知らせ\n\nここに内容を書きます";

        case "GAME":
          return serializeGamePanel(createGameConfig());

        case "FORTUNE":
          return createFortunePanel();

        case "ARTICLE":
          return createArticlePanel();

        case "SUBSCRIBE":
          return createSubscribePanel(subscribeCopy(locale).subscribe);
        case "TOC":
          return "[TOC]";

        case "COVER":
          return createCoverPanel();

        case "TABLE":
          return createTablePanel();

        case "MARKDOWN":
          return "[MARKDOWN]\n\n[/MARKDOWN]";

        case "LIST":
          return "[LIST]\nリスト\n\n- 項目1\n- 項目2";

        case "BUTTON":
          return "[BUTTON] ボタン | https://example.com";

        case "ACCORDION":
          return "[ACCORDION] "+linksAccordionCopy[locale][15]+"\n"+linksAccordionCopy[locale][16];

        case "LINKS":
          return "[LINKS]\n"+linksAccordionCopy[locale][5]+" | https://example.com";

        case "TEST":
          return createTestPanel();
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
                        
          case "MEMBERSHIP":
            return "[MEMBERSHIP]";

          default:
            return "";
      }
    }

  // A composition is an ordinary PAGE with a compact PAGEINFO presentation.
  // Keep the original PAGE metadata and VIDEO_MIXER SSOT untouched.
  const videoHeader=videoBlocks[0],videoBody=videoBlocks[1];
  if(!bookPage&&mode==="page"&&videoBlocks.length===2&&videoHeader?.kind==="panel"&&videoHeader.tag==="PAGE"&&videoBody?.kind==="panel"&&videoBody.tag==="VIDEO_MIXER"){
    const title=videoHeader.raw.match(/^title:[ \t]*(.*)$/im)?.[1]??"";
    return <div className="space-y-3">
      <section className="rounded-2xl border border-neutral-200 bg-white p-4 sm:p-5" data-page-info-title>
        <label className="block text-xs font-semibold tracking-wider text-neutral-500">PAGEINFO</label>
        <input aria-label={t("lecture.work.title")} value={title} disabled={videoTitleDisabled} maxLength={160} placeholder={t("studio.title")} className="mt-2 w-full min-w-0 border-0 bg-transparent text-xl font-bold outline-none placeholder:text-neutral-300" onChange={event=>{
          const next=event.target.value.replace(/[\r\n\u0000-\u001f]/g," ");
          const raw=/^title:.*$/im.test(videoHeader.raw)?videoHeader.raw.replace(/^title:.*$/im,()=> "title: "+next):videoHeader.raw.trimEnd()+"\ntitle: "+next+"\n";
          replaceBlockRaw(videoHeader.id,raw);
        }}/>
      </section>
      <VideoMixerPanelEditor block={videoBody} data={getPanelDefinition("VIDEO_MIXER").parse(videoBody.raw,videoBody) as Parameters<typeof VideoMixerPanelEditor>[0]["data"]} onChangeRaw={raw=>replaceBlockRaw(videoBody.id,raw)}/>
    </div>;
  }
  return (
    <div data-embedded-focus={embeddedFocus?true:undefined} className={`relative space-y-0 ${bookPage && !focusWriting ? "[&_[data-page-info-title]]:text-lg" : ""}`}>
      {simulatorInsert&&<SimulatorCreateDialog stale={simulatorInsert.source!==value} onCancel={()=>setSimulatorInsert(null)} onApply={config=>{if(simulatorInsert.source!==value)return;const index=simulatorInsert.index;setSimulatorInsert(null);void runLockedMutation(()=>insertPanelAt(index,"SIMULATOR",undefined,undefined,config));}}/>}
      {focusWriting&&!inheritedFocus&&<FocusEditorToolbar><FocusPanelControls locale={locale} modesInUse={[...focusModesInUse,...nestedModesInUse]} defaultMode={focusStates.defaultMode} showBoundaries={focusStates.showBoundaries} onChange={setAllFocusStates} settings={<><label className="flex items-center gap-2 px-1 py-1"><input type="checkbox" checked={codeInsertEnabled} onChange={e=>toggleCodeInsertion(e.target.checked)}/> {t("editor.codeInsert")}</label>{showPanelSetControls&&<PanelSetControls value={panelSet} source={value} onChange={authoringSet?undefined:next=>onChange(writePanelSet(value,next))}/>}</>}/>{focusToolbar}{focusWriting&&focusPrefix}</FocusEditorToolbar>}
      {toolbarBook&&toolbarBookData&&<div data-book-outline-toolbar className="flex min-h-7 items-center"><BookEditorSettings><BookInfoPanelEditor settingsOnly block={toolbarBook} data={toolbarBookData} onChangeRaw={raw=>replaceBlockRaw(toolbarBook.id,raw)}/></BookEditorSettings></div>}
      {toolbarBookData&&<BookEditorTitle title={getMetaValue(parseMetaFields(toolbarBookData.raw),["title"],t("create.newBook"))}/>}
      {!focusWriting&&mode==="page" ? <details className="mb-1 text-right text-xs text-neutral-500"><summary className="inline-flex cursor-pointer select-none px-2 py-1">{t("editor.options")}</summary><label className="mt-1 flex items-center justify-end gap-2 rounded-lg bg-neutral-50 px-3 py-2"><input type="checkbox" checked={codeInsertEnabled} onChange={e=>toggleCodeInsertion(e.target.checked)}/> {t("editor.codeInsert")}</label></details> : null}
      {!focusWriting&&showPanelSetControls ? <PanelSetControls value={panelSet} source={value} onChange={authoringSet ? undefined : next => onChange(writePanelSet(value, next))} /> : null}
                   {isMutating ? (
                     <div className="absolute inset-0 z-50 flex items-start justify-center rounded-3xl bg-white/70 pt-10 backdrop-blur-sm">
                       <div className="rounded-2xl border border-neutral-200 bg-white px-5 py-4 text-sm font-bold text-neutral-700 shadow-lg">
                         {t("editor.processing")}
                       </div>
                     </div>
                   ) : null}
<div className={focusWriting ? "flex flex-wrap items-start gap-x-1" : showPanelSetControls ? "mt-5 space-y-0" : "space-y-0"}>
          {!focusWriting && !hideLeadingInsertSlot &&
          mode === "page" &&
          isPageInfoBlock(renderBlocks[0]) &&
          !hasBookInfo && !hasMixer ? (
            <div className="relative z-10 h-3">
              <button
                type="button"
                onClick={() => {
                  if (!window.confirm(t("editor.bookConfirm"))) {
                    return;
                  }
                  void runLockedMutation(() => insertPanelAt(0, "BOOK"));
                }}
                className="pointer-events-auto absolute left-1/2 top-1/2 grid h-6 w-6 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border border-violet-200 bg-violet-50 text-sm leading-none text-violet-700 shadow-sm transition hover:border-violet-400 hover:bg-violet-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-500"
                aria-label={t("editor.addBook")}
                title={t("editor.addBookFirst")}
              >
                ＋
              </button>
            </div>
          ) : null}
          {!hideLeadingInsertSlot &&
          mode === "card" &&
          !firstBlockIsBookInfo ? (
            <PanelInsertSlot
              placement="leading"
              quiet={focusWriting}
              boundary={focusWriting}
              items={visibleContentInsertItems}
              onAccessButton={visibleContentInsertItems.some(item=>item.tag==="BUTTON")?(url,label)=>{void runLockedMutation(()=>insertPanelAt(0,"BUTTON",{url,label}));}:undefined}
              onBookSubscribe={visibleContentInsertItems.some(item=>item.tag==="SUBSCRIBE")?(bookId,label)=>{void runLockedMutation(()=>insertPanelAt(0,"SUBSCRIBE",undefined,{bookId,label}));}:undefined}
              onSelect={(tag) => {
                void runLockedMutation(() => insertPanelAt(0, tag));
              }}
            />
          ) : null}
                     {renderBlocks.map((block, index) => {
                         const stableKey = `${structureVersion}-${block.kind}-${index}`;
                         const focusState=focusPanelMode(focusStates,stableKey);
                         const wysiwygText=focusWriting&&block.kind==="text"&&(focusStates.defaultMode==="view"||focusModesInUse.includes("view"));
                         const boundarySlot=focusWriting;
                         const designBoundary=focusWriting&&block!==toolbarBook&&(block.kind==="panel"?focusState==="edit":focusStates.defaultMode==="edit");
                         const textPanelStyle =
                           block.kind === "text"
                             ? parsePanelVisualStyle(block.attrs)
                             : null;
                         const focusGap=boundarySlot&&block!==toolbarBook?resolveGapClass(block.kind==="text"?(textPanelStyle?.gap??"default"):resolvePanelVisualStyle(block.tag,block.attrs,block.variant).gap,block.kind==="panel"?resolvePanelGap(block):"default"):"";

                       return (
                         <div key={stableKey} data-design-panel-boundary={designBoundary?true:undefined} className={focusWriting?((block.kind==="text"?"group/focus-text ":"")+"relative flow-root w-full min-w-0 "+focusGap+(designBoundary?" rounded-md border border-[#cbdceb] p-2 mb-2":"")):"contents"}>
                         {block!==toolbarBook&&<>
                               {block.kind === "text" ? (
                                 <div className={focusWriting?"relative w-full":"w-full"}>
                                   {designBoundary&&<div className="mb-2 flex min-h-6 items-center justify-between text-xs font-semibold text-neutral-500"><span data-focus-panel-name>TEXT</span>{block.id!==EMPTY_TEXT_BLOCK_ID&&<LegacyPanelAudienceNotice value={readPanelAudience(block.attrs)}/>}</div>}
                                   {focusWriting&&block.id!==EMPTY_TEXT_BLOCK_ID&&textPanelStyle&&<FocusPanelMenu tag="TEXT" onDelete={renderBlocks.length>1?()=>deleteBlock(block.id):undefined} styleControls={<PanelStyleControls embedded value={textPanelStyle} onChange={next=>replaceTextPanelStyle(block.id,next)}/>}/>}
                                   <PanelFrame
                                     style={textPanelStyle ?? undefined}
                                     defaultWidth="text"
                                     editorBoundary={wysiwygText&&focusStates.showBoundaries}
                                     suppressGap
                                   >
                                     <RichTextPanelEditor
                                       focusWriting={focusWriting}
                                       compactFocus={wysiwygText}
                                       onBackspaceAtStart={focusWriting&&renderBlocks[index-1]?.kind==="text"?raw=>joinPreviousText(index,raw):undefined}
                                       joinCaretOffset={joinCaret?.version===structureVersion&&joinCaret.index===index?joinCaret.offset:undefined}
                                       lastText={index===renderBlocks.length-1}
                                       framed={bookPage && !focusWriting}
                                       allowInlineStructure={!bookPage}
                                       toolbarControls={!focusWriting&&textPanelStyle ? (
                                         <PanelStyleControls
                                           compact
                                           value={textPanelStyle}
                                           onChange={(next) => replaceTextPanelStyle(block.id, next)}
                                         />
                                       ) : undefined}
                                       panelSet={panelSet}
                                       panelizeActions={embeddedFocus? [{tag:"BUTTON",label:"ボタン"}] : undefined}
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
                                         mode === "page" && onExtractSelectionToPage && readPanelAudience(block.attrs)==="public"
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
                               ) : isPageInfoBlock(block) && renderCalendarPageHeader && (!focusWriting||focusState==="view") ? (
                                  <>{focusWriting&&(bookPage||inlineBookToolbar)&&<div data-focus-page-row className="flex min-h-7 items-center justify-between gap-1 text-xs text-neutral-500"><button type="button" data-focus-page-settings className="px-1 py-1" aria-expanded={false} onClick={()=>setFocusState(stableKey,"edit")}>▸ PAGE</button>{focusPageActions}</div>}{renderCalendarPageHeader()}</>
                               ) : (
                                    <PanelBlockCard
                                      block={block}
                                      pageTocEntries={block.tag === "TOC" ? pageTocEntries : undefined}
                                      compactSpacing
                                      audienceEnabled={focusWriting}
                                      fixedNonSubscriberAudience={fixedNonSubscriberAudience}
                                      focusMode={focusWriting?focusState:undefined}
                                      focusShowBoundary={focusStates.showBoundaries}
                                      focusPageRow={Boolean(bookPage||inlineBookToolbar)}
                                      focusPageActions={isPageInfoBlock(block)?focusPageActions:undefined}
                                      onFocusModeChange={focusWriting?next=>setFocusState(stableKey,next):undefined}
                                      onFocusClose={focusWriting?()=>setFocusState(stableKey,"view"):undefined}
                                      onFocusTitleRawChange={focusWriting&&isPageInfoBlock(block)?raw=>{if(raw!==block.raw)onChange(value.slice(0,block.start)+raw+value.slice(block.end));}:undefined}
                                      onOpenPageTranslations={onOpenPageTranslations}
                                      pageLocalizationEligible={pageLocalizationEligible && !bookPage && !hasBookInfo && mode === "page" && isPageInfoBlock(block) && renderBlocks.filter(isPageInfoBlock).length === 1}
                                      publicBasePath={publicBasePath}
                                      renderNestedPanelEditor={
                                        (mode === "page" || newsletterBody && block.tag==="CAROUSEL")
                                          ? ({ value: nestedValue, onChange: nestedOnChange, inheritFocus }) => (
                                              <PagePanelComposer
                                                key={inheritFocus&&focusWriting?focusCommandVersion:undefined}
                                                focusWriting={Boolean(inheritFocus&&focusWriting)}
                                                embeddedFocus={inheritFocus&&focusWriting?{mode:focusState,showBoundaries:focusStates.showBoundaries,panelKey:stableKey,reportModes:reportNestedFocusModes}:undefined}
                                                sharedCodeInsertion={codeInsertEnabled}
                                                value={nestedValue}
                                                onChange={nestedOnChange}
                                                textPlaceholder={t("panel.cardBody")}
                                                publicBasePath={publicBasePath}
                                                mode="card"
                                                newsletterBody={block.tag==="ARTICLE"||block.tag==="SUBSCRIBE"}
                                                fixedNonSubscriberAudience={block.tag==="SUBSCRIBE"}
                                                authoringSet={panelSet}
                                                entitlements={entitlements}
                                              />
                                            )
                                          : undefined
                                      }
                                      renderNestedPanelViewer={
                                        (mode === "page" || newsletterBody && block.tag==="CAROUSEL")
                                          ? (nestedSsot) => (
                                              <PageBodyPanelRenderer
                                                bodySsot={nestedSsot}
                                              />
                                            )
                                          : undefined
                                      }
                                      onReplaceWithSsot={(nextSsot)=>replaceBlockWithSsot(block.id,nextSsot)}
                                      onChangeRaw={(nextRaw) => {
                                        if (block.tag === "TABLE" || block.tag === "BUTTON" || block.tag === "LIST" || block.tag === "NOTICE" || block.tag === "LINKS" || block.tag === "ACCORDION" || block.tag === "SIMULATOR" || block.tag === "GAME" || block.tag === "FORTUNE" || block.tag === "VIDEO_MIXER" || block.tag === "LECTURE" || block.tag === "ARTICLE" || block.tag === "COVER" || block.tag === "SUBSCRIBE" || block.tag === "TEST" || block.tag === "INSTAGRAM" || block.tag === "YOUTUBE") replaceBlockRaw(block.id, nextRaw);
                                        else void runLockedMutation(() => replaceBlockRaw(block.id, nextRaw));
                                      }}
                                      onDelete={
                                        hasMixer || ((bookPage||focusWriting) && /^(PAGE|PAGEINFO)$/.test(block.tag))
                                          ? undefined
                                          : () => void runLockedMutation(() => deleteBlock(block.id))
                                      }
                                      onInsertAfter={hasMixer?undefined:(raw) => {
                                        void runLockedMutation(() => insertRawAfterBlockIndex(index, raw));
                                      }}
                                    />
                                    )}

                         </>}
                               <PanelInsertSlot
                                 quiet={focusWriting}
                                 boundary={boundarySlot}
                                 items={visibleContentInsertItems}
                                 onAccessButton={visibleContentInsertItems.some(item=>item.tag==="BUTTON")?(url,label)=>{void runLockedMutation(()=>insertPanelAt(index+1,"BUTTON",{url,label}));}:undefined}
                                 onBookSubscribe={visibleContentInsertItems.some(item=>item.tag==="SUBSCRIBE")?(bookId,label)=>{void runLockedMutation(()=>insertPanelAt(index+1,"SUBSCRIBE",undefined,{bookId,label}));}:undefined}
                                 structureItems={
                                  mode === "card" || hasMixer
                                    ? []
                                    : onInsertBookChapter
                                      ? [
                                          ...STANDALONE_PAGE_STRUCTURE_ITEMS,
                                          { tag: "CHAPTER", label: index < renderBlocks.length - 1 && index > 0 ? "PAGEを分けて章扉を挿入" : "章扉を挿入" },
                                        ]
                                      : onSplitPageToBook
                                      ? STANDALONE_PAGE_STRUCTURE_ITEMS
                                      : bookPage ? [] : STRUCTURE_INSERT_ITEMS
                                }
                                 onSelect={(tag) => {
                                   void runLockedMutation(() => insertPanelAt(index + 1, tag));
                                 }}
                               />
                         </div>
                       );
                     })}
                   </div>
    </div>
  );
}
