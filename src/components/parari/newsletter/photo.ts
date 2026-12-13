export const photoAccept =
  "image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif";

async function decodePhoto(file: File) {
  if (!file.size || file.size > 50 * 1024 * 1024)
    throw Error("50MB以内の写真を選んでください。");

  const heif =
    /^image\/hei[cf](-sequence)?$/i.test(file.type) ||
    /\.hei[cf]$/i.test(file.name);
  if (
    !heif &&
    !/^image\/(jpeg|png|webp)$/i.test(file.type) &&
    !/\.(jpe?g|png|webp)$/i.test(file.name)
  )
    throw Error("JPEG・PNG・WebP・HEIC・HEIFの写真を選んでください。");

  // Prefer native decoding, including Safari's HEIC support and EXIF orientation.
  try {
    return await createImageBitmap(file);
  } catch {
    if (heif) {
      try {
        const { heicTo } = await import("heic-to");
        return await heicTo({ blob: file, type: "bitmap" });
      } catch {
        throw Error(
          "HEIC写真を変換できませんでした。JPEGで書き出してお試しください。",
        );
      }
    }
    throw Error("写真を読み込めませんでした。別の写真を選んでください。");
  }
}

export async function photo(file: File, cover = false) {
  const im = await decodePhoto(file);
  const canvas = document.createElement("canvas");
  try {
    const ctx = canvas.getContext("2d");
    if (!ctx || !im.width || !im.height)
      throw Error("画像を準備できませんでした。");
    const ratio = cover ? Math.min(2, Math.max(0.8, im.width / im.height)) : 2;
    const width = Math.min(im.width, im.height * ratio);
    const height = width / ratio;
    // Keep the existing framing. Reduce JPEG quality first, then the resolution.
    const sizes = new Set(
      [1200, 1024, 900, 768, 640, 480, 360].map((n) =>
        Math.max(1, Math.floor(Math.min(n, width))),
      ),
    );
    for (const size of sizes) {
      canvas.width = size;
      canvas.height = Math.max(1, Math.round(size / ratio));
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, size, canvas.height);
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(
        im,
        (im.width - width) / 2,
        (im.height - height) / 2,
        width,
        height,
        0,
        0,
        size,
        canvas.height,
      );
      for (const quality of [0.86, 0.76, 0.65]) {
        const jpeg = canvas.toDataURL("image/jpeg", quality);
        if (!jpeg.startsWith("data:image/jpeg;base64,/9j/")) break;
        if (jpeg.length <= 240000) return jpeg;
      }
    }
    throw Error("写真を縮小できませんでした。別の写真を選んでください。");
  } finally {
    im.close();
    canvas.width = canvas.height = 0;
  }
}
