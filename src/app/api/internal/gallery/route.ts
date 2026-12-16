// src/app/api/internal/gallery/route.ts
// 2026-12-17 00:00 JST
// PART: Admin-only catalog and key administration.
import { NextRequest } from "next/server";
import { authenticateInternalAdmin } from "@/lib/auth/internalAdmin";
import { listGallery, saveGalleryCategory, createImportKey, revokeImportKey, updateGalleryAsset, setGalleryAssetStatus } from "@/lib/parari/gallery/server";
import { galleryJson, galleryHttpError } from "@/lib/parari/gallery/http";
import { GalleryError } from "@/lib/parari/gallery/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const auth = await authenticateInternalAdmin(request);
    if (auth.ok === false) return galleryJson({error:auth.message},auth.status);
    const page = Number(new URL(request.url).searchParams.get("page") ?? "1");
    if (!Number.isInteger(page) || page < 1 || page > 100000) throw new GalleryError(400,"ページ番号が不正です。");
    return galleryJson(await listGallery(page));
  } catch (error) { return galleryHttpError(error); }
}
export async function POST(request: NextRequest) {
  try {
    const auth = await authenticateInternalAdmin(request);
    if (auth.ok === false) return galleryJson({error:auth.message},auth.status);
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object" || Array.isArray(body)) throw new GalleryError(400,"操作が不正です。");
    switch (body.action) {
      case "save-category": await saveGalleryCategory(body); break;
      case "update-asset": await updateGalleryAsset(body); break;
      case "set-status": await setGalleryAssetStatus(body.id,body.status); break;
      case "create-key": return galleryJson(await createImportKey(body.label,auth.userId),201);
      case "revoke-key": await revokeImportKey(body.id); break;
      default: throw new GalleryError(400,"操作が不正です。");
    }
    return galleryJson({ok:true});
  } catch (error) { return galleryHttpError(error); }
}
