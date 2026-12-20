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

// Relative to the enclosing reader/editor text size; 100 clears the override.
export const TEXT_SIZE_OPTIONS = [80, 100, 120, 150, 200] as const;
export type TextSizePercent = typeof TEXT_SIZE_OPTIONS[number];
type OverrideSize = Exclude<TextSizePercent, 100>;
export type SizedTextRun = UnderlineRun & { size: OverrideSize; underline?: boolean };
export const SIZE_TOKEN_SOURCE = String.raw`⟦s:(?:80|120|150|200)(?:\+(?:underline|${modifiers}))*\|(?:\\[\\⟧]|[^\\⟧\r\n])+⟧`;
const sizePattern = new RegExp(`^${SIZE_TOKEN_SOURCE}$`);
export function encodeSizedText(run: SizedTextRun): string {
  const flags = [run.bold && "bold", run.italic && "italic", run.underline && "underline", run.color].filter(Boolean);
  return `⟦s:${run.size}${flags.map(flag => "+" + flag).join("")}|${run.text.replace(/[\\⟧]/g, char => "\\" + char)}⟧`;
}
export function parseSizedText(token: string): SizedTextRun | null {
  if (!sizePattern.test(token)) return null;
  const separator = token.indexOf("|");
  const [size, ...flags] = token.slice(3, separator).split("+");
  return {
    text: token.slice(separator + 1, -1).replace(/\\([\\⟧])/g, "$1"),
    size: Number(size) as OverrideSize, bold: flags.includes("bold"), italic: flags.includes("italic"),
    underline: flags.includes("underline"), color: flags.find(isRichTextColorName),
  };
}
export type TextAlignment = "left" | "center" | "right";
export function readTextAlignment(value: string): { text: string; alignment?: TextAlignment; prefix: string } {
  const match = value.match(/^⟦a:(center|right)⟧/);
  return match ? { text: value.slice(match[0].length), alignment: match[1] as TextAlignment, prefix: match[0] } : { text: value, prefix: "" };
}
export function withTextAlignment(text: string, alignment: string): string {
  return alignment === "center" || alignment === "right" ? `⟦a:${alignment}⟧${text}` : text;
}
