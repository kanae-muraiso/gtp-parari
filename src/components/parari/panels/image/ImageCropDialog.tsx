"use client";

import { useEffect, useRef, useState } from "react";

type Ratio = "original" | "1:1" | "4:3" | "16:9" | "3:4" | "4:5" | "9:16";
const RATIOS: Ratio[] = ["original", "1:1", "4:3", "16:9", "3:4", "4:5", "9:16"];
const clamp = (value: number) => Math.max(0, Math.min(100, value));

function getCrop(image: HTMLImageElement, ratio: Ratio, zoom: number, x: number, y: number) {
  const width = image.naturalWidth;
  const height = image.naturalHeight;
  const parts = ratio.split(":").map(Number);
  const aspect = ratio === "original" ? width / height : parts[0] / parts[1];
  const sw = Math.min(width, height * aspect) / zoom;
  const sh = sw / aspect;
  return { sx: (width - sw) * x / 100, sy: (height - sh) * y / 100, sw, sh };
}

function drawCrop(canvas: HTMLCanvasElement, image: HTMLImageElement, crop: ReturnType<typeof getCrop>, maxEdge: number) {
  const scale = Math.min(1, maxEdge / Math.max(crop.sw, crop.sh));
  canvas.width = Math.max(1, Math.round(crop.sw * scale));
  canvas.height = Math.max(1, Math.round(crop.sh * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("画像を描画できませんでした。");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(image, crop.sx, crop.sy, crop.sw, crop.sh, 0, 0, canvas.width, canvas.height);
}

export function ImageCropDialog({ sourceUrl, onClose, onSave }: {
  sourceUrl: string;
  onClose: () => void;
  onSave: (blob: Blob, sourceUrl: string) => Promise<void>;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drag = useRef<{ clientX: number; clientY: number; x: number; y: number; factorX: number; factorY: number } | null>(null);
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [ratio, setRatio] = useState<Ratio>("1:1");
  const [zoom, setZoom] = useState(1);
  const [x, setX] = useState(50);
  const [y, setY] = useState(50);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => { if (active) setImage(img); };
    img.onerror = () => { if (active) setError("画像を読み込めません。外部画像の場合は、マイ画像にアップロードしてからお試しください。"); };
    img.src = sourceUrl;
    return () => { active = false; img.onload = null; img.onerror = null; };
  }, [sourceUrl]);

  useEffect(() => {
    if (!image || !canvasRef.current) return;
    try {
      drawCrop(canvasRef.current, image, getCrop(image, ratio, zoom, x, y), 480);
    } catch {
      setError("画像をプレビューできませんでした。");
    }
  }, [image, ratio, zoom, x, y]);

  const save = async () => {
    if (!image || saving) return;
    setSaving(true);
    setError("");
    try {
      const canvas = document.createElement("canvas");
      drawCrop(canvas, image, getCrop(image, ratio, zoom, x, y), 1200);
      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob((value) => value ? resolve(value) : reject(new Error("画像を生成できませんでした。")), "image/jpeg", 0.86);
      });
      await onSave(blob, sourceUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : "トリミング画像を保存できませんでした。");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/50 p-4">
      <section role="dialog" aria-modal="true" aria-label="画像のトリミング" className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white p-4 shadow-xl">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-base font-bold">画像のトリミング</h2>
          <button type="button" disabled={saving} onClick={onClose} className="rounded-full border px-3 py-1 text-sm">閉じる</button>
        </div>
        <p className="mb-3 text-xs text-neutral-500">元の画像は残ります。切り抜いた画像を新しい画像として保存します。</p>
        <div className="flex flex-wrap gap-2">
          {RATIOS.map((value) => (
            <button key={value} type="button" disabled={saving} aria-pressed={ratio === value} onClick={() => { setRatio(value); setX(50); setY(50); }} className={"rounded-full border px-3 py-1 text-xs " + (ratio === value ? "bg-neutral-800 text-white" : "bg-white text-neutral-700")}>{value === "original" ? "元の比率" : value}</button>
          ))}
        </div>
        <div className="my-3 flex min-h-[120px] items-center justify-center rounded-lg bg-neutral-100 p-2">
          {!image && !error ? <p className="text-sm text-neutral-500">画像を読み込んでいます…</p> : null}
          {image ? (
            <canvas
              ref={canvasRef}
              aria-label="切り抜き範囲のプレビュー。ドラッグして位置を調整"
              className="max-h-[42vh] max-w-full cursor-move touch-none object-contain"
              onPointerDown={(event) => {
                if (saving) return;
                const rect = event.currentTarget.getBoundingClientRect();
                const crop = getCrop(image, ratio, zoom, x, y);
                drag.current = {
                  clientX: event.clientX, clientY: event.clientY, x, y,
                  factorX: image.naturalWidth - crop.sw > 0.01 ? 100 * crop.sw / (rect.width * (image.naturalWidth - crop.sw)) : 0,
                  factorY: image.naturalHeight - crop.sh > 0.01 ? 100 * crop.sh / (rect.height * (image.naturalHeight - crop.sh)) : 0,
                };
                event.currentTarget.setPointerCapture(event.pointerId);
              }}
              onPointerMove={(event) => {
                const start = drag.current;
                if (!start || saving) return;
                setX(clamp(start.x - (event.clientX - start.clientX) * start.factorX));
                setY(clamp(start.y - (event.clientY - start.clientY) * start.factorY));
              }}
              onPointerUp={() => { drag.current = null; }}
              onPointerCancel={() => { drag.current = null; }}
              onLostPointerCapture={() => { drag.current = null; }}
            />
          ) : null}
        </div>
        <div className="space-y-2 text-xs text-neutral-600">
          <label className="flex items-center gap-3"><span className="w-16">拡大</span><input className="flex-1" type="range" min={1} max={3} step={0.05} value={zoom} disabled={!image || saving} onChange={(event) => setZoom(Number(event.target.value))} /><span>{Math.round(zoom * 100)}%</span></label>
          <label className="flex items-center gap-3"><span className="w-16">左右位置</span><input className="flex-1" type="range" min={0} max={100} value={x} disabled={!image || saving} onChange={(event) => setX(Number(event.target.value))} /></label>
          <label className="flex items-center gap-3"><span className="w-16">上下位置</span><input className="flex-1" type="range" min={0} max={100} value={y} disabled={!image || saving} onChange={(event) => setY(Number(event.target.value))} /></label>
        </div>
        {error ? <p role="alert" className="mt-3 text-sm text-red-700">{error}</p> : null}
        <div className="mt-4 flex justify-end gap-2">
          <button type="button" disabled={saving} onClick={onClose} className="rounded-full border px-4 py-2 text-sm">キャンセル</button>
          <button type="button" disabled={!image || saving} onClick={() => void save()} className="rounded-full bg-neutral-800 px-4 py-2 text-sm text-white disabled:opacity-50">{saving ? "保存中…" : "切り抜いて保存"}</button>
        </div>
      </section>
    </div>
  );
}
