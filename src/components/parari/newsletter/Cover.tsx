import { looks } from "./paper";
import {
  type CoverDesign,
  type CoverKey,
  type LetterStyle,
  zones,
  placements,
  articleStyles,
} from "@/lib/parari/newsletter/edition";
import type { Book } from "./client";

const names = {
  title: "誌名",
  issue: "発行日・号数",
  feature: "特集タイトル",
  publisher: "発行者名",
};
const zoneNames = [
  "写真の上",
  "写真内・上",
  "写真内・中央",
  "写真内・下",
  "写真の下",
  "非表示",
];
import { fontFor, issueLabel, rowsOf, frameOf } from "./coverStyle";
export function CoverSettings({
  value,
  change,
}: {
  value: CoverDesign;
  change: (v: CoverDesign) => void;
}) {
  const order = [...(value.order ?? placements)];
  function swap(i: number, delta: number) {
    const next = [...order];
    [next[i], next[i + delta]] = [next[i + delta], next[i]];
    change({ ...value, order: next });
  }
  return (
    <div className="space-y-3">
      <details>
        <summary className="cursor-pointer text-sm">
          文字の位置・順番・書式
        </summary>
        {order.map((k, i) => {
          const font = fontFor(value, k);
          const patch = (part: Partial<LetterStyle>) =>
            change({
              ...value,
              lettering: { ...value.lettering, [k]: { ...font, ...part } },
            });
          return (
            <div className="my-3 border-t py-2 text-sm" key={k}>
              <div className="flex flex-wrap items-center gap-2">
                <b className="mr-auto">{names[k]}</b>
                <select
                  aria-label={names[k] + "の位置"}
                  className="rounded-lg border p-2"
                  value={value[k]}
                  onChange={(e) => change({ ...value, [k]: e.target.value })}
                >
                  {zones.map((z, j) => (
                    <option key={z} value={z}>
                      {zoneNames[j]}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className="p-2"
                  aria-label={names[k] + "を上へ"}
                  disabled={!i}
                  onClick={() => swap(i, -1)}
                >
                  ↑
                </button>
                <button
                  type="button"
                  className="p-2"
                  aria-label={names[k] + "を下へ"}
                  disabled={i === order.length - 1}
                  onClick={() => swap(i, 1)}
                >
                  ↓
                </button>
              </div>
              {value[k] !== "hidden" && (
                <details>
                  <summary className="cursor-pointer py-1">
                    {names[k]}の書式
                  </summary>
                  <div className="flex flex-wrap items-center gap-3">
                    <select
                      aria-label="文字揃え"
                      value={font.align}
                      onChange={(e) =>
                        patch({ align: e.target.value as LetterStyle["align"] })
                      }
                    >
                      <option value="left">左</option>
                      <option value="center">中央</option>
                      <option value="right">右</option>
                    </select>
                    <label>
                      大きさ {font.size}
                      {value.preset ? "" : "px"}{" "}
                      <input
                        type="range"
                        min="12"
                        max="48"
                        value={font.size}
                        onChange={(e) => patch({ size: +e.target.value })}
                      />
                    </label>
                    <select
                      aria-label="書体"
                      value={font.serif ? "serif" : "sans"}
                      onChange={(e) =>
                        patch({ serif: e.target.value === "serif" })
                      }
                    >
                      <option value="serif">明朝</option>
                      <option value="sans">ゴシック</option>
                    </select>
                    <label>
                      <input
                        type="checkbox"
                        checked={font.bold}
                        onChange={(e) => patch({ bold: e.target.checked })}
                      />{" "}
                      太字
                    </label>
                    <label>
                      <input
                        type="checkbox"
                        checked={font.shadow}
                        onChange={(e) => patch({ shadow: e.target.checked })}
                      />{" "}
                      影
                    </label>
                    <label>
                      文字色{" "}
                      <input
                        type="color"
                        value={font.ink}
                        onChange={(e) => patch({ ink: e.target.value })}
                      />
                    </label>
                    <label>
                      背景色{" "}
                      <input
                        type="color"
                        value={font.paper}
                        onChange={(e) => patch({ paper: e.target.value })}
                      />
                    </label>
                    <label>
                      背景の濃さ {font.opacity}%{" "}
                      <input
                        type="range"
                        min="0"
                        max="100"
                        value={font.opacity}
                        onChange={(e) => patch({ opacity: +e.target.value })}
                      />
                    </label>
                    <button
                      type="button"
                      className="underline"
                      onClick={() => {
                        const lettering = { ...value.lettering };
                        delete lettering[k];
                        change({ ...value, lettering });
                      }}
                    >
                      書式を戻す
                    </button>
                  </div>
                </details>
              )}
            </div>
          );
        })}
        <p className="text-xs">同じ位置の文字は上から順に並びます。</p>
        <p className="text-xs">
          非表示は表紙のみです。書棚などには誌名や特集タイトルが表示されます。
        </p>
      </details>
    </div>
  );
}
export function ArticleSettings({
  value,
  change,
}: {
  value: CoverDesign;
  change: (v: CoverDesign) => void;
}) {
  return (
    <div>
      <label className="block text-sm">
        全記事共通のレイアウト
        <select
          className="mt-1 block w-full rounded-lg border p-2"
          value={value.article}
          onChange={(e) =>
            change({
              ...value,
              article: e.target.value as CoverDesign["article"],
            })
          }
        >
          {articleStyles.map((v, i) => (
            <option key={v} value={v}>
              {
                [
                  "見出し → 本文（画像は本文内）",
                  "見出し → 画像 → リード文",
                  "画像 → 見出し → リード文",
                  "画像に見出しを重ねる",
                  "見出し → リード文 → 画像",
                ][i]
              }
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}
export function Cover({
  design,
  book,
  src,
  feature,
  number,
  published,
  author,
  proof = false,
  edit,
}: {
  design: CoverDesign;
  book: Pick<Book, "title" | "publisher">;
  src: string;
  feature: string;
  number?: number;
  published?: string;
  author?: string;
  proof?: boolean;
  edit?: (key: CoverKey, text: string) => React.ReactNode;
}) {
  const theme = looks[design.coverTheme ?? design.theme];
  const values = {
    title: book.title,
    feature,
    issue: proof ? "テスト版" : issueLabel(number, published),
    publisher: book.publisher,
  };
  if (design.preset) {
    const frame = frameOf(design);
    const unit = (n: number) => n / 4.8 + "cqw";
    const render = (where: string) => {
      const rows = rowsOf(design, values, where);
      if (!rows.length) return null;
      const outside = where === "above" || where === "below";
      return (
        <div
          style={{
            display: "grid",
            gap: unit(12),
            padding:
              unit(outside ? 22 : 16) +
              " " +
              unit(frame.width < 300 && !outside ? 12 : 26),
          }}
        >
          {rows.map((row) => (
            <div
              key={row.join("-")}
              style={{ display: "flex", gap: unit(10), alignItems: "center" }}
            >
              {row.map((k) => {
                const f = fontFor(design, k);
                const Tag = k === "title" ? "h1" : "p";
                return (
                  <Tag
                    key={k}
                    style={{
                      minWidth: 0,
                      flex: 1,
                      margin: 0,
                      textAlign: f.align,
                      fontFamily: f.serif
                        ? '"Hiragino Mincho ProN","Noto Serif CJK JP",serif'
                        : '"Hiragino Sans","Noto Sans CJK JP",sans-serif',
                      fontWeight: f.bold ? 700 : 400,
                      fontSize: unit(f.size),
                      lineHeight: 1.4,
                      color: f.ink,
                      textShadow: f.shadow ? "0 .3cqw 1cqw #000b" : undefined,
                      backgroundColor:
                        f.paper +
                        Math.round(f.opacity * 2.55)
                          .toString(16)
                          .padStart(2, "0"),
                    }}
                  >
                    {edit?.(k, values[k]) ?? values[k]}
                  </Tag>
                );
              })}
            </div>
          ))}
        </div>
      );
    };
    const active = placements.some(
      (k) => ["top", "middle", "bottom"].includes(design[k]) && values[k],
    );
    return (
      <div
        style={{
          containerType: "inline-size",
          background: theme?.[2] ?? "#ffffff",
          overflowWrap: "anywhere",
          width: "100%",
        }}
      >
        {render("above")}
        <div style={{ paddingBlock: design.frame === "wide" ? 0 : unit(14) }}>
          <div
            style={{
              isolation: "isolate",
              position: "relative",
              overflow: "hidden",
              width: unit(frame.width),
              minHeight: unit(frame.height),
              margin: "auto",
              borderRadius: frame.arch
                ? unit(134) + " " + unit(134) + " 0 0"
                : undefined,
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
              paddingTop: frame.arch && active ? unit(75) : 0,
            }}
          >
            <img
              src={src}
              alt=""
              style={{
                position: "absolute",
                inset: 0,
                width: "100%",
                height: "100%",
                objectFit: "cover",
                objectPosition: frame.focus * 100 + "% center",
                zIndex: -2,
              }}
            />
            {active && (
              <div
                style={{
                  position: "absolute",
                  inset: 0,
                  zIndex: -1,
                  background: "rgba(0,0,0,.28)",
                }}
              />
            )}
            {["top", "middle", "bottom"].map((z) => (
              <div key={z}>{render(z)}</div>
            ))}
          </div>
        </div>
        {render("below")}
        {author && <p className="py-2 text-center text-sm">執筆　{author}</p>}
      </div>
    );
  }
  const zone = (where: (typeof zones)[number]) => {
    const items = (design.order ?? placements).filter(
      (k) => design[k] === where && values[k],
    );
    if (!items.length) return null;
    return (
      <div className="space-y-2 px-4 py-4">
        {items.map((k) => {
          const f = fontFor(design, k);
          const Tag = k === "title" ? "h1" : "p";
          return (
            <Tag
              key={k}
              className={f.serif ? "font-serif" : "font-sans"}
              style={{
                textAlign: f.align,
                fontSize: f.size,
                lineHeight: 1.45,
                fontWeight: f.bold ? 700 : 400,
                textShadow: f.shadow ? "0 1px 4px #0009" : undefined,
                color: f.ink,
                backgroundColor:
                  f.paper +
                  Math.round(f.opacity * 2.55)
                    .toString(16)
                    .padStart(2, "0"),
              }}
            >
              {edit?.(k, values[k]) ?? values[k]}
            </Tag>
          );
        })}
      </div>
    );
  };
  const overlay = placements.some(
    (k) => ["top", "middle", "bottom"].includes(design[k]) && values[k],
  );
  return (
    <div
      style={{ backgroundColor: theme?.[2] }}
      className="mx-auto w-full min-w-0 overflow-hidden bg-white text-center text-slate-900 [overflow-wrap:anywhere]"
    >
      {zone("above")}
      <div
        className={
          overlay
            ? "relative isolate grid w-full grid-rows-[1fr_auto_1fr] text-white"
            : ""
        }
        style={{
          minHeight: overlay
            ? theme
              ? "min(50vw,15rem)"
              : "min(100vw,28rem)"
            : undefined,
        }}
      >
        <img
          className={
            overlay ? "absolute inset-0 -z-20 size-full object-cover" : "w-full"
          }
          alt=""
          src={src}
        />
        {overlay && (
          <>
            {!theme && <div className="absolute inset-0 -z-10 bg-black/45" />}
            <div>{zone("top")}</div>
            <div>{zone("middle")}</div>
            <div className="self-end">{zone("bottom")}</div>
          </>
        )}
      </div>
      {zone("below")}
      {author && <p className="py-2 text-sm">執筆　{author}</p>}
    </div>
  );
}
