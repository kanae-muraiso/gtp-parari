import { readPanelAudience } from "./panelAudience";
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

/** Insert exactly the requested blocks unless the caller explicitly requests the legacy continuation. */
export function insertEditorBlocks(base: SsotBlock[], index: number, inserted: SsotBlock[], continuation?: () => SsotBlock): SsotBlock[] {
  const safeIndex = Math.min(Math.max(index, 0), base.length);
  const next = [...base];
  next.splice(safeIndex, 0, ...inserted);
  if (continuation && safeIndex + inserted.length === next.length) next.push(continuation());
  return next;
}

/** In focus writing, retain actual text on either side of an inline insertion, not empty placeholders. */
export function insertFocusPanelAtMarker(markedRaw: string, marker: string, panelRaw: string): string | null {
  const candidates = ["***", "**", "*", "___", "__", "_", ""].map(wrap => wrap + marker + wrap);
  const match = candidates.find(candidate => markedRaw.includes(candidate));
  if (!match) return null;
  const index = markedRaw.indexOf(match);
  const before = markedRaw.slice(0, index).trimEnd();
  const after = markedRaw.slice(index + match.length).trimStart();
  const hasText = (value: string) => value.replace(/[\s\u200B\uFEFF]/g, "").length > 0;
  return [hasText(before) ? "[T]\n" + before : "", panelRaw.trim(), hasText(after) ? "[T]\n" + after : ""].filter(Boolean).join("\n\n");
}

/** Join consecutive TEXTs by removing only their structural separator.
 * Keep the earlier panel's attributes. Preserve heading paragraph boundaries
 * because joining a heading with plain text would change its semantic role.
 */
export function joinAdjacentEditorTextPanels(source:string, previous:SsotBlock, current:SsotBlock, currentText?:string):{source:string;caretOffset:number}|null {
  if(previous.kind!=="text"||current.kind!=="text"||previous.end>current.start)return null;
  if(readPanelAudience(previous.attrs)!==readPanelAudience(current.attrs))return null;
  const header=textPanelHeaderStart(source,current);
  if(header===null||header<previous.start)return null;
  // The intervening bytes must only be whitespace and the actual second TEXT header.
  if(source.slice(previous.end,header).trim())return null;
  const left=previous.raw.trimEnd().replace(/^\u200B$/,"");
  const right=(currentText??current.raw).trimEnd().replace(/^\u200B$/,"");
  const lastParagraph=left.split(/\n{2,}/).at(-1)??"";
  const separator=left&&right&&(/^(#{2,3})[ \t]/.test(lastParagraph)||/^(#{2,3})[ \t]/.test(right)||/^⟦a:(?:center|right)⟧/.test(lastParagraph)||/^⟦a:(?:center|right)⟧/.test(right))?"\n\n":"";
  const trailing=current.raw.match(/\s*$/)?.[0]??"";
  const merged=left+separator+right;
  const caretOffset=left.length;
  return {source:source.slice(0,previous.start)+(merged||"\u200B")+trailing+source.slice(current.end),caretOffset};
}

/** SSOT's trailing panel separator is not an editable blank paragraph. Only
 * the presentation value is normalized; reading/closing never writes source.
 */
export function focusTextPresentation(raw:string):string {
  return raw.replace(/[\u200B\uFEFF]/g,"").trimEnd();
}
