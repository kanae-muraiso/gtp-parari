// src/app/api/gallery/import/route.ts
// 2026-12-17 00:00 JST
// PART: External upload only, not admin access; all uploads remain unpublished.
import { authenticateImportKey, importGalleryImage } from "@/lib/parari/gallery/server";
import { galleryJson, galleryHttpError } from "@/lib/parari/gallery/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function POST(request: Request) {
  try {
    const actor = await authenticateImportKey(request);
    const result = await importGalleryImage(request,actor);
    // Do not expose catalog metadata or the existing row ID on duplicate imports.
    return galleryJson(result.duplicate ? {duplicate:true} : result,result.duplicate ? 200 : 201);
  } catch (error) { return galleryHttpError(error); }
}
