"use client";
import { Contents, ContentsSettings } from "./Contents";
import { galleries, galleryOf } from "./coverArt";
import { photoAccept } from "./photo";
import {
  useState,
  useEffect,
  useRef,
  useLayoutEffect,
  type ReactNode,
} from "react";
import { RichTextField } from "@/components/parari/panels/richText/RichTextField";
import {
  isStockCover,
  standard,
  layout,
  selectPanels,
  panelCount,
  type Draft,
  coverIds,
  frames,
  type Panel,
  type Leaf,
  type Destination,
} from "@/lib/parari/newsletter/edition";
import { ShareImage } from "./ShareImage";
import { issueLabel, fontFor } from "./coverStyle";
import { Cover, CoverSettings } from "./Cover";
import { EditionBody, ArticleBody, isOpening } from "./EditionBody";
import { PanelEditor } from "./PanelEditor";
import { article, applyCover, arrangements, looks } from "./paper";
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
  design,
}: {
  text: string;
  label: string;
  change: (s: string) => void;
  max?: number;
  design?: Draft["design"];
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const node = ref.current;
    function size() {
      node.style.height = "0px";
      node.style.height = node.scrollHeight + "px";
    }
    size();
    let width = node.clientWidth;
    const obs = new ResizeObserver(() => {
      if (node.clientWidth !== width || node.scrollHeight > node.clientHeight) {
        width = node.clientWidth;
        size();
      }
    });
    obs.observe(node);
    return () => obs.disconnect();
  }, [text, design]);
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
export function CoverChoices({
  book,
  draft,
  update,
  photo,
  styles = false,
  part = "both",
}: {
  draft: Draft;
  update: Update;
  photo: PickPhoto;
  book?: Identity;
  styles?: boolean;
  part?: "art" | "layout" | "both";
}) {
  const design = draft.design ?? standard;
  const [gallery, setGallery] = useState(() => galleryOf(draft.cover));
  useEffect(() => {
    if (isStockCover(draft.cover)) setGallery(galleryOf(draft.cover));
  }, [draft.cover]);
  const { src: art, titles } = galleries[gallery];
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
      {part !== "art" && book && (
        <>
          {design.preset && (
            <div className={css.options}>
              {frames.map((frame, i) => (
                <button
                  type="button"
                  key={frame}
                  aria-pressed={design.frame === frame}
                  onClick={() => update({ design: { ...design, frame } })}
                >
                  {["横幅いっぱい", "余白付き", "正方形", "アーチ"][i]}
                </button>
              ))}
            </div>
          )}
          <div className={css.layouts}>
            {coverIds.map((id) => {
              const candidate = applyCover(design, id);
              return (
                <button
                  type="button"
                  key={id}
                  aria-pressed={design.preset === id}
                  aria-label={id + " " + arrangements[id].name}
                  onClick={() => update({ design: candidate })}
                >
                  <div aria-hidden="true">
                    <Cover
                      book={{ ...book, title: book.title || "誌名" }}
                      design={candidate}
                      src={draft.cover}
                      number={book.last_number + 1}
                      feature={draft.title || "特集タイトル"}
                    />
                  </div>
                  <span>
                    {id}　{arrangements[id].name}
                  </span>
                </button>
              );
            })}
          </div>
        </>
      )}
      {part !== "layout" && (
        <>
          {" "}
          <div className={[css.options, css.galleries].join(" ")}>
            {galleries.map(({ name }, i) => (
              <button
                type="button"
                key={name}
                aria-pressed={gallery === i}
                onClick={() => setGallery(i)}
              >
                {name}
              </button>
            ))}
          </div>
          <div className={css.images}>
            {titles.map((title, i) => (
              <button
                key={i}
                aria-label={title}
                title={title}
                aria-pressed={draft.cover === art(i)}
                onClick={() => image(art(i))}
              >
                <img
                  draggable
                  loading="lazy"
                  onDragStart={(e) => {
                    e.dataTransfer.clearData();
                    e.dataTransfer.setData("text/plain", art(i));
                    e.dataTransfer.effectAllowed = "copy";
                  }}
                  src={art(i)}
                  alt=""
                />
                {part === "art" && <span>{title}</span>}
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
                    titles
                      .map((_, i) => i)
                      .filter((i) => art(i) !== draft.cover)
                      .sort(() => Math.random() - 0.5)[0],
                  ),
                )
              }
            >
              おまかせ
            </button>
            {part === "both" && undo && (
              <button
                onClick={() => {
                  setGallery(galleryOf(undo));
                  update({ cover: undo });
                  previous("");
                }}
              >
                元に戻す
              </button>
            )}
          </div>
        </>
      )}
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
  design,
  list,
  update,
  style,
  photo,
}: {
  design: Draft["design"];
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
  const { toc, blocks } = layout(list);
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
      <Contents
        design={design}
        toc={toc}
        blocks={blocks}
        jump={(i) =>
          root.current
            ?.querySelector<HTMLElement>('[data-index="' + i + '"]')
            ?.scrollIntoView({ block: "start" })
        }
      />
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
  update: commit,
  photo,
  rename: setName,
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
  const [phone, setPhone] = useState(false),
    [tab, setTab] = useState(0),
    [fold, setFold] = useState(false);
  const canvas = useRef<HTMLDivElement>(null),
    pane = useRef<HTMLDivElement>(null);
  const tools = ["表紙画", "レイアウト", "配色・書体", "目次", "誌面構成"];
  function choose(i: number) {
    setTab(i);
    if (i === 3)
      requestAnimationFrame(() =>
        canvas.current
          ?.querySelector('[aria-label="目次"]')
          ?.scrollIntoView({ block: "start" }),
      );
    setFold(false);
    if (pane.current) pane.current.scrollTop = 0;
    if (i < 2 && canvas.current) canvas.current.scrollTop = 0;
  }
  // Keep only author edits in memory. All persistence still flows through the parent.
  type Snapshot = { draft: Draft; title: string };
  const past = useRef<Snapshot[]>([]),
    future = useRef<Snapshot[]>([]);
  const snapshot = () => ({ draft, title: book.title });
  const remember = () => {
    past.current.push(snapshot());
    if (past.current.length > 30) past.current.shift();
    future.current = [];
  };
  const update: Update = (patch) => {
    remember();
    commit(patch);
  };
  const rename = setName
    ? (name: string) => {
        remember();
        setName(name);
      }
    : undefined;
  function restore(from: Snapshot[], to: Snapshot[]) {
    const item = from.pop();
    if (!item) return;
    to.push(snapshot());
    if (item.title !== book.title) setName?.(item.title);
    commit({
      ...item.draft,
      design: item.draft.design,
      customerTitle: item.draft.customerTitle,
      customerCover: item.draft.customerCover,
    });
  }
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
      book={
        editing && rename && !identity.title
          ? { ...identity, title: "誌名" }
          : identity
      }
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
                  design={design}
                  label="特集タイトル"
                  text={draft.title}
                  change={(title) => update({ title })}
                />
              ) : k === "title" && rename ? (
                <Line
                  design={design}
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
  const publishLabel = rename ? "創刊の準備" : "発行";
  function show(m: string) {
    switchMode(m);
    setFold(false);
    if (canvas.current) canvas.current.scrollTop = 0;
  }
  return (
    <div className={css.desk + " " + css.studio}>
      <header className={css.head}>
        <div>
          <button onClick={exit}>{rename ? "作り方" : "戻る"}</button>
          <strong>PARARI</strong>
          <small>NEWSLETTER</small>
        </div>
        <div className={css.switcher}>
          <button aria-pressed={editing} onClick={() => show("書く")}>
            制作
          </button>
          <button aria-pressed={viewing} onClick={() => show("プレビュー")}>
            プレビュー
          </button>
        </div>
        <div>
          <button onClick={save} disabled={!save} className={css.save}>
            {status}
          </button>
          {dispatch && (
            <button className={css.publish} onClick={() => show("発行")}>
              {publishLabel}
            </button>
          )}
        </div>
      </header>
      {warning && (
        <p role="alert" className={css.warn}>
          {warning}
        </p>
      )}
      {mode === "発行" ? (
        <div className={css.publishPane}>
          <button onClick={() => show("書く")}>‹ 制作に戻る</button>
          {settings}
          {dispatch}
        </div>
      ) : (
        <div className={css.workspace}>
          <div className={css.stage}>
            <div className={css.bar}>
              {editing && (
                <div>
                  <button
                    aria-label="元に戻す"
                    title="元に戻す"
                    disabled={!past.current.length}
                    onClick={() => restore(past.current, future.current)}
                  >
                    ↶
                  </button>
                  <button
                    aria-label="やり直す"
                    title="やり直す"
                    disabled={!future.current.length}
                    onClick={() => restore(future.current, past.current)}
                  >
                    ↷
                  </button>
                </div>
              )}
              <span>{editing ? "誌面をクリックして編集" : "読者の表示"}</span>
              <div className={css.switcher}>
                <button aria-pressed={!phone} onClick={() => setPhone(false)}>
                  PC
                </button>
                <button aria-pressed={phone} onClick={() => setPhone(true)}>
                  スマホ
                </button>
              </div>
            </div>
            <div className={css.canvas} ref={canvas}>
              <div className={css.paper} data-phone={phone}>
                {viewing && guest && customer && !partner ? (
                  <p className={css.pad}>
                    招待外の方にこの誌は表示されません。
                  </p>
                ) : (
                  <div
                    className={css.sheet}
                    style={{
                      background: looks[design.theme]?.[2],
                      color: looks[design.theme]?.[1],
                    }}
                  >
                    <div
                      className={css.drop}
                      onDragOver={(e) => {
                        if (editing) {
                          e.preventDefault();
                          e.currentTarget.dataset.drag = "yes";
                        }
                      }}
                      onDragLeave={(e) => {
                        delete e.currentTarget.dataset.drag;
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        delete e.currentTarget.dataset.drag;
                        if (!editing) return;
                        const src = e.dataTransfer.getData("text/plain");
                        if (isStockCover(src)) update({ cover: src });
                        else if (e.dataTransfer.files[0])
                          photo(
                            e.dataTransfer.files[0],
                            (cover) => update({ cover }),
                            true,
                          );
                      }}
                    >
                      {cover}
                    </div>
                    <div className={css.body}>
                      {editing ? (
                        <Pages
                          design={design}
                          list={panels}
                          style={design.article}
                          update={(panels) => update({ panels })}
                          photo={photo}
                        />
                      ) : (
                        <EditionBody
                          design={design}
                          style={design.article}
                          toc={view.toc}
                          blocks={
                            !guest || (!customer && openLatest)
                              ? view.blocks
                              : undefined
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
            </div>
          </div>
          <aside className={css.side} data-fold={fold}>
            {viewing ? (
              <>
                <button
                  className={css.previewTab}
                  onClick={() => setFold(!fold)}
                >
                  プレビュー設定・SNS画像
                </button>
                <div className={css.panel}>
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
                        panels.some(
                          (p) => "target" in p && p.target === "customer",
                        )) && (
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
                </div>
              </>
            ) : (
              <>
                <nav className={css.rail}>
                  {tools.map((name, i) => (
                    <button
                      key={name}
                      aria-pressed={tab === i && !fold}
                      onClick={() => {
                        if (
                          tab === i &&
                          window.matchMedia("(max-width:760px)").matches
                        )
                          setFold(!fold);
                        else choose(i);
                      }}
                    >
                      <svg viewBox="0 0 24 24" aria-hidden="true">
                        <path
                          d={
                            [
                              "M3 3h18v18H3z M3 17l6-6 4 4 3-3 5 5 M16 7h.6",
                              "M3 3h18v18H3z M3 10h18 M11 10v11",
                              "M13 21a9 9 0 1 1 8-9c0 5-7 1-7 5 0 2 3 4-1 4 M7 11h.5M10 7h.5M15 7h.5M17 11h.5",
                              "M3 5h18M3 10h14M3 15h18M3 20h12",
                              "M8 5h13M8 12h13M8 19h13M3 5h.5M3 12h.5M3 19h.5",
                            ][i]
                          }
                        />
                      </svg>
                      {name}
                    </button>
                  ))}
                </nav>
                <div className={css.panel} ref={pane}>
                  {tab === 0 && (
                    <>
                      <h2>表紙のイラスト</h2>
                      <p>画像を選ぶか、表紙にドラッグ</p>
                      <CoverChoices
                        part="art"
                        draft={draft}
                        update={update}
                        photo={photo}
                      />
                    </>
                  )}
                  {tab === 1 && (
                    <>
                      <h2>表紙のレイアウト</h2>
                      <CoverChoices
                        part="layout"
                        book={book}
                        draft={draft}
                        update={update}
                        photo={photo}
                      />
                      <details>
                        <summary>文字の位置・書式・記事レイアウト</summary>
                        <CoverSettings
                          value={design}
                          change={(design) => update({ design })}
                        />
                      </details>
                    </>
                  )}
                  {tab === 2 && (
                    <>
                      <h2>配色・書体</h2>
                      <CoverChoices
                        styles
                        draft={draft}
                        update={update}
                        photo={photo}
                      />
                      <h2>誌名と特集の書体</h2>
                      <div className={css.options}>
                        {[true, false].map((serif) => (
                          <button
                            key={String(serif)}
                            aria-pressed={["title", "feature"].every(
                              (k) =>
                                fontFor(design, k as "title" | "feature")
                                  .serif === serif,
                            )}
                            onClick={() =>
                              update({
                                design: {
                                  ...design,
                                  lettering: {
                                    ...design.lettering,
                                    title: {
                                      ...fontFor(design, "title"),
                                      serif,
                                    },
                                    feature: {
                                      ...fontFor(design, "feature"),
                                      serif,
                                    },
                                  },
                                },
                              })
                            }
                          >
                            {serif ? "明朝体" : "ゴシック体"}
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                  {tab === 3 && (
                    <ContentsSettings
                      design={design}
                      hasEntries={layout(panels).toc.length > 0}
                      change={(design) => update({ design })}
                      structure={() => choose(4)}
                    />
                  )}
                  {tab === 4 && (
                    <>
                      <h2>誌面構成</h2>
                      <details>
                        <summary>特集・執筆者・確認設定</summary>
                        <div className={css.inputs}>
                          <label>
                            特集タイトル
                            <input
                              value={draft.title}
                              onChange={(e) =>
                                update({ title: e.target.value })
                              }
                              maxLength={120}
                            />
                          </label>
                          <label>
                            執筆者
                            <input
                              value={draft.author}
                              maxLength={100}
                              onChange={(e) =>
                                update({ author: e.target.value })
                              }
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
                                  onChange={(e) =>
                                    update({ customerTitle: e.target.value })
                                  }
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
                                        (customerCover) =>
                                          update({ customerCover }),
                                        true,
                                      );
                                  }}
                                />
                              </label>
                              <button
                                onClick={() =>
                                  update({ customerCover: draft.cover })
                                }
                              >
                                一般用の表紙をコピー
                              </button>
                            </>
                          )}
                          <label>
                            <input
                              type="checkbox"
                              checked={draft.ack}
                              onChange={(e) =>
                                update({ ack: e.target.checked })
                              }
                            />{" "}
                            読者に確認を求める
                          </label>
                        </div>
                      </details>
                      <PanelEditor
                        style={design.article}
                        panels={panels}
                        onChange={(panels) => update({ panels })}
                        chooseImage={photo}
                      />
                    </>
                  )}
                </div>
                <footer className={css.foot}>
                  {tab > 0 ? (
                    <button onClick={() => choose(tab - 1)}>戻る</button>
                  ) : (
                    <span>
                      全{galleries.reduce((n, g) => n + g.titles.length, 0)}枚
                    </span>
                  )}
                  {tab < tools.length - 1 ? (
                    <button
                      className={css.publish}
                      onClick={() => choose(tab + 1)}
                    >
                      次へ　{tools[tab + 1]}
                    </button>
                  ) : (
                    <button
                      className={css.publish}
                      onClick={() => show("プレビュー")}
                    >
                      プレビュー
                    </button>
                  )}
                </footer>
              </>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}
