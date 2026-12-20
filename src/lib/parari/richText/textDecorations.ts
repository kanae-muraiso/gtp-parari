// PART: TEXT-only SSOT decorations. Keep existing panel and text notation intact.
import { RICH_TEXT_COLOR_NAMES, isRichTextColorName, type RichTextColorName } from "./textColors";

// A reserved standalone paragraph, not a PARARI panel tag. Ordinary --- stays text.
export const TEXT_DIVIDER = "⟦hr⟧";
export const TEXT_DIVIDER_CLASS = "my-4 border-0 border-t border-neutral-300";
export const isTextDivider = (paragraph: string) => paragraph.trim() === TEXT_DIVIDER;

// Dedicated underline token; optional existing style modifiers, no new storage model.
// Escape the delimiter and backslash so arbitrary text can round-trip.
const modifiers = ["bold", "italic", ...RICH_TEXT_COLOR_NAMES].join("|");
export const UNDERLINE_TOKEN_SOURCE = String.raw`⟦u(?:\+(?:${modifiers}))*\|(?:\\[\\⟧]|[^\\⟧\r\n])+⟧`;
const underlinePattern = new RegExp(`^${UNDERLINE_TOKEN_SOURCE}$`);
export type UnderlineRun = { text: string; bold?: boolean; italic?: boolean; color?: RichTextColorName };
export function encodeUnderline(run: UnderlineRun): string {
  const flags = [run.bold && "bold", run.italic && "italic", run.color].filter(Boolean);
  return `⟦u${flags.map(flag => `+${flag}`).join("")}|${run.text.replace(/[\\⟧]/g, char => "\\" + char)}⟧`;
}
export function parseUnderline(token: string): UnderlineRun | null {
  if (!underlinePattern.test(token)) return null;
  const separator = token.indexOf("|");
  const flags = token.slice(2, separator).split("+").filter(Boolean);
  return {
    text: token.slice(separator + 1, -1).replace(/\\([\\⟧])/g, "$1"),
    bold: flags.includes("bold"), italic: flags.includes("italic"), color: flags.find(isRichTextColorName),
  };
}
