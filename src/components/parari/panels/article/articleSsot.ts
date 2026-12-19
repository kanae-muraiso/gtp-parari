// src/components/parari/panels/article/articleSsot.ts
// 2026-12-15 JST — PART: Closed ARTICLE panel with ordinary child PANEL SSOT.
import { parseBlocks } from "@/lib/parari/ssot-v2/parseBlocks";

export type ArticlePanelData = {
  title: string;
  bodySsot: string;
  valid: boolean;
};

const closingTag = /^\s*\[\/ARTICLE\]\s*$/i;
// Body panels share the normal PAGE registry. Structural/page-owned tools
// and recursively nested audience containers stay outside this grammar.
const CONTAINER_BODY_TAGS = new Set([
  "TEXT","T","IMAGE","VIDEO","YOUTUBE","INSTAGRAM","AUDIO",
  "NOTICE","LIST","TABLE","COVER","TOC","FORTUNE","GAME","MARKDOWN",
  "BUTTON","ACCORDION","LINKS","MENU","ETTEXT","QA","CAROUSEL",
  "FORM","APPLICATION","CALENDAR","MEMBERSHIP",
]);
export function canNestNewsletterPanel(tag:string):boolean {
  return CONTAINER_BODY_TAGS.has(tag.toUpperCase());
}
// Reserve ARTICLE/SUBSCRIBE and document/tool boundaries even inside a
// nested carousel. Closed containers cannot accidentally acquire sibling
// headings, access rules or private video references.
const forbiddenContainerMarker=/^[ \t]*\[\/?(?:ARTICLE|SUBSCRIBE|BOOK|BOOKINFO|CHAPTER|CHAPTERINFO|PAGE|PAGEINFO|PAGE_REF|WEB|WEBINFO|WEBPAGE|VIDEO_MIXER|LECTURE)(?:\s|:|\])/im;

export function isSupportedArticleBody(source: string): boolean {
  return !forbiddenContainerMarker.test(source) && parseBlocks(source).every(
    (block) => block.kind === "text" || canNestNewsletterPanel(block.tag),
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
