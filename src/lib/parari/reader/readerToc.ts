// src/lib/parari/reader/readerToc.ts
// 2026-12-01 JST — shared legacy TOC normalization and visible heading labels.
import { parseBlocks } from "../ssot-v2/parseBlocks";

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
