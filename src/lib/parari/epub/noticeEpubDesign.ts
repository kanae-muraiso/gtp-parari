// 2026-12-22 JST — project saved NOTICE appearance to reflow-safe EPUB CSS.
// The writer emits only fixed CSS classes, not raw SSOT, CSS or SVG.
import type { PanelVisualStyle } from "@/lib/parari/ssot-v2/panelStyle";
import { normalizeNoticeIcon, type NoticeIconName } from "@/components/parari/panels/notice/noticeDesign";

const BACKGROUNDS = {
  gray: ["#f5f5f5", "#f5f5f5"], black: ["#e4e4e7", "#e4e4e4"],
  red: ["#fef2f2", "#ededed"], orange: ["#fff7ed", "#eeeeee"],
  yellow: ["#fefce8", "#f8f8f8"], green: ["#f0fdf4", "#f0f0f0"],
  blue: ["#eff6ff", "#e9e9e9"], purple: ["#faf5ff", "#efefef"],
} as const;
const BORDERS = {
  gray: "#737373", black: "#27272a", red: "#b91c1c", orange: "#b45309",
  yellow: "#946200", green: "#15803d", blue: "#1d4ed8", purple: "#7e22ce",
} as const;
const RADII = {none: "0", s: "0.375em", m: "0.75em", l: "1em"} as const;
const PADDINGS = {none: "0", s: "0.5em", m: "1em", l: "1.5em"} as const;
const GAPS = {default: "1.5em", zero: "0", s: "0.5em", m: "1em", l: "2em"} as const;
const LINES = { "1": 1, "1.25": 1.25, "1.5": 1.5, "1.75": 1.75, "2": 2, default: 2, tight: 1.5, wide: 2, extra: 2 } as const;
const PARAGRAPHS = { "0": 0, "0.5": 0.5, "1": 1, "1.5": 1.5, "2": 2, default: 1, none: 0, s: 0.5, l: 2 } as const;

function ownKey<T extends object>(map: T, value: unknown): value is keyof T {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(map, value);
}
function fixedKey<T extends object>(map: T, value: unknown, fallback: keyof T): keyof T {
  return ownKey(map, value) ? value : fallback;
}
const numericClass = (value: number) => String(Math.round(value * 1000));

export function noticeEpubFrameClasses(style?: PanelVisualStyle): string {
  if (!style) return "";
  const background = ownKey(BACKGROUNDS, style.backgroundColor) ? "notice-bg-" + style.backgroundColor : "";
  const border = style.border === "thin" ? "notice-border-" + fixedKey(BORDERS, style.borderColor, "gray") : "notice-border-none";
  const line = LINES[fixedKey(LINES, style.lineHeight, "2")];
  const paragraph = PARAGRAPHS[fixedKey(PARAGRAPHS, style.paragraphGap, "1")];
  return ["notice-frame", background, border,
    "notice-radius-" + fixedKey(RADII, style.radius, "none"),
    "notice-padding-" + fixedKey(PADDINGS, style.padding, "none"),
    "notice-gap-" + fixedKey(GAPS, style.gap, "default"),
    "notice-line-" + numericClass(line),
    "notice-paragraph-" + numericClass(line * paragraph),
  ].filter(Boolean).join(" ");
}

// Static, legible typographic counterparts to the six web icons. No assets,
// color-dependent meaning, scripts or font embedding needed.
const SYMBOLS: Record<NoticeIconName, string> = {
  info: "i", tip: "✧", warning: "!", important: "!!", reference: "※", check: "✓",
};
export function noticeEpubIcon(value: unknown): string {
  const icon = normalizeNoticeIcon(value);
  return icon ? SYMBOLS[icon] : "";
}

export function noticeEpubCss(): string {
  const lines = [...new Set(Object.values(LINES))];
  const paragraphs = [...new Set(lines.flatMap(line => Object.values(PARAGRAPHS).map(gap => line * gap)))];
  return [
    "/* NOTICE appearance: reflowable body, fixed safe colors, grayscale fallback. */",
    ".notice-frame { box-sizing: border-box; margin: 1em 0; }",
    ".notice-border-none { border: none; }",
    ...Object.entries(BACKGROUNDS).map(([key, [color]]) => `.notice-bg-${key} { background-color: ${color}; color: #222; }`),
    ...Object.entries(BORDERS).map(([key, color]) => `.notice-border-${key} { border: 1px solid ${color}; }`),
    ...Object.entries(RADII).map(([key,value]) => `.notice-radius-${key} { border-radius: ${value}; }`),
    ...Object.entries(PADDINGS).map(([key,value]) => `.notice-padding-${key} { padding: ${value}; }`),
    ...Object.entries(GAPS).map(([key,value]) => `.notice-gap-${key} { margin-bottom: ${value}; }`),
    ...lines.map(line => `.notice-line-${numericClass(line)} .notice-body p { line-height: ${line}; }`),
    ...paragraphs.map(gap => `.notice-paragraph-${numericClass(gap)} .notice-body p { margin-bottom: ${gap}em; }`),
    ".notice-frame .notice-body > p:last-child { margin-bottom: 0; }",
    ".notice-icon { display: inline-block; font-weight: bold; margin-right: 0.4em; }",
    ".notice-divider { border: 0; border-top: 1px solid #777; margin: 0.4em 0 0.7em; }",
    "@media (monochrome) {",
    ...Object.entries(BACKGROUNDS).map(([key, [, gray]]) => `  .notice-bg-${key} { background-color: ${gray}; color: #222; }`),
    ...Object.keys(BORDERS).map(key => `  .notice-border-${key} { border-color: #555; }`),
    "}",
  ].join("\n");
}
