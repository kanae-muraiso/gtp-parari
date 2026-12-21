// src/components/parari/panels/richText/RichTextField.tsx
// src/components/parari/panels/richText/RichTextField.tsx
// 2026-06-24 JST
// PARARI RichTextPanel: RichTextField / SSOT入出力・段落・soft return対応版

"use client";

import { createPortal } from "react-dom";
import { EnglishAuthoringMenu } from "@/components/parari/english/EnglishAuthoringMenu";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MutableRefObject,
  type ReactNode,
} from "react";
import {
  $createLineBreakNode,
  $createParagraphNode,
  $createTextNode,
  $getRoot,
  $getSelection,
  $insertNodes,
  $isParagraphNode,
  $isRangeSelection,
  $setSelection,
  $isTextNode,
  COMMAND_PRIORITY_CRITICAL,
  COMMAND_PRIORITY_LOW,
  UNDO_COMMAND, REDO_COMMAND, CAN_UNDO_COMMAND, CAN_REDO_COMMAND, CLEAR_HISTORY_COMMAND,
  HISTORY_PUSH_TAG, HISTORY_MERGE_TAG,
  FORMAT_TEXT_COMMAND,
  FORMAT_ELEMENT_COMMAND,
  KEY_ENTER_COMMAND,
  KEY_BACKSPACE_COMMAND,
  type EditorState,
  type LexicalEditor,
  type LexicalNode,
  type ElementNode,
} from "lexical";

import {
  $createLinkNode,
  $isLinkNode,
  LinkNode,
  TOGGLE_LINK_COMMAND,
} from "@lexical/link";
import { LinkPlugin } from "@lexical/react/LexicalLinkPlugin";

import { LexicalComposer } from "@lexical/react/LexicalComposer";
import { RichTextPlugin } from "@lexical/react/LexicalRichTextPlugin";
import { ContentEditable } from "@lexical/react/LexicalContentEditable";
import { HorizontalRuleNode, $createHorizontalRuleNode, $isHorizontalRuleNode } from "@lexical/react/LexicalHorizontalRuleNode";
import { $insertNodeToNearestRoot } from "@lexical/utils";
import { TEXT_DIVIDER, TEXT_DIVIDER_CLASS, isTextDivider, UNDERLINE_TOKEN_SOURCE, encodeUnderline, parseUnderline, TEXT_SIZE_OPTIONS, type TextSizePercent, STYLED_TEXT_TOKEN_SOURCE, encodeStyledText, parseStyledText, readTextAlignment, withTextAlignment, TEXT_HIGHLIGHT_NAMES, TEXT_HIGHLIGHT_HEX, type TextHighlightName } from "@/lib/parari/richText/textDecorations";
import { usePreferredUiLocale } from "@/components/parari/settings/PreferredUiLocale";
import { textEditingCopy } from "@/lib/parari/i18n/textEditingCopy";
import { HistoryPlugin } from "@lexical/react/LexicalHistoryPlugin";
import { AutoFocusPlugin } from "@lexical/react/LexicalAutoFocusPlugin";
import { OnChangePlugin } from "@lexical/react/LexicalOnChangePlugin";
import { LexicalErrorBoundary } from "@lexical/react/LexicalErrorBoundary";
import { useLexicalComposerContext } from "@lexical/react/LexicalComposerContext";
import type { PanelizeTag } from "@/lib/parari/ssot-v2/patchBlocks";

import {
  RichTextInlineInsertMenu,
  type RichTextInlineMenuAction,
} from "./RichTextInlineInsertMenu";

// PART: RichText装飾 import追加

import {
  $createHeadingNode,
  $isHeadingNode,
  HeadingNode,
} from "@lexical/rich-text";
import {
  $patchStyleText,
  $setBlocksType,
} from "@lexical/selection";

import { useEnglishAuthoring } from "@/components/parari/english/EnglishAuthoringProvider";
import DictionaryHighlightPlugin from "@/components/parari/english/DictionaryHighlightPlugin";
import { dictionaryStatus, normalizeEnglishWord, DICTIONARY_MISSING_BACKGROUND, type DictionaryEntry } from "@/lib/parari/english/dictionary";
import { formatEikenLevelJa, type TextReadingSupportOptions } from "@/lib/parari/richText/textReadingSupport";
import { EIKEN_BACKGROUNDS } from "@/lib/parari/english/eikenBackground";
import {
  RICH_TEXT_COLOR_HEX,
  RICH_TEXT_COLOR_LABELS,
  RICH_TEXT_COLOR_NAMES,
  type RichTextColorName,
  isRichTextColorName,
} from "@/lib/parari/richText/textColors";

type DictionaryLookupState =
  | { kind: "result"; word: string; entry: DictionaryEntry | null }
  | { kind: "message"; message: string };

export type RichTextPanelizeAction = {
  tag: PanelizeTag;
  label: string;
};

export type RichTextPanelizePayload = {
  tag: PanelizeTag;
  marker: string;
  selected: string;
  markedRaw: string;
};

type RichTextFieldProps = {
  value: string;
  onChange: (nextValue: string) => void;
  placeholder?: string;
  minHeightClassName?: string;
  panelizeActions?: RichTextPanelizeAction[];
  onPanelizeSelection?: (payload: RichTextPanelizePayload) => void;
  onSplitText?: (payload: {
    beforeTextSsot: string;
    afterTextSsot: string;
  }) => void;
  showDebugLabel?: boolean;
  englishMenuContainer?: HTMLElement | null;
  readingSupport?: TextReadingSupportOptions;
  onChangeReadingSupport?: (next: TextReadingSupportOptions) => void;
  quiet?: boolean;
  quietToolbar?: boolean;
  writingRunway?: boolean;
  borderless?: boolean;
  inlineOnly?: boolean;
  contentFontSize?: string;
  onEnter?: () => void;
  onBackspaceAtStart?: (currentText:string) => boolean;
  joinCaretOffset?: number;
  autoFocus?: boolean;
  toolbarControls?: ReactNode;
};

const PARARI_NOTE_URL_PREFIX = "parari-note:";
const RED_COLOR = RICH_TEXT_COLOR_HEX.red;

const theme = {
  paragraph: "mb-4 last:mb-0",
      heading: {
        h2: "mb-3 mt-6 text-[24px] font-semibold leading-[1.45] text-neutral-900",
        h3: "mb-2 mt-5 text-[19px] font-semibold leading-[1.55] text-neutral-900",
      },
  text: {
    bold: "font-bold",
    italic: "italic",
    underline: "underline underline-offset-4",
    strikethrough: "line-through",
    underlineStrikethrough: "[text-decoration-line:underline_line-through] underline-offset-4",
  },
  hr: TEXT_DIVIDER_CLASS,
  hrSelected: "outline outline-2 outline-sky-300",
  link: "text-blue-600 underline underline-offset-4 hover:text-blue-800",
};

export function RichTextField({
  value,
  onChange,
  placeholder = "ここから本文",
  minHeightClassName = "min-h-[260px]",
  panelizeActions = [],
  onPanelizeSelection,
  onSplitText,
  showDebugLabel = false,
  englishMenuContainer,
  readingSupport,
  onChangeReadingSupport,
  quiet = false,
  quietToolbar = false,
  writingRunway = false,
  borderless = false,
  inlineOnly = false,
  contentFontSize,
  onEnter,
  onBackspaceAtStart,
  joinCaretOffset,
  autoFocus = false,
  toolbarControls,
}: RichTextFieldProps) {
  const initialValueRef = useRef(value);
  const lastEmittedValueRef = useRef(value);
  const suppressNextChangeRef = useRef(false);
  const isRichTextEditingRef = useRef(false);
    // src/components/parari/panels/richText/RichTextField.tsx
    // 2026-06-29 22:45 JST
    // PART: RichText editor shell ref
    // コメント:
    // - 横フローティングメニューの位置計算に使うeditor shell ref

      const editorShellRef = useRef<HTMLDivElement | null>(null);
    const [richTextActive, setRichTextActive] = useState(false);
    
    const [dictionaryMarksEnabled, setDictionaryMarksEnabled] =
      useState(true);

    const initialConfig = useMemo(
      () => ({
        namespace: "ParariRichTextPanel",
        theme,
        nodes: [LinkNode, HeadingNode, HorizontalRuleNode],
        editable: true,
        onError(error: Error) {
          console.error(error);
        },
        editorState: () => {
          const raw=initialValueRef.current;
          if(joinCaretOffset===undefined){importParariSsotTextToLexical(raw);return;}
          const offset=Math.max(0,Math.min(joinCaretOffset,raw.length));
          if(offset===0){importParariSsotTextToLexical(raw);$getRoot().selectStart();return;}
          const marker=createPanelMarker();
          importParariSsotTextToLexical(raw.slice(0,offset)+marker+raw.slice(offset));
          for(const node of $getRoot().getAllTextNodes()){
            const text=node.getTextContent(),at=text.indexOf(marker);
            if(at<0)continue;
            node.setTextContent(text.slice(0,at)+text.slice(at+marker.length));
            node.select(at,at);
            return;
          }
          $getRoot().selectEnd();
        },
      }),
      [],
    );

    const handleChange = (editorState: EditorState) => {
      editorState.read(() => {
        const nextValue = removeParariPanelMarkers(
          exportLexicalToParariSsotText(),
        );

        if (suppressNextChangeRef.current) {
          suppressNextChangeRef.current = false;
          lastEmittedValueRef.current = nextValue;
          return;
        }

        if (nextValue === lastEmittedValueRef.current) {
          return;
        }

        lastEmittedValueRef.current = nextValue;
        onChange(nextValue);
      });
    };
    
    // Preserve the existing quiet writing runway independently of LIST font sizing.
    const runwayStyle = writingRunway&&richTextActive?{paddingBottom:"calc(4 * var(--parari-line-height, 2) * 1em)"}:undefined;

    return (
      <div
        ref={editorShellRef}
        className={
          quiet
            ? "bg-transparent"
            : borderless
              ? "bg-transparent"
              : "rounded-xl border border-neutral-200 bg-white"
        }
        onFocusCapture={() => {
          isRichTextEditingRef.current = true;
          setRichTextActive(true);
        }}
        onBlurCapture={event => {
          // Keep the toolbar mounted while its controls have focus.
          if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
          isRichTextEditingRef.current = false;
          setRichTextActive(false);
        }}
      >
            <style>{`
              ::highlight(parari-dictionary-known) {
                text-decoration: underline dotted #a3a3a3;
                text-underline-offset: 4px;
              }
              ::highlight(parari-dictionary-missing) {
                background-color: ${DICTIONARY_MISSING_BACKGROUND};
              }
              ${EIKEN_BACKGROUNDS.map(item => `::highlight(parari-eiken-${item.level}) { background-color: ${item.color}; }`).join("\n")}
            `}</style>
            <LexicalComposer initialConfig={initialConfig}>
              <ForceEditablePlugin />
              {autoFocus ? <AutoFocusPlugin /> : null}
              <SoftReturnPlugin onEnter={onEnter} />
              <TextBoundaryPlugin onBackspaceAtStart={onBackspaceAtStart} focusAfterJoin={joinCaretOffset!==undefined}/>
            <DictionaryHighlightPlugin
              enabled={dictionaryMarksEnabled}
              colorEnabled={readingSupport?.eikenLevel ?? false}
            />
          <LinkPlugin />

          <ExternalValueSyncPlugin
            value={value}
            lastEmittedValueRef={lastEmittedValueRef}
            isRichTextEditingRef={isRichTextEditingRef}
          />

            {!quiet || quietToolbar ? <RichTextToolbar
              englishMenuContainer={englishMenuContainer}
              visible={richTextActive}
              quiet={quietToolbar}
              readingSupport={readingSupport}
              onChangeReadingSupport={onChangeReadingSupport}
              suppressNextChangeRef={suppressNextChangeRef}
              panelizeActions={panelizeActions}
              onPanelizeSelection={onPanelizeSelection}
              onSplitText={onSplitText}
              showDebugLabel={showDebugLabel}
              editorShellRef={editorShellRef}
              dictionaryMarksEnabled={dictionaryMarksEnabled}
              onToggleDictionaryMarks={() =>
                setDictionaryMarksEnabled((current) => !current)
              }
              inlineOnly={inlineOnly}
              toolbarControls={toolbarControls}
            /> : null}
            
        <div
          className={
            quiet || borderless
              ? "relative"
              : "relative border-t border-neutral-100"
          }
        >
          <RichTextPlugin
            contentEditable={
                <ContentEditable
                  className={`${minHeightClassName} w-full cursor-text ${quiet ? "px-0 py-0 text-[17px] leading-8 text-inherit [&_h2]:text-inherit [&_h3]:text-inherit" : "px-3 py-2 text-sm leading-7 text-neutral-900"} outline-none`}
                  style={contentFontSize ? {...runwayStyle, fontSize: contentFontSize} : runwayStyle}
                  spellCheck={false}
                  aria-placeholder={placeholder}
                  placeholder={
                    <div className={`pointer-events-none absolute ${quiet ? "left-0 top-0 text-[17px]" : "left-3 top-2 text-sm"} text-neutral-400`} style={contentFontSize ? {fontSize: contentFontSize} : undefined}>
                      {placeholder}
                    </div>
                  }
                />
            }
            placeholder={null}
            ErrorBoundary={LexicalErrorBoundary}
          />
        </div>

        <HistoryPlugin />
        <OnChangePlugin onChange={handleChange} />
      </LexicalComposer>
    </div>
  );
}

/**
 * Only intercept supported multiline Markdown after a successful, lossless
 * split and complete structural validation. Ordinary paste remains native.
 */
function ForceEditablePlugin() {
  const [editor] = useLexicalComposerContext();

  useEffect(() => {
    editor.setEditable(true);
  }, [editor]);

  return null;
}

// Intercept only unmodified Backspace at the absolute start of a collapsed
// selection. Ordinary deletes, selected ranges, later lines and IME stay native.
function TextBoundaryPlugin({onBackspaceAtStart,focusAfterJoin}:{onBackspaceAtStart?:(currentText:string)=>boolean;focusAfterJoin:boolean}) {
  const [editor]=useLexicalComposerContext();
  useEffect(()=>{
    if(focusAfterJoin)editor.focus(undefined,{defaultSelection:"rootStart"});
  },[editor,focusAfterJoin]);
  useEffect(()=>{
    if(!onBackspaceAtStart)return;
    return editor.registerCommand(KEY_BACKSPACE_COMMAND,event=>{
      if(!event||event.isComposing||editor.isComposing()||event.shiftKey||event.altKey||event.metaKey||event.ctrlKey)return false;
      const selection=$getSelection();
      if(!$isRangeSelection(selection)||!selection.isCollapsed()||selection.anchor.offset!==0)return false;
      let node:LexicalNode|null=selection.anchor.getNode();
      while(node&&node.getKey()!==$getRoot().getKey()){
        if(node.getPreviousSibling())return false;
        node=node.getParent();
      }
      if(!node||!onBackspaceAtStart(exportLexicalToParariSsotText()))return false;
      event.preventDefault();
      return true;
    },COMMAND_PRIORITY_CRITICAL);
  },[editor,onBackspaceAtStart]);
  return null;
}

function SoftReturnPlugin({ onEnter }: { onEnter?: () => void }) {
  const [editor] = useLexicalComposerContext();

  useEffect(() => {
    return editor.registerCommand(
      KEY_ENTER_COMMAND,
      (event: KeyboardEvent | null) => {
        if (!event) {
          return false;
        }

        if (event.isComposing) {
          return false;
        }

        if (!event.shiftKey && onEnter) {
          event.preventDefault();
          onEnter();
          return true;
        }

        if (!event.shiftKey) {
          return false;
        }

        event.preventDefault();

        editor.update(() => {
          const selection = $getSelection();

          if (!$isRangeSelection(selection)) {
            return;
          }

          selection.insertLineBreak();
        });

        return true;
      },
      COMMAND_PRIORITY_CRITICAL,
    );
  }, [editor, onEnter]);

  return null;
}

function ExternalValueSyncPlugin({
  value,
  lastEmittedValueRef,
  isRichTextEditingRef,
}: {
  value: string;
  lastEmittedValueRef: MutableRefObject<string>;
  isRichTextEditingRef: MutableRefObject<boolean>;
}) {
  const [editor] = useLexicalComposerContext();

  useEffect(() => {
    // 入力中に外部valueでLexicalを再同期すると、カーソルが文頭へ戻ることがある。
    if (isRichTextEditingRef.current) {
      return;
    }

    if (value === lastEmittedValueRef.current) {
      return;
    }

    editor.update(() => {
      // A replacement from outside this editor is a new history boundary.
      editor.dispatchCommand(CLEAR_HISTORY_COMMAND, undefined);
      importParariSsotTextToLexical(value);
    }, {tag: HISTORY_MERGE_TAG});

    lastEmittedValueRef.current = value;
  }, [editor, value, lastEmittedValueRef, isRichTextEditingRef]);

  return null;
}

function RichTextToolbar({
  visible,
  quiet=false,
  suppressNextChangeRef,
  panelizeActions,
  onPanelizeSelection,
  onSplitText,
  showDebugLabel,
  editorShellRef,
      dictionaryMarksEnabled,
      onToggleDictionaryMarks,
  englishMenuContainer,
  readingSupport,
  onChangeReadingSupport,
  inlineOnly,
  toolbarControls,
}: {
  visible: boolean;
  quiet?: boolean;
  suppressNextChangeRef: MutableRefObject<boolean>;
  panelizeActions: RichTextPanelizeAction[];
  onPanelizeSelection?: (payload: RichTextPanelizePayload) => void;
  onSplitText?: (payload: {
    beforeTextSsot: string;
    afterTextSsot: string;
  }) => void;
  showDebugLabel: boolean;
  editorShellRef: MutableRefObject<HTMLDivElement | null>;
    dictionaryMarksEnabled: boolean;
    onToggleDictionaryMarks: () => void;
  englishMenuContainer?: HTMLElement | null;
  readingSupport?: TextReadingSupportOptions;
  onChangeReadingSupport?: (next: TextReadingSupportOptions) => void;
  inlineOnly: boolean;
  toolbarControls?: ReactNode;
}) {
  const [editor] = useLexicalComposerContext();
  const {locale} = usePreferredUiLocale("ja");
  const editCopy = textEditingCopy[locale];
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);
  useEffect(() => {
    const offUndo = editor.registerCommand(CAN_UNDO_COMMAND, available => {setCanUndo(available); return false;}, COMMAND_PRIORITY_LOW);
    const offRedo = editor.registerCommand(CAN_REDO_COMMAND, available => {setCanRedo(available); return false;}, COMMAND_PRIORITY_LOW);
    return () => {offUndo(); offRedo();};
  }, [editor]);
  const englishAuthoring = useEnglishAuthoring();
  const lookupController = useRef<AbortController | null>(null);
  const [dictionaryLookup, setDictionaryLookup] = useState<DictionaryLookupState | null>(null);
  const closeDictionary = useCallback(() => {
    lookupController.current?.abort();
    setDictionaryLookup(null);
  }, []);
  useEffect(() => {
    closeDictionary();
    return () => lookupController.current?.abort();
  }, [englishAuthoring?.enabled, closeDictionary]);

  const lookupWords = englishAuthoring?.lookupWords;
  const authoringEnabled = englishAuthoring?.enabled;
  const lookupWord = useCallback(async (surface: string) => {
    if (!authoringEnabled || !lookupWords) return;
    lookupController.current?.abort();
    const controller = new AbortController();
    lookupController.current = controller;
    setDictionaryLookup({ kind: "message", message: "辞書を確認中…" });
    try {
      const word = normalizeEnglishWord(surface);
      const results = await lookupWords([word], controller.signal);
      if (dictionaryStatus(results[word]) === "unchecked") throw new Error("辞書を取得できませんでした。もう一度お試しください。");
      if (!controller.signal.aborted) setDictionaryLookup({ kind: "result", word: surface, entry: results[word].best });
    } catch (cause) {
      if (!controller.signal.aborted) setDictionaryLookup({ kind: "message", message: cause instanceof Error ? cause.message : "辞書を取得できませんでした。" });
    }
  }, [authoringEnabled, lookupWords]);

  useEffect(() => {
    if (!authoringEnabled) return;
    const handleClick = (event: MouseEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
      const target = event.target instanceof Element ? event.target : null;
      if (target?.closest("a")) return;
      const root = editor.getRootElement();
      const selection = window.getSelection();
      if (!root || !selection || !root.contains(selection.anchorNode)) return;
      if (!selection.isCollapsed) { closeDictionary(); return; }
      const node = selection.anchorNode;
      if (!(node instanceof Text) || node.parentElement?.closest("a")) return;
      // The browser has already placed the caret. Read it without changing selection or SSOT.
      const word = [...node.data.matchAll(/[A-Za-z]+(?:[’'][A-Za-z]+)*/g)].find(match =>
        selection.anchorOffset >= match.index && selection.anchorOffset <= match.index + match[0].length,
      );
      if (word) void lookupWord(word[0]);
      else closeDictionary();
    };
    const unregister = editor.registerRootListener((root, previous) => {
      previous?.removeEventListener("click", handleClick);
      root?.addEventListener("click", handleClick);
    });
    const dismiss = (event: Event) => {
      if (event instanceof KeyboardEvent) {
        if (event.key === "Escape") closeDictionary();
      } else if (event.target instanceof Node && !editorShellRef.current?.contains(event.target)) {
        closeDictionary();
      }
    };
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("keydown", dismiss);
    const unregisterUpdates = editor.registerUpdateListener(({ dirtyElements, dirtyLeaves }) => {
      if (dirtyElements.size || dirtyLeaves.size) closeDictionary();
    });
    return () => {
      unregister();
      unregisterUpdates();
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("keydown", dismiss);
    };
  }, [authoringEnabled, closeDictionary, editor, editorShellRef, lookupWord]);

  const [menuPosition, setMenuPosition] = useState<{
    left: number;
    top: number;
  } | null>(null);

    const updateMenuPosition = useCallback(() => {
        const selection = window.getSelection();
        
        if (!selection || selection.rangeCount === 0) {
            return;
        }
        
        const range = selection.getRangeAt(0);
        const rect =
        range.getClientRects()[0] ??
        range.getBoundingClientRect();
        
        if (!rect) {
            return;
        }
        
        // src/components/parari/panels/richText/RichTextField.tsx
        // 2026-06-29 22:45 JST
        // PART: Put inline menu above cursor
        // コメント:
        // - 横フローティングメニューをカーソル行の上に出す
        // - 画面端では左右にはみ出さないように補正する
        // - 本文操作と重なりにくい位置へ逃がす
        
        const shellRect = editorShellRef.current?.getBoundingClientRect();

        const viewportPadding = 12;
        const rawLeft = rect.left + rect.width / 2;

        let minLeft = viewportPadding;
        let maxLeft = window.innerWidth - viewportPadding;

        if (shellRect) {
          minLeft = Math.max(shellRect.left + viewportPadding, minLeft);
          maxLeft = Math.min(shellRect.right - viewportPadding, maxLeft);
        }

        const safeLeft = Math.min(Math.max(rawLeft, minLeft), maxLeft);

        // 横メニューはカーソル行の上に出す。
        // 画面上端に近すぎる場合だけ最低位置を確保する。
        const safeTop = Math.max(rect.top, 72);

        setMenuPosition({
          left: safeLeft,
          top: safeTop,
        });
    }, [editorShellRef]);

  useEffect(() => {
    if (!visible) {
      return;
    }

    const update = () => {
      window.requestAnimationFrame(updateMenuPosition);
    };

    update();

    document.addEventListener("selectionchange", update);
    window.addEventListener("scroll", update, true);
    window.addEventListener("resize", update);

    return () => {
      document.removeEventListener("selectionchange", update);
      window.removeEventListener("scroll", update, true);
      window.removeEventListener("resize", update);
    };
  }, [visible, updateMenuPosition]);
    
    const textActions: RichTextInlineMenuAction[] = [
      ...(!inlineOnly ? [
        {kind: "undo" as const, label: "↶", title: editCopy.undo, disabled: !canUndo},
        {kind: "redo" as const, label: "↷", title: editCopy.redo, disabled: !canRedo},
      ] : []),
      ...(!inlineOnly
        ? [
            { kind: "block" as const, block: "h2" as const, label: "h2", title: "見出し H2" },
            { kind: "block" as const, block: "h3" as const, label: "h3", title: "見出し H3" },
            { kind: "block" as const, block: "plain" as const, label: "plain", title: "標準" },
          ]
        : []),
      ...(!inlineOnly ? TEXT_SIZE_OPTIONS.map(size => ({ kind: "size" as const, size, label: size === 100 ? "100%（標準）" : `${size}%`, title: `文字サイズ ${size}%` })) : []),
      { kind: "format", format: "bold", label: "B", title: "太字" },
      { kind: "format", format: "italic", label: "I", title: "斜体" },
      { kind: "format", format: "underline", label: "U", title: "下線" },
      ...(!inlineOnly ? [{kind: "format" as const, format: "strikethrough" as const, label: "S", title: editCopy.strike}] : []),
      { kind: "format", format: "red", label: "赤", title: "赤字" },
      ...RICH_TEXT_COLOR_NAMES.map((color) => ({
        kind: "color" as const,
        color,
        label: RICH_TEXT_COLOR_LABELS[color],
        swatch: RICH_TEXT_COLOR_HEX[color],
        title: `${RICH_TEXT_COLOR_LABELS[color]}字`,
      })),
      {
        kind: "color" as const,
        color: null,
        label: "標準",
        title: "文字色を標準に戻す",
      },
      ...(!inlineOnly ? [{kind: "clearFormat" as const, label: "T×", title: editCopy.clear}] : []),
      ...(!inlineOnly
        ? [
            ...(onSplitText
              ? [
                  {
                    kind: "splitText" as const,
                    label: "TEXT分割",
                    title: "カーソル位置でTEXTパネルを分割",
                  },
                ]
              : []),
            ...(["left", "center", "right"] as const).map((alignment, i) => ({ kind: "alignment" as const, alignment, label: ["左揃え", "中央揃え", "右揃え"][i], title: ["左揃え", "中央揃え", "右揃え"][i] })),
            { kind: "divider" as const, label: "―", title: "区切り線" },
          ]
        : []),
      ...(onPanelizeSelection && !inlineOnly
        ? [
            {
              kind: "panel" as const,
              tag: "IMAGE" as const,
              label: "画像",
              title: "画像を挿入",
            },
          ]
        : []),
      {
        kind: "link",
        label: "リンク",
        title: "リンク / 注釈",
      },
    ];

  const panelActions: RichTextInlineMenuAction[] = panelizeActions.map(
    (item) => ({
      kind: "panel" as const,
      tag: item.tag,
      label: item.label,
      title: item.label,
    }),
  );

  const applyFormat = (format: "bold" | "italic" | "underline" | "strikethrough") => {
    editor.dispatchCommand(FORMAT_TEXT_COMMAND, format);
    editor.focus();
  };

    const applyBlockKind = (kind: "h2" | "h3" | "plain") => {
      editor.focus();

      editor.update(() => {
        const selection = $getSelection();

        if (!$isRangeSelection(selection)) {
          return;
        }

        if (kind === "h2" || kind === "h3") {
          const selectedText = selection
            .getTextContent()
            .replace(/\r\n/g, "\n")
            .trim();

          if (selectedText.length > 0) {
            const headingNode = $createHeadingNode(kind);

            selectedText.split("\n").forEach((line, index) => {
              if (index > 0) {
                headingNode.append($createLineBreakNode());
              }

              headingNode.append($createTextNode(line));
            });

            const nextParagraphNode = $createParagraphNode();

            // 選択範囲だけを独立した見出しブロックにし、
            // 直後に本文用のplain段落を作る。
            $insertNodes([headingNode, nextParagraphNode]);
            nextParagraphNode.selectStart();
            return;
          }

          $setBlocksType(selection, () => $createHeadingNode(kind));
          return;
        }

        $setBlocksType(selection, () => $createParagraphNode());
      });
    };


    const applyTextColor = (color: RichTextColorName | null) => {
      editor.focus();

      editor.update(() => {
        const selection = $getSelection();

        if (!$isRangeSelection(selection)) {
          return;
        }

        $patchStyleText(selection, {
          color: color ? RICH_TEXT_COLOR_HEX[color] : null,
        });
      });
    };

    const toggleRed = () => {
      editor.focus();

      editor.update(() => {
        const selection = $getSelection();

        if (!$isRangeSelection(selection)) {
          return;
        }

        const makeRed = !isSelectionRed();

        $patchStyleText(selection, {
          color: makeRed ? RED_COLOR : null,
          "font-weight": null,
        });
      });
    };

    const isSelectionRed = (): boolean => {
      const selection = $getSelection();

      if (!$isRangeSelection(selection)) {
        return false;
      }

      return selection.getNodes().some((node) => {
        if (!$isTextNode(node)) {
          return false;
        }

        return isRedTextNode(node);
      });
    };
    
    const handleDictionaryLookup = async () => {
      if (!englishAuthoring?.enabled) return;
      lookupController.current?.abort();
      let selectedText = "";

      editor.getEditorState().read(() => {
        const selection = $getSelection();

        if (!$isRangeSelection(selection)) {
          return;
        }

        selectedText = selection.getTextContent().trim();
      });

      if (!selectedText) {
        setDictionaryLookup({
          kind: "message",
          message: "確認したい英単語を選択してください。",
        });
        return;
      }

      const normalized = selectedText
        .replace(/[’]/g, "'")
        .trim();

      const match = normalized.match(
        /^[^A-Za-z]*([A-Za-z]+(?:'[A-Za-z]+)*)[^A-Za-z]*$/,
      );

      if (!match) {
        setDictionaryLookup({
          kind: "message",
          message: "英単語を1語だけ選択してください。",
        });
        return;
      }

      await lookupWord(match[1]);
    };
    
  const handlePanelize = (tag: PanelizeTag) => {
    if (!onPanelizeSelection) {
      return;
    }

    let payload: RichTextPanelizePayload | null = null;

    editor.update(() => {
      const selection = $getSelection();

      if (!$isRangeSelection(selection)) {
        return;
      }

      // カーソル位置が取れていない状態で marker を入れると、
      // 本文先頭へ挿入されて文章が壊れることがある。
      if (!selection.anchor || !selection.focus) {
        return;
      }

      const selected = selection.getTextContent();
      const marker = createPanelMarker();

      suppressNextChangeRef.current = true;

      // PAGE分割のカーソル位置は、太字や文字色の途中でも
      // SSOT境界を正確に取れるよう無装飾markerを挿入する。
      if (
        tag === "PAGE" &&
        selection.isCollapsed()
      ) {
        $insertNodes([$createTextNode(marker)]);
      } else {
        // 選択範囲があれば選択範囲をmarkerに置換。
        // 選択範囲がなくカーソルだけなら、その位置にmarkerを挿入。
        selection.insertText(marker);
      }

      const markedRaw = exportLexicalToParariSsotText(marker);

      // export用に一時挿入したmarkerは、Lexical本文から即座に取り除く。
      replacePanelMarkerInCurrentEditorState(marker, selected);

      payload = {
        tag,
        marker,
        selected,
        markedRaw,
      };
    });

    if (!payload) {
      window.alert("本文内の挿入位置を選んでください。");
      return;
    }

    onPanelizeSelection(payload);
  };

  const handleSplitText = () => {
    if (!onSplitText) {
      return;
    }

    let splitPayload:
      | {
          beforeTextSsot: string;
          afterTextSsot: string;
        }
      | null = null;

    editor.update(() => {
      const selection = $getSelection();

      if (
        !$isRangeSelection(selection) ||
        !selection.anchor ||
        !selection.focus
      ) {
        return;
      }

      if (!selection.isCollapsed()) {
        return;
      }

      const marker = createPanelMarker();

      suppressNextChangeRef.current = true;

      // 装飾中のカーソルでも境界を安全に取れるよう、
      // marker は独立した無装飾TextNodeとして挿入する。
      $insertNodes([$createTextNode(marker)]);

      const markedRaw =
        exportLexicalToParariSsotText(marker);

      replacePanelMarkerInCurrentEditorState(
        marker,
        "",
      );

      const markerIndex =
        markedRaw.indexOf(marker);

      if (markerIndex < 0) {
        return;
      }

      const beforeTextSsot =
        markedRaw
          .slice(0, markerIndex)
          .trimEnd();
      const afterTextSsot =
        markedRaw
          .slice(markerIndex + marker.length)
          .trimStart();

      if (
        !hasMeaningfulRichText(beforeTextSsot) ||
        !hasMeaningfulRichText(afterTextSsot)
      ) {
        return;
      }

      splitPayload = {
        beforeTextSsot,
        afterTextSsot,
      };
    });

    if (!splitPayload) {
      window.alert(
        "TEXTを分割する位置にカーソルを置いてください。\n先頭または末尾では分割できません。",
      );
      return;
    }

    onSplitText(splitPayload);
  };

  const handleAction = (action: RichTextInlineMenuAction) => {
    // ここで先に editor.focus() すると、Lexical の選択位置が先頭へ戻ることがある。
    // パネル挿入・リンク操作では現在のカーソル位置を守るため、各処理側に任せる。

      if (action.kind === "undo" || action.kind === "redo") {
        if (action.disabled) return;
        editor.dispatchCommand(action.kind === "undo" ? UNDO_COMMAND : REDO_COMMAND, undefined);
        editor.focus();
        return;
      }
      if (action.kind === "clearFormat") {
        editor.update(() => {
          const selection = $getSelection();
          if (!$isRangeSelection(selection)) return;
          // extract splits boundary text nodes without removing text or links.
          if (!selection.isCollapsed()) {
            for (const node of selection.extract()) {
              if ($isTextNode(node)) {
                node.setFormat(0);
                node.setStyle("");
              }
            }
          }
          selection.setFormat(0);
          selection.setStyle("");
        }, {tag: HISTORY_PUSH_TAG});
        editor.focus();
        return;
      }
      if (action.kind === "format") {
        if (action.format === "bold" || action.format === "italic" || action.format === "underline" || action.format === "strikethrough") {
          applyFormat(action.format);
          return;
        }

        if (action.format === "red") {
          toggleRed();
          return;
        }

        return;
      }

      if (action.kind === "highlight") {
        editor.update(() => {
          const selection = $getSelection();
          if ($isRangeSelection(selection)) $patchStyleText(selection, { "background-color": action.background ? TEXT_HIGHLIGHT_HEX[action.background] : null });
        });
        editor.focus();
        return;
      }
      if (action.kind === "size") {
        editor.update(() => {
          const selection = $getSelection();
          if ($isRangeSelection(selection)) $patchStyleText(selection, { "font-size": action.size === 100 ? null : `${action.size}%`, "line-height": action.size >= 150 ? "1.35" : null });
        });
        editor.focus();
        return;
      }
      if (action.kind === "alignment") {
        editor.dispatchCommand(FORMAT_ELEMENT_COMMAND, action.alignment);
        editor.focus();
        return;
      }
      if (action.kind === "color") {
        applyTextColor(action.color);
        return;
      }

      if (action.kind === "block") {
        if (
          action.block === "h2" ||
          action.block === "h3" ||
          action.block === "plain"
        ) {
          applyBlockKind(action.block);
        }

        return;
      }

      if (action.kind === "splitText") {
        handleSplitText();
        return;
      }

      
    if (action.kind === "divider") {
      editor.update(() => {
        const selection = $getSelection();
        if (!$isRangeSelection(selection)) return;
        // Insert at the end of a selection without deleting the selected text.
        if (selection.isBackward()) selection.focus.set(selection.anchor.key, selection.anchor.offset, selection.anchor.type);
        const divider = $insertNodeToNearestRoot($createHorizontalRuleNode());
        const next = divider.getNextSibling();
        if (!next || $isHorizontalRuleNode(next)) {
          const paragraph = $createParagraphNode();
          divider.insertAfter(paragraph);
          paragraph.selectStart();
        } else {
          next.selectStart();
        }
      });
      editor.focus();
      return;
    }

      if (action.kind === "linkExternal") {
        applyExternalLink(editor);
        return;
      }

      if (action.kind === "linkNote") {
        applyNoteLink(editor);
        return;
      }

      if (action.kind === "linkRemove") {
        clearInlineLink(editor);
        return;
      }
      
    if (action.kind === "panel") {
      handlePanelize(action.tag);
    }
  };

  return (
    <>
          {englishAuthoring?.enabled && englishMenuContainer ? createPortal(
            <EnglishAuthoringMenu
              readingSupport={readingSupport}
              onChangeReadingSupport={onChangeReadingSupport}
              marksEnabled={dictionaryMarksEnabled}
              onToggleMarks={onToggleDictionaryMarks}
              onLookup={handleDictionaryLookup}
            />,
            englishMenuContainer,
          ) : null}
          <RichTextInlineInsertMenu
            quiet={quiet}
            allowHighlight={!inlineOnly}
            visible={visible}
            textActions={textActions}
            panelActions={panelActions}
            position={menuPosition}
            onSelect={handleAction}
            trailingControls={toolbarControls}
          />

          {englishAuthoring?.enabled && dictionaryLookup ? (
            <div role="region" aria-label="辞書の確認結果" aria-live="polite" className="fixed bottom-4 right-4 z-[100] max-h-[40vh] w-80 max-w-[calc(100vw-2rem)] overflow-y-auto rounded-xl border border-neutral-200 bg-white px-3 py-2 text-xs text-neutral-700 shadow-xl">
              <div className="flex items-start justify-between gap-3">
                <div className="font-semibold text-amber-800">
                  PARARI辞書
                </div>

                <button
                  type="button"
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={closeDictionary}
                  className="text-neutral-400 hover:text-neutral-700"
                  aria-label="辞書確認を閉じる"
                >
                  ×
                </button>
              </div>

              {dictionaryLookup.kind === "message" ? (
                <div className="mt-1">
                  {dictionaryLookup.message}
                </div>
              ) : dictionaryLookup.entry ? (
                <div className="mt-1 space-y-1">
                  <div className="text-sm font-semibold text-neutral-900">
                    {dictionaryLookup.word}
                  </div>

                  <div>
                    {dictionaryLookup.entry.meaningJa}
                  </div>

                  <div className="text-neutral-500">
                    原形: {dictionaryLookup.entry.lemma}
                  </div>

                  {dictionaryLookup.entry.eikenLevel ? <div>{formatEikenLevelJa(dictionaryLookup.entry.eikenLevel)}</div> : null}
                </div>
              ) : (
                <div className="mt-1">
                  <div className="font-semibold text-neutral-900">
                    {dictionaryLookup.word}
                  </div>
                  <div className="mt-1">
                    PARARI辞書には登録されていません。
                  </div>
                </div>
              )}
            </div>
          ) : null}
          
      {showDebugLabel && visible ? (
        <div className="fixed bottom-3 left-3 z-40 rounded-full bg-white/90 px-2 py-1 text-[10px] text-neutral-400 shadow-sm">
          RichTextPanel
        </div>
      ) : null}
    </>
  );
}

function applyExternalLink(editor: LexicalEditor) {
  const existing = getSelectedLinkUrl(editor);
  const existingUrl =
    existing && !existing.startsWith(PARARI_NOTE_URL_PREFIX) ? existing : "";

  if (!existing && !hasSelectedText(editor)) {
    window.alert("リンクにする文字を選択してください。");
    return;
  }

  const nextUrl = window.prompt("リンク先URLを入力してください", existingUrl);

  if (nextUrl === null) {
    return;
  }

  const sanitized = sanitizeUrl(nextUrl);

  if (!sanitized) {
    window.alert("無効なURLです。http / https のURLを入力してください。");
    return;
  }

  editor.dispatchCommand(TOGGLE_LINK_COMMAND, sanitized);
}

function applyNoteLink(editor: LexicalEditor) {
  const existing = getSelectedLinkUrl(editor);
  const existingNote =
    existing && existing.startsWith(PARARI_NOTE_URL_PREFIX)
      ? decodeURIComponent(existing.slice(PARARI_NOTE_URL_PREFIX.length))
      : "";

  if (!existing && !hasSelectedText(editor)) {
    window.alert("注釈を付ける文字を選択してください。");
    return;
  }

  const nextNote = window.prompt("注釈本文を入力してください", existingNote);

  if (nextNote === null) {
    return;
  }

  const trimmedNote = nextNote.trim();

  if (!trimmedNote) {
    window.alert("注釈本文が空です。");
    return;
  }

  editor.dispatchCommand(
    TOGGLE_LINK_COMMAND,
    `${PARARI_NOTE_URL_PREFIX}${encodeURIComponent(trimmedNote)}`,
  );
}

function clearInlineLink(editor: LexicalEditor) {
  const existing = getSelectedLinkUrl(editor);

  if (!existing) {
    window.alert("解除するリンクまたは注釈を選択してください。");
    return;
  }

  editor.dispatchCommand(TOGGLE_LINK_COMMAND, null);
}



function replacePanelMarkerInCurrentEditorState(
  marker: string,
  originalText: string,
): void {
  const root = $getRoot();
  const textNodes = root.getAllTextNodes();

  for (const node of textNodes) {
    const text = node.getTextContent();
    const markerIndex = text.indexOf(marker);

    if (markerIndex < 0) {
      continue;
    }

    const before = text.slice(0, markerIndex);
    const after = text.slice(markerIndex + marker.length);

    node.setTextContent(`${before}${originalText}${after}`);
    return;
  }
}


function hasMeaningfulRichText(
  value: string,
): boolean {
  return String(value ?? "")
    .replace(/\u200B/g, "")
    .replace(/\uFEFF/g, "")
    .replace(/[*_!#\[\](){}|]/g, "")
    .trim().length > 0;
}

function removeParariPanelMarkers(value: string): string {
  return String(value ?? "").replace(
    /@@PARARI_PANEL_MARKER_\d+_[A-Za-z0-9_-]+@@/g,
    "",
  );
}


function sanitizeUrl(value: string): string | null {
  const trimmed = value.trim();

  if (!trimmed) {
    return null;
  }

  try {
    const url = new URL(trimmed);

    if (url.protocol !== "http:" && url.protocol !== "https:") {
      return null;
    }

    return url.href;
  } catch {
    return null;
  }
}

function hasSelectedText(editor: LexicalEditor): boolean {
  let hasText = false;

  editor.getEditorState().read(() => {
    const selection = $getSelection();

    if (!$isRangeSelection(selection)) {
      return;
    }

    hasText = selection.getTextContent().trim().length > 0;
  });

  return hasText;
}

function getSelectedLinkUrl(editor: LexicalEditor): string | null {
  let url: string | null = null;

  editor.getEditorState().read(() => {
    const selection = $getSelection();

    if (!$isRangeSelection(selection)) {
      return;
    }

    const nodes = selection.getNodes();

    for (const node of nodes) {
      const linkNode = getNearestLinkNode(node);

      if (linkNode) {
        url = linkNode.getURL();
        return;
      }
    }

    const anchorLinkNode = getNearestLinkNode(selection.anchor.getNode());

    if (anchorLinkNode) {
      url = anchorLinkNode.getURL();
    }
  });

  return url;
}

function getNearestLinkNode(node: LexicalNode) {
  let current: LexicalNode | null = node;

  while (current) {
    if ($isLinkNode(current)) {
      return current;
    }

    current = current.getParent();
  }

  return null;
}


function clearNativeSelection() {
  if (typeof window === "undefined") {
    return;
  }

  try {
    window.getSelection()?.removeAllRanges();
  } catch {
    // stale DOM selection は無視する
  }
}

function createPanelMarker(): string {
  return `@@PARARI_PANEL_MARKER_${Date.now()}_${Math.random()
    .toString(36)
    .slice(2)}@@`;
}

function exportLexicalToParariSsotText(marker?: string): string {
  const root = $getRoot();

    const paragraphs = root.getChildren().map((node) => {
      if ($isHorizontalRuleNode(node)) return TEXT_DIVIDER;
      if ($isHeadingNode(node)) {
        const content = withTextAlignment(node.getChildren().map(child => serializeNodeToSsot(child, marker)).join(""), node.getFormatType());

        if (node.getTag() === "h2") {
          return `## ${content}`;
        }

        if (node.getTag() === "h3") {
          return `### ${content}`;
        }

        return content;
      }

      if ($isParagraphNode(node)) {
        return withTextAlignment(node.getChildren().map(child => serializeNodeToSsot(child, marker)).join(""), node.getFormatType());
      }

      return node.getTextContent();
    });

  if (paragraphs.length === 1 && paragraphs[0] === "") {
    return "";
  }

  return paragraphs.join("\n\n");
}

function serializeNodeToSsot(node: LexicalNode, marker?: string): string {
  const nodeType = node.getType();

  if (nodeType === "linebreak") {
    return "\n";
  }

    if ($isLinkNode(node)) {
      const label = node.getTextContent();
      const url = node.getURL();

      if (url.startsWith(PARARI_NOTE_URL_PREFIX)) {
        const note = decodeURIComponent(url.slice(PARARI_NOTE_URL_PREFIX.length));
        return `[[${label}]]{${note}}`;
      }

      return `[[${label}]](${url})`;
    }
    
    if ($isTextNode(node)) {
      let text = node.getTextContent();

      if (text.length === 0) {
        return "";
      }

      const size = node.getStyle().match(/(?:^|;)\s*font-size:\s*(80|120|150|200)%\s*(?:;|$)/)?.[1];
      const backgroundValue = node.getStyle().match(/(?:^|;)\s*background-color:\s*([^;]+)(?:;|$)/i)?.[1]?.trim().toLowerCase();
      const background = TEXT_HIGHLIGHT_NAMES.find(name => TEXT_HIGHLIGHT_HEX[name] === backgroundValue);
      const strike = node.hasFormat("strikethrough");
      if (size || background || strike) {
        const encode = (body: string) => body ? encodeStyledText({ text: body, size: (size ? Number(size) : 100) as TextSizePercent, background, strike, bold: node.hasFormat("bold"), italic: node.hasFormat("italic"), underline: node.hasFormat("underline"), color: getTextColorName(node) ?? undefined }) : "";
        return marker && text.includes(marker) ? text.split(marker).map(encode).join(marker) : encode(text);
      }
      if (node.hasFormat("underline")) {
        return encodeUnderline({ text, bold: node.hasFormat("bold"), italic: node.hasFormat("italic"), color: getTextColorName(node) ?? undefined });
      }

      if (node.hasFormat("bold")) {
        text = `**${text}**`;
      }

      if (node.hasFormat("italic")) {
        text = `*${text}*`;
      }

      const colorName = getTextColorName(node);

      if (colorName) {
        const modifiers = [
          node.hasFormat("bold") ? "bold" : "",
          node.hasFormat("italic") ? "italic" : "",
        ].filter(Boolean);

        const colorHeader =
          modifiers.length > 0
            ? `${colorName}+${modifiers.join("+")}`
            : colorName;

        text = `!!${colorHeader}|${node.getTextContent()}!!`;
        return text;
      }

      return text;
    }

  return node.getTextContent();
}

function importParariSsotTextToLexical(value: string) {
  const root = $getRoot();
  root.clear();

  const normalized = value.replace(/\r\n/g, "\n");

  if (normalized.length === 0) {
    root.append($createParagraphNode());
    return;
  }

  const paragraphs = normalized.split(/\n{2,}/);

    for (const paragraphText of paragraphs) {
      if (isTextDivider(paragraphText)) { root.append($createHorizontalRuleNode()); continue; }
      const headingMatch = paragraphText.match(/^(#{2,3})\s+(.+)$/);

      const paragraph =
        headingMatch?.[1] === "##"
          ? $createHeadingNode("h2")
          : headingMatch?.[1] === "###"
            ? $createHeadingNode("h3")
            : $createParagraphNode();

      const { text: bodyText, alignment } = readTextAlignment(headingMatch ? headingMatch[2] : paragraphText);
      if (alignment) paragraph.setFormat(alignment);
      const softLines = bodyText.split("\n");

      softLines.forEach((line, index) => {
        if (index > 0) {
          paragraph.append($createLineBreakNode());
        }

        appendInlineMarkdownLikeText(paragraph, line);
      });

      root.append(paragraph);
    }

  if (root.getChildrenSize() === 0 || $isHorizontalRuleNode(root.getLastChild())) {
    root.append($createParagraphNode());
  }
}

function appendInlineMarkdownLikeText(
  paragraph: ElementNode,
  line: string,
) {
  const parts = parseInlineMarkdownLikeText(line);

  for (const part of parts) {
    const textNode = $createTextNode(part.text);

    if (part.bold) {
      textNode.toggleFormat("bold");
    }

      const styles = [part.color && `color: ${RICH_TEXT_COLOR_HEX[part.color]};`, part.size && part.size !== 100 && `font-size: ${part.size}%;`, part.size && part.size >= 150 && "line-height: 1.35;", part.background && `background-color: ${TEXT_HIGHLIGHT_HEX[part.background]};`].filter(Boolean);
      if (styles.length) textNode.setStyle(styles.join(" "));
      
    if (part.italic) {
      textNode.toggleFormat("italic");
    }
    if (part.underline) textNode.toggleFormat("underline");
    if (part.strike) textNode.toggleFormat("strikethrough");

    if (part.linkUrl) {
      const linkNode = $createLinkNode(part.linkUrl);
      linkNode.append(textNode);
      paragraph.append(linkNode);
      continue;
    }

    paragraph.append(textNode);
  }
}

type InlinePart = {
  text: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strike?: boolean;
  size?: TextSizePercent;
  background?: TextHighlightName;
  color?: RichTextColorName;
  linkUrl?: string;
};

function parseInlineMarkdownLikeText(line: string): InlinePart[] {
  const parts: InlinePart[] = [];
    const pattern = new RegExp(String.raw`\[\[[^\]]+\]\]\([^)]+\)|\[\[[^\]]+\]\]\{[^}]+\}|${UNDERLINE_TOKEN_SOURCE}|${STYLED_TEXT_TOKEN_SOURCE}|!![^!]+!!|\*\*\*[^*]+\*\*\*|\*\*[^*]+\*\*|\*[^*]+\*`, "g");
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(line)) !== null) {
    if (match.index > lastIndex) {
      parts.push({
        text: line.slice(lastIndex, match.index),
      });
    }

    const token = match[0];
    const sized = parseStyledText(token);
    if (sized) {
      parts.push(sized);
      lastIndex = match.index + token.length;
      continue;
    }
    const underline = parseUnderline(token);
    if (underline) {
      parts.push({ ...underline, underline: true });
      lastIndex = match.index + token.length;
      continue;
    }

    const externalLinkMatch = token.match(/^\[\[([^\]]+)\]\]\(([^)]+)\)$/);
    if (externalLinkMatch) {
      parts.push({
        text: externalLinkMatch[1],
        linkUrl: externalLinkMatch[2],
      });
      lastIndex = match.index + token.length;
      continue;
    }

    const noteLinkMatch = token.match(/^\[\[([^\]]+)\]\]\{([^}]+)\}$/);
    if (noteLinkMatch) {
      parts.push({
        text: noteLinkMatch[1],
        linkUrl: `${PARARI_NOTE_URL_PREFIX}${encodeURIComponent(
          noteLinkMatch[2],
        )}`,
      });
      lastIndex = match.index + token.length;
      continue;
    }

      if (token.startsWith("!!") && token.endsWith("!!")) {
        const inner = token.slice(2, -2);
        const namedColorMatch = inner.match(/^([a-z]+(?:\+[a-z]+)*)\|([\s\S]*)$/i);
        const headerTokens = namedColorMatch?.[1]
          ?.toLowerCase()
          .split("+")
          .filter(Boolean) ?? [];
        const candidate = headerTokens[0] ?? "";
        const color = isRichTextColorName(candidate) ? candidate : "red";
        let body =
          namedColorMatch && isRichTextColorName(candidate)
            ? namedColorMatch[2]
            : inner;
        let bold = headerTokens.includes("bold");
        let italic = headerTokens.includes("italic");

        if (!bold && body.startsWith("**") && body.endsWith("**") && body.length >= 4) {
          body = body.slice(2, -2);
          bold = true;
        } else if (!italic && body.startsWith("*") && body.endsWith("*") && body.length >= 2) {
          body = body.slice(1, -1);
          italic = true;
        }

        parts.push({
          text: body,
          color,
          bold,
          italic,
        });
        lastIndex = match.index + token.length;
        continue;
      }
      
    if (token.startsWith("***") && token.endsWith("***")) {
      parts.push({ text: token.slice(3, -3), bold: true, italic: true });
    } else if (token.startsWith("**") && token.endsWith("**")) {
      parts.push({
        text: token.slice(2, -2),
        bold: true,
      });
    } else if (token.startsWith("*") && token.endsWith("*")) {
      parts.push({
        text: token.slice(1, -1),
        italic: true,
      });
    }

    lastIndex = match.index + token.length;
  }

  if (lastIndex < line.length) {
    parts.push({
      text: line.slice(lastIndex),
    });
  }

  return parts;
}

function getTextColorName(node: LexicalNode): RichTextColorName | null {
  if (!$isTextNode(node)) {
    return null;
  }

  const style = node.getStyle().toLowerCase().match(/(?:^|;)\s*color:\s*([^;]+)(?:;|$)/)?.[1]?.trim() ?? "";

  for (const colorName of RICH_TEXT_COLOR_NAMES) {
    const hex = RICH_TEXT_COLOR_HEX[colorName].toLowerCase();

    if (style.includes(hex)) {
      return colorName;
    }
  }

  if (style.includes("rgb(220, 38, 38)") || style === "red") {
    return "red";
  }

  return null;
}

function isRedTextNode(node: LexicalNode): boolean {
  return getTextColorName(node) === "red";
}
