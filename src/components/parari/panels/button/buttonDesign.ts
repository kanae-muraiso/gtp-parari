// 2026-12-21 JST — BUTTON-only optional appearance; no arbitrary CSS in SSOT.
import type { CSSProperties } from "react";
import { RICH_TEXT_COLOR_HEX, RICH_TEXT_COLOR_NAMES } from "@/lib/parari/richText/textColors";
import { TEXT_HIGHLIGHT_HEX, TEXT_HIGHLIGHT_NAMES } from "@/lib/parari/richText/textDecorations";

export const BUTTON_SHAPES = ["square", "rounded", "pill"] as const;
export const BUTTON_SIZES = ["small", "medium", "large"] as const;
export const BUTTON_COLORS = ["white", ...RICH_TEXT_COLOR_NAMES, "light-yellow", "light-pink", "light-orange", "light-green", "light-blue", "light-purple", "light-gray"] as const;
export type ButtonShape = typeof BUTTON_SHAPES[number];
export type ButtonSize = typeof BUTTON_SIZES[number];
export type ButtonColor = typeof BUTTON_COLORS[number];
export type ButtonDesign = {
  shape?: ButtonShape;
  height?: ButtonSize;
  textSize?: ButtonSize;
  background?: ButtonColor;
  foreground?: ButtonColor;
  borderColor?: ButtonColor;
};
export const BUTTON_COLOR_HEX = Object.fromEntries([
  ["white", "#ffffff"],
  ...RICH_TEXT_COLOR_NAMES.map(name => [name, RICH_TEXT_COLOR_HEX[name]]),
  ...TEXT_HIGHLIGHT_NAMES.map(name => ["light-"+name, TEXT_HIGHLIGHT_HEX[name]]),
]) as Record<ButtonColor, string>;

function isOneOf<T extends string>(value: unknown, options: readonly T[]): value is T {
  return typeof value === "string" && options.includes(value as T);
}

export function normalizeButtonDesign(input: ButtonDesign | undefined): ButtonDesign | undefined {
  const result: ButtonDesign = {};
  if (isOneOf(input?.shape, BUTTON_SHAPES) && input.shape !== "pill") result.shape = input.shape;
  if (isOneOf(input?.height, BUTTON_SIZES) && input.height !== "medium") result.height = input.height;
  if (isOneOf(input?.textSize, BUTTON_SIZES) && input.textSize !== "medium") result.textSize = input.textSize;
  if (isOneOf(input?.background, BUTTON_COLORS)) result.background = input.background;
  if (isOneOf(input?.foreground, BUTTON_COLORS)) result.foreground = input.foreground;
  if (isOneOf(input?.borderColor, BUTTON_COLORS)) result.borderColor = input.borderColor;
  return Object.keys(result).length ? result : undefined;
}

const DESIGN_PREFIXES = ["bshape-", "bheight-", "btext-", "bbg-", "bfg-", "bborder-"] as const;
export function extractButtonDesign(tokens: string[]): { tokens: string[]; design?: ButtonDesign } {
  const value = (prefix: typeof DESIGN_PREFIXES[number]) => tokens.find(token => token.startsWith(prefix))?.slice(prefix.length);
  const design = normalizeButtonDesign({
    shape: value("bshape-") as ButtonShape,
    height: value("bheight-") as ButtonSize,
    textSize: value("btext-") as ButtonSize,
    background: value("bbg-") as ButtonColor,
    foreground: value("bfg-") as ButtonColor,
    borderColor: value("bborder-") as ButtonColor,
  });
  return { tokens: tokens.filter(token => !DESIGN_PREFIXES.some(prefix => token.startsWith(prefix))), ...(design ? {design} : {}) };
}

export function buttonDesignTokens(input?: ButtonDesign): string[] {
  const d = normalizeButtonDesign(input);
  if (!d) return [];
  return [d.shape && "bshape-"+d.shape, d.height && "bheight-"+d.height,
    d.textSize && "btext-"+d.textSize, d.background && "bbg-"+d.background,
    d.foreground && "bfg-"+d.foreground, d.borderColor && "bborder-"+d.borderColor].filter((v): v is string => Boolean(v));
}

const SHAPE_CLASSES = { square: "rounded-none", rounded: "rounded-lg", pill: "rounded-full" } as const;
const HEIGHT_CLASSES = { small: "px-4 py-1.5", medium: "px-5 py-2.5", large: "px-6 py-4" } as const;
const TEXT_CLASSES = { small: "text-xs leading-4", medium: "text-sm leading-5", large: "text-lg leading-7" } as const;

// Shared by WYSIWYG and the public reader. Unset choices retain all old styling.
export function buttonDesignClasses(input?: ButtonDesign): string {
  const d = normalizeButtonDesign(input);
  return [SHAPE_CLASSES[d?.shape ?? "pill"], HEIGHT_CLASSES[d?.height ?? "medium"], TEXT_CLASSES[d?.textSize ?? "medium"]].join(" ");
}

export function automaticButtonForeground(color: ButtonColor): string {
  const hex = BUTTON_COLOR_HEX[color];
  const rgb = [1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255).map(v=>v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4);
  const luminance = 0.2126*rgb[0]+0.7152*rgb[1]+0.0722*rgb[2];
  return luminance > 0.179 ? "#000000" : "#ffffff";
}

export function buttonDesignStyle(input?: ButtonDesign): CSSProperties | undefined {
  const d = normalizeButtonDesign(input);
  if (!d) return undefined;
  return {
    ...(d.background ? {backgroundColor: BUTTON_COLOR_HEX[d.background], color: automaticButtonForeground(d.background)} : {}),
    ...(d.foreground ? {color: BUTTON_COLOR_HEX[d.foreground]} : {}),
    ...(d.borderColor ? {border: "1px solid "+BUTTON_COLOR_HEX[d.borderColor]} : {}),
  };
}
