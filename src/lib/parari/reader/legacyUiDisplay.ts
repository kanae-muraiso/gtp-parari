// src/lib/parari/reader/legacyUiDisplay.ts
// 2026-12-01 JST
// PART: Shared reader-facing projection for the original rich UI panels.
// Does not include raw SSOT, headers, editor attrs or arbitrary metadata.
import { normalizeAccordionDesign, type AccordionDesign } from "@/components/parari/panels/accordion/accordionDesign";
import { normalizeLinksDesign, type LinksDesign } from "@/components/parari/panels/links/linksDesign";
import type { SsotBlock, SsotVariant, SsotCardRole } from "../parseSsotBlocks";
import { parseRichText } from "../richText/parseRichText";
import type { RichDocument } from "../richText/types";
import { normalizeNoticeDesign, type NoticeDesign } from "@/components/parari/panels/notice/noticeDesign";
import { normalizeListDesign, type ListDesign } from "@/components/parari/panels/list/listDesign";
import { normalizeListMarker, type ListMarker } from "@/components/parari/panels/list/listMarker";
import { readListItemHeader, optionalListLevels, type ListLevel } from "@/components/parari/panels/list/listHierarchy";

export type LegacyUiDisplayBlock =
  | { kind: "text"; document: RichDocument }
  | { kind: "card"; title: string; role: SsotCardRole; marker?: ListMarker; design?: ListDesign; noticeDesign?: NoticeDesign; levels?: ListLevel[]; variant: SsotVariant; hasBody: boolean; document: RichDocument; items: RichDocument[] }
  | { kind: "accordion"; title: string; headerVariant: SsotVariant; bodyVariant: SsotVariant; design?: AccordionDesign; document: RichDocument }
  | { kind: "links"; variant: SsotVariant; design?: LinksDesign; items: { label: string; url: string }[] };

function parseRichListItems(body: string): { items: string[]; levels?: ListLevel[] } {
  const normalized = String(body ?? "").replace(/\r\n/g, "\n");
  const lines = normalized.split("\n");

  if (!lines.some(line => readListItemHeader(line))) {
    return { items: lines.map((line) => line.trim()).filter(Boolean) };
  }

  const items: string[] = [];
  const levels: ListLevel[] = [];
  let level: ListLevel = 0;
  let current: string[] = [];

  const flush = () => {
    const value = current.join("\n").trim();
    if (value) { items.push(value); levels.push(level); }
    current = [];
  };

  for (const line of lines) {
    const marker = readListItemHeader(line);
    if (marker) {
      flush();
      level=marker.level;
      if (marker.inlineValue) current.push(marker.inlineValue);
      continue;
    }

    current.push(line);
  }

  flush();
  return { items, levels: optionalListLevels(levels,items.length) };
}


export function projectLegacyUiBlock(block: SsotBlock): LegacyUiDisplayBlock | null {
  switch (block.kind) {
    case "text":
      return {kind:"text", document:parseRichText(block.text)};
    case "card": {
      const list = block.role === "list" ? parseRichListItems(block.body) : { items: [] };
      return {
        kind:"card", title:block.title, role:block.role, variant:block.variant,
        ...(block.role === "list" && normalizeListMarker(block.marker) ? { marker: normalizeListMarker(block.marker) } : {}),
        ...(block.role === "list" && normalizeListDesign(block.design) ? { design: normalizeListDesign(block.design) } : {}),
        ...(block.role === "notice" && normalizeNoticeDesign(block.noticeDesign) ? { noticeDesign: normalizeNoticeDesign(block.noticeDesign) } : {}),
        hasBody:Boolean(block.body),
        document:block.role === "list" ? {blocks:[]} : parseRichText(block.body),
        ...(list.levels ? { levels:list.levels } : {}),
        items:list.items.map(item => parseRichText(item)),
      };
    }
    case "accordion":
      return {kind:"accordion", title:block.title, headerVariant:block.headerVariant, bodyVariant:block.bodyVariant, ...(normalizeAccordionDesign(block.design)?{design:normalizeAccordionDesign(block.design)}:{}), document:parseRichText(block.body)};
    case "links":
      return {kind:"links",variant:block.variant,...(normalizeLinksDesign(block.design)?{design:normalizeLinksDesign(block.design)}:{}),items:block.items.map(item=>({label:item.label,url:item.url}))};
    default:
      return null;
  }
}
