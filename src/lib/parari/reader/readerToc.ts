// src/lib/parari/reader/readerToc.ts
// 2026-12-01 JST — shared legacy TOC normalization and visible heading labels.
import { parseBlocks } from "../ssot-v2/parseBlocks";
import type { SsotBlock } from "../ssot-v2/panelTypes";
import { stripPanelVisualStyleFromRaw } from "../ssot-v2/panelStyle";
import { parseArticlePanel } from "@/components/parari/panels/article/articleSsot";

export type PageTocEntry = { id: string; level: 2 | 3; title: string };

export type PageTocState = {
  entries: PageTocEntry[];
  headingStartIndexByBlockId: Record<string, number>;
};

export function normalizeReaderTocTags(ssot: string): string {
  const source = String(ssot ?? "").replace(/\r\n/g, "\n");
  // Only real top-level TOC panels. A literal [TOC] in Markdown or
  // another protected container must not change the author's body.
  const insertions: number[] = [];
  for (const block of parseBlocks(source)) {
    if (block.kind !== "panel" || block.tag !== "TOC") continue;
    const newline = source.indexOf("\n", block.start);
    if (newline < 0) continue;
    const next = source.slice(newline+1).split("\n",1)[0] ?? "";
    if (!/^\s*\[T(?:\s+[^\]]+)?\]\s*$/i.test(next)) insertions.push(newline+1);
  }
  let result = source;
  for (const offset of insertions.reverse()) {
    result = result.slice(0,offset) + "[T]\n" + result.slice(offset);
  }
  return result;
}

// ARTICLE titles are displayed as plain H2 text, not as rich TEXT markup.
export function extractArticleHeading(title: string): Array<{ level: 2; title: string }> {
  const visibleTitle = title.trim();
  return visibleTitle ? [{ level: 2, title: visibleTitle }] : [];
}

export function extractTextBlockHeadings(
  raw: string,
): Array<{ level: 2 | 3; title: string }> {
  const normalized = String(raw ?? "").replace(/\r\n/g, "\n");
  const paragraphs = normalized.split(/\n{2,}/);

  return paragraphs
    .map((paragraph) => getHeadingFromParagraph(paragraph))
    .filter((heading): heading is { level: 2 | 3; title: string } => {
      return Boolean(heading);
    });
}

function getHeadingFromParagraph(
  paragraph: string,
): { level: 2 | 3; title: string } | null {
  const trimmed = String(paragraph ?? "").trim();

  if (!trimmed) {
    return null;
  }

  const lines = trimmed.split("\n");

  if (lines.length !== 1) {
    return null;
  }

  const line = lines[0].trim();

  if (line.startsWith("### ")) {
    return {
      level: 3,
      title: normalizeTocTitle(line.slice(4)),
    };
  }

  if (line.startsWith("## ")) {
    return {
      level: 2,
      title: normalizeTocTitle(line.slice(3)),
    };
  }

  return null;
}

function normalizeTocTitle(value: string): string {
  return String(value ?? "")
    .replace(/\[\[([^\]]+)\]\]\(([^)]+)\)/g, "$1")
    .replace(/\[\[([^\]]+)\]\]\{([^}]+)\}/g, "$1")
    .replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, "$1")
    .replace(/!!(?:[a-z]+(?:\+[a-z]+)*\|)?([^!]+)!!/gi, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\*([^*]+)\*/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

export function createPageTocState(blocks: SsotBlock[], headingIdPrefix: string): PageTocState {
  const entries: PageTocEntry[] = [];
  const headingStartIndexByBlockId: Record<string, number> = {};

  blocks.forEach((block) => {
    let headings: Array<{ level: 2 | 3; title: string }>;
    if (block.kind === "text") {
      headings = extractTextBlockHeadings(String(block.raw ?? ""));
    } else if (block.tag === "ARTICLE") {
      const article = parseArticlePanel(stripPanelVisualStyleFromRaw(block.raw));
      if (!article.valid) return;
      headings = extractArticleHeading(article.title);
      if (!headings.length) return;
    } else {
      return;
    }

    headingStartIndexByBlockId[block.id] = entries.length;

    headings.forEach((heading) => {
      entries.push({
        id: `${headingIdPrefix}-${entries.length}`,
        level: heading.level,
        title: heading.title,
      });
    });
  });

  return {
    entries,
    headingStartIndexByBlockId,
  };
}
