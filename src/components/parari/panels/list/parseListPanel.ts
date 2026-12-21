// apps/tools/parari/src/components/parari/panels/list/parseListPanel.ts
// apps/tools/parari/src/components/parari/panels/list/parseListPanel.ts
// 2026-06-29 17:20 JST
// PART: LIST parser accepts optional [ITEM] / {ITEM}
// コメント:
// - 通常の箇条書きは今まで通り読む
// - [ITEM] / {ITEM} は項目区切りとして読む
// - [ITEM] / {ITEM} 自体はitemsには混ぜない

import { readListDesign, type ListDesign } from "./listDesign";
import { readListMarker, type ListMarker } from "./listMarker";
import { readListItemHeader, optionalListLevels, type ListLevel } from "./listHierarchy";

export type ListPanelData = {
  marker?: ListMarker;
  design?: ListDesign;
  levels?: ListLevel[];
  variant: string;
  title: string;
  items: string[];
};

export function parseListPanel(raw: string): ListPanelData {
  const normalized = raw.replace(/\r\n/g, "\n");
  const lines = normalized.split("\n");

  const firstLine = lines[0] ?? "";
  const bodyLines = lines.slice(1);

  const headerMatch = firstLine.match(
    /^\[LIST(?::([^\]\s]+))?(?:\s+([^\]]+))?\]\s*(.*)$/,
  );

  const variant = headerMatch?.[1]?.trim() ?? "";
  const marker = readListMarker(headerMatch?.[2]);
  const design = readListDesign(headerMatch?.[2]);
  const title = headerMatch?.[3]?.trim() ?? "";

  const { items, levels } = parseListItems(bodyLines);

  return {
    variant,
    ...(marker ? { marker } : {}),
    ...(design ? { design } : {}),
    ...(levels ? { levels } : {}),
    title,
    items,
  };
}

function parseListItems(lines: string[]): { items: string[]; levels?: ListLevel[] } {
  const items: string[] = [];
  const levels: ListLevel[] = [];
  let currentLevel: ListLevel = 0;
  let currentItemLines: string[] = [];
  let sawItemTag = false;

  const flushCurrentItem = () => {
    const item = currentItemLines
      .map((line) => normalizeListItemLine(line, true))
      .join("\n")
      .trim();

    if (item.length > 0) {
      items.push(item);
      levels.push(currentLevel);
    }

    currentItemLines = [];
  };

  for (const line of lines) {
    const itemTagMatch = readListItemHeader(line);

    if (itemTagMatch) {
      sawItemTag = true;

      flushCurrentItem();
      currentLevel = itemTagMatch.level;

      if (itemTagMatch.inlineValue.length > 0) {
        currentItemLines.push(itemTagMatch.inlineValue);
      }

      continue;
    }

    if (sawItemTag) {
      currentItemLines.push(line);
      continue;
    }

    const normalizedLine = normalizeListItemLine(line);

    if (normalizedLine.trim().length > 0) {
      items.push(normalizedLine);
      levels.push(0);
    }
  }

  flushCurrentItem();

  return { items, levels: optionalListLevels(levels, items.length) };
}

function normalizeListItemLine(line: string, explicitItem = false): string {
  const trimmed = line.trim();

  /**
   * Markdown的な箇条書き記号だけは落とす。
   * ただし「1，鉛筆」「1. 鉛筆」「１、鉛筆」のような数字は落とさない。
   * ユーザーが書いた番号は意味がある可能性が高いため保持する。
   */
  // An explicit [ITEM] can start with existing inline emphasis markup.
  if (explicitItem && (trimmed.startsWith("**") || /^\*[^*\s][^*]*\*/.test(trimmed))) return trimmed;
  return trimmed.replace(/^[-*・]\s*/, "");
}
