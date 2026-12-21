// 2026-12-22 JST — optional, backward-compatible LIST marker SSOT attribute.
export const LIST_MARKERS = ["number", "check", "none"] as const;
export type ListMarker = typeof LIST_MARKERS[number];

export function normalizeListMarker(value: unknown): ListMarker | undefined {
  return typeof value === "string" && (LIST_MARKERS as readonly string[]).includes(value)
    ? value as ListMarker : undefined;
}

export function readListMarker(attrs?: string): ListMarker | undefined {
  const matches = (attrs ?? "").split(/\s+/).filter(token => token.startsWith("listmarker="));
  return matches.length === 1 ? normalizeListMarker(matches[0].slice("listmarker=".length)) : undefined;
}

export function listMarkerText(marker: ListMarker | undefined, index: number): string {
  return marker === "number" ? `${index + 1}.` : marker === "check" ? "✓" : marker === "none" ? "" : "•";
}
