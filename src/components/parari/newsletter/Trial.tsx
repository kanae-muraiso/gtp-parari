"use client";
import { useRef, useState, useEffect } from "react";
import { Launch } from "./Launch";
import { photo } from "./photo";
import css from "./trial.module.css";

const paths = [
  {
    name: "見本から作る",
    href: "/newsletter/try",
    steps: ["完成見本を読む", "見本を選んで書き換える"],
  },
  {
    name: "テンプレートから作る",
    href: "/newsletter/try1",
    steps: ["業種を選ぶ", "記事構成・表紙画を選ぶ"],
  },
  {
    name: "白紙から作る",
    href: "/newsletter/try2",
    steps: ["白紙を開く", "記事や画像を自由に追加"],
  },
  {
    name: "質問に答えて作る",
    href: "/newsletter/try3",
    steps: ["読者・発行者・誌名・料金を設定", "記事構成・表紙・配色を選ぶ"],
  },
] as const;

export function Trial({ entry }: { entry: 0 | 1 | 2 | 3 }) {
  const [message, set] = useState(""),
    [busy, wait] = useState(false);
  const guide = useRef<HTMLDialogElement>(null),
    header = useRef<HTMLElement>(null);
  const show = () => guide.current?.showModal();
  useEffect(() => {
    const el = header.current!;
    const resize = new ResizeObserver(() =>
      el.parentElement?.style.setProperty(
        "--letter-height",
        "calc(100dvh - " + el.offsetHeight + "px)",
      ),
    );
    resize.observe(el);
    return () => resize.disconnect();
  }, []);
  return (
    <main className={css.trial}>
      <header ref={header} className={css.head}>
        <div className={css.top}>
          <span>PARARI　/　NEWSLETTER</span>
          <button onClick={show} aria-haspopup="dialog">
            作成のフローチャートを見る
          </button>
        </div>
        <div className={css.row}>
          <h1>{paths[entry].name}</h1>
          <nav aria-label="ほかの作り方" inert={busy}>
            {paths.map((p, i) =>
              i === entry ? null : (
                <a href={p.href} key={p.href}>
                  {p.name.slice(0, -4)}
                  <wbr />
                  {p.name.slice(-4)}
                </a>
              ),
            )}
          </nav>
        </div>
        <p role="status">
          {message ||
            (busy
              ? "画像を準備中…"
              : "試用版　作り方ごとにこのブラウザに保存・発行なし")}
        </p>
      </header>
      <dialog ref={guide} className={css.guide} aria-labelledby="flow">
        <div className={css.top}>
          <h2 id="flow">作成のフローチャート</h2>
          <button onClick={() => guide.current?.close()}>閉じる ×</button>
        </div>
        <p>
          見本・テンプレート・白紙はデザインから、質問は発行設定から始めます。
        </p>
        <ol className={css.lanes}>
          {paths.map((p, i) => (
            <li key={p.href} aria-current={entry === i ? "page" : undefined}>
              <strong>
                {p.name}
                {entry === i && <small>現在の入口</small>}
              </strong>
              {p.steps.map((step) => (
                <span key={step}>{step}</span>
              ))}
            </li>
          ))}
        </ol>
        <div className={css.join}>
          <b>執筆・デザイン</b>
          <span>
            基本設定 → 表紙 → 目次 → 記事 → デザイン。どこからでも編集できます。
          </span>
          <b>プレビューで見本・無料購読・有料購読を確認</b>
        </div>
        <p>
          「通常のエディタで続きを書く」で、ログイン後に非公開のBOOKとPAGEとして保存できます。保存だけでは発行されません。
        </p>
        <p>
          上のボタンで作り方を替えても、原稿と設定は移動前の入口に残ります。各入口に下書きは1件ずつ。別の見本で置き換えると、その入口の下書きだけが入れ替わります。
        </p>
      </dialog>
      <div inert={busy}>
        <Launch
          owner="trial"
          trial={{ entry, show }}
          data={{
            invites: [],
            organizations: [],
            book: null,
            issues: [],
            subscribers: 0,
          }}
          photo={async (file, done, cover) => {
            wait(true);
            set("");
            try {
              done(await photo(file, cover));
            } catch (e) {
              set(e.message);
            } finally {
              wait(false);
            }
          }}
        />
      </div>
    </main>
  );
}
