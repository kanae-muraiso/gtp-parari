// src/lib/parari/reader/compileReaderView.ts
// 2026-11-24 JST
// PART: Server-side reader projection, separate from saved SSOT
// コメント:
// - 保存SSOTを変更しない。公開可能と認可済みの作品のみ呼び出し元が渡す。
// - 読者へ渡すのは表示要素と読書ナビゲーション情報だけ。
// - 未対応パネルを検出したら null とし、機能欠落を起こす切替を防ぐ。

import "server-only";
import { parseSubscribePanel, resolveSubscribeBook } from "@/lib/parari/newsletter/subscribeSsot";
import { filterPanelAudience } from "./filterPanelAudience";
import { pageTranslationSourceOnly } from "../i18n/pageTranslationSsot";
import { parseLecture } from "@/lib/parari/lecture/lectureSsot";
import { hasBookPageRefs } from "@/lib/parari/book/pageRefs";
import { buildViewerDocument, type ViewerDocument } from "@/components/parari/viewer-v2/buildViewerDocument";
import { parseBlocks } from "@/lib/parari/ssot-v2/parseBlocks";
import { normalizeReaderTocTags } from "@/lib/parari/reader/readerToc";
import { resolveTocVariant, type TocVariant } from "@/lib/parari/reader/tocVariant";
import { safeParariUrl } from "@/lib/parari/security/safeParariUrl";
// 2026-12-01 JST — retain PAGE/TEXT display information without sending source.
import { resolvePanelVisualStyle, stripPanelStyleAttrs, stripPanelVisualStyleFromRaw, type PanelVisualStyle } from "@/lib/parari/ssot-v2/panelStyle";
import { resolvePanelGap } from "@/components/parari/panels/shared/panelGap";
import { parsePageInfoDisplay, type PageInfoDisplay } from "@/components/parari/panels/pageinfo/pageInfoDisplay";
import { parseQaPanel } from "@/components/parari/panels/qa/parseQaPanel";
import { parseSimulatorPanel } from "@/lib/parari/simulator/ssot";
import { parseGamePanel } from "@/components/parari/panels/game/gameConfig";
import { parseFortunePanel } from "@/components/parari/panels/fortune/fortuneSsot";
import { parseTablePanel, type TablePanelData } from "@/components/parari/panels/table/tableSsot";
import { parseImagePanel, type ImageWidthMode } from "@/components/parari/panels/image/parseImagePanel";
import { parseLinksPanel } from "@/components/parari/panels/links/parseLinksPanel";
import { parseSsotBlocks } from "@/lib/parari/parseSsotBlocks";
import { projectLegacyUiBlock, type LegacyUiDisplayBlock } from "@/lib/parari/reader/legacyUiDisplay";
import { parseButtonPanel, type ButtonAlign,type ButtonWidth } from "@/components/parari/panels/button/parseButtonPanel";
import type { ButtonDesign } from "@/components/parari/panels/button/buttonDesign";
import type { ButtonIconName, ButtonIconPosition } from "@/components/parari/panels/button/buttonIcon";
import { safeButtonUrl, type ButtonTarget } from "@/components/parari/panels/button/buttonLink";
import type { PanelBlock } from "@/lib/parari/ssot-v2/panelTypes";
import { parseVideoPanel } from "@/components/parari/panels/video/parseVideoPanel";
import { parseAudioPanel } from "@/components/parari/panels/audio/parseAudioPanel";
import { parseYoutubePanel } from "@/components/parari/panels/youtube/parseYoutubePanel";
import { parseInstagramPanel } from "@/components/parari/panels/instagram/parseInstagramPanel";
import { parseApplicationPanel } from "@/components/parari/panels/application/parseApplicationPanel";
import { parseCalendarPanel } from "@/components/parari/panels/calendar/parseCalendarPanel";
import { parseMembershipPanel } from "@/components/parari/panels/membership/parseMembershipPanel";
import { parseFormPanel } from "@/components/parari/panels/form/parseFormPanel";
import { parseMenuPanel } from "@/components/parari/panels/menu/parseMenuPanel";
import { parseMarkdownPanel } from "@/components/parari/panels/markdown/markdownSsot";
import { parseEtTextPanelBody } from "@/components/parari/panels/ettext/etTextSsot";
import { COVER_KEYS, parseCoverPanel } from "@/components/parari/panels/cover/coverSsot";
import { parseArticlePanel } from "@/components/parari/panels/article/articleSsot";
import { parseCarouselPanel } from "@/components/parari/panels/carousel/parseCarouselPanel";


import {parseTest,summarizeTest,type TestSummary,type TestData} from "@/lib/parari/test/ssot";
export type SafeReaderBlock =
  | {kind:"test";data:TestSummary;style:PanelVisualStyle;gap:"default"|"zero"}
  | { kind: "text"; text: string; style?: PanelVisualStyle }
  | { kind: "pageInfo"; data: PageInfoDisplay; style: PanelVisualStyle; gap: "default" | "zero" }
  | { kind: "legacyUi"; tag: "NOTICE" | "LIST" | "ACCORDION" | "LINKS"; blocks: LegacyUiDisplayBlock[]; style: PanelVisualStyle; gap: "default" | "zero" }
  | ({ kind: "table"; style: PanelVisualStyle; gap: "default" | "zero" } & TablePanelData)
  | { kind: "qa"; type: "yesno" | "select" | "text" | "order"; question: string; options: { text: string; correct: boolean }[]; answer: string; guide: string; placeholder: string; style: PanelVisualStyle; gap: "default" | "zero" }
  | { kind: "image"; src: string; caption: string; link: string; imageWidth: ImageWidthMode; style: PanelVisualStyle; gap: "default" | "zero" }
  | { kind: "button"; label: string; url: string; variant?: string; align: ButtonAlign; width?: ButtonWidth; design?: ButtonDesign; target?: ButtonTarget; icon?: ButtonIconName; iconPosition?: ButtonIconPosition; style: PanelVisualStyle; gap: "default" | "zero" }
  | { kind: "panel"; tag: "VIDEO" | "VIDEO_MIXER" | "LECTURE" | "AUDIO" | "YOUTUBE" | "INSTAGRAM" | "APPLICATION" | "CALENDAR" | "MEMBERSHIP" | "SUBSCRIBE" | "FORM" | "MENU" | "MARKDOWN" | "ETTEXT" | "FORTUNE" | "GAME" | "SIMULATOR" | "COVER"; data: Record<string, unknown>; style: PanelVisualStyle; gap: "default" | "zero" }
  | { kind: "article"; title: string; blocks: SafeReaderBlock[]; style: PanelVisualStyle; gap: "default" | "zero" }
  | { kind: "carousel"; cards: { id: string; blocks: SafeReaderBlock[] }[]; style: PanelVisualStyle; gap: "default" | "zero" }
  | { kind: "toc"; variant?: TocVariant; style: PanelVisualStyle; gap: "default" | "zero" }
  | { kind: "unknown"; tag: string; style: PanelVisualStyle; gap: "default" | "zero" };

export type CompiledReaderView = {
  document: ViewerDocument;
  blocksBySheetId: Record<string, SafeReaderBlock[]>;
  stepbook?: import("@/lib/parari/stepbook/policy").StepReaderState;
  newsletterReading?: import("@/lib/parari/newsletter/readingStatus").IssueReadingMap;
};

// URL values are reader-facing attributes, never executable protocols.
function safeUrl(value: string): string {
  return safeParariUrl(value, "image") ?? "";
}

// Preserve the link types already supported by the original reader.
// No executable protocols, control characters, backslashes or scheme-relative URLs.
function safeReaderLink(value: string, kind: "link" | "button" | "imageLink" = "link"): string {
  const raw = String(value ?? "").trim();
  if (!raw || /[\u0000-\u001f\u007f\\]/.test(raw) || raw.startsWith("//")) return "";
  if (kind === "button") {
    return safeButtonUrl(raw) ?? "";
  }
  if (kind === "imageLink") {
    const normalized = raw.replace(/^https\/\//i,"https://").replace(/^http\/\//i,"http://");
    const url = /^[a-z0-9.-]+\.[a-z]{2,}([/:?#].*)?$/i.test(normalized) ? "https://" + normalized : normalized;
    return safeParariUrl(url,"image") ?? "";
  }
  return safeParariUrl(raw,"link") ?? "";
}

function compileBlocks(body: string, depth = 0, privateLectureOwnerId?: string, currentBookId?: string, testContext?:{workId:string;sheetId:string;collectTest?:(test:TestData,sheetId:string)=>void}): SafeReaderBlock[] | null {
  if (depth > 5) return null;
  const output: SafeReaderBlock[] = [];
  for (const block of parseBlocks(normalizeReaderTocTags(body))) {
    if (block.kind === "text") {
      if (block.raw.trim()) output.push({ kind: "text", text: block.raw, style: resolvePanelVisualStyle("TEXT", block.attrs) });
      continue;
    }
    const panel = block as PanelBlock;
    // Keep the same frame semantics as ReaderBodyPanelRenderer.
    const frame = { style: resolvePanelVisualStyle(panel.tag, panel.attrs, panel.variant), gap: resolvePanelGap(panel) };
    // Same separation as ReaderBodyPanelRenderer: pstyle controls only the frame,
    // never the panel-specific parser (IDs, URLs, variants, or body).
    const contentRaw = stripPanelVisualStyleFromRaw(panel.raw);
    const contentPanel: PanelBlock = { ...panel, raw: contentRaw, attrs: stripPanelStyleAttrs(panel.attrs) };
    switch (panel.tag) {
      case "PAGE": case "PAGEINFO": {
        // BOOK composition has already removed its structural PAGE markers.
        // A PAGE header still in a body is a visible panel, not disposable metadata.
        const raw = contentRaw;
        const lines = raw.replace(/\r\n/g, "\n").trim().split("\n");
        const inlineTitle = lines[0]?.match(/^\s*\[(?:PAGE|PAGEINFO)(?::[^\]]+)?\]\s*(.*)$/i)?.[1]?.trim();
        const normalized = inlineTitle && !lines.slice(1).some(line => /^\s*title\s*:/i.test(line))
          ? [lines[0], "title: " + inlineTitle, ...lines.slice(1)].join("\n")
          : raw;
        const data = parsePageInfoDisplay(normalized);
        output.push({
          kind: "pageInfo", data: { ...data, mainImage: safeUrl(data.mainImage) },
          ...frame,
        });
        break;
      }
      case "BOOK": case "BOOKINFO":
      case "CHAPTER": case "CHAPTERINFO": case "WEB": case "WEBINFO":
        // Structural metadata is not reader-facing text.
        break;
      case "TOC":
        output.push({kind:"toc",...(panel.variant ? { variant: resolveTocVariant(panel.variant) } : {}),...frame});
        break;
      case "NOTICE": case "LIST": case "ACCORDION": case "LINKS": {
        // Use the same established rich UI parser and display projection.
        // Never pass the source header or editor metadata to the client.
        const raw = contentRaw.trimStart();
        const parsed = parseSsotBlocks(raw);
        const blocks: LegacyUiDisplayBlock[] = [];
        for (const item of parsed) {
          // The legacy parser emits a literal [LINKS] marker for invalid
          // link lists. Keep their labels, not that source syntax.
          if (item.kind === "text" && panel.tag === "LINKS" && /^\[LINKS\]/i.test(item.text)) {
            const fallback = parseLinksPanel(raw, contentPanel);
            blocks.push({kind:"links", variant:"primary", ...(fallback.design ? {design:fallback.design} : {}), items:fallback.items.map(i=>({label:i.label,url:safeReaderLink(i.url)}))});
            continue;
          }
          const visible = projectLegacyUiBlock(item);
          if (!visible) continue;
          if (visible.kind === "links") {
            visible.items = visible.items.map(i=>({label:i.label,url:safeReaderLink(i.url)}));
          }
          blocks.push(visible);
        }
        output.push({kind:"legacyUi",tag:panel.tag,blocks,...frame});
        break;
      }
      case "SIMULATOR": {
        output.push({kind:"panel",tag:"SIMULATOR",...frame,data:parseSimulatorPanel(contentRaw)});
        break;
      }
      case "GAME": {
        output.push({kind:"panel",tag:"GAME",...frame,data:{...parseGamePanel(contentRaw)}});
        break;
      }
      case "FORTUNE": {
        output.push({kind:"panel",tag:"FORTUNE",...frame,data:{...parseFortunePanel(contentRaw)}});
        break;
      }
      case "TABLE": {
        const data = parseTablePanel(contentRaw);
        output.push({ kind: "table", ...data, ...frame });
        break;
      }
      case "TEST": {
        const test=parseTest(contentRaw);
        const data=testContext&&depth===0?summarizeTest(test,testContext.workId):null;
        if(data){testContext?.collectTest?.(test,testContext.sheetId);output.push({kind:"test",data,...frame});}
        else output.push({kind:"unknown",tag:"TEST",...frame});
        break;
      }
      case "QA": {
        const data = parseQaPanel(contentRaw);
        output.push({
          kind: "qa", type: data.type, question: data.question,
          options: data.options.map(o => ({ text: o.text, correct: o.correct })),
          answer: data.answer, guide: data.guide, placeholder: data.textAnswerPlaceholder, ...frame,
        });
        break;
      }
      case "IMAGE": {
        const data = parseImagePanel(contentRaw, contentPanel);
        // Empty IMAGE panels are valid legacy authoring placeholders.
        // They must not make the entire work unreadable.
        const src = safeUrl(data.url);
        output.push({ kind: "image", src, caption: data.caption, link: safeReaderLink(data.linkUrl,"imageLink"), imageWidth: data.imageWidth, ...frame });
        break;
      }
      case "BUTTON": {
        const data = parseButtonPanel(contentRaw, contentPanel);
        output.push({ kind: "button", label: data.label, url: safeReaderLink(data.url,"button"), variant: data.variant, align: data.align, ...(data.width?{width:data.width}:{}), ...(data.design?{design:data.design}:{}), ...(data.target?{target:data.target}:{}), ...(data.icon?{icon:data.icon}:{}), ...(data.iconPosition?{iconPosition:data.iconPosition}:{}), ...frame });
        break;
      }
      case "LECTURE": {
        // Only an explicitly authorized owner projection may contain the local reference.
        // Media, notes and source SSOT never enter the reader response.
        let data: Record<string, unknown> = {};
        if (privateLectureOwnerId) {
          try {
            const settings = parseLecture(contentRaw);
            if (settings.projectId) data = {version:1,projectId:settings.projectId,privateOwnerId:privateLectureOwnerId};
          } catch { /* Invalid local reference remains a placeholder. */ }
        }
        output.push({kind:"panel",tag:"LECTURE",...frame,data});
        break;
      }
      case "VIDEO_MIXER":
        // Private tool: no settings or local media references reach the reader.
        output.push({kind:"panel",tag:"VIDEO_MIXER",...frame,data:{}});
        break;
      case "VIDEO": {
        const data = parseVideoPanel(contentRaw, contentPanel);
        output.push({kind:"panel",tag:"VIDEO",...frame,data:{
          url:safeUrl(data.url),title:data.title,poster:safeUrl(data.poster),
          aspect:data.aspect,videoWidth:data.videoWidth,caption:data.caption,
          loop:data.loop,muted:data.muted,
        }});
        break;
      }
      case "AUDIO": {
        const data = parseAudioPanel(contentRaw, contentPanel);
        output.push({kind:"panel",tag:"AUDIO",...frame,data:{
          url:safeUrl(data.url),title:data.title,audioWidth:data.audioWidth,
          caption:data.caption,transcript:data.transcript,
        }});
        break;
      }
      case "YOUTUBE": {
        const data = parseYoutubePanel(contentRaw, contentPanel);
        output.push({kind:"panel",tag:"YOUTUBE",...frame,data:{
          url:safeUrl(data.url),title:data.title,aspect:data.aspect,
          youtubeWidth:data.youtubeWidth,caption:data.caption,
        }});
        break;
      }
      case "INSTAGRAM": {
        const data = parseInstagramPanel(contentRaw);
        output.push({kind:"panel",tag:"INSTAGRAM",...frame,data:{
          url:safeUrl(data.url),title:data.title,caption:data.caption,
          thumbnail:safeUrl(data.thumbnail),aspect:data.aspect,
          instagramWidth:data.instagramWidth,displayMode:data.displayMode,
        }});
        break;
      }
      case "APPLICATION":
        output.push({kind:"panel",tag:"APPLICATION",...frame,data:{
          applicationId:parseApplicationPanel(contentRaw).applicationId,
        }});
        break;
      case "CALENDAR":
        output.push({kind:"panel",tag:"CALENDAR",...frame,data:{
          calendarItemId:parseCalendarPanel(contentRaw).calendarItemId,
        }});
        break;
      case "FORM":
        output.push({kind:"panel",tag:"FORM",...frame,data:{
          formId:parseFormPanel(contentRaw).formId,
        }});
        break;
      case "SUBSCRIBE": {
        const data=parseSubscribePanel(contentRaw);
        const bookId=resolveSubscribeBook(data,currentBookId);
        if(!bookId)break;
        const blocks=compileBlocks(data.bodySsot,depth+1,undefined);
        if(!blocks)return null;
        // Reader projection never contains the nested SSOT.
        output.push({kind:"panel",tag:"SUBSCRIBE",...frame,data:{bookId,description:data.description,buttonLabel:data.buttonLabel,blocks}});
        break;
      }
      case "MEMBERSHIP":
        output.push({kind:"panel",tag:"MEMBERSHIP",...frame,data:{
          recruitmentId:parseMembershipPanel(contentRaw).recruitmentId,
        }});
        break;
      case "MENU": {
        const data = parseMenuPanel(contentRaw, contentPanel);
        output.push({kind:"panel",tag:"MENU",...frame,data:{
          variant:data.variant,width:data.width,
          items:data.items.map(item=>({label:item.label,url:safeReaderLink(item.url)||"#"})),
        }});
        break;
      }
      case "MARKDOWN": {
        const data = parseMarkdownPanel(contentRaw);
        output.push({kind:"panel",tag:"MARKDOWN",...frame,data:{
          source:data.source,format:data.format,
        }});
        break;
      }
      case "ETTEXT": {
        const data = parseEtTextPanelBody(contentRaw);
        output.push({kind:"panel",tag:"ETTEXT",...frame,data:{
          type:"ETTEXT",audioUrl:safeUrl(data.audioUrl),text:data.text,
          segments:data.segments.map(seg=>({
            id:seg.id,charStart:seg.charStart,charEnd:seg.charEnd,
            audioStart:seg.audioStart,audioEnd:seg.audioEnd,selectedText:seg.selectedText,
          })),
        }});
        break;
      }
      case "COVER": {
        const data = parseCoverPanel(contentRaw);
        if (!data.valid) { output.push({kind:"unknown",tag:"COVER",...frame}); break; }
        // Hidden lettering is retained in the saved SSOT, not sent to readers.
        for (const key of COVER_KEYS) if (data.lettering[key].position === "hidden") data[key] = "";
        output.push({kind:"panel",tag:"COVER",...frame,data:{...data,coverImage:safeUrl(data.coverImage)}});
        break;
      }
      case "ARTICLE": {
        const data = parseArticlePanel(contentRaw);
        if (!data.valid) { output.push({kind:"unknown",tag:"ARTICLE",...frame}); break; }
        const blocks = compileBlocks(data.bodySsot, depth+1, privateLectureOwnerId);
        if (!blocks) return null;
        output.push({kind:"article",title:data.title,blocks,...frame});
        break;
      }
      case "CAROUSEL": {
        const data = parseCarouselPanel(contentRaw, contentPanel);
        const cards: { id:string; blocks:SafeReaderBlock[] }[] = [];
        for(const card of data.cards) {
          const compiled = compileBlocks(card.bodySsot, depth+1, privateLectureOwnerId);
          if (!compiled) return null;
          cards.push({id:card.id,blocks:compiled});
        }
        output.push({kind:"carousel",cards,...frame});
        break;
      }
      default:
        // Unknown panels have no registered reader UI. Match the existing
        // viewer's placeholder without exposing their source syntax.
        output.push({kind:"unknown",tag:panel.tag,...frame});
        break;
    }
  }
  return output;
}

export function compileReaderView(
  ssot: string,
  workId: string,
  options: { pageSlug?: string | null; publicBasePath?: string; headerLogoUrl?: string | null; privateLectureOwnerId?: string; collectTest?:(test:TestData,sheetId:string)=>void } = {},
): CompiledReaderView | null {
  try {
    // Referenced PAGEs require server-side entitlement-aware resolution.
    // Keep the legacy reader until that pipeline has a compiled equivalent.
    ssot=filterPanelAudience(pageTranslationSourceOnly(ssot),"public");
    if (hasBookPageRefs(ssot)) return null;
    const parsed = buildViewerDocument({
      content: ssot,
      workId,
      pageSlug: options.pageSlug ?? null,
      publicBasePath: options.publicBasePath ?? "",
      headerLogoUrl: options.headerLogoUrl ?? null,
    });
    const blocksBySheetId: Record<string, SafeReaderBlock[]> = {};
    for (const sheet of parsed.book.sheets) {
      const compiled = compileBlocks(sheet.bodySsot, 0, parsed.format === "page" ? options.privateLectureOwnerId : undefined, parsed.format==="book"?workId:undefined,parsed.format==="web"?undefined:{workId,sheetId:sheet.id,collectTest:options.collectTest});
      if (!compiled) return null;
      blocksBySheetId[sheet.id] = compiled;
    }
    // Make a deep copy to avoid mutating the real viewer document. No
    // raw SSOT, embedded panel tag, WEBPAGE container or source property
    // should survive in the public projection.
    const document: ViewerDocument = {
      ...parsed,
      book: {
        ...parsed.book,
        sheets: parsed.book.sheets.map(sheet => ({ ...sheet, bodySsot: "" })),
        pageSheets: parsed.book.pageSheets.map(sheet => ({ ...sheet, bodySsot: "" })),
        chapterSheets: parsed.book.chapterSheets.map(sheet => ({ ...sheet, bodySsot: "" })),
      },
      web: parsed.web ? {
        ...parsed.web,
        parsed: {
          ...parsed.web.parsed,
          webInfo: { ...parsed.web.parsed.webInfo, raw: "" },
          pages: parsed.web.parsed.pages.map(page => ({ ...page, raw: "", containerRaw: "" })),
        },
        selectedPage: parsed.web.selectedPage
          ? { ...parsed.web.selectedPage, raw: "", containerRaw: "" } : null,
      } : null,
    };
    return { document, blocksBySheetId };
  } catch {
    return null;
  }
}
