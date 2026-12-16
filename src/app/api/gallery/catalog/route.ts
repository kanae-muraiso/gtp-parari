// src/app/api/gallery/catalog/route.ts
// 2026-12-17 00:10 JST
// PART: Approved gallery catalog only; no-store so hidden assets disappear on reopen.
import { listPublicGalleryCategories, listPublicGalleryAssets } from "@/lib/parari/gallery/catalogServer";
import { galleryJson, galleryHttpError } from "@/lib/parari/gallery/http";
import { GalleryError } from "@/lib/parari/gallery/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const params = new URL(request.url).searchParams;
    const category = params.get("category");
    if (category === null) {
      if (params.has("page")) throw new GalleryError(400,"カテゴリーが必要です。");
      return galleryJson({categories:await listPublicGalleryCategories()});
    }
    return galleryJson(await listPublicGalleryAssets(category,params.get("page")));
  } catch (error) { return galleryHttpError(error); }
}
