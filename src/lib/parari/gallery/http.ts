// src/lib/parari/gallery/http.ts
// 2026-12-17 00:00 JST
// PART: Private catalog HTTP responses.
import "server-only";
import { NextResponse } from "next/server";
import { GalleryError } from "./validation";

export const galleryJson = (data: unknown, status = 200) =>
  NextResponse.json(data, {status,headers:{"Cache-Control":"no-store"}});
export function galleryHttpError(error: unknown) {
  if (error instanceof GalleryError) return galleryJson({error:error.message},error.status);
  console.error("PARARI gallery unexpected error",error instanceof Error ? error.name : "unknown");
  return galleryJson({error:"ギャラリーの処理に失敗しました。"},500);
}
