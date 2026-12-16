// src/lib/parari/gallery/catalogServer.ts
// 2026-12-17 00:10 JST
// PART: Read-only public projection of approved operator gallery assets.
import "server-only";
import { supabaseAdmin as db } from "@/lib/billing/supabaseAdmin";
import { BUNDLED_GALLERY_SLUGS, GALLERY_CATALOG_PAGE_SIZE, type GalleryCategory, type PublicGalleryPage } from "./types";
import { categorySlug, GalleryError } from "./validation";

const CATEGORIES = "parari_gallery_categories";
const ASSETS = "parari_gallery_assets";
const CATEGORY_FIELDS = "slug,labels,sort_order";
const PUBLIC_BUCKET = "parari-gallery-public";

export async function listPublicGalleryCategories(): Promise<GalleryCategory[]> {
  // Always include the metadata for the five original categories; other categories
  // become visible to authors only after at least one of their assets is published.
  // The embedded row is solely an existence check and is never returned to clients.
  const [bundled, active] = await Promise.all([
    db.from(CATEGORIES).select(CATEGORY_FIELDS).in("slug", [...BUNDLED_GALLERY_SLUGS]).order("sort_order"),
    db.from(CATEGORIES).select(CATEGORY_FIELDS + ",parari_gallery_assets!inner(id)")
      .eq("parari_gallery_assets.status", "published")
      .limit(1, {referencedTable:"parari_gallery_assets"})
      .order("sort_order").order("slug"),
  ]);
  if (bundled.error || active.error) throw new GalleryError(503, "ギャラリーの追加素材を取得できません。");
  const map = new Map<string, GalleryCategory>();
  for (const row of [...(bundled.data ?? []), ...(active.data ?? [])] as unknown as GalleryCategory[]) {
    // Explicit projection: do not forward embedded rows or internal data.
    map.set(row.slug, {slug:row.slug, labels:row.labels, sort_order:row.sort_order});
  }
  return [...map.values()].sort((a,b)=>a.sort_order-b.sort_order || a.slug.localeCompare(b.slug));
}

export async function listPublicGalleryAssets(category: unknown, pageValue: string | null): Promise<PublicGalleryPage> {
  const slug = categorySlug(category);
  const page = Number(pageValue ?? "1");
  if (!Number.isInteger(page) || page < 1 || page > 10000) throw new GalleryError(400,"ページ番号が不正です。");
  const start = (page - 1) * GALLERY_CATALOG_PAGE_SIZE;
  // Fetch one extra row to determine whether the next page is available.
  const {data,error} = await db.from(ASSETS).select("id,title,source,license")
    .eq("category_slug",slug).eq("status","published")
    .order("created_at",{ascending:false}).order("id",{ascending:false})
    .range(start,start + GALLERY_CATALOG_PAGE_SIZE);
  if (error) throw new GalleryError(503,"ギャラリーの追加素材を取得できません。");
  const rows = data ?? [];
  const storage = db.storage.from(PUBLIC_BUCKET);
  return {
    assets:rows.slice(0,GALLERY_CATALOG_PAGE_SIZE).map(row=>({
      id:row.id, title:row.title, source:row.source, license:row.license,
      src:storage.getPublicUrl(row.id + "/image.webp").data.publicUrl,
      thumbnail_url:storage.getPublicUrl(row.id + "/thumb.webp").data.publicUrl,
    })),
    nextPage:rows.length > GALLERY_CATALOG_PAGE_SIZE && page < 10000 ? page + 1 : null,
  };
}
