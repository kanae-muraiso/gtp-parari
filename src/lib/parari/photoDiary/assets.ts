// src/lib/parari/photoDiary/assets.ts
// 2026-12-23 JST — PART: stable private photo reference; never persist signed URLs.
export const PHOTO_DIARY_BUCKET="parari-photo-diary";
export const PHOTO_DIARY_MAX_JPEG_BYTES=1024*1024;
const UUID="[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const ASSET_PATTERN=new RegExp("^/api/photo-diary/assets/("+UUID+")/("+UUID+")\\.jpg$","i");
export function photoAssetRef(owner:string,id:string):string {
  const ref="/api/photo-diary/assets/"+owner+"/"+id+".jpg";
  if(!ASSET_PATTERN.test(ref))throw new Error("Invalid photo asset reference");
  return ref;
}
export function parsePhotoAssetRef(ref:string):{owner:string;path:string}|null{
  const m=ref.match(ASSET_PATTERN);
  return m?{owner:m[1],path:m[1]+"/"+m[2]+".jpg"}:null;
}
export function photoDiaryEnabled():boolean {
  return process.env.NEXT_PUBLIC_PARARI_PHOTO_DIARY_ENABLED==="1";
}
