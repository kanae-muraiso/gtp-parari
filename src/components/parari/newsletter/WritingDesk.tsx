"use client";
import { photoAccept } from "./photo";
import { useState, useRef, useLayoutEffect, type ReactNode } from "react";
import { RichTextField } from "@/components/parari/panels/richText/RichTextField";
import {
  lake,
  retro,
  standard,
  layout,
  selectPanels,
  panelCount,
  type Draft,
  type Panel,
  type Leaf,
  type Destination,
} from "@/lib/parari/newsletter/edition";
import { ShareImage } from "./ShareImage";
import { issueLabel } from "./coverStyle";
import { Cover, CoverSettings } from "./Cover";
import { EditionBody, ArticleBody, isOpening } from "./EditionBody";
import { PanelEditor } from "./PanelEditor";
import { article, covers, looks } from "./paper";
import css from "./desk.module.css";

export type Update = (v: Partial<Draft>) => void;
export type PickPhoto = (
  f: File,
  done: (s: string) => void,
  cover?: boolean,
) => void;
type Identity = { title: string; publisher: string; last_number: number };
function Line({
  text,
  label,
  change,
  max = 120,
}: {
  text: string;
  label: string;
  change: (s: string) => void;
  max?: number;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const node = ref.current;
    function size() {
      node.style.height = "0px";
      node.style.height = node.scrollHeight + "px";
    }
    size();
    const obs = new ResizeObserver(() => {
      if (node.scrollHeight > node.clientHeight) size();
    });
    obs.observe(node);
    return () => obs.disconnect();
  }, [text]);
  return (
    <textarea
      className={css.line}
      rows={1}
      ref={ref}
      value={text}
      aria-label={label}
      placeholder={label}
      maxLength={max}
      onChange={(e) => change(e.target.value.replace(/[\r\n]+/g, " "))}
      onKeyDown={(e) => {
        if (e.key === "Enter" && !e.nativeEvent.isComposing) e.preventDefault();
      }}
    />
  );
}
const posters = [
  "海辺の読書",
  "春のローカル線",
  "南の島の朝",
  "夕暮れの港町",
  "森の中の小さな書斎",
  "パリの街角のカフェ",
  "雪山と暖炉のある山荘",
  "ニューヨークの朝",
];
export function CoverChoices({
  draft,
  update,
  photo,
  styles = false,
}: {
  draft: Draft;
  update: Update;
  photo: PickPhoto;
  styles?: boolean;
}) {
  const design = draft.design ?? standard;
  const [blue, setBlue] = useState(draft.cover.startsWith("/newsletter/lake/"));
  const art = blue ? lake : retro;
  const [undo, previous] = useState("");
  function image(src: string) {
    previous(draft.cover);
    update({ cover: src });
  }
  if (styles)
    return (
      <div className={css.options}>
        {looks.map(([name, ink, paper, serif], theme) => (
          <button
            type="button"
            key={name}
            aria-pressed={theme === design.theme}
            style={{
              color: ink,
              background: paper,
              fontFamily: serif ? "serif" : "sans-serif",
            }}
            onClick={() => update({ design: { ...design, theme } })}
          >
            {name}
          </button>
        ))}
      </div>
    );
  return (
    <>
      <div className={css.options}>
        {covers.map((d, i) => (
          <button
            type="button"
            key={i}
            aria-pressed={(
              ["title", "issue", "feature", "publisher"] as const
            ).every((k) => d[k] === design[k])}
            onClick={() =>
              update({
                design: {
                  ...design,
                  ...d,
                  order: d.order,
                  theme: design.theme ?? 1,
                },
              })
            }
          >
            {
              [
                "A 全て重ねる",
                "B 特集は下",
                "C 号数は上",
                "D 全て外",
                "E 特集を中央",
              ][i]
            }
          </button>
        ))}
      </div>
      <div className={css.options}>
        <button
          type="button"
          aria-pressed={!blue}
          onClick={() => setBlue(false)}
        >
          レトロポスター
        </button>
        <button type="button" aria-pressed={blue} onClick={() => setBlue(true)}>
          青い線画
        </button>
      </div>
      <div className={css.images}>
        {Array.from({ length: 8 }, (_, i) => (
          <button
            key={i}
            aria-label={blue ? "線画 " + (i + 1) : posters[i]}
            title={blue ? "線画 " + (i + 1) : posters[i]}
            aria-pressed={draft.cover === art(i)}
            onClick={() => image(art(i))}
          >
            <img src={art(i)} alt="" />
          </button>
        ))}
      </div>
      <div className={css.row}>
        <label className={css.file}>
          写真を選ぶ
          <input
            type="file"
            accept={photoAccept}
            className="sr-only"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) photo(f, image, true);
            }}
          />
        </label>
        <button
          onClick={() =>
            image(
              art(
                Array.from({ length: 8 }, (_, i) => i)
                  .filter((i) => art(i) !== draft.cover)
                  .sort(() => Math.random() - 0.5)[0],
              ),
            )
          }
        >
          おまかせ
        </button>
        {undo && (
          <button
            onClick={() => {
              setBlue(undo.startsWith("/newsletter/lake/"));
              update({ cover: undo });
              previous("");
            }}
          >
            元に戻す
          </button>
        )}
      </div>
    </>
  );
}
function Text({ text, change }: { text: string; change: (s: string) => void }) {
  return (
    <RichTextField
      quiet
      quietToolbar
      writingRunway
      minHeightClassName="min-h-12"
      value={text}
      placeholder="ここから本文を書く"
      onChange={change}
    />
  );
}
function Pages({
  list,
  update,
  style,
  photo,
}: {
  list: Panel[];
  update: (p: Panel[]) => void;
  style: NonNullable<Draft["design"]>["article"];
  photo: PickPhoto;
}) {
  const [menu, setMenu] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const count = panelCount(list);
  function add(to: number, kind: string) {
    const a = article();
    if (kind === "画像つき")
      a.children.unshift({ kind: "image", src: "", alt: "" });
    if (kind === "募集案内") {
      a.title = "募集のご案内";
      a.children.push({ kind: "button", url: "", label: "申し込む" });
    }
    if (kind === "編集後記") {
      a.title = kind;
      a.toc = false;
    }
    const next = list.slice();
    next.splice(to, 0, a);
    update(next);
    setMenu(false);
    requestAnimationFrame(() =>
      root.current
        ?.querySelectorAll<HTMLElement>("[data-entry]")
        [to]?.querySelector("textarea")
        ?.focus(),
    );
  }
  function leaf(p: Leaf, patch: (p: Leaf) => void) {
    if (p.kind === "text")
      return <Text text={p.text} change={(text) => patch({ ...p, text })} />;
    if (p.kind === "image")
      return (
        <label className={css.file}>
          {p.src ? <img src={p.src} alt={p.alt} /> : "＋ 写真を選ぶ"}
          <input
            className="sr-only"
            type="file"
            accept={photoAccept}
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) photo(f, (src) => patch({ ...p, src }));
            }}
          />
        </label>
      );
    return (
      <div className={css.inputs}>
        <input
          aria-label="ボタンの文字"
          placeholder="ボタンの文字"
          value={p.label}
          onChange={(e) => patch({ ...p, label: e.target.value })}
        />
        <input
          aria-label="リンク先"
          placeholder="https://"
          value={p.url}
          onChange={(e) => patch({ ...p, url: e.target.value })}
        />
      </div>
    );
  }
  const { toc } = layout(list);
  let anchor = 0;
  const entries = list.map((p, i) => {
    const patch = (next: Panel) =>
      update(list.map((x, j) => (i === j ? next : x)));
    const head = p.kind === "article" || p.kind === "headline";
    const edit = head ? (
      <Line
        label="見出し"
        text={p.title}
        change={(title) => patch({ ...p, title })}
      />
    ) : null;
    return (
      <section
        key={i}
        data-entry=""
        data-index={head && p.toc ? anchor++ : undefined}
        style={{ scrollMarginTop: 90 }}
      >
        {head && p.target !== "common" && (
          <small>{p.target === "general" ? "一般用" : "顧客用"}</small>
        )}
        {p.kind === "article" ? (
          <>
            {!p.visible && (
              <details>
                <summary>非表示の見出し</summary>
                {edit}
              </details>
            )}
            <ArticleBody
              article={p}
              style={style}
              editTitle={edit}
              editBody={
                <>
                  {p.children.map((c, j) =>
                    j === 0 &&
                    c.kind === "image" &&
                    c.src &&
                    style !== "plain" ? null : (
                      <div key={j}>
                        {leaf(c, (next) =>
                          patch({
                            ...p,
                            children: p.children.map((v, k) =>
                              j === k ? next : v,
                            ),
                          }),
                        )}
                      </div>
                    ),
                  )}
                </>
              }
            />
            <details className={css.insert}>
              <summary>＋ 記事内に追加</summary>
              <div className={css.options}>
                {(["text", "image", "button"] as const).map((kind, j) => (
                  <button
                    key={kind}
                    disabled={
                      count >= 100 ||
                      (kind === "image" &&
                        list
                          .flatMap((x) =>
                            x.kind === "article" ? x.children : [x],
                          )
                          .filter((x) => x.kind === "image").length >= 6)
                    }
                    onClick={(e) => {
                      e.currentTarget.closest("details").open = false;
                      const item: Leaf =
                        kind === "text"
                          ? { kind, text: "" }
                          : kind === "image"
                            ? { kind, src: "", alt: "" }
                            : { kind, label: "", url: "" };
                      patch({ ...p, children: [...p.children, item] });
                    }}
                  >
                    {["本文", "画像", "ボタン"][j]}
                  </button>
                ))}
              </div>
            </details>
          </>
        ) : p.kind === "headline" ? (
          <h2>{edit}</h2>
        ) : (
          leaf(p, patch)
        )}
      </section>
    );
  });
  const opening = isOpening(list[0]);
  return (
    <div ref={root}>
      {opening && entries[0]}
      {!!toc.length && (
        <nav className={css.contents}>
          今号の目次
          {toc.map((h, i) => (
            <button
              key={i}
              onClick={() =>
                root.current
                  ?.querySelectorAll<HTMLElement>("[data-index]")
                  [i]?.scrollIntoView({ block: "start" })
              }
            >
              <em>{String(i + 1).padStart(2, "0")}</em>
              {h.title || "見出しを入力"}
            </button>
          ))}
        </nav>
      )}
      {opening ? entries.slice(1) : entries}
      <button className={css.add} onClick={() => setMenu(!menu)}>
        ＋ 次の記事を書く
      </button>
      {menu && (
        <div className={css.options}>
          {["本文のみ", "画像つき", "募集案内", "編集後記"].map((t) => (
            <button
              key={t}
              disabled={
                count + (t === "本文のみ" || t === "編集後記" ? 2 : 3) > 100
              }
              onClick={() => add(list.length, t)}
            >
              {t}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function WritingDesk({
  book,
  partner,
  draft,
  update,
  photo,
  rename,
  settings,
  exit,
  status,
  save,
  dispatch,
  audience = "general",
  openLatest = false,
  warning,
}: {
  book: Identity;
  partner?: Identity;
  draft: Draft;
  update: Update;
  photo: PickPhoto;
  rename?: (s: string) => void;
  settings?: ReactNode;
  exit: () => void;
  status: string;
  save?: () => void;
  dispatch?: ReactNode;
  audience?: Destination;
  openLatest?: boolean;
  warning?: string;
}) {
  const [mode, switchMode] = useState("書く"),
    [customer, setCustomer] = useState(audience === "customer"),
    [guest, setGuest] = useState(false);
  const design = draft.design ?? standard;
  const panels = draft.panels || [];
  const viewing = mode === "プレビュー";
  const editing = mode === "書く";
  const identity = viewing && customer && partner ? partner : book;
  const selected = selectPanels(panels, customer ? "customer" : "general");
  const view = layout(
    selected,
    panels.some((p) => p.kind === "headline" || p.kind === "article"),
  );
  const cover = (
    <Cover
      design={design}
      book={identity}
      src={
        viewing && customer && partner
          ? draft.customerCover || draft.cover
          : draft.cover
      }
      number={identity.last_number + 1}
      feature={
        viewing && customer && partner
          ? draft.customerTitle || draft.title || "無題"
          : draft.title || "特集タイトル"
      }
      author={viewing && guest ? undefined : draft.author}
      edit={
        editing
          ? (k) =>
              k === "feature" ? (
                <Line
                  label="特集タイトル"
                  text={draft.title}
                  change={(title) => update({ title })}
                />
              ) : k === "title" && rename ? (
                <Line
                  label="誌名"
                  max={100}
                  text={book.title}
                  change={rename}
                />
              ) : null
          : undefined
      }
    />
  );
  return (
    <div className={css.desk}>
      <header className={css.row}>
        <button onClick={exit}>‹ 戻る</button>
        <strong>PARARI</strong>
        <button onClick={save} disabled={!save}>
          {status}
        </button>
      </header>
      <nav className={css.tabs}>
        {[
          "書く",
          "構成",
          "デザイン",
          "プレビュー",
          ...(dispatch ? ["発行"] : []),
        ].map((m) => (
          <button
            key={m}
            aria-pressed={m === mode}
            onClick={() => {
              switchMode(m);
              window.scrollTo(0, 0);
            }}
          >
            {m}
          </button>
        ))}
      </nav>
      {warning && (
        <p className={css.warn} role="alert">
          {warning}
        </p>
      )}
      {editing && (
        <div className={css.hint}>
          誌面をタップして編集
          <button onClick={() => switchMode("デザイン")}>表紙を変更</button>
        </div>
      )}
      {mode === "デザイン" && (
        <div className={css.pad}>
          <CoverChoices draft={draft} update={update} photo={photo} />
          <CoverChoices styles draft={draft} update={update} photo={photo} />
          <details>
            <summary>文字の位置・書体・記事レイアウト</summary>
            <CoverSettings
              value={design}
              change={(design) => update({ design })}
            />
          </details>
        </div>
      )}
      {viewing && (
        <div className={css.pad}>
          {!customer && audience !== "customer" && (
            <ShareImage
              draft={{
                title: book.title,
                publisher: book.publisher,
                issue: issueLabel(book.last_number + 1),
                feature: draft.title,
                src: draft.cover,
                design,
              }}
            />
          )}
          {(partner ||
            audience === "both" ||
            panels.some((p) => "target" in p && p.target === "customer")) && (
            <div className={css.options}>
              {["一般用", "顧客用"].map((l, i) => (
                <button
                  key={l}
                  aria-pressed={!!i === customer}
                  onClick={() => setCustomer(!!i)}
                >
                  {l}
                </button>
              ))}
            </div>
          )}
          <div className={css.options}>
            {["未購読者", "購読者"].map((l, i) => (
              <button
                key={l}
                aria-pressed={!i === guest}
                onClick={() => setGuest(!i)}
              >
                {l}
              </button>
            ))}
          </div>
        </div>
      )}
      {mode === "構成" ? (
        <div className={css.pad}>
          {settings}
          <div className={css.inputs}>
            <label>
              特集タイトル
              <input
                value={draft.title}
                onChange={(e) => update({ title: e.target.value })}
                maxLength={120}
              />
            </label>
            <label>
              執筆者
              <input
                value={draft.author}
                maxLength={100}
                onChange={(e) => update({ author: e.target.value })}
              />
            </label>
            {partner && (
              <>
                <label>
                  顧客用タイトル
                  <input
                    value={draft.customerTitle || ""}
                    placeholder="一般用と同じ"
                    maxLength={120}
                    onChange={(e) => update({ customerTitle: e.target.value })}
                  />
                </label>
                <label>
                  顧客用の表紙
                  <img
                    width="120"
                    src={draft.customerCover || draft.cover}
                    alt=""
                  />
                  <input
                    type="file"
                    accept={photoAccept}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f)
                        photo(
                          f,
                          (customerCover) => update({ customerCover }),
                          true,
                        );
                    }}
                  />
                </label>
                <button onClick={() => update({ customerCover: draft.cover })}>
                  一般用の表紙をコピー
                </button>
              </>
            )}
            <label>
              <input
                type="checkbox"
                checked={draft.ack}
                onChange={(e) => update({ ack: e.target.checked })}
              />{" "}
              読者に確認を求める
            </label>
          </div>
          <PanelEditor
            style={design.article}
            panels={panels}
            onChange={(panels) => update({ panels })}
            chooseImage={photo}
          />
        </div>
      ) : mode === "発行" ? (
        dispatch
      ) : viewing && guest && customer && !partner ? (
        <p className={css.pad}>招待外の方にこの誌は表示されません。</p>
      ) : (
        <div
          className={css.sheet}
          style={{
            background: looks[design.theme]?.[2],
            color: looks[design.theme]?.[1],
          }}
        >
          {cover}
          <div className={css.body}>
            {editing ? (
              <Pages
                list={panels}
                style={design.article}
                update={(panels) => update({ panels })}
                photo={photo}
              />
            ) : (
              <EditionBody
                style={design.article}
                toc={view.toc}
                blocks={
                  !guest || (!customer && openLatest) ? view.blocks : undefined
                }
              />
            )}
            {viewing && guest && (
              <p id="subscribe" className={css.hint}>
                購読のご案内　／　メール配信はありません
              </p>
            )}
            {viewing && !guest && draft.ack && (
              <button disabled>確認しました</button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
