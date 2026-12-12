"use client";
import { useRef, useState } from "react";
import { RichTextField } from "@/components/parari/panels/richText/RichTextField";
import {
  type Panel,
  type Target,
  validLink,
} from "@/lib/parari/newsletter/edition";
import { secondary } from "./client";

const input = "w-full min-w-0 rounded-lg border bg-white p-2 text-base";
const names = {
  headline: "見出し",
  text: "本文",
  button: "ボタン",
  image: "画像",
};
const labels = { common: "共通", general: "一般用", customer: "顧客用" };
export function PanelEditor({
  panels,
  onChange,
  chooseImage,
}: {
  panels: Panel[];
  onChange: (v: Panel[]) => void;
  chooseImage: (file: File, done: (src: string) => void) => void;
}) {
  const ids = useRef(panels.map((_, i) => i)),
    serial = useRef(panels.length);
  function add(p: Panel) {
    ids.current.push(serial.current++);
    onChange([...panels, p]);
  }
  function move(i: number, to: number) {
    const next = [...panels];
    next.splice(to, 0, ...next.splice(i, 1));
    ids.current.splice(to, 0, ...ids.current.splice(i, 1));
    onChange(next);
  }
  const [filter, filterBy] = useState<"all" | "general" | "customer">("all");
  const filtered = filter !== "all";
  let target: Target = "common";
  return (
    <div className="space-y-3">
      <p className="text-sm text-slate-600">
        最初の見出しまでは共通です。掲載先は次の見出しまで続きます。見出しを移動・削除すると、後続パネルの掲載先が変わります。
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
      {panels.map((p, i) => {
        if (p.kind === "headline") target = p.target;
        if (filtered && target !== "common" && target !== filter) return null;
        const patch = (change: Partial<Panel>) =>
          onChange(
            panels.map((v, j) =>
              j === i ? ({ ...v, ...change } as Panel) : v,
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
                {i + 1}　{names[p.kind]}　
                <span
                  className={
                    target === "customer" ? "text-amber-800" : "text-blue-800"
                  }
                >
                  {labels[target]}
                </span>
              </b>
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
            {p.kind === "headline" ? (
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
                {p.toc && (
                  <small>
                    目次に掲載した見出しは、未購読者にも表示されます。
                  </small>
                )}
              </>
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
                    accept="image/jpeg,image/png,image/webp"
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
      <fieldset
        disabled={filtered || panels.length >= 100}
        className="flex flex-wrap gap-2"
      >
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
        <button
          className={secondary}
          onClick={() => add({ kind: "text", text: "" })}
        >
          ＋ 本文
        </button>
        <button
          className={secondary}
          disabled={panels.filter((p) => p.kind === "image").length >= 6}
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
      </fieldset>
      <small>
        本文は合計2万字、画像は6枚まで。専用見出しを使うと、目次には掲載を選んだ見出しだけが入ります。
      </small>
    </div>
  );
}
