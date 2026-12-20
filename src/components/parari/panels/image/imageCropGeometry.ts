// Crop rectangles are always in original-image pixels, never preview pixels.
export type CropRatio = "free" | "original" | "1:1" | "4:3" | "16:9" | "3:4" | "4:5" | "9:16";
export type ImageSize = { width: number; height: number };
export type CropRect = { sx: number; sy: number; sw: number; sh: number };
export type CropCorner = "nw" | "ne" | "sw" | "se";

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

export function cropAspect(size: ImageSize, ratio: CropRatio): number | null {
  if (ratio === "free") return null;
  if (ratio === "original") return size.width / size.height;
  const [w, h] = ratio.split(":").map(Number);
  return w / h;
}

export function fitCrop(size: ImageSize, aspect = size.width / size.height): CropRect {
  const sw = Math.min(size.width, size.height * aspect);
  const sh = sw / aspect;
  return { sx: (size.width - sw) / 2, sy: (size.height - sh) / 2, sw, sh };
}

export function moveCrop(size: ImageSize, crop: CropRect, dx: number, dy: number): CropRect {
  return {
    ...crop,
    sx: clamp(crop.sx + dx, 0, Math.max(0, size.width - crop.sw)),
    sy: clamp(crop.sy + dy, 0, Math.max(0, size.height - crop.sh)),
  };
}

function minimumWidth(size: ImageSize, aspect: number, maxWidth: number) {
  return Math.min(maxWidth, Math.max(1, size.width * 0.05, size.height * 0.05 * aspect));
}

export function resizeCrop(size: ImageSize, crop: CropRect, corner: CropCorner, dx: number, dy: number, aspect: number | null): CropRect {
  const left = corner.endsWith("w");
  const top = corner.startsWith("n");
  const anchorX = left ? crop.sx + crop.sw : crop.sx;
  const anchorY = top ? crop.sy + crop.sh : crop.sy;
  const maxW = Math.max(0, left ? anchorX : size.width - anchorX);
  const maxH = Math.max(0, top ? anchorY : size.height - anchorY);
  const targetW = crop.sw + (left ? -dx : dx);
  const targetH = crop.sh + (top ? -dy : dy);
  let sw: number;
  let sh: number;
  if (aspect === null) {
    sw = clamp(targetW, Math.min(maxW, Math.max(1, size.width * 0.05)), maxW);
    sh = clamp(targetH, Math.min(maxH, Math.max(1, size.height * 0.05)), maxH);
  } else {
    // Project the pointer onto the aspect-ratio diagonal, keeping the opposite
    // corner fixed and clamping to the original image's bounds.
    const maxWidth = Math.min(maxW, maxH * aspect);
    const projectedWidth = (targetW * aspect + targetH) * aspect / (aspect * aspect + 1);
    sw = clamp(projectedWidth, minimumWidth(size, aspect, maxWidth), maxWidth);
    sh = sw / aspect;
  }
  return { sx: left ? anchorX - sw : anchorX, sy: top ? anchorY - sh : anchorY, sw, sh };
}

export function cropZoom(size: ImageSize, crop: CropRect) {
  const aspect = crop.sw / crop.sh;
  const fit = fitCrop(size, aspect);
  return {
    value: Math.max(1, fit.sw / crop.sw),
    max: Math.max(1, fit.sw / minimumWidth(size, aspect, fit.sw)),
  };
}

export function zoomCrop(size: ImageSize, crop: CropRect, zoom: number): CropRect {
  const aspect = crop.sw / crop.sh;
  const fit = fitCrop(size, aspect);
  const sw = fit.sw / clamp(zoom, 1, cropZoom(size, crop).max);
  const sh = sw / aspect;
  return moveCrop(size, { sx: crop.sx + (crop.sw - sw) / 2, sy: crop.sy + (crop.sh - sh) / 2, sw, sh }, 0, 0);
}

export function cropPosition(size: ImageSize, crop: CropRect) {
  const dx = size.width - crop.sw;
  const dy = size.height - crop.sh;
  return { x: dx > 0.001 ? 100 * crop.sx / dx : 50, y: dy > 0.001 ? 100 * crop.sy / dy : 50 };
}

export function positionCrop(size: ImageSize, crop: CropRect, x: number, y: number): CropRect {
  return { ...crop, sx: Math.max(0, size.width - crop.sw) * clamp(x, 0, 100) / 100, sy: Math.max(0, size.height - crop.sh) * clamp(y, 0, 100) / 100 };
}
