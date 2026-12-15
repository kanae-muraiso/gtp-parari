// src/components/parari/panels/article/articleSsot.ts
// 2026-12-15 JST — PART: Closed ARTICLE panel with ordinary child PANEL SSOT.
import { parseBlocks } from "@/lib/parari/ssot-v2/parseBlocks";

export type ArticlePanelData = {
  title: string;
  bodySsot: string;
  valid: boolean;
};

const closingTag = /^\s*\[\/ARTICLE\]\s*$/i;
const articleMarker = /^[ \t]*\[\/?ARTICLE(?:\s|:|\])/im;

// The existing nested CARD editor offers only these insertions. Do not silently
// discard an unsupported child, interpret a nested ARTICLE, or make it public.
export function isSupportedArticleBody(source: string): boolean {
  return !articleMarker.test(source) && parseBlocks(source).every(
    (block) => block.kind === "text" || ["IMAGE", "BUTTON"].includes(block.tag),
  );
}

export function parseArticlePanel(raw: string): ArticlePanelData {
  const lines = raw.replace(/\r\n/g, "\n").trimEnd().split("\n");
  const opening = lines[0]?.match(/^\s*\[ARTICLE(?:\s+[^\]]+)?\][ \t]*(.*)$/i);
  if (!opening || !closingTag.test(lines.at(-1) ?? "")) {
    return { title: "", bodySsot: raw, valid: false };
  }
  const bodyLines = lines.slice(1, -1);
  // A title in the opening line follows the established [PAGE] title notation.
  // Also accept a title: metadata line directly below the opening tag.
  let title = opening[1].trim();
  if (!title && /^title:[ \t]*/i.test(bodyLines[0] ?? "")) {
    title = bodyLines.shift()!.replace(/^title:[ \t]*/i, "").trim();
  }
  const bodySsot = bodyLines.join("\n").trim();
  return { title, bodySsot, valid: isSupportedArticleBody(bodySsot) };
}

export function serializeArticlePanel(data: ArticlePanelData): string {
  const title = data.title.replace(/[\r\n]+/g, " ").trim();
  return ["[ARTICLE]" + (title ? " " + title : ""), data.bodySsot.trim(), "[/ARTICLE]"]
    .filter(Boolean).join("\n\n");
}

export function createArticlePanel(): string {
  return serializeArticlePanel({ title: "新しい記事", bodySsot: "[T]\n\u200B", valid: true });
}
