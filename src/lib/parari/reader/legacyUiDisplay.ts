// src/lib/parari/reader/legacyUiDisplay.ts
// 2026-12-01 JST
// PART: Shared reader-facing projection for the original rich UI panels.
// Does not include raw SSOT, headers, editor attrs or arbitrary metadata.
import type { SsotBlock, SsotVariant, SsotCardRole } from "../parseSsotBlocks";
import { parseRichText } from "../richText/parseRichText";
import type { RichDocument } from "../richText/types";
import { normalizeListMarker, type ListMarker } from "@/components/parari/panels/list/listMarker";

export type LegacyUiDisplayBlock =
  | { kind: "text"; document: RichDocument }
  | { kind: "card"; title: string; role: SsotCardRole; marker?: ListMarker; variant: SsotVariant; hasBody: boolean; document: RichDocument; items: RichDocument[] }
  | { kind: "accordion"; title: string; headerVariant: SsotVariant; bodyVariant: SsotVariant; document: RichDocument }
  | { kind: "links"; variant: SsotVariant; items: { label: string; url: string }[] };

function parseRichListItems(body: string): string[] {
  const normalized = String(body ?? "").replace(/\r\n/g, "\n");
  const lines = normalized.split("\n");

  if (!lines.some((line) => /^\s*[\[{]ITEM[\]}]\s*/i.test(line))) {
    return lines.map((line) => line.trim()).filter(Boolean);
  }

  const items: string[] = [];
  let current: string[] = [];

  const flush = () => {
    const value = current.join("\n").trim();
    if (value) items.push(value);
    current = [];
  };

  for (const line of lines) {
    const marker = line.match(/^\s*[\[{]ITEM[\]}]\s*(.*)$/i);
    if (marker) {
      flush();
      if (marker[1]) current.push(marker[1]);
      continue;
    }

    current.push(line);
  }

  flush();
  return items;
}


export function projectLegacyUiBlock(block: SsotBlock): LegacyUiDisplayBlock | null {
  switch (block.kind) {
    case "text":
      return {kind:"text", document:parseRichText(block.text)};
    case "card":
      return {
        kind:"card", title:block.title, role:block.role, variant:block.variant,
        ...(block.role === "list" && normalizeListMarker(block.marker) ? { marker: normalizeListMarker(block.marker) } : {}),
        hasBody:Boolean(block.body),
        document:block.role === "list" ? {blocks:[]} : parseRichText(block.body),
        items:block.role === "list" ? parseRichListItems(block.body).map(item => parseRichText(item)) : [],
      };
    case "accordion":
      return {kind:"accordion", title:block.title, headerVariant:block.headerVariant, bodyVariant:block.bodyVariant, document:parseRichText(block.body)};
    case "links":
      return {kind:"links",variant:block.variant,items:block.items.map(item=>({label:item.label,url:item.url}))};
    default:
      return null;
  }
}
