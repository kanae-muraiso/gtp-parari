import {
  type CoverDesign,
  placements,
  type LetterStyle,
} from "@/lib/parari/newsletter/edition";
import { fontFor, frameOf, rowsOf } from "./coverStyle";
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
    theme = looks[d.coverTheme ?? d.theme];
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
  if (d.preset) return paintTemplate(ctx, img, cover, format, font);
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

function paintTemplate(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  cover: CoverImage,
  format: Format,
  font: (f: LetterStyle) => string,
) {
  const d = cover.design,
    frame = frameOf(d),
    [width, height] = sizes[format],
    pageHeight = (480 * height) / width;
  function zone(name: string) {
    const outside = name === "above" || name === "below",
      pad = outside ? 22 : 16;
    const rowWidth =
      (outside ? 480 : frame.width) -
      2 * (!outside && frame.width < 300 ? 12 : 26);
    const rows = rowsOf(d, cover, name).map((keys) => {
      const col = (rowWidth - 10 * (keys.length - 1)) / keys.length;
      const cells = keys.map((k) => {
        const f = fontFor(d, k);
        ctx.font = font(f);
        const lines: string[] = [];
        let line = "";
        for (const c of cover[k]) {
          if (line && ctx.measureText(line + c).width > col) {
            lines.push(line);
            line = "";
          }
          line += c;
        }
        lines.push(line);
        return { f, lines, h: lines.length * f.size * 1.4 };
      });
      return { col, cells, h: Math.max(...cells.map((c) => c.h)) };
    });
    const h = rows.length
      ? 2 * pad + rows.reduce((s, r) => s + r.h, 0) + 12 * (rows.length - 1)
      : 0;
    return {
      h,
      draw(y: number) {
        y += pad;
        for (const row of rows) {
          row.cells.forEach(({ f, lines, h }, i) => {
            const x = (480 - rowWidth) / 2 + i * (row.col + 10),
              start = y + (row.h - h) / 2;
            ctx.save();
            ctx.fillStyle = f.paper;
            ctx.globalAlpha = f.opacity / 100;
            ctx.fillRect(x, start, row.col, h);
            ctx.globalAlpha = 1;
            ctx.fillStyle = f.ink;
            ctx.font = font(f);
            ctx.textAlign = f.align;
            ctx.textBaseline = "middle";
            if (f.shadow) {
              ctx.shadowColor = "#000b";
              ctx.shadowBlur = 4 * ctx.getTransform().a;
              ctx.shadowOffsetY = ctx.getTransform().a;
            }
            const left =
              x +
              (f.align === "center"
                ? row.col / 2
                : f.align === "right"
                  ? row.col
                  : 0);
            lines.forEach((line, j) =>
              ctx.fillText(
                line,
                left,
                start + (j + 0.5) * f.size * 1.4,
                row.col,
              ),
            );
            ctx.restore();
          });
          y += row.h + 12;
        }
      },
    };
  }
  const above = zone("above"),
    below = zone("below"),
    top = zone("top"),
    middle = zone("middle"),
    bottom = zone("bottom");
  const inside = top.h + middle.h + bottom.h,
    cap = frame.arch && inside ? 75 : 0,
    gap = d.frame === "wide" ? 0 : 14;
  const other = above.h + below.h + 2 * gap;
  const ph = Math.max(
    inside + cap,
    frame.width < 300 ? frame.height : Math.max(105, pageHeight - other),
  );
  const scale = Math.min(width / 480, height / (other + ph));
  ctx.save();
  ctx.fillStyle = looks[d.coverTheme ?? d.theme]?.[2] ?? "#ffffff";
  ctx.fillRect(0, 0, width, height);
  ctx.translate((width - 480 * scale) / 2, (height - (other + ph) * scale) / 2);
  ctx.scale(scale, scale);
  above.draw(0);
  const x = (480 - frame.width) / 2,
    y = above.h + gap;
  ctx.save();
  if (frame.arch) {
    const r = frame.width / 2;
    ctx.beginPath();
    ctx.moveTo(x, y + ph);
    ctx.lineTo(x, y + r);
    ctx.arc(240, y + r, r, Math.PI, 2 * Math.PI);
    ctx.lineTo(x + frame.width, y + ph);
    ctx.closePath();
    ctx.clip();
  }
  const zoom = Math.max(frame.width / img.width, ph / img.height),
    sw = frame.width / zoom,
    sh = ph / zoom;
  ctx.drawImage(
    img,
    (img.width - sw) * frame.focus,
    (img.height - sh) / 2,
    sw,
    sh,
    x,
    y,
    frame.width,
    ph,
  );
  if (inside) {
    ctx.fillStyle = "rgba(0,0,0,.28)";
    ctx.fillRect(x, y, frame.width, ph);
  }
  ctx.restore();
  top.draw(y + cap);
  middle.draw(y + cap + top.h + (ph - cap - inside) / 2);
  bottom.draw(y + ph - bottom.h);
  below.draw(y + ph + gap);
  ctx.restore();
}
