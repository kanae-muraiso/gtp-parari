"use client";
import { useState, useEffect } from "react";
import {
  sizes,
  paint,
  imagePath,
  type Format,
  type CoverImage,
} from "./coverImage";

async function localImage(cover: CoverImage, format: Format) {
  const image = new Image();
  image.src = cover.src;
  await image.decode();
  const canvas = document.createElement("canvas");
  [canvas.width, canvas.height] = sizes[format];
  paint(canvas.getContext("2d"), image, cover, format);
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(Error())),
      "image/png",
    ),
  );
}
type Source =
  | { book: string; issue?: string; draft?: never }
  | { draft: CoverImage; book?: never; issue?: never };
export function ShareImage(props: Source) {
  const [open, toggle] = useState(false);
  return (
    <details
      className="my-3 w-full text-sm"
      onToggle={(e) => toggle(e.currentTarget.open)}
    >
      <summary className="cursor-pointer font-semibold text-blue-900 py-3">
        SNS投稿用画像・OGPを確認
      </summary>
      {open && <ExportImage {...props} />}
    </details>
  );
}
function ExportImage({ book, issue, draft }: Source) {
  const [format, choose] = useState<Format>("og");
  const [image, set] = useState(""),
    [retry, again] = useState(0);
  const key = JSON.stringify(draft);
  useEffect(() => {
    let alive = true,
      url = "";
    set("");
    async function create() {
      if (draft) return localImage(draft, format);
      const r = await fetch(imagePath(book, issue, format));
      if (!r.ok || !r.headers.get("Content-Type")?.startsWith("image/png"))
        throw Error();
      return r.blob();
    }
    create()
      .then((blob) => {
        if (alive) {
          url = URL.createObjectURL(blob);
          set(url);
        }
      })
      .catch(() => {
        if (alive) set("error");
      });
    return () => {
      alive = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [key, book, issue, format, retry]);
  return (
    <div className="space-y-3 rounded-xl bg-slate-50 p-3 text-center text-slate-800">
      <p className="text-xs leading-5">
        {draft
          ? "下書きの見本です。発行日は仮です。端末で生成し、公開はしません。"
          : "リンクを共有すると横長の表紙が使われます。画像の保存だけでは投稿されません。"}
      </p>
      <div className="flex flex-wrap gap-2 justify-center">
        {(["og", "square", "portrait"] as const).map((f, i) => (
          <button
            key={f}
            type="button"
            className="rounded-lg border bg-white p-2 aria-pressed:border-blue-700 aria-pressed:bg-blue-50"
            aria-pressed={f === format}
            onClick={() => choose(f)}
          >
            {["横長・OGP", "正方形", "縦長"][i]}
            <small className="block">{sizes[f].join(" × ")}</small>
          </button>
        ))}
      </div>
      {image === "error" ? (
        <button type="button" onClick={() => again(retry + 1)}>
          画像を作れませんでした。再試行
        </button>
      ) : image ? (
        <>
          <img
            className="mx-auto max-h-80 max-w-full shadow-sm"
            src={image}
            alt="投稿用の表紙"
          />
          <a
            href={image}
            download={
              "PARARI-" +
              (draft ? "draft" : issue || book) +
              "-" +
              format +
              ".png"
            }
            className="inline-block rounded-xl bg-slate-900 px-5 py-3 text-white"
          >
            PNG画像を保存
          </a>
        </>
      ) : (
        <p role="status">画像を準備中…</p>
      )}
    </div>
  );
}
