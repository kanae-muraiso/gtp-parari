"use client";
import { useState, useRef } from "react";
import { editionView, type Edition } from "@/lib/parari/newsletter/edition";
import { genres, samples } from "./sampleIssues";
import { Cover } from "./Cover";
import { EditionBody } from "./EditionBody";
import { looks } from "./paper";
import css from "./gallery.module.css";
const tiers = [
  ["sample", "見本"],
  ["free", "無料購読"],
  ["paid", "有料購読"],
] as const;
function front(item: (typeof samples)[number]) {
  return (
    <Cover
      design={item.draft.design}
      book={item}
      src={item.draft.cover}
      feature={item.feature}
      number={1}
    />
  );
}
export function SampleGallery({
  pick,
  start,
  resume,
  title,
}: {
  pick: (issue: (typeof samples)[number]) => void;
  start: (n: number) => void;
  resume?: () => void;
  title: string;
}) {
  const [filter, choose] = useState("すべて"),
    [item, open] = useState<(typeof samples)[number]>(),
    [tier, setTier] = useState<Edition>("sample");
  const previous = useRef(0);
  if (item) {
    const { design, panels } = item.draft;
    const view = editionView(panels, tier, false, true);
    const [, ink, paper] = looks[design.theme ?? 0];
    const read = (next: Edition, anchor?: number) => {
      setTier(next);
      if (anchor === undefined) window.scrollTo(0, 0);
      else
        requestAnimationFrame(() =>
          document.getElementById("issue-heading-" + anchor)?.scrollIntoView(),
        );
    };
    return (
      <div className={css.reader}>
        <div className={css.bar}>
          <button
            onClick={() => {
              open(undefined);
              requestAnimationFrame(() => window.scrollTo(0, previous.current));
            }}
          >
            ‹ 一覧に戻る
          </button>
          <div>
            {tiers.map(([id, label]) => (
              <button
                key={id}
                aria-pressed={tier === id}
                onClick={() => read(id)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        <p className={css.notice}>
          架空の創刊号です。購読登録や料金は発生しません。
        </p>
        <div className={css.sheet} style={{ background: paper, color: ink }}>
          {front(item)}
          <div className={css.body}>
            <EditionBody
              design={design}
              style={design.article}
              blocks={view.blocks}
              toc={view.toc}
            />
            {tier !== "paid" && (
              <div className={css.more}>
                {tier === "sample" && (
                  <button id="subscribe" onClick={() => read("free", 1)}>
                    無料購読版を読む
                  </button>
                )}
                <button id="upgrade" onClick={() => read("paid", 2)}>
                  有料購読版を読む
                </button>
              </div>
            )}
          </div>
        </div>
        <div className={css.dock}>
          <button className={css.primary} onClick={() => pick(item)}>
            この見本から作る →
          </button>
        </div>
      </div>
    );
  }
  return (
    <div className={css.gallery}>
      <header>
        <div>
          <small>PARARI　 /　 NEWSLETTER</small>
          <h1>見本から作る</h1>
          <p>
            気になる表紙を開いて、まずはひと読み。誌名も記事も、あとから自由に変えられます。
          </p>
        </div>
        {resume && (
          <button className={css.primary} onClick={resume}>
            続きを開く　{title || "無題"} →
          </button>
        )}
      </header>
      <div className={css.routes}>
        {(
          [
            [10, "テンプレートから作る", "業種 → 記事構成 → 表紙画"],
            [9, "白紙から作る", "自由に記事や画像を追加"],
            [1, "質問に答えて作る", "読者・発行者・誌名・料金から設定"],
          ] as const
        ).map(([n, label, desc]) => (
          <button key={n} onClick={() => start(n)}>
            {label.slice(0, -4)}
            <wbr />
            {label.slice(-4)}
            <small>{desc}</small>
          </button>
        ))}
      </div>
      <p className={css.tip}>
        見本・テンプレート・白紙から始めると、発行の設定はあとで行えます。
      </p>
      <div className={css.filters}>
        {["すべて", ...genres].map((g) => (
          <button key={g} aria-pressed={g === filter} onClick={() => choose(g)}>
            {g}
            {g === "すべて" ? " " + samples.length : ""}
          </button>
        ))}
      </div>
      <div className={css.grid}>
        {samples
          .filter((s) => filter === "すべて" || s.genre === filter)
          .map((s) => (
            <button
              key={s.title}
              aria-label={s.title + "を読む"}
              onClick={() => {
                previous.current = window.scrollY;
                open(s);
                setTier("sample");
                window.scrollTo(0, 0);
              }}
            >
              <div
                className={css.paper}
                style={{ background: looks[s.draft.design.theme ?? 0][2] }}
              >
                {front(s)}
              </div>
              <div className={css.label}>
                <span>{s.genre}</span>
                {s.feature}
              </div>
            </button>
          ))}
      </div>
    </div>
  );
}
