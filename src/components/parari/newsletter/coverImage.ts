import {
  type CoverDesign,
  placements,
  type LetterStyle,
} from "@/lib/parari/newsletter/edition";
import { fontFor } from "./coverStyle";
import { looks } from "./paper";

export const sizes = {
  og: [1200, 630],
  square: [1080, 1080],
  portrait: [1080, 1350],
} as const;
export type Format = keyof typeof sizes;
export type CoverImage = {
  title: string;
  publisher: string;
  issue: string;
  feature: string;
  src: string;
  design: CoverDesign;
};
export function imagePath(book: string, issue?: string, format: Format = "og") {
  return (
    "/api/og/newsletter/" +
    book +
    "?format=" +
    format +
    (issue ? "&issue=" + issue : "")
  );
}

// Keep the five cover zones in reading order. Expand the photo to fill unused
// space, scaling the entire composition down only if the lettering needs it.
export function paint(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  cover: CoverImage,
  format: Format,
  server = false,
) {
  const [width, height] = sizes[format],
    d = cover.design,
    theme = looks[d.theme];
  const font = (f: LetterStyle) =>
    (f.bold ? "700 " : "400 ") +
    f.size +
    "px " +
    (server
      ? f.serif
        ? "ParariSerif"
        : "ParariSans"
      : f.serif
        ? '"Hiragino Mincho ProN","Noto Serif CJK JP",serif'
        : '"Hiragino Sans","Noto Sans CJK JP",sans-serif');
  const zone = (name: string) => {
    const items = (d.order ?? placements)
      .filter((k) => d[k] === name && cover[k])
      .map((k) => {
        const f = fontFor(d, k);
        ctx.font = font(f);
        const lines: string[] = [];
        let line = "";
        for (const c of cover[k]) {
          if (line && ctx.measureText(line + c).width > 448) {
            lines.push(line);
            line = "";
          }
          line += c;
        }
        lines.push(line);
        return { lines, f, h: lines.length * f.size * 1.45 };
      });
    const h = items.length
      ? 32 + items.reduce((n, item) => n + item.h, 0) + (items.length - 1) * 8
      : 0;
    return {
      h,
      draw(y: number) {
        y += 16;
        for (const { lines, f, h } of items) {
          ctx.save();
          ctx.fillStyle = f.paper;
          ctx.globalAlpha = f.opacity / 100;
          ctx.fillRect(16, y, 448, h);
          ctx.globalAlpha = 1;
          ctx.font = font(f);
          ctx.fillStyle = f.ink;
          ctx.textAlign = f.align;
          ctx.textBaseline = "middle";
          if (f.shadow) {
            ctx.shadowColor = "#0009";
            ctx.shadowBlur = 4 * ctx.getTransform().a;
            ctx.shadowOffsetY = ctx.getTransform().a;
          }
          for (const line of lines) {
            ctx.fillText(
              line,
              f.align === "left" ? 16 : f.align === "right" ? 464 : 240,
              y + f.size * 0.725,
              448,
            );
            y += f.size * 1.45;
          }
          y += 8;
          ctx.restore();
        }
      },
    };
  };
  const above = zone("above"),
    top = zone("top"),
    middle = zone("middle"),
    bottom = zone("bottom"),
    below = zone("below");
  const overlay = top.h + middle.h + bottom.h > 0;
  const photo = Math.max(
    (height / width) * 480 - above.h - below.h,
    middle.h ? Math.max(top.h, bottom.h) * 2 + middle.h : top.h + bottom.h,
    130,
  );
  const scale = Math.min(width / 480, height / (above.h + photo + below.h));
  ctx.fillStyle = theme?.[2] || "#ffffff";
  ctx.fillRect(0, 0, width, height);
  ctx.save();
  ctx.translate((width - 480 * scale) / 2, 0);
  ctx.scale(scale, scale);
  above.draw(0);
  const zoom = Math.max(480 / img.width, photo / img.height);
  const w = 480 / zoom,
    h = photo / zoom;
  ctx.drawImage(
    img,
    (img.width - w) / 2,
    (img.height - h) / 2,
    w,
    h,
    0,
    above.h,
    480,
    photo,
  );
  if (overlay && !theme) {
    ctx.fillStyle = "rgba(0,0,0,.45)";
    ctx.fillRect(0, above.h, 480, photo);
  }
  top.draw(above.h);
  middle.draw(above.h + (photo - middle.h) / 2);
  bottom.draw(above.h + photo - bottom.h);
  below.draw(above.h + photo);
  ctx.restore();
}
