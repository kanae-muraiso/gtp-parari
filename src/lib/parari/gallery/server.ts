// src/lib/parari/gallery/server.ts
// 2026-12-17 00:00 JST
// PART: Operator catalog, immutable published images and restricted import.
import "server-only";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { supabaseAdmin as db } from "@/lib/billing/supabaseAdmin";
import { GALLERY_MAX_UPLOAD_BYTES } from "./types";
import { GalleryError, assetId, assetMetadata, categorySlug, cleanLabels, field, sortOrder } from "./validation";
import { processGalleryImage } from "./imageProcessing";

const DRAFT = "parari-gallery-drafts";
const PUBLIC = "parari-gallery-public";
const ASSETS = "parari_gallery_assets";
const CATEGORIES = "parari_gallery_categories";
const KEYS = "parari_gallery_import_keys";
const ASSET_FIELDS = "id,category_slug,title,tags,source,license,status,width,height,created_at,published_at";
const KEY_FIELDS = "id,label,created_at,revoked_at";
const paths = (id: string) => [id + "/image.webp", id + "/thumb.webp"] as const;
const hash = (value: string) => createHash("sha256").update(value).digest("hex");
const fail = () => new GalleryError(500, "ギャラリーの処理に失敗しました。再度お試しください。");
function dbError(error: unknown) {
  if (error) { console.error("PARARI gallery operation failed", (error as { code?: string }).code ?? "storage"); throw fail(); }
}
async function assertCategory(slug: string) {
  const { data,error } = await db.from(CATEGORIES).select("slug").eq("slug",slug).maybeSingle();
  dbError(error);
  if (!data) throw new GalleryError(400,"カテゴリーが見つかりません。");
}
export async function listGallery(page: number) {
  const limit = 48;
  const [categories, assets, keys] = await Promise.all([
    db.from(CATEGORIES).select("slug,labels,sort_order").order("sort_order").order("slug"),
    db.from(ASSETS).select(ASSET_FIELDS,{count:"exact"}).order("created_at",{ascending:false}).order("id").range((page-1)*limit,page*limit-1),
    db.from(KEYS).select(KEY_FIELDS).order("created_at",{ascending:false}),
  ]);
  dbError(categories.error); dbError(assets.error); dbError(keys.error);
  const rows = await Promise.all((assets.data ?? []).map(async row => {
    const path = paths(row.id)[1];
    if (row.published_at) return {...row,thumbnail_url:db.storage.from(PUBLIC).getPublicUrl(path).data.publicUrl};
    const { data,error } = await db.storage.from(DRAFT).createSignedUrl(path, 900);
    return {...row,thumbnail_url:error ? null : data?.signedUrl ?? null};
  }));
  return {categories:categories.data ?? [],assets:rows,keys:keys.data ?? [],count:assets.count ?? 0,page,limit};
}
export async function saveGalleryCategory(input: Record<string,unknown>) {
  const row = { slug:categorySlug(input.slug), labels:cleanLabels(input.labels), sort_order:sortOrder(input.sort_order) };
  const {error} = await db.from(CATEGORIES).upsert(row,{onConflict:"slug"});
  dbError(error);
}
export async function createImportKey(label: unknown, userId: string) {
  const token = "parari_gallery_" + randomBytes(32).toString("base64url");
  const {data,error} = await db.from(KEYS).insert({label:field(label,"キーの名称",100),token_hash:hash(token),created_by:userId}).select(KEY_FIELDS).single();
  dbError(error);
  // The secret is only returned here, never stored or listed in plaintext.
  return {key:data,token};
}
export async function revokeImportKey(value: unknown) {
  const {error} = await db.from(KEYS).update({revoked_at:new Date().toISOString()}).eq("id",assetId(value)).is("revoked_at",null);
  dbError(error);
}
export async function authenticateImportKey(request: Request): Promise<string> {
  const token = request.headers.get("authorization")?.match(/^Bearer (parari_gallery_[A-Za-z0-9_-]{43})$/)?.[1];
  if (!token) throw new GalleryError(401,"登録APIキーが必要です。");
  const {data,error} = await db.from(KEYS).select("id").eq("token_hash",hash(token)).is("revoked_at",null).maybeSingle();
  dbError(error);
  if (!data) throw new GalleryError(401,"登録APIキーが無効です。");
  return "external:" + data.id;
}
export async function importGalleryImage(request: Request, actor: string) {
  const size = Number(request.headers.get("content-length") ?? "0");
  if (size > GALLERY_MAX_UPLOAD_BYTES + 65536) throw new GalleryError(413,"画像は4MB以内です。");
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("multipart/form-data")) throw new GalleryError(415,"multipart/form-data が必要です。");
  let form: FormData;
  try { form = await request.formData(); } catch { throw new GalleryError(400,"登録データを読み込めません。"); }
  const file = form.get("file");
  if (!(file instanceof Blob)) throw new GalleryError(400,"画像ファイルを指定してください。");
  if (!file.size || file.size > GALLERY_MAX_UPLOAD_BYTES) throw new GalleryError(413,"画像は4MB以内です。");
  const meta = assetMetadata({category_slug:form.get("category_slug"),title:form.get("title"),tags:form.get("tags") ?? "",source:form.get("source"),license:form.get("license")});
  await assertCategory(meta.category_slug);
  const image = await processGalleryImage(Buffer.from(await file.arrayBuffer()));
  const existing = await db.from(ASSETS).select("id").eq("sha256",image.sha256).maybeSingle();
  dbError(existing.error);
  if (existing.data) return {id:existing.data.id,duplicate:true};

  const id = randomUUID();
  const [fullPath,thumbPath] = paths(id);
  const storage = db.storage.from(DRAFT);
  const options = {contentType:"image/webp",upsert:false,cacheControl:"3600"};
  const first = await storage.upload(fullPath,image.full,options);
  dbError(first.error);
  const second = await storage.upload(thumbPath,image.thumb,options);
  if (second.error) { await storage.remove([fullPath,thumbPath]); dbError(second.error); }
  const inserted = await db.from(ASSETS).insert({...meta,id,sha256:image.sha256,width:image.width,height:image.height,created_by:actor,status:"draft"});
  if (inserted.error) {
    const check = await db.from(ASSETS).select("id").eq("sha256",image.sha256).maybeSingle();
    // A lost response may have committed; never delete the files of a committed row.
    if (!check.error && check.data?.id === id) return {id,duplicate:false,status:"draft"};
    if (!check.error && (check.data || inserted.error.code === "23505")) {
      await storage.remove([fullPath,thumbPath]);
      if (check.data) return {id:check.data.id,duplicate:true};
    }
    dbError(inserted.error);
  }
  return {id,duplicate:false,status:"draft"};
}
export async function updateGalleryAsset(input: Record<string,unknown>) {
  const id = assetId(input.id);
  const display = assetMetadata(input);
  await assertCategory(display.category_slug);
  const {data,error} = await db.from(ASSETS).update(display).eq("id",id).select("id").maybeSingle();
  dbError(error);
  if (!data) throw new GalleryError(404,"画像が見つかりません。");
}
export async function setGalleryAssetStatus(value: unknown, target: unknown) {
  const id = assetId(value);
  if (target !== "published" && target !== "hidden") throw new GalleryError(400,"公開状態が不正です。");
  const {data:row,error} = await db.from(ASSETS).select("id,status,published_at").eq("id",id).maybeSingle();
  dbError(error);
  if (!row) throw new GalleryError(404,"画像が見つかりません。");
  if (row.status === target) return;
  if (target === "hidden" && row.status !== "published") throw new GalleryError(409,"公開済み画像のみ非表示にできます。");
  if (target === "published" && row.status === "draft") {
    // Copy to a stable public path only after the operator explicitly approves.
    // If interrupted, retry safely: compare exact bytes rather than overwrite.
    for (const path of paths(id)) {
      const {data:blob,error:downloadError} = await db.storage.from(DRAFT).download(path);
      dbError(downloadError);
      if (!blob) throw fail();
      const bytes = Buffer.from(await blob.arrayBuffer());
      const publicStorage = db.storage.from(PUBLIC);
      const result = await publicStorage.upload(path,bytes,{contentType:"image/webp",upsert:false,cacheControl:"31536000"});
      if (result.error) {
        const old = await publicStorage.download(path);
        if (old.error || !old.data || !bytes.equals(Buffer.from(await old.data.arrayBuffer()))) throw fail();
      }
    }
  }
  const update = target === "published" ? {status:target,published_at:row.published_at ?? new Date().toISOString()} : {status:target};
  const {data:updated,error:updateError} = await db.from(ASSETS).update(update).eq("id",id).eq("status",row.status).select("id").maybeSingle();
  dbError(updateError);
  if (!updated) throw new GalleryError(409,"公開状態が変更されています。再読み込みしてください。");
  // Published files are retained even when hidden, because works may reference their URLs.
}
