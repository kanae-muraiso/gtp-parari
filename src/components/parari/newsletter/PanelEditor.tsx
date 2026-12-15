"use client";
import { ArticlePicker, ArticlePanelEditor } from "./ArticlePanels";
import { photoAccept } from "./photo";
import { useRef, useState } from "react";
import { RichTextField } from "@/components/parari/panels/richText/RichTextField";
import {
  type Panel,
  editions,
  type Leaf,
  type Article,
  panelCount,
  type Target,
  validLink,
} from "@/lib/parari/newsletter/edition";
import { ArticleBody } from "./EditionBody";
import { sectionOf } from "./sections";
import { secondary } from "./client";

const input = "w-full min-w-0 rounded-lg border bg-white p-2 text-base";
const names = {
  page: "PAGEパネル",
  article: "記事",
  headline: "見出し",
  text: "本文",
  button: "ボタン",
  image: "画像",
};
const labels = { common: "共通", general: "一般用", customer: "顧客用" };
export function articleTemplate(title = ""): Article {
  return {
    kind: "article",
    title,
    author: "",
    category: "",
    subtitle: "",
    lead: "",
    visible: true,
    toc: true,
    target: "common",
    children: [{ kind: "text", text: "" }],
  };
}
export function PanelEditor({
  panels,
  onChange,
  chooseImage,
  only,
  nested = false,
  style = "after",
  remaining = 100 - panelCount(panels),
  imagesLeft = 6 -
    panels.reduce(
      (n, p) =>
        n +
        (p.kind === "image"
          ? 1
          : p.kind === "article"
            ? p.children.filter((v) => v.kind === "image").length
            : 0),
      0,
    ),
  inherited = "common",
  locked = false,
}: {
  panels: Panel[];
  only?: (p: Panel, i: number) => boolean;
  nested?: boolean;
  style?: import("@/lib/parari/newsletter/edition").CoverDesign["article"];
  remaining?: number;
  imagesLeft?: number;
  inherited?: Target;
  locked?: boolean;
  onChange: (v: Panel[]) => void;
  chooseImage: (file: File, done: (src: string) => void) => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const ids = useRef(panels.map((_, i) => i)),
    serial = useRef(panels.length);
  while (ids.current.length < panels.length) ids.current.push(serial.current++);
  function add(p: Panel) {
    ids.current.push(serial.current++);
    onChange([...panels, p]);
    if (p.kind === "article")
      requestAnimationFrame(() =>
        container.current
          ?.querySelector<HTMLInputElement>(
            '[data-article="' + ids.current.at(-1) + '"]',
          )
          ?.focus(),
      );
  }
  function move(i: number, to: number) {
    const next = [...panels];
    next.splice(to, 0, ...next.splice(i, 1));
    ids.current.splice(to, 0, ...ids.current.splice(i, 1));
    onChange(next);
  }
  const [filter, filterBy] = useState<"all" | "general" | "customer">("all");
  const filtered = locked || filter !== "all";
  const [fold, setFold] = useState<number[]>([]);
  let range: Target = inherited;
  return (
    <div ref={container} className="space-y-3">
      {!nested && !only && (
        <>
          <p className="text-sm text-slate-600">
            記事の掲載先はその中だけに適用されます。単独の見出しは次の見出しまで記事以外の掲載先を指定します。
          </p>
          <div className="flex flex-wrap gap-2">
            {(["all", "general", "customer"] as const).map((k) => (
              <button
                key={k}
                aria-pressed={filter === k}
                className={
                  secondary +
                  " aria-pressed:border-blue-700 aria-pressed:text-blue-800"
                }
                onClick={() => filterBy(k)}
              >
                {k === "all" ? "すべて" : labels[k]}
              </button>
            ))}
          </div>
          {filtered && (
            <p className="text-sm">
              共通部分の編集は両方に反映されます。構成や掲載先を変更するときは「すべて」に戻してください。
            </p>
          )}
        </>
      )}
      {panels.map((p, i) => {
        if (p.kind === "headline") range = p.target;
        if (only && !only(p, i)) return null;
        const target = p.kind === "article" ? p.target : range;
        const id = ids.current[i];
        if (filter !== "all" && target !== "common" && target !== filter)
          return null;
        const patch = (change: Partial<Panel>) =>
          onChange(
            panels.map((v, j) =>
              j === i
                ? ({
                    ...v,
                    ...(v.kind === "article" ? { role: sectionOf(v) } : {}),
                    ...change,
                  } as Panel)
                : v,
            ),
          );
        return (
          <div
            key={ids.current[i]}
            className={
              "space-y-3 rounded-xl border p-3 " +
              (p.kind === "headline"
                ? "border-blue-200 bg-blue-50"
                : "bg-white")
            }
          >
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <b className="mr-auto">
                {i + 1}　
                {p.kind === "page"
                  ? (p.ssot?.match(/^\[([A-Z_]+)/)?.[1] ?? names.page)
                  : names[p.kind]}
                　
                <span
                  className={
                    target === "customer" ? "text-amber-800" : "text-blue-800"
                  }
                >
                  {labels[target]}
                </span>
              </b>
              {p.kind === "article" && (
                <>
                  <button
                    className={secondary}
                    aria-expanded={!fold.includes(id)}
                    onClick={() =>
                      setFold(
                        fold.includes(id)
                          ? fold.filter((v) => v !== id)
                          : [...fold, id],
                      )
                    }
                  >
                    {fold.includes(id) ? "展開" : "折りたたむ"}
                  </button>
                  <button
                    className={secondary}
                    disabled={
                      filtered ||
                      remaining < 1 + p.children.length ||
                      imagesLeft <
                        p.children.filter((v) => v.kind === "image").length
                    }
                    onClick={() => {
                      const next = [...panels];
                      next.splice(i + 1, 0, structuredClone(p));
                      ids.current.splice(i + 1, 0, serial.current++);
                      onChange(next);
                    }}
                  >
                    複製
                  </button>
                </>
              )}
              <button
                className={secondary}
                aria-label="上へ"
                disabled={filtered || !i}
                onClick={() => move(i, i - 1)}
              >
                ↑
              </button>
              <button
                className={secondary}
                aria-label="下へ"
                disabled={filtered || i === panels.length - 1}
                onClick={() => move(i, i + 1)}
              >
                ↓
              </button>
              <button
                className={secondary}
                disabled={filtered}
                onClick={() => {
                  if (
                    confirm(
                      p.kind === "headline"
                        ? "見出しを削除すると、次の見出しまで直前の掲載先を引き継ぎます。削除しますか？"
                        : p.kind === "article"
                          ? "記事とその中のパネルをすべて削除しますか？"
                          : "パネルを削除しますか？",
                    )
                  ) {
                    ids.current.splice(i, 1);
                    onChange(panels.filter((_, j) => i !== j));
                  }
                }}
              >
                削除
              </button>
            </div>
            {p.kind === "article" && fold.includes(id) ? (
              <p className="break-words font-bold">{p.title || "無題の記事"}</p>
            ) : p.kind === "article" || p.kind === "headline" ? (
              <>
                <select
                  disabled={filtered}
                  aria-label="掲載先"
                  className={input}
                  value={p.target}
                  onChange={(e) => patch({ target: e.target.value as Target })}
                >
                  {Object.entries(labels).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
                <input
                  className={input + " font-bold"}
                  aria-label="見出し"
                  data-article={p.kind === "article" ? id : undefined}
                  placeholder="見出し"
                  maxLength={120}
                  value={p.title}
                  onChange={(e) => patch({ title: e.target.value })}
                />
                <input
                  className={input}
                  aria-label="見出しの執筆者"
                  placeholder="執筆者（任意）"
                  maxLength={100}
                  value={p.author}
                  onChange={(e) => patch({ author: e.target.value })}
                />
                <div className="flex flex-wrap gap-4 text-sm">
                  <label>
                    <input
                      type="checkbox"
                      checked={p.visible}
                      onChange={(e) => patch({ visible: e.target.checked })}
                    />{" "}
                    誌面に表示
                  </label>
                  <label>
                    <input
                      type="checkbox"
                      checked={p.toc}
                      onChange={(e) => patch({ toc: e.target.checked })}
                    />{" "}
                    目次に掲載
                  </label>
                </div>
                {p.kind === "article" && (
                  <>
                    <fieldset className="rounded-lg border bg-slate-50 p-3 text-sm">
                      <legend className="font-semibold">
                        この記事を載せる版
                      </legend>
                      <label className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={!!p.editions}
                          onChange={(e) =>
                            patch({
                              editions: e.target.checked
                                ? ["free", "paid"]
                                : undefined,
                            })
                          }
                        />
                        記事ごとに指定
                      </label>
                      {p.editions ? (
                        <>
                          <div className="my-2 flex flex-wrap gap-3">
                            {editions.map((edition, i) => {
                              const checked = p.editions.includes(edition);
                              return (
                                <label
                                  key={edition}
                                  className="flex items-center gap-1"
                                >
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    disabled={
                                      checked && p.editions.length === 1
                                    }
                                    onChange={() =>
                                      patch({
                                        editions: checked
                                          ? p.editions.filter(
                                              (e) => e !== edition,
                                            )
                                          : [...p.editions, edition],
                                      })
                                    }
                                  />
                                  {["見本", "無料購読", "有料購読"][i]}
                                </label>
                              );
                            })}
                          </div>
                          <small>
                            複数選択可。見本は一般誌の最新号のみ。目次に掲載すると、本文を読めない方にも購読後に読める記事の見出しを表示します。
                          </small>
                        </>
                      ) : (
                        <small>
                          誌の公開設定に従います。無料・有料の購読者が読めます。
                        </small>
                      )}
                    </fieldset>
                    {(["category", "subtitle", "lead"] as const).map((k, j) => (
                      <input
                        key={k}
                        className={input}
                        placeholder={
                          [
                            "カテゴリー（任意）",
                            "サブタイトル（任意）",
                            "リード文（任意）",
                          ][j]
                        }
                        maxLength={[60, 160, 600][j]}
                        value={p[k]}
                        onChange={(e) => patch({ [k]: e.target.value })}
                      />
                    ))}
                    {style !== "plain" && p.children[0]?.kind !== "image" && (
                      <label className="block cursor-pointer rounded-lg border border-dashed bg-slate-50 py-7 text-center text-sm">
                        ＋ 記事の冒頭画像（任意）
                        <input
                          className="sr-only"
                          type="file"
                          accept={photoAccept}
                          disabled={filtered || imagesLeft < 1 || remaining < 1}
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            e.target.value = "";
                            if (f)
                              chooseImage(f, (src) =>
                                patch({
                                  children: [
                                    { kind: "image", src, alt: "" },
                                    ...p.children,
                                  ],
                                }),
                              );
                          }}
                        />
                      </label>
                    )}
                    <details>
                      <summary className="cursor-pointer text-sm">
                        この記事の仕上がり
                      </summary>
                      <ArticleBody article={p} style={style} />
                    </details>
                    <PanelEditor
                      key={p.children.length}
                      nested
                      locked={filtered}
                      inherited={target}
                      remaining={remaining}
                      imagesLeft={imagesLeft}
                      panels={p.children}
                      chooseImage={chooseImage}
                      onChange={(children) =>
                        patch({ children: children as Leaf[] })
                      }
                    />
                  </>
                )}
                {p.toc && (
                  <small>
                    目次に掲載した見出しは、未購読者にも表示されます。
                  </small>
                )}
              </>
            ) : p.kind === "page" ? (
              <ArticlePanelEditor
                panel={p}
                change={(ssot) =>
                  ssot.trim()
                    ? patch({ ssot })
                    : onChange(panels.filter((_, j) => j !== i))
                }
              />
            ) : p.kind === "text" ? (
              <RichTextField
                quiet
                quietToolbar
                minHeightClassName="min-h-24"
                value={p.text}
                placeholder="本文を入力"
                panelizeActions={[]}
                onChange={(text) => patch({ text })}
              />
            ) : p.kind === "button" ? (
              <>
                <input
                  className={input}
                  placeholder="ボタンの文字"
                  maxLength={100}
                  value={p.label}
                  onChange={(e) => patch({ label: e.target.value })}
                />
                <input
                  className={input}
                  placeholder="https://"
                  type="url"
                  maxLength={1500}
                  value={p.url}
                  onChange={(e) => patch({ url: e.target.value })}
                />
                {p.url && !validLink(p.url) && (
                  <small>http または https のURLを入力してください。</small>
                )}
              </>
            ) : (
              <>
                {p.src && <img src={p.src} alt={p.alt} className="w-full" />}
                <label className="block text-sm">
                  画像を選択（中央を横長に切り抜き）
                  <input
                    className="block w-full"
                    type="file"
                    accept={photoAccept}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = "";
                      if (f) chooseImage(f, (src) => patch({ src }));
                    }}
                  />
                </label>
                <input
                  className={input}
                  placeholder="代替テキスト"
                  maxLength={160}
                  value={p.alt}
                  onChange={(e) => patch({ alt: e.target.value })}
                />
              </>
            )}
          </div>
        );
      })}
      {!only && (
        <fieldset
          disabled={filtered || remaining < 1}
          className="flex flex-wrap gap-2"
        >
          {!nested && !only && (
            <>
              <button
                className={secondary + " font-bold"}
                disabled={remaining < 2}
                onClick={() => add(articleTemplate())}
              >
                ＋ 記事
              </button>
              <button
                className={secondary}
                onClick={() =>
                  add({
                    kind: "headline",
                    visible: true,
                    toc: true,
                    target: "common",
                    author: "",
                    title: "",
                  })
                }
              >
                ＋ 見出し
              </button>
            </>
          )}
          <button
            className={secondary}
            onClick={() => add({ kind: "text", text: "" })}
          >
            ＋ 本文
          </button>
          <button
            className={secondary}
            disabled={imagesLeft <= 0}
            onClick={() => add({ kind: "image", src: "", alt: "" })}
          >
            ＋ 画像
          </button>
          <button
            className={secondary}
            onClick={() => add({ kind: "button", url: "", label: "" })}
          >
            ＋ ボタン
          </button>
          {nested && <ArticlePicker add={add} />}
        </fieldset>
      )}
      {!nested && !only && (
        <small>
          本文は合計2万字、画像は6枚まで。専用見出しを使うと、目次には掲載を選んだ見出しだけが入ります。
        </small>
      )}
    </div>
  );
}
