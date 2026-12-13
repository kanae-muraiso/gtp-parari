import { looks } from "./paper";
import {
  type CoverDesign,
  type CoverKey,
  type LetterStyle,
  zones,
  placements,
  standard,
  articleStyles,
} from "@/lib/parari/newsletter/edition";
import type { Book } from "./client";

const presets: CoverDesign[] = [
  { ...standard, feature: "bottom", publisher: "bottom" },
  standard,
  { ...standard, issue: "above", feature: "bottom" },
  { ...standard, title: "above", issue: "above" },
  {
    ...standard,
    title: "above",
    issue: "below",
    feature: "middle",
    publisher: "above",
  },
];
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
function fontFor(d: CoverDesign, k: CoverKey): LetterStyle {
  const onPhoto = ["top", "middle", "bottom"].includes(d[k]);
  const large = k === "title" || k === "feature";
  const theme = looks[d.theme];
  if (theme && !d.lettering?.[k])
    return {
      align: "center",
      size: k === "title" ? 26 : k === "feature" ? 22 : 12,
      serif: large && theme[3],
      bold: large,
      shadow: false,
      ink: theme[1],
      paper: theme[2],
      opacity: onPhoto ? 87 : 0,
    };
  return (
    d.lettering?.[k] ?? {
      align: "center",
      size: k === "title" ? 30 : k === "feature" ? 24 : 14,
      serif: large,
      bold: large,
      shadow: false,
      ink: onPhoto ? "#ffffff" : "#152539",
      paper: onPhoto ? "#000000" : "#ffffff",
      opacity: 0,
    }
  );
}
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
      <div className="flex flex-wrap gap-2">
        {presets.map((p, i) => (
          <button
            type="button"
            key={i}
            className="rounded-lg border px-3 py-2 text-sm aria-pressed:bg-slate-800 aria-pressed:text-white"
            aria-pressed={placements.every((k) => p[k] === value[k])}
            onClick={() => change({ ...value, ...p, article: value.article })}
          >
            {
              [
                "A すべて重ねる",
                "B 特集は下",
                "C 号数は上",
                "D すべて外",
                "E 特集を中央に",
              ][i]
            }
          </button>
        ))}
      </div>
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
                      大きさ {font.size}px{" "}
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
  const theme = looks[design.theme];
  const date = new Intl.DateTimeFormat("ja-JP", {
    dateStyle: "long",
    timeZone: "Asia/Tokyo",
  }).format(published ? new Date(published) : new Date());
  const values = {
    title: book.title,
    feature,
    issue: proof
      ? "テスト版"
      : (published ? "" : "発行日見本　") + date + "　 第" + number + "号",
    publisher: book.publisher,
  };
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
