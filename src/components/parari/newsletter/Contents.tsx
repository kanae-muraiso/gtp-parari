import {
  tocStyles,
  type TocStyle,
  type ReaderBlock,
  type CoverDesign,
} from "@/lib/parari/newsletter/edition";
import { looks } from "./paper";
import css from "./contents.module.css";
import type { CSSProperties } from "react";

const names: Record<TocStyle, string> = {
  simple: "シンプル",
  gray: "グレイボックス",
  ruled: "罫線リスト",
  number: "ナンバリング",
  color: "カラーボックス",
  thumbnail: "サムネイル",
};
function palette(design?: CoverDesign) {
  return { "--toc-ink": looks[design?.theme ?? 0][1] } as CSSProperties;
}
export function Contents({
  design,
  toc,
  blocks,
  locked,
  jump,
}: {
  design?: CoverDesign;
  toc: import("@/lib/parari/newsletter/edition").TocEntry[];
  blocks?: ReaderBlock[];
  locked?: boolean;
  jump?: (index: number) => void;
}) {
  if (!toc.length) return null;
  const style = design?.tocStyle ?? "simple";
  // Images are available only in the edition's authorized article blocks.
  const photos = new Map<number, string>();
  if (style === "thumbnail" && !locked)
    for (const block of blocks ?? []) {
      if (block.kind !== "article" || block.anchor === undefined) continue;
      const photo = block.children.find((c) => c.kind === "image" && c.src);
      if (photo?.kind === "image") photos.set(block.anchor, photo.src);
    }
  return (
    <nav
      aria-label="目次"
      style={palette(design)}
      className={css.toc}
      data-style={style}
    >
      <h3>{design?.tocTitle?.trim() || "CONTENTS　目次"}</h3>
      {toc.map((item, i) => {
        const no = String(i + 1).padStart(2, "0");
        const content = (
          <>
            {style === "number" && <em>{no}</em>}
            {style === "thumbnail" &&
              (photos.has(i) ? (
                <img loading="lazy" alt="" src={photos.get(i)} />
              ) : (
                <span className={css.placeholder}>{no}</span>
              ))}
            <span>
              {item.title || (jump ? "見出しを入力" : "")}
              {item.lockedFor && (
                <small className="ml-2 inline-block rounded border px-1 text-xs font-medium">
                  {item.lockedFor === "paid"
                    ? "有料購読で読む"
                    : "無料購読で読む"}
                </small>
              )}
            </span>
          </>
        );
        const row = item.level === 3 ? css.sub : undefined;
        return jump ? (
          <button key={i} type="button" className={row} onClick={() => jump(i)}>
            {content}
          </button>
        ) : (
          <a
            key={i}
            className={row}
            href={
              item.lockedFor === "paid"
                ? "#upgrade"
                : item.lockedFor || locked
                  ? "#subscribe"
                  : "#issue-heading-" + i
            }
          >
            {content}
          </a>
        );
      })}
    </nav>
  );
}
export function ContentsSettings({
  design,
  change,
  hasEntries,
  structure,
}: {
  design: CoverDesign;
  change: (design: CoverDesign) => void;
  hasEntries: boolean;
  structure: () => void;
}) {
  return (
    <>
      <h2>目次のデザイン</h2>
      <div className={css.settings} style={palette(design)}>
        <label>
          目次の見出し
          <input
            maxLength={60}
            placeholder="CONTENTS　目次"
            value={design.tocTitle ?? ""}
            onChange={(e) => change({ ...design, tocTitle: e.target.value })}
          />
        </label>
        <div className={css.choices}>
          {tocStyles.map((style) => (
            <button
              type="button"
              key={style}
              aria-pressed={style === (design.tocStyle ?? "simple")}
              onClick={() => change({ ...design, tocStyle: style })}
            >
              <span aria-hidden="true" className={css.mini} data-style={style}>
                {["01", "02", "03"].map((no) => (
                  <span key={no}>
                    {style === "number" && no}
                    <i />
                  </span>
                ))}
              </span>
              {names[style]}
            </button>
          ))}
        </div>
        {design.tocStyle === "thumbnail" && (
          <p>
            記事内の最初の画像を使います。画像のない記事や購読前の限定記事には番号を表示します。
          </p>
        )}
        <p>
          {hasEntries
            ? "掲載する記事と順番は「記事」で変更できます。"
            : "「記事」で記事の「目次に掲載」をオンにすると、誌面に目次が現れます。"}
        </p>
        <button type="button" onClick={structure}>
          記事を開く →
        </button>
      </div>
    </>
  );
}
