// 2026-12-16 JST — Existing SSOT panel variant syntax, for the PAGE TOC.
export const TOC_VARIANTS = [
  { value: "simple", label: "シンプル" },
  { value: "gray", label: "グレイボックス" },
  { value: "ruled", label: "罫線リスト" },
  { value: "number", label: "ナンバリング" },
  { value: "color", label: "カラーボックス" },
  { value: "thumbnail", label: "サムネイル" },
] as const;

export type TocVariant = (typeof TOC_VARIANTS)[number]["value"];

export function resolveTocVariant(variant?: string): TocVariant {
  const normalized = variant?.trim().toLowerCase();
  return TOC_VARIANTS.find(item => item.value === normalized)?.value ?? "gray";
}

export function withTocVariant(raw: string, variant: TocVariant): string {
  return raw.replace(/^(\s*\[TOC)(?::[^\]\s]+)?(?=[\s\]])/i, "$1:" + variant);
}
