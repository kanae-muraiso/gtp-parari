// src/lib/parari/newsletter/articleSsot.ts
// 2026-12-15 20:36 JST
// PART: Flat ARTICLE ranges for a single NEWSLETTER issue.
// SSOT remains the original string. The sections below are derived, never saved
// as a second canonical model. Not connected to public routes or authoring yet.

import { parseBlocks } from "../ssot-v2/parseBlocks";
import type { PanelBlock, SsotBlock } from "../ssot-v2/panelTypes";

export const ARTICLE_ACCESS_LEVELS = ["public", "member", "paid"] as const;
export type ArticleAccess = (typeof ARTICLE_ACCESS_LEVELS)[number];
export type ArticleInfo = { title: string; access: ArticleAccess; includeInToc: boolean };

export type ArticleSection = ArticleInfo & {
  kind: "article";
  start: PanelBlock;
  end: PanelBlock;
  blocks: SsotBlock[];
};
export type IssueSection = ArticleSection | {
  kind: "panels";
  blocks: SsotBlock[];
};

function accessLevel(value: unknown): value is ArticleAccess {
  return ARTICLE_ACCESS_LEVELS.some((level) => level === value);
}

/** Provisional additive syntax: [ARTICLE:member toc: off] Title */
export function articleHeader(info: ArticleInfo): string {
  const title = info.title.trim();
  if (!title || /[\r\n]/.test(title) || !accessLevel(info.access) ||
      typeof info.includeInToc !== "boolean") {
    throw new Error("Invalid ARTICLE header");
  }
  return `[ARTICLE:${info.access}${info.includeInToc ? "" : " toc: off"}] ${title}`;
}

export function readArticleHeader(raw: string): ArticleInfo {
  const match = raw.trim().match(/^\[ARTICLE:(public|member|paid)(?:[ \t]+toc:[ \t]*(on|off))?\][ \t]+([^\r\n]+)$/i);
  if (!match || !match[3].trim()) throw new Error("Invalid ARTICLE header");
  return {
    title: match[3].trim(),
    access: match[1].toLowerCase() as ArticleAccess,
    includeInToc: match[2]?.toLowerCase() !== "off",
  };
}

/**
 * Parse one PAGE or PAGE body. Never infer article ends: malformed structure
 * is rejected as a whole. The normal parser path is unchanged.
 * A caller must resolve the newsletter/issue and its entitlement separately.
 */
export function parseArticleSections(ssot: string): IssueSection[] {
  const blocks = parseBlocks(ssot, { articleBoundaries: true });
  const sections: IssueSection[] = [];
  let outside: SsotBlock[] = [];
  let open: (ArticleInfo & { start: PanelBlock; blocks: SsotBlock[] }) | null = null;
  let seenPage = false;
  let seenContent = false;

  function flushOutside() {
    if (outside.length) sections.push({ kind: "panels", blocks: outside });
    outside = [];
  }

  for (const block of blocks) {
    if (block.kind === "panel" && block.tag === "ARTICLE") {
      if (open) throw new Error("Nested ARTICLE is not supported");
      flushOutside();
      open = { ...readArticleHeader(block.raw), start: block, blocks: [] };
      seenContent = true;
      continue;
    }
    if (block.kind === "panel" && block.tag === "/ARTICLE") {
      if (!open || !/^\[\/ARTICLE\]$/i.test(block.raw.trim())) {
        throw new Error("Invalid ARTICLE end");
      }
      sections.push({ kind: "article", ...open, end: block });
      open = null;
      continue;
    }
    if (block.kind === "panel" && ["BOOK", "BOOKINFO", "CHAPTER", "WEB", "WEBINFO", "WEBPAGE"].includes(block.tag)) {
      throw new Error("Expected a single PAGE issue");
    }
    if (block.kind === "panel" && ["PAGE", "PAGEINFO"].includes(block.tag)) {
      if (open || seenPage || seenContent) throw new Error("ARTICLE cannot cross PAGE boundaries");
      seenPage = true;
    } else if (block.raw.trim()) {
      seenContent = true;
    }
    (open ? open.blocks : outside).push(block);
  }
  if (open) throw new Error("Unclosed ARTICLE");
  flushOutside();
  return sections;
}

/** Explicit access levels; missing or unexpected entitlement grants nothing extra. */
export function canReadArticle(required: ArticleAccess, entitlement: ArticleAccess): boolean {
  return accessLevel(required) && accessLevel(entitlement) &&
    ARTICLE_ACCESS_LEVELS.indexOf(entitlement) >= ARTICLE_ACCESS_LEVELS.indexOf(required);
}

/**
 * Server-side preparation helper for a future integration. Restricted sections
 * emit no raw, title, offsets, markers, or panels. This does not authorize a
 * request, secure media URLs, or make the returned SsotBlocks safe to send to a
 * browser; the normal reader must render/project only the authorized content.
 * Malformed structure throws before ANY sections can be returned.
 */
export function selectReadableSections(ssot: string, entitlement: ArticleAccess): Array<IssueSection | { kind: "locked"; access: ArticleAccess }> {
  if (!accessLevel(entitlement)) throw new Error("Invalid reader entitlement");
  return parseArticleSections(ssot).map(section =>
    section.kind === "article" && !canReadArticle(section.access, entitlement)
      ? { kind: "locked", access: section.access }
      : section
  );
}
