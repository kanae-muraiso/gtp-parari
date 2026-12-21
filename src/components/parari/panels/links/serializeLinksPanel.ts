// apps/tools/parari/src/components/parari/panels/links/serializeLinksPanel.ts
// 2026-06-22 17:35 JST - LINKSパネル serialize

import { serializeLinksDesign } from "./linksDesign";
import type { LinksPanelData } from "./parseLinksPanel";

export function serializeLinksPanel(data: LinksPanelData): string {
  const tag = `[LINKS${data.variant ? ":"+data.variant : ""}${serializeLinksDesign(data.design)}]`;

  const lines = data.items
    .map((item) => {
      const label = item.label.trim();
      const url = item.url.trim();

      if (!label && !url) {
        return "";
      }

      if (!url) {
        return label;
      }

      return `${label} | ${url}`;
    })
    .filter((line) => line.length > 0);

  if (lines.length === 0) {
    return tag;
  }

  return `${tag}\n${lines.join("\n")}`;
}
