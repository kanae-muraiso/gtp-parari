// src/lib/parari/gallery/validation.ts
// 2026-12-17 00:00 JST
// PART: Shared validation for administrator and external gallery upload.
import { GALLERY_LANGUAGES } from "./types";

export class GalleryError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}
export function field(value: unknown, label: string, max: number, required = true): string {
  if (typeof value !== "string" || (required && !value.trim()) || value.trim().length > max) {
    throw new GalleryError(400, label + "が不正です。");
  }
  return value.trim();
}
export function categorySlug(value: unknown): string {
  const slug = field(value, "カテゴリーID", 64);
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) throw new GalleryError(400, "カテゴリーIDは英小文字・数字・ハイフンです。");
  return slug;
}
export function assetId(value: unknown): string {
  const id = field(value, "ID", 36);
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) throw new GalleryError(400, "IDが不正です。");
  return id;
}
export function cleanTags(value: unknown): string[] {
  const items = typeof value === "string" ? value.split(/[,\n]/) : value;
  if (!Array.isArray(items)) throw new GalleryError(400, "タグが不正です。");
  const tags = [...new Set(items.map(v => field(v, "タグ", 48, false)).filter(Boolean))];
  if (tags.length > 20) throw new GalleryError(400, "タグは20件以内です。");
  return tags;
}
export function cleanLabels(input: unknown): Record<string,string> {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new GalleryError(400, "カテゴリー名が不正です。");
  const source = input as Record<string, unknown>;
  const labels: Record<string,string> = {};
  for (const lang of GALLERY_LANGUAGES) {
    if (source[lang] !== undefined) {
      const text = field(source[lang], "カテゴリー名", 100, lang === "ja" || lang === "en");
      if (text) labels[lang] = text;
    }
  }
  if (!labels.ja || !labels.en) throw new GalleryError(400, "日本語名と英語名を入力してください。");
  return labels;
}
export function sortOrder(input: unknown): number {
  if (typeof input !== "number" || !Number.isInteger(input) || input < 0 || input > 100000) throw new GalleryError(400, "並び順が不正です。");
  return input;
}
export function assetMetadata(input: Record<string,unknown>) {
  return {
    category_slug: categorySlug(input.category_slug),
    title: field(input.title, "タイトル", 150),
    tags: cleanTags(input.tags ?? []),
    source: field(input.source, "出典", 500),
    license: field(input.license, "利用条件", 1000),
  };
}
