// apps/tools/parari/src/components/parari/panels/list/serializeListPanel.ts
// apps/tools/parari/src/components/parari/panels/list/serializeListPanel.ts
// 2026-06-23 JST - LIST serialize / title空欄ならヘッダーに余計な空白を残さない

import type { ListPanelData } from "./parseListPanel";
import { serializeListDesign } from "./listDesign";
import { normalizeListMarker } from "./listMarker";
import { normalizeListLevels } from "./listHierarchy";

export function serializeListPanel(data: ListPanelData): string {
  const variant = data.variant.trim();
  const marker = normalizeListMarker(data.marker);
  const tag = `[LIST${variant ? ":" + variant : ""}${marker ? " listmarker=" + marker : ""}${serializeListDesign(data.design)}]`;

  const title = data.title.trim();

  const header = title.length > 0 ? `${tag} ${title}` : tag;

  const rows = data.items.map((item,index)=>({text:item.trim(),level:data.levels?.[index]??0})).filter(row=>row.text.length>0);
  const levels = normalizeListLevels(rows.map(row=>row.level),rows.length);
  const itemBlocks = rows.map((row,index)=>`[ITEM${levels[index]? " level="+levels[index] : ""}]\n${row.text}`);

  if (itemBlocks.length === 0) {
    return header;
  }

  return `${header}\n${itemBlocks.join("\n")}`;
}
