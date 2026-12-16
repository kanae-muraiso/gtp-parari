// src/lib/parari/gallery/imageProcessing.ts
// 2026-12-17 00:00 JST
// PART: Validated raster processing; no external URL fetches or active content.
import "server-only";
import sharp from "sharp";
import { createHash } from "node:crypto";
import { GALLERY_MAX_UPLOAD_BYTES } from "./types";
import { GalleryError } from "./validation";

export async function processGalleryImage(input: Buffer) {
  if (!input.length || input.length > GALLERY_MAX_UPLOAD_BYTES) {
    throw new GalleryError(413, "画像は4MB以内です。");
  }
  try {
    const image = sharp(input, { limitInputPixels: 24_000_000, failOn: "warning" });
    const metadata = await image.metadata();
    if (!["jpeg","png","webp"].includes(metadata.format ?? "") || (metadata.pages ?? 1) > 1) {
      throw new GalleryError(400, "JPEG・PNG・静止WebPのみ登録できます。");
    }
    // Auto-orient and strip metadata, including embedded location information.
    const full = await image.rotate().resize({ width: 2560, height: 2560, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 90 }).toBuffer({ resolveWithObject: true });
    const thumb = await sharp(full.data).resize({ width: 480, height: 480, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 78 }).toBuffer();
    if (full.data.length > 8 * 1024 * 1024) throw new GalleryError(413, "変換後の画像が8MBを超えています。");
    return { full: full.data, thumb, width: full.info.width, height: full.info.height,
      sha256: createHash("sha256").update(full.data).digest("hex") };
  } catch (e) {
    if (e instanceof GalleryError) throw e;
    throw new GalleryError(400, "画像を読み込めません。対応形式・サイズを確認してください。");
  }
}
