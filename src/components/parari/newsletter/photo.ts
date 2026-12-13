export async function photo(file: File, cover = false) {
  if (
    !/^image\/(jpeg|png|webp)$/.test(file.type) ||
    file.size > 12 * 1024 * 1024
  )
    throw Error("12MB以内のJPEG・PNG・WebPを選択してください。");
  const im = await createImageBitmap(file);
  const canvas = document.createElement("canvas"),
    ctx = canvas.getContext("2d");
  const ratio = cover ? Math.min(2, Math.max(0.8, im.width / im.height)) : 2;
  const width = Math.min(im.width, im.height * ratio);
  try {
    for (const size of [1200, 900, 640]) {
      canvas.width = size;
      canvas.height = size / ratio;
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, size, size / ratio);
      ctx.drawImage(
        im,
        (im.width - width) / 2,
        (im.height - width / ratio) / 2,
        width,
        width / ratio,
        0,
        0,
        size,
        size / ratio,
      );
      const jpeg = canvas.toDataURL("image/jpeg", 0.82);
      if (jpeg.length <= 240000) return jpeg;
    }
    throw Error("画像を小さくしてお試しください。");
  } finally {
    im.close();
  }
}
