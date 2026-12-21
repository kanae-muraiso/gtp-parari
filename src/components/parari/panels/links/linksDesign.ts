// 2026-12-22 JST — optional LINKS presentation; default preserves legacy links.
import { BUTTON_COLORS, buttonDesignStyle, type ButtonColor, type ButtonShape, type ButtonSize } from "../button/buttonDesign";
import { safeParariUrl } from "@/lib/parari/security/safeParariUrl";

export type LinksDesign = {
  layout?: "vertical" | "text";
  align?: "center" | "right";
  shape?: Exclude<ButtonShape,"pill">;
  size?: Exclude<ButtonSize,"medium">;
  background?: ButtonColor;
  foreground?: ButtonColor;
  borderColor?: ButtonColor;
  target?: "same";
};
const keys = {
  layout: "linkslayout", align: "linksalign", shape: "linksshape", size: "linkssize",
  background: "linksbg", foreground: "linksfg", borderColor: "linksborder", target: "linkstarget",
} as const;
function color(value: unknown): value is ButtonColor {
  return typeof value === "string" && BUTTON_COLORS.includes(value as ButtonColor);
}
export function normalizeLinksDesign(input?: LinksDesign): LinksDesign | undefined {
  const result: LinksDesign = {};
  if (input?.layout === "vertical" || input?.layout === "text") result.layout = input.layout;
  if (input?.align === "center" || input?.align === "right") result.align = input.align;
  if (input?.shape === "square" || input?.shape === "rounded") result.shape = input.shape;
  if (input?.size === "small" || input?.size === "large") result.size = input.size;
  if (color(input?.background)) result.background = input.background;
  if (color(input?.foreground)) result.foreground = input.foreground;
  if (color(input?.borderColor)) result.borderColor = input.borderColor;
  if (input?.target === "same") result.target = input.target;
  return Object.keys(result).length ? result : undefined;
}
export function readLinksDesign(attrs?: string): LinksDesign | undefined {
  const tokens = (attrs ?? "").split(/\s+/);
  const result = Object.fromEntries(Object.entries(keys).map(([key,attr]) => {
    const matches = tokens.filter(t => t.startsWith(attr+"="));
    return [key, matches.length === 1 ? matches[0].slice(attr.length+1) : undefined];
  }));
  return normalizeLinksDesign(result as LinksDesign);
}
export function serializeLinksDesign(input?: LinksDesign): string {
  const design = normalizeLinksDesign(input);
  return Object.entries(keys).map(([key,attr]) => {
    const value = design?.[key as keyof LinksDesign];
    return value ? " "+attr+"="+value : "";
  }).join("");
}
export function linksGroupClass(input?: LinksDesign): string {
  const d = normalizeLinksDesign(input);
  if (d?.layout) return "flex flex-col gap-2 "+(d.align==="center"?"items-center":d.align==="right"?"items-end":"items-start");
  return "flex flex-wrap gap-2 "+(d?.align==="center"?"justify-center":d?.align==="right"?"justify-end":"");
}
export function linkItemClass(input?: LinksDesign): string {
  const d = normalizeLinksDesign(input);
  const size = d?.size==="small"?"text-[10px]":d?.size==="large"?"text-base":"text-xs";
  if (d?.layout==="text") return "max-w-full break-words underline underline-offset-2 "+size;
  const shape = d?.shape==="square"?"rounded-none":d?.shape==="rounded"?"rounded-lg":"rounded-full";
  return "inline-flex max-w-full min-w-0 items-center justify-center "+shape+" px-4 py-2 "+size+" font-semibold shadow-sm transition";
}
export function linksItemStyle(input?: LinksDesign) {
  const d=normalizeLinksDesign(input);
  return d?.layout==="text" ? buttonDesignStyle({foreground:d.foreground}) : buttonDesignStyle(d);
}
export function safeLinksUrl(value: string): string | null {
  return safeParariUrl(value,"link");
}
// Empty values may be explicitly cleared; invalid nonempty drafts are never committed.
export function normalizeLinksUrlDraft(value: string): string | null {
  const raw = value.trim();
  if (!raw) return "";
  const normalized = /^[a-z0-9.-]+\.[a-z]{2,}(?:[/:?#]|$)/i.test(raw) ? "https://"+raw : raw;
  return safeLinksUrl(normalized);
}
