// apps/tools/parari/src/components/parari/panels/list/serializeListPanel.ts
// apps/tools/parari/src/components/parari/panels/list/serializeListPanel.ts
// 2026-06-23 JST - LIST serialize / title空欄ならヘッダーに余計な空白を残さない

import type { ListPanelData } from "./parseListPanel";
import { normalizeListMarker } from "./listMarker";

export function serializeListPanel(data: ListPanelData): string {
  const variant = data.variant.trim();
  const marker = normalizeListMarker(data.marker);
  const tag = `[LIST${variant ? ":" + variant : ""}${marker ? " listmarker=" + marker : ""}]`;

  const title = data.title.trim();

  const header = title.length > 0 ? `${tag} ${title}` : tag;

  const itemBlocks = data.items
    .map((item) => item.trim())
    .filter((item) => item.length > 0)
    .map((item) => `[ITEM]\n${item}`);

  if (itemBlocks.length === 0) {
    return header;
  }

  return `${header}\n${itemBlocks.join("\n")}`;
}
