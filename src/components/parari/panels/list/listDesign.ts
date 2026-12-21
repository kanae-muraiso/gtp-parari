// 2026-12-22 JST — optional, backward-compatible LIST presentation settings.
// Default values are omitted from SSOT; only the fixed allowlist reaches CSS.
export const LIST_SIZES = ["80", "100", "120", "150"] as const;
export const LIST_SPACINGS = ["compact", "standard", "wide"] as const;
export type ListSize = Exclude<typeof LIST_SIZES[number], "100">;
export type ListSpacing = Exclude<typeof LIST_SPACINGS[number], "standard">;
export type ListDesign = { spacing?: ListSpacing; textSize?: ListSize; titleSize?: ListSize };

function normalizeSize(value: unknown): ListSize | undefined {
  return value === "80" || value === "120" || value === "150" ? value : undefined;
}
export function normalizeListDesign(value?: ListDesign): ListDesign | undefined {
  const spacing = value?.spacing === "compact" || value?.spacing === "wide" ? value.spacing : undefined;
  const textSize = normalizeSize(value?.textSize), titleSize = normalizeSize(value?.titleSize);
  return spacing || textSize || titleSize
    ? { ...(spacing ? { spacing } : {}), ...(textSize ? { textSize } : {}), ...(titleSize ? { titleSize } : {}) }
    : undefined;
}

function singleAttr(attrs: string | undefined, name: string): string | undefined {
  const matches = (attrs ?? "").split(/\s+/).filter(token => token.startsWith(name + "="));
  return matches.length === 1 ? matches[0].slice(name.length + 1) : undefined;
}
export function readListDesign(attrs?: string): ListDesign | undefined {
  return normalizeListDesign({
    spacing: singleAttr(attrs, "listgap") as ListSpacing | undefined,
    textSize: singleAttr(attrs, "listtext") as ListSize | undefined,
    titleSize: singleAttr(attrs, "listtitle") as ListSize | undefined,
  });
}
export function serializeListDesign(design?: ListDesign): string {
  const value = normalizeListDesign(design);
  return [value?.spacing && "listgap=" + value.spacing, value?.textSize && "listtext=" + value.textSize,
    value?.titleSize && "listtitle=" + value.titleSize].filter(Boolean).map(token => " " + token).join("");
}
export function listFontSize(size: unknown, base: number, unit: "px" | "em" = "px"): string | undefined {
  const valid = normalizeSize(size);
  return valid ? Number((base * Number(valid) / 100).toFixed(3)) + unit : undefined;
}

export function listSpacingClass(spacing?: ListSpacing, editor = false): string {
  if (spacing === "compact") return editor ? "space-y-0" : "space-y-0.5";
  if (spacing === "wide") return "space-y-4";
  return editor ? "space-y-1" : "space-y-2";
}
export function listEpubGapClass(spacing?: ListSpacing): string | undefined {
  return spacing === "compact" ? "parari-list-gap-compact" : spacing === "wide" ? "parari-list-gap-wide" : undefined;
}
