// src/lib/parari/reader/readerToc.ts
// 2026-12-01 JST — shared legacy TOC normalization and visible heading labels.
export function normalizeReaderTocTags(ssot: string): string {
  const lines = String(ssot ?? "").replace(/\r\n/g, "\n").split("\n");
  const output: string[] = [];

  lines.forEach((line, index) => {
    output.push(line);

    const current = line.trim().toUpperCase();
    const next = lines[index + 1]?.trim().toUpperCase();

    if (current === "[TOC]" && next !== "[T]") {
      output.push("[T]");
    }
  });

  return output.join("\n");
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
