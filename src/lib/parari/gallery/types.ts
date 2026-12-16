// src/lib/parari/gallery/types.ts
// 2026-12-17 00:00 JST
// PART: Gallery catalog contract (not a work SSOT format).
export const GALLERY_LANGUAGES = ["ja","en","ko","zh-CN","zh-TW","es","pt-BR","de","fr","it"] as const;
export const GALLERY_MAX_UPLOAD_BYTES = 4 * 1024 * 1024;
export const GALLERY_INPUT_TYPES = ["image/jpeg","image/png","image/webp"] as const;
export type GalleryStatus = "draft" | "published" | "hidden";
export type GalleryCategory = {
  slug: string;
  labels: Record<string,string>;
  sort_order: number;
};
export type GalleryAsset = {
  id: string;
  category_slug: string;
  title: string;
  tags: string[];
  source: string;
  license: string;
  status: GalleryStatus;
  width: number;
  height: number;
  created_at: string;
  published_at: string | null;
  thumbnail_url: string | null;
};
export type GalleryKey = { id: string; label: string; created_at: string; revoked_at: string | null };

// Phase 2: public catalog projection. No import keys, private paths or work SSOT.
export const BUNDLED_GALLERY_SLUGS = ["retro-poster","blue-line-art","editorial","flat-pop","world-travel"] as const;
export const GALLERY_CATALOG_PAGE_SIZE = 24;
export type PublicGalleryAsset = {
  id: string;
  src: string;
  thumbnail_url: string;
  title: string;
  source: string;
  license: string;
};
export type PublicGalleryPage = { assets: PublicGalleryAsset[]; nextPage: number | null };
