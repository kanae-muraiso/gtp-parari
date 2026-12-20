"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { usePreferredUiLocale } from "@/components/parari/settings/PreferredUiLocale";
import { cropAspect, cropPosition, cropZoom, fitCrop, moveCrop, positionCrop, resizeCrop, zoomCrop, type CropCorner, type CropRatio, type CropRect, type ImageSize } from "./imageCropGeometry";

const RATIOS: CropRatio[] = ["free", "original", "1:1", "4:3", "16:9", "3:4", "4:5", "9:16"];
const CORNERS = [
  { corner: "nw", label: "image.crop.topLeft", position: "-left-5 -top-5 cursor-nwse-resize" },
  { corner: "ne", label: "image.crop.topRight", position: "-right-5 -top-5 cursor-nesw-resize" },
  { corner: "sw", label: "image.crop.bottomLeft", position: "-left-5 -bottom-5 cursor-nesw-resize" },
  { corner: "se", label: "image.crop.bottomRight", position: "-right-5 -bottom-5 cursor-nwse-resize" },
] as const;

function drawCrop(canvas: HTMLCanvasElement, image: HTMLImageElement, crop: CropRect, maxEdge: number, errorMessage: string) {
  const scale = Math.min(1, maxEdge / Math.max(crop.sw, crop.sh));
  canvas.width = Math.max(1, Math.round(crop.sw * scale));
  canvas.height = Math.max(1, Math.round(crop.sh * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error(errorMessage);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(image, crop.sx, crop.sy, crop.sw, crop.sh, 0, 0, canvas.width, canvas.height);
}

type Drag = {
  pointerId: number;
  corner: CropCorner | null;
  clientX: number;
  clientY: number;
  crop: CropRect;
  size: ImageSize;
  aspect: number | null;
  scaleX: number;
  scaleY: number;
};

export function ImageCropDialog({ sourceUrl, onClose, onSave }: {
  sourceUrl: string;
  onClose: () => void;
  onSave: (blob: Blob, sourceUrl: string) => Promise<void>;
}) {
  const { t } = usePreferredUiLocale("ja");
  const previewError = t("image.crop.previewError");
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const drag = useRef<Drag | null>(null);
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [crop, setCrop] = useState<CropRect | null>(null);
  const [ratio, setRatio] = useState<CropRatio>("free");
  const [loadFailed, setLoadFailed] = useState(false);
  const [previewReady, setPreviewReady] = useState(false);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const size = image ? { width: image.naturalWidth, height: image.naturalHeight } : null;
  const zoom = size && crop ? cropZoom(size, crop) : null;
  const position = size && crop ? cropPosition(size, crop) : null;

  useEffect(() => {
    let active = true;
    setImage(null);
    setCrop(null);
    setRatio("free");
    setLoadFailed(false);
    setPreviewReady(false);
    setError("");
    drag.current = null;
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      if (!active) return;
      if (!img.naturalWidth || !img.naturalHeight) {
        setLoadFailed(true);
        return;
      }
      setCrop(fitCrop({ width: img.naturalWidth, height: img.naturalHeight }));
      setImage(img);
    };
    img.onerror = () => { if (active) setLoadFailed(true); };
    img.src = sourceUrl;
    return () => { active = false; img.onload = null; img.onerror = null; };
  }, [sourceUrl]);

  useEffect(() => {
    if (!image || !canvasRef.current) return;
    // Draw the full original once. Moving the frame changes only the overlay.
    try {
      drawCrop(canvasRef.current, image, { sx: 0, sy: 0, sw: image.naturalWidth, sh: image.naturalHeight }, 960, previewError);
      setPreviewReady(true);
    } catch {
      setPreviewReady(false);
      setError(previewError);
    }
  }, [image, previewError]);

  function selectRatio(value: CropRatio) {
    if (!size || saving) return;
    drag.current = null;
    setRatio(value);
    if (value !== "free") setCrop(fitCrop(size, cropAspect(size, value) ?? undefined));
  }

  function beginDrag(event: PointerEvent<HTMLElement>, corner: CropCorner | null) {
    if (saving || !previewReady || !size || !crop || event.button !== 0 || event.isPrimary === false || drag.current) return;
    const bounds = stageRef.current?.getBoundingClientRect();
    if (!bounds?.width || !bounds.height) return;
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.setPointerCapture?.(event.pointerId);
    drag.current = {
      pointerId: event.pointerId, corner, clientX: event.clientX, clientY: event.clientY,
      crop, size, aspect: cropAspect(size, ratio),
      scaleX: size.width / bounds.width, scaleY: size.height / bounds.height,
    };
  }

  function updateDrag(event: PointerEvent<HTMLElement>) {
    const start = drag.current;
    if (!start || start.pointerId !== event.pointerId || saving) return;
    event.preventDefault();
    const dx = (event.clientX - start.clientX) * start.scaleX;
    const dy = (event.clientY - start.clientY) * start.scaleY;
    setCrop(start.corner
      ? resizeCrop(start.size, start.crop, start.corner, dx, dy, start.aspect)
      : moveCrop(start.size, start.crop, dx, dy));
  }

  function endDrag(event: PointerEvent<HTMLElement>) {
    if (drag.current?.pointerId === event.pointerId) drag.current = null;
  }

  function keyboardAdjust(event: KeyboardEvent<HTMLElement>, corner: CropCorner | null) {
    if (event.target !== event.currentTarget || !size || !crop || saving || !previewReady) return;
    const direction = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
    if (!direction) return;
    event.preventDefault();
    event.stopPropagation();
    const step = event.shiftKey ? 0.05 : 0.01;
    const dx = direction[0] * size.width * step;
    const dy = direction[1] * size.height * step;
    setCrop(corner ? resizeCrop(size, crop, corner, dx, dy, cropAspect(size, ratio)) : moveCrop(size, crop, dx, dy));
  }

  const save = async () => {
    if (!image || !crop || !previewReady || saving) return;
    drag.current = null;
    setSaving(true);
    setError("");
    try {
      const canvas = document.createElement("canvas");
      drawCrop(canvas, image, crop, 1200, t("image.crop.generateError"));
      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob((value) => value ? resolve(value) : reject(new Error(t("image.crop.generateError"))), "image/jpeg", 0.86);
      });
      await onSave(blob, sourceUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("image.crop.saveError"));
    } finally {
      setSaving(false);
    }
  };

  const frameStyle = size && crop ? {
    left: `${100 * crop.sx / size.width}%`, top: `${100 * crop.sy / size.height}%`,
    width: `${100 * crop.sw / size.width}%`, height: `${100 * crop.sh / size.height}%`,
  } : undefined;

  return (
    <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/50 p-3 sm:p-4">
      <section role="dialog" aria-modal="true" aria-label={t("image.crop.title")} className="max-h-[92dvh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-4 shadow-xl">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-base font-bold">{t("image.crop.title")}</h2>
          <button type="button" disabled={saving} onClick={onClose} className="rounded-full border px-3 py-1 text-sm">{t("common.close")}</button>
        </div>
        <div className="flex flex-wrap gap-2">
          {RATIOS.map((value) => (
            <button key={value} type="button" disabled={!previewReady || saving} aria-pressed={ratio === value} onClick={() => selectRatio(value)} className={"rounded-full border px-3 py-1.5 text-xs " + (ratio === value ? "bg-neutral-800 text-white" : "bg-white text-neutral-700")}>{value === "free" ? t("image.crop.freeRatio") : value === "original" ? t("image.crop.originalRatio") : value}</button>
          ))}
        </div>
        <div className="my-3 flex min-h-[120px] items-center justify-center rounded-lg bg-neutral-100 p-5">
          {!image && !loadFailed ? <p className="text-sm text-neutral-500">{t("common.loading")}</p> : null}
          {size && crop ? (
            <div ref={stageRef} data-image-crop-stage className="relative w-full select-none" style={{ aspectRatio: `${size.width} / ${size.height}`, maxWidth: `${45 * size.width / size.height}vh` }}>
              <canvas ref={canvasRef} aria-label={t("image.crop.preview")} className="absolute inset-0 block h-full w-full" />
              {previewReady && (
                <>
                  <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
                    <div className="absolute shadow-[0_0_0_9999px_rgba(0,0,0,0.55)]" style={frameStyle} />
                  </div>
                  <div
                    data-image-crop-frame
                    role="group"
                    aria-label={t("image.crop.preview")}
                    tabIndex={saving ? -1 : 0}
                    style={frameStyle}
                    className="absolute touch-none cursor-move border border-white outline outline-black/30 focus-visible:outline-2 focus-visible:outline-sky-400"
                    onPointerDown={(event) => beginDrag(event, null)}
                    onPointerMove={updateDrag}
                    onPointerUp={endDrag}
                    onPointerCancel={endDrag}
                    onLostPointerCapture={endDrag}
                    onKeyDown={(event) => keyboardAdjust(event, null)}
                  >
                    <div className="pointer-events-none absolute inset-y-0 left-1/3 right-1/3 border-x border-white/50" aria-hidden="true" />
                    <div className="pointer-events-none absolute inset-x-0 bottom-1/3 top-1/3 border-y border-white/50" aria-hidden="true" />
                    {CORNERS.map(({ corner, label, position: cornerPosition }) => (
                      <button
                        key={corner}
                        data-image-crop-handle={corner}
                        type="button"
                        aria-label={t(label)}
                        disabled={saving}
                        className={`absolute z-10 flex h-10 w-10 touch-none items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-sky-400 ${cornerPosition}`}
                        onPointerDown={(event) => { event.stopPropagation(); beginDrag(event, corner); }}
                        onKeyDown={(event) => keyboardAdjust(event, corner)}
                      >
                        <span className="h-3 w-3 rounded-sm border border-neutral-700/40 bg-white shadow-sm" />
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>
          ) : null}
        </div>
        <p className="text-xs text-neutral-600">{t("image.crop.preview")}</p>
        {size && crop && zoom && position ? (
          <details className="mt-3 rounded-lg border border-neutral-200 p-2 text-xs text-neutral-600">
            <summary className="cursor-pointer select-none font-medium">{t("image.crop.fineTune")}</summary>
            <div className="mt-3 space-y-2">
              <label className="flex items-center gap-3"><span className="w-20 shrink-0">{t("image.crop.zoom")}</span><input className="min-w-0 flex-1" type="range" min={1} max={Math.max(zoom.max, 1.01)} step={0.01} value={zoom.value} disabled={saving || !previewReady || zoom.max <= 1} onChange={(event) => setCrop(zoomCrop(size, crop, Number(event.target.value)))} /><span>{Math.round(zoom.value * 100)}%</span></label>
              <label className="flex items-center gap-3"><span className="w-20 shrink-0">{t("image.crop.horizontal")}</span><input className="min-w-0 flex-1" type="range" min={0} max={100} value={position.x} disabled={saving || !previewReady || size.width - crop.sw < 0.001} onChange={(event) => setCrop(positionCrop(size, crop, Number(event.target.value), position.y))} /></label>
              <label className="flex items-center gap-3"><span className="w-20 shrink-0">{t("image.crop.vertical")}</span><input className="min-w-0 flex-1" type="range" min={0} max={100} value={position.y} disabled={saving || !previewReady || size.height - crop.sh < 0.001} onChange={(event) => setCrop(positionCrop(size, crop, position.x, Number(event.target.value)))} /></label>
            </div>
          </details>
        ) : null}
        {loadFailed || error ? <p role="alert" className="mt-3 text-sm text-red-700">{loadFailed ? t("image.crop.loadError") : error}</p> : null}
        <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
          <p className="mr-auto max-w-[280px] text-xs text-neutral-500">{t("image.crop.originalRetained")}</p>
          <button type="button" disabled={saving} onClick={onClose} className="rounded-full border px-4 py-2 text-sm">{t("common.cancel")}</button>
          <button type="button" disabled={!image || !crop || !previewReady || saving} onClick={() => void save()} className="rounded-full bg-neutral-800 px-4 py-2 text-sm text-white disabled:opacity-50">{saving ? t("studio.saveInProgress") : t("image.crop.save")}</button>
        </div>
      </section>
    </div>
  );
}
