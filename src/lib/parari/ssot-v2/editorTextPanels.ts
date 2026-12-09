import type { SsotBlock } from "./panelTypes";

/** Explicit TEXT offsets refer to the body, not its header. */
export function textPanelHeaderStart(source: string, block: SsotBlock): number | null {
  if (block.kind !== "text" || block.start <= 0) return null;
  const bodyStart = block.start;
  const previousLineEnd = source[bodyStart - 1] === "\n" ? bodyStart - 1 : bodyStart;
  const headerStart = previousLineEnd === 0 ? 0 : source.lastIndexOf("\n", previousLineEnd - 1) + 1;
  const header = source.slice(headerStart, bodyStart).replace(/\r?\n$/, "");
  return /^\s*\[T(?::[^\]\s]+)?(?:\s+[^\]]+)?\]\s*.*$/i.test(header) ? headerStart : null;
}

/** Separators after a single-line panel are not standalone editable TEXT. */
export function isImplicitEmptyTextPanel(source: string, block: SsotBlock): boolean {
  return block.kind === "text" && block.raw.trim().length === 0 &&
    textPanelHeaderStart(source, block) === null;
}

/** Remove the complete parsed panel, preserving surrounding source. */
export function deleteEditorPanelSource(source: string, block: SsotBlock): string | null {
  const start = textPanelHeaderStart(source, block) ?? Math.max(0, block.start);
  const end = Math.max(block.start, block.end);
  if (end <= start) return null;
  const before = source.slice(0, start).replace(/\s+$/g, "");
  const after = source.slice(end).replace(/^\s+/g, "");
  return [before, after].filter(Boolean).join("\n\n");
}

/** Render existing parsed panels, never synthesize a trailing TEXT after a real panel.
 * The empty editor fallback is only for a document with no panels at all. */
export function editorRenderBlocks(blocks: SsotBlock[], emptyFallback: () => SsotBlock): SsotBlock[] {
  return blocks.length > 0 ? blocks : [emptyFallback()];
}
