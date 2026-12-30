// apps/tools/parari/src/components/parari/editor-v2/PanelBlockCard.tsx
// apps/tools/parari/src/components/parari/editor-v2/PanelBlockCard.tsx
// 2026-06-29 18:25 JST
// PART: 3-mode collapsible PanelBlockCard
// コメント:
// - PANEL表示を summary → view → edit → summary で循環させる
// - summary: 1行表示
// - view: Rendererによる表示確認
// - edit: Editorによる編集
// - BOOK/PAGE/その他の横幅差を微妙にする
// - PANEL内の余白を少し詰める

"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { FocusPanelMenu } from "../mvp/FocusPanelMenu";
import {usePreferredUiLocale} from "@/components/parari/settings/PreferredUiLocale";
import {focusPageTitle,replaceFocusPageTitle} from "@/lib/parari/ssot-v2/focusPageTitle";
import type { PageTocEntry } from "@/lib/parari/reader/readerToc";
import type { PanelBlock } from "@/lib/parari/ssot-v2/panelTypes";
import type {
  NestedPanelEditorRenderer,
  NestedPanelViewerRenderer,
} from "../panels/panelDefinitionTypes";
import { getPanelDefinition, hasPanelDefinition } from "../panels/registry";
import { PanelFrame } from "../panels/shared/PanelFrame";
import { PanelAudienceControls, LegacyPanelAudienceNotice } from "../panels/shared/PanelAudienceControls";
import { applyPanelAudienceToRaw, readPanelAudience, supportsPanelAudience, stripPanelAudienceAttrs, type PanelAudience } from "@/lib/parari/ssot-v2/panelAudience";
import { PanelStyleControls } from "../panels/shared/PanelStyleControls";
import { getBooleanMeta, getMetaValue, parseMetaFields } from "../panels/shared/metaFields";
import {
  applyPanelVisualStyleToRaw,
  resolvePanelVisualStyle,
  stripPanelStyleAttrs,
  stripPanelVisualStyleFromRaw,
  type PanelVisualStyle,
} from "@/lib/parari/ssot-v2/panelStyle";

type PanelCardMode = "summary" | "view" | "edit";

type PanelBlockCardProps = {
  block: PanelBlock;
  onChangeRaw: (nextRaw: string, options?: { structural?: boolean }) => void;
  onReplaceWithSsot?: (replacementSsot: string) => void;
  onDelete?: () => void;
  onInsertAfter?: (raw: string) => void;
  publicBasePath?: string;
  pageLocalizationEligible?: boolean;
  onOpenPageTranslations?: () => void;
  ownerUsername?: string;
  siteSlug?: string;
  onSiteSlugChange?: (nextSlug: string) => void;
  webPages?: Array<{
    title: string;
    slug: string;
    isHome: boolean;
  }>;
  renderNestedPanelEditor?: NestedPanelEditorRenderer;
  renderNestedPanelViewer?: NestedPanelViewerRenderer;
  pageTocEntries?: PageTocEntry[];
  compactSpacing?: boolean;
  audienceEnabled?: boolean;
  fixedNonSubscriberAudience?: boolean;
  focusMode?: "view" | "edit";
  focusShowBoundary?: boolean;
  focusPageRow?: boolean;
  focusPageActions?: ReactNode;
  onFocusModeChange?: (next:"view"|"edit")=>void;
  onFocusClose?: ()=>void;
  onFocusTitleRawChange?: (nextRaw:string)=>void;
};

export function PanelBlockCard({
  block,
  onChangeRaw,
  onReplaceWithSsot,
  onDelete,
  onInsertAfter,
  publicBasePath,
  pageLocalizationEligible,
  onOpenPageTranslations,
  ownerUsername,
  siteSlug,
  onSiteSlugChange,
  webPages,
  renderNestedPanelEditor,
  renderNestedPanelViewer,
  pageTocEntries,
  compactSpacing = false,
  audienceEnabled = false,
  fixedNonSubscriberAudience = false,
  focusMode,
  focusShowBoundary = false,
  focusPageRow = false,
  focusPageActions,
  onFocusModeChange,
  onFocusClose,
  onFocusTitleRawChange,
}: PanelBlockCardProps) {
  const {t}=usePreferredUiLocale("ja");
  const [hasMounted, setHasMounted] = useState(false);
    const [localMode, setLocalMode] = useState<PanelCardMode>(() => isDirectEditPanel(block.tag) ? "edit" : "view");

  const mode=focusMode??localMode;
  const setMode=(next:PanelCardMode|((current:PanelCardMode)=>PanelCardMode))=>{const resolved=typeof next==="function"?next(mode):next;if(focusMode){onFocusModeChange?.(resolved==="edit"?"edit":"view");}else setLocalMode(resolved);};

  useEffect(() => {
    setHasMounted(true);
  }, []);

  const definition = getPanelDefinition(block.tag);
  const isRegistered = hasPanelDefinition(block.tag);

  const Editor = definition.Editor;
  const Renderer = definition.Renderer;

  const panelStyle = useMemo(
    () => resolvePanelVisualStyle(block.tag, block.attrs, block.variant),
    [block.attrs, block.tag, block.variant],
  );
  const contentRaw = useMemo(
    () => applyPanelAudienceToRaw(stripPanelVisualStyleFromRaw(block.raw), "public"),
    [block.raw],
  );
  const contentBlock = useMemo(
    () => ({
      ...block,
      raw: contentRaw,
      attrs: stripPanelAudienceAttrs(stripPanelStyleAttrs(block.attrs)),
    }),
    [block, contentRaw],
  );

  const data = useMemo(() => {
    try {
      return definition.parse(contentRaw, contentBlock);
    } catch (error) {
      return {
        raw: contentRaw,
        errorMessage:
          error instanceof Error ? error.message : "Panel parse error",
      };
    }
  }, [contentBlock, contentRaw, definition]);

    const summary = createPanelSummary(contentBlock, data);
    const widthClass = panelWidthClass(block.tag);
    const canCollapseToSummary = isCollapsibleMediaPanel(block.tag);
    const canStyle = canStylePanel(block.tag);
    const isBookInfoPanel = /^(BOOK|BOOKINFO)$/.test(block.tag.trim().toUpperCase());
    const bookInfoFields = parseMetaFields(contentRaw);
    const hasBookPreview =
      getBooleanMeta(bookInfoFields, ["cover"], false) ||
      getBooleanMeta(bookInfoFields, ["titlePage", "title_page"], false) ||
      getBooleanMeta(bookInfoFields, ["toc"], false);
    const bookTitle =
      getMetaValue(bookInfoFields, ["title"], "BOOKタイトル") || "BOOKタイトル";

    const focusActions=focusMode==="edit"?(
      <div className="flex shrink-0 items-center justify-end gap-3 whitespace-nowrap text-xs text-neutral-500" data-focus-design-actions>
        <button type="button" className="px-1 py-1 hover:text-neutral-800" onClick={()=>setMode("view")}>{t("panel.done")}</button>
        <button type="button" className="px-1 py-1 hover:text-neutral-800" onClick={onFocusClose}>{t("common.close")}</button>
      </div>
    ):undefined;

    const audience = readPanelAudience(block.attrs);
    const keepAudience = (raw:string) => audience === "invalid" ? block.raw : applyPanelAudienceToRaw(raw, audience);
    const audienceControl = audienceEnabled ? supportsPanelAudience(block)
      ? <PanelAudienceControls value={audience} fixedNonSubscriber={block.tag==="SUBSCRIBE"||fixedNonSubscriberAudience} onChange={(next:PanelAudience)=>onChangeRaw(applyPanelAudienceToRaw(block.raw,next))}/>
      : <LegacyPanelAudienceNotice value={audience}/> : null;
    const handleEditorChangeRaw = (
      nextRaw: string,
      options?: { structural?: boolean },
    ) => {
      onChangeRaw(
        block.tag==="VIDEO_MIXER"?nextRaw:keepAudience(applyPanelVisualStyleToRaw(nextRaw, panelStyle)),
        options,
      );
    };

    const renderEditor = (EditorSurface = Editor) => (
      <EditorSurface
        block={contentBlock}
        data={data as never}
        onChangeRaw={handleEditorChangeRaw}
        onReplaceWithSsot={onReplaceWithSsot}
        onInsertAfter={onInsertAfter}
        publicBasePath={publicBasePath}
        focusDesign={focusMode==="edit"}
        focusDesignActions={isPageInfoPanel(block.tag)?focusActions:undefined}
        pageLocalizationEligible={pageLocalizationEligible}
        onOpenPageTranslations={onOpenPageTranslations}
        ownerUsername={ownerUsername}
        siteSlug={siteSlug}
        onSiteSlugChange={onSiteSlugChange}
        webPages={webPages}
        renderNestedPanelEditor={renderNestedPanelEditor}
        pageTocEntries={pageTocEntries}
      />
    );

    const handleStyleChange = (nextStyle: PanelVisualStyle) => {
      onChangeRaw(
        keepAudience(applyPanelVisualStyleToRaw(contentRaw, nextStyle)),
      );
    };

    // apps/tools/parari/src/components/parari/editor-v2/PanelBlockCard.tsx
    // 2026-06-29 20:20 JST
    // PART: Panel open order view first
    // コメント:
    // - 1行表示から最初に開くときはVIEWにする
    // - 編集は2回目クリックで開く
    // - PANELの基本動作を「確認してから編集」にする

    const goNextMode = () => {
      setMode((current) => {
        if (current === "summary") return "view";
        if (current === "view") return "edit";
        return canCollapseToSummary ? "summary" : "view";
      });
    };

    // apps/tools/parari/src/components/parari/editor-v2/PanelBlockCard.tsx
    // 2026-06-29 21:55 JST
    // PART: Quiet view mode for readable panel editor
    // コメント:
    // - 初期表示はVIEWで開く
    // - VIEWではタグ名・モード名・削除ボタンを出さない
    // - VIEWをクリックするとEDITへ
    // - EDITでは操作ヘッダーを表示する
    // - summaryは折りたたみ状態として残す

      return (
        <div className={["transition-all", widthClass].join(" ")}>
          {focusMode&&focusPageRow&&isPageInfoPanel(block.tag)&&<div data-focus-page-row className="relative flex min-h-7 items-center justify-between gap-1 text-xs text-neutral-500"><button type="button" data-focus-page-settings aria-expanded={mode==="edit"} className="shrink-0 whitespace-nowrap px-1 py-1 text-xs text-neutral-500 hover:text-neutral-800" onClick={()=>setMode(mode==="edit"?"view":"edit")}>{mode==="edit"?"▾":"▸"} PAGE</button><div className="ml-auto flex min-w-0 items-center justify-end gap-1">{focusPageActions}</div></div>}
          {mode === "summary" && canCollapseToSummary ? (
            <button
              type="button"
              onClick={() => setMode(isInfoPanel(block.tag) ? "edit" : "view")}
                                 className={[
                                   "w-full rounded-xl border px-3 py-2 text-left transition",
                                   panelFrameClass(block.tag, "summary"),
                                 ].join(" ")}
              title={isInfoPanel(block.tag) ? `${displayPanelTag(block.tag)}を編集` : "PANELを開く"}
            >
              <div className="flex min-w-0 items-center gap-2">
                <span className="w-4 shrink-0 text-[11px] font-bold text-yellow-800">
                  ▸
                </span>

                <span className="shrink-0 rounded-full bg-yellow-100 px-2 py-0.5 text-[10px] font-bold text-yellow-800">
                  {displayPanelTag(block.tag)}
                </span>

                {block.variant ? (
                  <span className="shrink-0 rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-yellow-800 ring-1 ring-yellow-100">
                    {block.variant}
                  </span>
                ) : null}

                <span className="min-w-0 truncate text-[12px] font-semibold text-neutral-600">
                  {summary}
                </span>
              </div>
            </button>
          ) : null}

          {mode === "view" && focusMode ? (
            <div className="group/focus relative min-w-0" tabIndex={0} aria-label={displayPanelTag(block.tag)}
              onDoubleClick={event=>{
                const target=event.target;
                if(target instanceof Element){
                  if(target.closest("a,button,input,textarea,select,video,audio,iframe,[contenteditable],[role=button]"))return;
                  const embedded=target.closest("[data-embedded-focus]");
                  if(embedded&&event.currentTarget.contains(embedded))return;
                }
                setMode("edit");
              }}
              onKeyDown={event=>{if(event.target===event.currentTarget&&event.key==="Enter"){event.preventDefault();setMode("edit");}}}>
              <PanelFrame style={panelStyle} defaultWidth={defaultWidthForPanelTag(block.tag)} suppressGap editorBoundary={focusShowBoundary}>
                {isPageInfoPanel(block.tag) ? <FocusPageTitle raw={block.raw} align={getMetaValue(bookInfoFields,["titleAlign","title_align"],"left")} onChangeRaw={onFocusTitleRawChange??onChangeRaw} onOpen={()=>setMode("edit")}/> : definition.FocusEditor ? renderEditor(definition.FocusEditor) : definition.editableInFocusView ? renderEditor() : Renderer ? <Renderer block={contentBlock} data={data as never} renderNestedPanelViewer={renderNestedPanelViewer} pageTocEntries={pageTocEntries}/> : <PanelRawPreview/>}
              </PanelFrame>
              {!(focusPageRow&&isPageInfoPanel(block.tag))&&<FocusPanelMenu tag={displayPanelTag(block.tag)} onDesign={()=>setMode("edit")} onDelete={hasMounted?onDelete:undefined} styleControls={canStyle?<PanelStyleControls embedded value={panelStyle} onChange={handleStyleChange} allowWidth={canChangeWidthForPanel(block.tag)} allowTextSpacing={canChangeTextSpacingForPanel(block.tag)} noticePresets={block.tag==="NOTICE"||block.tag==="ACCORDION"} accordionPresets={block.tag==="ACCORDION"}/>:undefined}/>}
            </div>
          ) : mode === "view" ? (
            <div
              role="button"
              tabIndex={0}
              onClick={() => setMode("edit")}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  setMode("edit");
                }
              }}
                              className={[
                                "relative cursor-text rounded-xl transition",
                                isPageInfoPanel(block.tag) ? "min-h-[72px] py-3" : `border p-3 ${panelFrameClass(block.tag, "view")}`,
                              ].join(" ")}
              title="クリックして編集"
            >
              {canCollapseToSummary ? (
                <button
                  type="button"
                  onClick={(event) => {
                    event.stopPropagation();
                    setMode("edit");
                  }}
                  onKeyDown={(event) => {
                    event.stopPropagation();
                  }}
                  className="absolute right-2 top-2 z-30 rounded-full border border-neutral-200 bg-white/95 px-3 py-1 text-[11px] font-bold text-neutral-700 shadow-sm backdrop-blur transition hover:bg-white"
                  title="このパネルを編集"
                >
                  編集
                </button>
              ) : null}

              <PanelFrame
                style={panelStyle}
                defaultWidth={defaultWidthForPanelTag(block.tag)}
                gap={compactSpacing ? "zero" : "default"}
              >
                {isBookInfoPanel && !hasBookPreview ? (
                  <header className="mb-0">
                    <h2 className="text-2xl font-bold leading-tight text-neutral-900 md:text-3xl">
                      {bookTitle}
                    </h2>
                  </header>
                ) : Renderer ? (
                  <Renderer
                    block={contentBlock}
                    data={data as never}
                    onInsertAfter={onInsertAfter}
                    renderNestedPanelViewer={renderNestedPanelViewer}
                    pageTocEntries={pageTocEntries}
                  />
                ) : (
                  <PanelRawPreview />
                )}
              </PanelFrame>
            </div>
          ) : null}

          {mode === "edit" ? (
                              <div
                                className={[
                                  isDirectEditPanel(block.tag)
                                    ? "relative"
                                    : "rounded-xl border p-2 shadow-sm",
                                  isDirectEditPanel(block.tag)
                                    ? ""
                                    : panelFrameClass(block.tag, "edit"),
                                ].join(" ")}
                              >
              {focusMode==="edit"&&!isPageInfoPanel(block.tag)&&<div className="relative mb-2 flex min-h-9 flex-wrap items-center justify-end gap-3 pr-9"><span data-focus-panel-name className="mr-auto text-xs font-semibold text-neutral-500">{displayPanelTag(block.tag)}</span>{audienceControl}{focusActions}{(canStyle||hasMounted&&onDelete)&&<FocusPanelMenu tag={displayPanelTag(block.tag)} onDelete={hasMounted?onDelete:undefined} styleControls={canStyle?<PanelStyleControls embedded value={panelStyle} onChange={handleStyleChange} allowWidth={canChangeWidthForPanel(block.tag)} allowTextSpacing={canChangeTextSpacingForPanel(block.tag)} noticePresets={block.tag==="NOTICE"||block.tag==="ACCORDION"} accordionPresets={block.tag==="ACCORDION"}/>:undefined}/>}</div>}
              <div className={focusMode||isDirectEditPanel(block.tag) ? "hidden" : "mb-2 flex flex-wrap items-center justify-between gap-2"}>
                <button
                  type="button"
                  onClick={() => setMode("view")}
                  className="flex min-w-0 flex-1 items-center gap-2 text-left"
                  title="VIEWに戻る"
                >
                  <span className="w-4 shrink-0 text-[11px] font-bold text-yellow-800">
                    ✎
                  </span>

                  <span className="shrink-0 rounded-full bg-yellow-200 px-2 py-0.5 text-[11px] font-bold text-yellow-950">
                    {displayPanelTag(block.tag)}
                  </span>

                  {block.variant ? (
                    <span className="shrink-0 rounded-full bg-white px-2 py-0.5 text-[11px] font-bold text-yellow-800 ring-1 ring-yellow-200">
                      {block.variant}
                    </span>
                  ) : null}

                  <span className="min-w-0 truncate text-[12px] font-semibold text-neutral-700">
                    {summary}
                  </span>
                </button>

                <div className="flex shrink-0 flex-wrap items-center gap-1.5 text-[11px] text-neutral-500">
                  {!focusMode&&audienceControl}
                  <button
                    type="button"
                    onClick={() => setMode("view")}
                    className="rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-neutral-500 ring-1 ring-yellow-100 transition hover:bg-yellow-50"
                  >
                    完了
                  </button>

                  {canCollapseToSummary ? (
                    <button
                      type="button"
                      onClick={() => setMode("summary")}
                      className="rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-neutral-400 ring-1 ring-yellow-100 transition hover:bg-yellow-50"
                    >
                      折りたたむ
                    </button>
                  ) : null}

                  {!isRegistered ? (
                    <span className="rounded-full bg-red-50 px-2 py-0.5 text-[10px] font-bold text-red-700 ring-1 ring-red-100">
                      unknown
                    </span>
                  ) : null}

                  {hasMounted && onDelete ? (
                    <button
                      type="button"
                      onClick={onDelete}
                      className="rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-neutral-400 ring-1 ring-neutral-200 transition hover:bg-rose-50 hover:text-rose-600 hover:ring-rose-100"
                      title="このPANELを削除"
                    >
                      削除
                    </button>
                  ) : null}

                  {canStyle ? (
                    <PanelStyleControls
                      compact
                      value={panelStyle}
                      onChange={handleStyleChange}
                      allowWidth={canChangeWidthForPanel(block.tag)}
                      allowTextSpacing={canChangeTextSpacingForPanel(block.tag)}
                      noticePresets={block.tag==="NOTICE"||block.tag==="ACCORDION"} accordionPresets={block.tag==="ACCORDION"}
                    />
                  ) : null}
                </div>
              </div>

              {!focusMode && isDirectEditPanel(block.tag) && canStyle ? (
                <div className="absolute right-16 top-1 z-30">
                  <PanelStyleControls
                    compact
                    value={panelStyle}
                    onChange={handleStyleChange}
                    allowWidth={canChangeWidthForPanel(block.tag)}
                    allowTextSpacing={canChangeTextSpacingForPanel(block.tag)}
                    noticePresets={block.tag==="NOTICE"||block.tag==="ACCORDION"} accordionPresets={block.tag==="ACCORDION"}
                  />
                </div>
              ) : null}

              {!focusMode && isDirectEditPanel(block.tag) && hasMounted && onDelete ? (
                <button
                  type="button"
                  onClick={onDelete}
                  className="absolute right-1 top-1 z-20 rounded-full bg-white/90 px-2 py-1 text-[10px] font-bold text-neutral-400 shadow-sm ring-1 ring-neutral-200 transition hover:bg-rose-50 hover:text-rose-600"
                >
                  削除
                </button>
              ) : null}

              <div className={isDirectEditPanel(block.tag) ? "" : "border-t border-yellow-200 pt-2"}>
                <PanelFrame
                  style={panelStyle}
                  defaultWidth={defaultWidthForPanelTag(block.tag)}
                  suppressGap
                >
                  {renderEditor()}
                </PanelFrame>

              </div>
            </div>
          ) : null}
        </div>
      );
}

function modeIcon(mode: PanelCardMode): string {
  switch (mode) {
    case "view":
      return "◉";
    case "edit":
      return "✎";
    case "summary":
    default:
      return "▸";
  }
}

function modeLabel(mode: PanelCardMode): string {
  switch (mode) {
    case "view":
      return "VIEW";
    case "edit":
      return "EDIT";
    case "summary":
    default:
      return "1LINE";
  }
}

function panelWidthClass(tag: string): string {
  return "w-full";
}

function canChangeTextSpacingForPanel(tag: string): boolean {
  const normalizedTag = String(tag ?? "").trim().toUpperCase();

  return (
    normalizedTag === "NOTICE" ||
    normalizedTag === "ACCORDION" ||
    normalizedTag === "LIST"
  );
}

function canChangeWidthForPanel(tag: string): boolean {
  const normalizedTag = String(tag ?? "").trim().toUpperCase();
  return normalizedTag !== "NOTICE";
}

function canStylePanel(tag: string): boolean {
  const normalizedTag = String(tag ?? "").trim().toUpperCase();

  return !(
    normalizedTag === "BOOK" ||
    normalizedTag === "BOOKINFO" ||
    normalizedTag === "CHAPTER" ||
    normalizedTag === "CHAPTERINFO" ||
    normalizedTag === "PAGE" ||
    normalizedTag === "PAGEINFO" || normalizedTag === "VIDEO_MIXER"
  );
}

function defaultWidthForPanelTag(tag: string): "text" | "panel" | "full" {
  const normalizedTag = String(tag ?? "").trim().toUpperCase();

  // 2026-10-30 JST — PART: Align PAGE editor width with TEXT.
  if (normalizedTag === "NOTICE" || normalizedTag === "APPLICATION" || isPageInfoPanel(normalizedTag)) {
    return "text";
  }

  if (normalizedTag === "IMAGE" || normalizedTag === "CAROUSEL") {
    return "full";
  }

  return "panel";
}

function isDirectEditPanel(tag: string): boolean {
  const normalizedTag = tag.trim().toUpperCase();
  return (
    normalizedTag === "PAGE" ||
    normalizedTag === "PAGEINFO" ||
    normalizedTag === "NOTICE" ||
    normalizedTag === "ACCORDION" ||
    normalizedTag === "LIST" ||
    normalizedTag === "TABLE" ||
    normalizedTag === "FORTUNE" ||
    normalizedTag === "GAME" ||
    normalizedTag === "SIMULATOR" ||
    normalizedTag === "LINKS" ||
    normalizedTag === "BUTTON" ||
    normalizedTag === "IMAGE" ||
    normalizedTag === "VIDEO" || normalizedTag === "VIDEO_MIXER" ||
    normalizedTag === "AUDIO" ||
    normalizedTag === "YOUTUBE" ||
    normalizedTag === "INSTAGRAM" ||
    normalizedTag === "QA" ||
    normalizedTag === "TEST" ||
    normalizedTag === "CAROUSEL" ||
    normalizedTag === "FORM" ||
    normalizedTag === "APPLICATION" ||
    normalizedTag === "CALENDAR" ||
    normalizedTag === "MEMBERSHIP"
  );
}

function isPageInfoPanel(tag: string): boolean {
  const normalizedTag = tag.trim().toUpperCase();
  return normalizedTag === "PAGE" || normalizedTag === "PAGEINFO";
}

function isInfoPanel(tag: string): boolean {
  const normalizedTag = tag.trim().toUpperCase();
  return (
    normalizedTag === "BOOK" ||
    normalizedTag === "BOOKINFO" ||
    normalizedTag === "CHAPTER" ||
    normalizedTag === "CHAPTERINFO" ||
    normalizedTag === "PAGE" ||
    normalizedTag === "PAGEINFO"
  );
}

function panelFrameClass(tag: string, mode: PanelCardMode): string {
  const normalizedTag = tag.trim().toUpperCase();

  if (normalizedTag === "BOOK" || normalizedTag === "BOOKINFO") {
    return mode === "edit"
      ? "border-red-400 bg-red-50/60"
      : "border-red-300 bg-red-50/40 hover:border-red-400 hover:bg-red-50/70";
  }

  if (normalizedTag === "CHAPTER" || normalizedTag === "CHAPTERINFO") {
    return mode === "edit"
      ? "border-violet-500 bg-violet-50/70"
      : "border-violet-300 bg-violet-50/50 hover:border-violet-500 hover:bg-violet-50/80";
  }

  if (normalizedTag === "PAGE" || normalizedTag === "PAGEINFO") {
    return mode === "edit"
      ? "border-neutral-700 bg-neutral-50"
      : "border-neutral-500 bg-neutral-50 hover:border-neutral-700 hover:bg-neutral-100";
  }

  return mode === "edit"
    ? "border-neutral-300 bg-white"
    : "border-neutral-200 bg-white hover:border-neutral-300 hover:bg-neutral-50/60";
}


function displayPanelTag(tag: string): string {
  const normalizedTag = tag.trim().toUpperCase();

  if (normalizedTag === "BOOK") {
    return "BOOKINFO";
  }

  if (normalizedTag === "CHAPTER") {
    return "CHAPTERINFO";
  }

  if (normalizedTag === "PAGE") {
    return "PAGEINFO";
  }

  if (normalizedTag === "T") {
    return "TEXT";
  }

  return normalizedTag || "UNKNOWN";
}

function createPanelSummary(block: PanelBlock, data: unknown): string {
  const tag = block.tag.trim().toUpperCase();

  if (tag === "CHAPTER" || tag === "CHAPTERINFO") {
    const title = getStringProp(data, "title");

    if (title) {
      return title;
    }

    return "CHAPTER情報";
  }

  if (tag === "PAGE" || tag === "PAGEINFO") {
    const title = getStringProp(data, "title");

    if (title) {
      return title;
    }

    return "PAGE情報";
  }

  if (tag === "BOOK" || tag === "BOOKINFO") {
    const title = getMetaValue(
      parseMetaFields(block.raw),
      ["title"],
      "BOOKタイトル",
    ).trim();

    return title || "BOOKタイトル";
  }

  if (tag === "IMAGE") {
    const src = getStringProp(data, "src") || getStringProp(data, "url");

    return src ? "画像あり" : "画像なし";
  }

  if (tag === "VIDEO") {
    const src = getStringProp(data, "src") || getStringProp(data, "url");

    return src ? "動画あり" : "動画未設定";
  }

  if (tag === "AUDIO") {
    const src = getStringProp(data, "src") || getStringProp(data, "url");

    return src ? "音声あり" : "音声未設定";
  }

  if (tag === "YOUTUBE") {
    const url = getStringProp(data, "url") || getStringProp(data, "src");

    return url ? "YouTubeあり" : "YouTube未設定";
  }

  if (tag === "INSTAGRAM") {
    const url = getStringProp(data, "url") || getStringProp(data, "src");

    return url ? "Instagramあり" : "Instagram未設定";
  }

  if (tag === "NOTICE" || tag === "LIST" || tag === "ACCORDION") {
    const title = getStringProp(data, "title");

    if (title) {
      return title;
    }
  }

  if (tag === "QA") {
    const question = getStringProp(data, "question");

    if (question) {
      return question;
    }

    const type = getStringProp(data, "type");

    return type ? `QA: ${type}` : "QA";
  }

  if (tag === "BUTTON") {
    const label =
      getStringProp(data, "label") ||
      getStringProp(data, "text") ||
      getStringProp(data, "title");

    if (label) {
      return label;
    }
  }

  if (tag === "LINKS") {
    return "リンク";
  }

  if (tag === "MENU") {
    return "メニュー";
  }

  const firstContentLine = block.raw
    .replace(/\r\n/g, "\n")
    .split("\n")
    .slice(1)
    .map((line) => line.trim())
    .find((line) => line.length > 0);

  return firstContentLine || "PANEL";
}

function getStringProp(value: unknown, key: string): string {
  if (!value || typeof value !== "object") {
    return "";
  }

  const record = value as Record<string, unknown>;
  const prop = record[key];

  return typeof prop === "string" ? prop.trim() : "";
}

function canEditGapForPanel(tag: string): boolean {
  const normalizedTag = tag.trim().toUpperCase();

  return !(
    normalizedTag === "BOOK" ||
    normalizedTag === "BOOKINFO" ||
    normalizedTag === "CHAPTER" ||
    normalizedTag === "CHAPTERINFO" ||
    normalizedTag === "PAGE" ||
    normalizedTag === "PAGEINFO" ||
    normalizedTag === "IMAGE"
  );
}

function hasZeroPanelGap(raw: string): boolean {
  return (
    /^\s*\[PANEL_GAP\]\s*(0|zero|none)\s*$/im.test(raw) ||
    /^\s*\[FIGURE_GAP\]\s*(0|zero|none)\s*$/im.test(raw)
  );
}

function togglePanelGapZero(raw: string): string {
  const source = String(raw ?? "");
  const withoutGapLines = source
    .split(/\r?\n/)
    .filter((line) => !/^\s*\[(PANEL_GAP|FIGURE_GAP)\]\s*/i.test(line));

  if (hasZeroPanelGap(source)) {
    return withoutGapLines.join("\n").trimEnd();
  }

  if (withoutGapLines.length === 0) {
    return "[PANEL_GAP] 0";
  }

  const nextLines = [...withoutGapLines];

  if (/^\s*\[[A-Z0-9_:-]+/.test(nextLines[0] ?? "")) {
    nextLines.splice(1, 0, "[PANEL_GAP] 0");
  } else {
    nextLines.unshift("[PANEL_GAP] 0");
  }

  return nextLines.join("\n").trimEnd();
}

function PanelRawPreview() {
  return (
    <div className="rounded-lg bg-neutral-50 px-3 py-2 text-xs leading-5 text-neutral-500">
      このパネルは現在の表示形式に対応していません。
    </div>
  );
}

function isCollapsibleMediaPanel(tag: string): boolean {
  const normalizedTag = String(tag ?? "").trim().toUpperCase();

  return (
    normalizedTag === "AUDIO" ||
    normalizedTag === "VIDEO" ||
    normalizedTag === "YOUTUBE" ||
    normalizedTag === "INSTAGRAM"
  );
}

function FocusPageTitle({raw,align,onChangeRaw,onOpen}:{raw:string;align:string;onChangeRaw:(raw:string)=>void;onOpen:()=>void}){
 const saved=focusPageTitle(raw);
 const [draft,setDraft]=useState(saved);
 const focused=useRef(false),composing=useRef(false);
 useEffect(()=>{if(!focused.current)setDraft(saved);},[saved]);
 function commit(value:string){const next=replaceFocusPageTitle(raw,value);if(next!==raw)onChangeRaw(next);}
 return <textarea rows={1} aria-label="PAGE title" placeholder="PAGE title" value={draft}
  className={`block min-h-[1.2em] w-full resize-none overflow-hidden border-0 bg-transparent p-0 text-2xl font-bold leading-tight text-neutral-900 outline-none placeholder:text-neutral-300 [field-sizing:content] md:text-3xl ${align==="center"?"text-center":align==="right"?"text-right":"text-left"}`}
  onFocus={()=>{focused.current=true;}}
  onChange={event=>{const value=event.currentTarget.value.replace(/[\r\n]+/g," ");setDraft(value);if(!composing.current)commit(value);}}
  onCompositionStart={()=>{composing.current=true;}}
  onCompositionEnd={event=>{composing.current=false;const value=event.currentTarget.value.replace(/[\r\n]+/g," ");setDraft(value);commit(value);}}
  onBlur={event=>{focused.current=false;if(!composing.current)commit(event.currentTarget.value);}}
  onDoubleClick={event=>{event.stopPropagation();if(!composing.current){event.currentTarget.blur();onOpen();}}}
  onKeyDown={event=>{if(event.key==="Enter"&&!event.nativeEvent.isComposing&&!composing.current){event.preventDefault();event.stopPropagation();event.currentTarget.blur();if(event.altKey)onOpen();}}}/>;
}
