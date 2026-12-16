// src/app/api/internal/gallery/import/route.ts
// 2026-12-17 00:00 JST
// PART: Authenticated administrator upload.
import { NextRequest } from "next/server";
import { authenticateInternalAdmin } from "@/lib/auth/internalAdmin";
import { importGalleryImage } from "@/lib/parari/gallery/server";
import { galleryJson, galleryHttpError } from "@/lib/parari/gallery/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function POST(request: NextRequest) {
  try {
    const auth = await authenticateInternalAdmin(request);
    if (auth.ok === false) return galleryJson({error:auth.message},auth.status);
    const result = await importGalleryImage(request,"admin:" + auth.userId);
    return galleryJson(result,result.duplicate ? 200 : 201);
  } catch (error) { return galleryHttpError(error); }
}
