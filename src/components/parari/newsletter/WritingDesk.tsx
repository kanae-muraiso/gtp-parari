"use client";
import {
  ArticlePicker,
  ArticlePanelEditor,
  ArticlePlan,
} from "./ArticlePanels";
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
import { RichTextPanelEditor } from "../panels/richText/RichTextPanelEditor";
import { WritingPanel, useWritingPanels } from "./WritingPanel";
import {
  sectionOf,
  sectionTab,
  tabs,
  templates,
  insertSection,
  makeSection,
  panelName,
} from "./sections";
import { ArticleSettings } from "./Cover";
import {
  isStockCover,
  standard,
  layout,
  editionView,
  type Edition,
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
import { applyCover, arrangements, looks } from "./paper";
import css from "./desk.module.css";

export type Update = (v: Partial<Draft>) => void;
export type PickPhoto = (
  f: File,
  done: (s: string) => void,
  cover?: boolean,
) => void;
type Identity = { title: string; publisher: string; last_number: number };
export function Line({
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
            aria-pressed={theme === (design.coverTheme ?? design.theme)}
            style={{
              color: ink,
              background: paper,
              fontFamily: serif ? "serif" : "sans-serif",
            }}
            onClick={() =>
              update({ design: { ...design, theme, coverTheme: theme } })
            }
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
    <RichTextPanelEditor
      focusWriting
      compactFocus
      panelSet="newsletter"
      panelizeActions={[]}
      ssotText={text}
      placeholder="ここから本文を書く"
      onChangeSsotText={change}
    />
  );
}
export function Pages({
  focus,
  tocSettings,
  publisher,
  design,
  list,
  update,
  style,
  photo,
}: {
  design: Draft["design"];
  focus?: ReturnType<typeof useWritingPanels>;
  tocSettings: ReactNode;
  publisher: string;
  list: Panel[];
  update: (p: Panel[]) => void;
  style: NonNullable<Draft["design"]>["article"];
  photo: PickPhoto;
}) {
  const [menu, setMenu] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const count = panelCount(list);
  const quiet = focus?.quiet;
  useEffect(() => {
    setMenu(false);
    root.current
      ?.querySelectorAll<HTMLDetailsElement>("details[data-insert]")
      .forEach((node) => {
        node.open = false;
      });
  }, [focus?.viewReset, quiet]);
  const [entryKeys, setEntryKeys] = useState<number[]>([]);
  const serial = useRef(0);
  function add(kind: string, at?: number) {
    const a = makeSection(
      kind,
      templates.find(([t]) => t === kind)![1],
      publisher,
    );
    if (count + panelCount([a]) > 100) return;
    const next =
      at === undefined
        ? insertSection(list, a)
        : [...list.slice(0, at), a, ...list.slice(at)];
    const to = next.indexOf(a);
    // Keep the existing rich text editors attached to their articles across insertion.
    const keys = list.map((_, i) => entryKeys[i] ?? i);
    keys.splice(to, 0, --serial.current);
    setEntryKeys(keys);
    focus?.inserted(to);
    update(next);
    setMenu(false);
    requestAnimationFrame(() =>
      root.current
        ?.querySelectorAll<HTMLElement>("[data-entry]")
        [to]?.querySelector<HTMLElement>('[aria-label="見出し"]')
        ?.focus(),
    );
  }
  function leaf(p: Leaf, patch: (p: Leaf) => void) {
    if (p.kind === "page")
      return (
        <ArticlePanelEditor
          inline
          iconOnly={quiet}
          panel={p}
          change={(ssot) => patch({ kind: "page", ssot })}
        />
      );
    if (p.kind === "text")
      return <Text text={p.text} change={(text) => patch({ ...p, text })} />;
    if (p.kind === "image")
      return (
        <label className={css.file}>
          {p.src ? (
            <img src={p.src} alt={p.alt} />
          ) : quiet ? (
            <span aria-label="写真を選ぶ">＋</span>
          ) : (
            "＋ 写真を選ぶ"
          )}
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
    const role = sectionOf(p);
    const patch = (next: Panel) =>
      update(
        list.map((x, j) =>
          i === j ? (next.kind === "article" ? { ...next, role } : next) : x,
        ),
      );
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
        key={entryKeys[i] ?? i}
        data-entry=""
        data-section={sectionTab[role]}
        data-index={head && p.toc ? anchor++ : undefined}
        style={{ scrollMarginTop: 90 }}
      >
        {i > 0 && p.kind === "article" && list[i - 1].kind === "article" && (
          <button
            type="button"
            className={css.between}
            aria-label={i + "番目の記事の後に記事を挿入"}
            disabled={count + 2 > 100}
            onClick={() => add("本文のみ", i)}
          >
            <span aria-hidden="true">＋</span>
          </button>
        )}
        <WritingPanel
          focus={focus}
          id={String(i)}
          name={
            p.kind === "article"
              ? panelName[role] + "　" + p.title
              : p.kind.toUpperCase()
          }
          settings={
            <PanelEditor
              key={list.length}
              only={(_, j) => j === i}
              panels={list}
              onChange={update}
              chooseImage={photo}
              style={style}
            />
          }
        >
          {!quiet && head && p.target !== "common" && (
            <small>{p.target === "general" ? "一般用" : "顧客用"}</small>
          )}
          {p.kind === "article" ? (
            <>
              {!quiet && !p.visible && (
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
                              children:
                                next.kind === "page" && !next.ssot?.trim()
                                  ? p.children.filter((_, k) => k !== j)
                                  : p.children.map((v, k) =>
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
              <details data-insert="" className={css.insert}>
                <summary
                  aria-label="＋ 記事内に追加"
                  className={quiet ? css.innerAdd : undefined}
                >
                  {quiet ? (
                    <span aria-hidden="true">⊞</span>
                  ) : (
                    "＋ 記事内に追加"
                  )}
                </summary>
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
                  {count < 100 && (
                    <ArticlePicker
                      add={(item) =>
                        patch({ ...p, children: [...p.children, item] })
                      }
                    />
                  )}
                </div>
              </details>
            </>
          ) : p.kind === "headline" ? (
            <h2>{edit}</h2>
          ) : (
            leaf(p, patch)
          )}
        </WritingPanel>
      </section>
    );
  });
  const opening = isOpening(list[0]);
  return (
    <div ref={root}>
      {opening && entries[0]}
      {!!toc.length && (
        <WritingPanel focus={focus} id="toc" name="TOC" settings={tocSettings}>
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
        </WritingPanel>
      )}
      {opening ? entries.slice(1) : entries}
      <button
        type="button"
        aria-label="＋ 次の記事を書く"
        aria-expanded={menu}
        className={quiet ? css.between : css.add}
        onClick={() => setMenu(!menu)}
      >
        {quiet ? <span aria-hidden="true">＋</span> : "＋ 次の記事を書く"}
      </button>
      {menu && (
        <div className={css.options}>
          {templates.map(([t]) => (
            <button
              key={t}
              disabled={
                count + (t === "本文のみ" || t === "編集後記" ? 2 : 3) > 100
              }
              onClick={() => add(t)}
            >
              {t}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function WritingDesk(props: Parameters<typeof Desk>[0]) {
  return (
    <ArticlePlan.Provider value={props.entitlements}>
      <Desk {...props} />
    </ArticlePlan.Provider>
  );
}
function Desk({
  book,
  partner,
  draft,
  update: commit,
  photo,
  rename: setName,
  settings,
  initialTab,
  handoff,
  exit,
  status,
  save,
  dispatch,
  audience = "general",
  openLatest = false,
  warning,
}: {
  entitlements?: import("@/lib/billing/plan").PlanEntitlements;
  book: Identity;
  partner?: Identity;
  draft: Draft;
  update: Update;
  photo: PickPhoto;
  rename?: (s: string) => void;
  settings?: ReactNode;
  initialTab?: number;
  handoff?: ReactNode;
  exit: () => void;
  status: string;
  save?: () => void;
  dispatch?: ReactNode;
  audience?: Destination;
  openLatest?: boolean;
  warning?: string;
}) {
  const [phone, setPhone] = useState(false),
    [tab, setTab] = useState(initialTab ?? (settings ? 0 : 3)),
    [fold, setFold] = useState(false);
  const canvas = useRef<HTMLDivElement>(null),
    pane = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const mobile = window.matchMedia("(max-width:760px)");
    const expand = () => setFold(false);
    mobile.addEventListener("change", expand);
    return () => mobile.removeEventListener("change", expand);
  }, []);
  const tools = tabs;
  const [coverPart, setCoverPart] = useState(0);
  function jump(i: number) {
    requestAnimationFrame(() => {
      if (!canvas.current) return;
      if (!i) {
        canvas.current.scrollTop = 0;
        return;
      }
      const node = canvas.current.querySelector(
        i === 1 ? '[aria-label="目次"]' : '[data-section="' + i + '"]',
      );
      if (node) node.scrollIntoView({ block: "start" });
      else canvas.current.scrollTop = canvas.current.scrollHeight;
    });
  }
  function choose(i: number) {
    setTab(i);
    if (i !== 4) jump(i === 3 ? 2 : Math.max(0, i - 1));
    setFold(false);
    if (pane.current) pane.current.scrollTop = 0;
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
  const [mode, switchMode] = useState("デザイン"),
    [customer, setCustomer] = useState(audience === "customer"),
    [edition, setEdition] = useState<Edition>("free");
  const guest = edition === "sample";
  const design = draft.design ?? standard;
  const panels = draft.panels || [];
  const viewing = mode === "プレビュー";
  const writing = mode === "執筆";
  const editing = writing || mode === "デザイン";
  const hasToc = layout(panels).toc.length > 0;
  const focus = useWritingPanels([
    "cover",
    ...(hasToc ? ["toc"] : []),
    ...panels.map((_, i) => String(i)),
  ]);
  const tocSettings = (
    <ContentsSettings
      design={design}
      hasEntries={hasToc}
      change={(design) => update({ design })}
      structure={() => {
        switchMode("デザイン");
        choose(3);
      }}
    />
  );
  const coverSettings = (
    <CoverSettings value={design} change={(design) => update({ design })} />
  );
  const [all, setAll] = useState(true);
  const sectionPanels = (
    <PanelEditor
      key={tab + "-" + panels.length + "-" + all}
      style={design.article}
      panels={panels}
      only={all ? undefined : (p) => sectionTab[sectionOf(p)] === 2}
      onChange={(panels) => update({ panels })}
      chooseImage={photo}
    />
  );

  const identity = viewing && customer && partner ? partner : book;
  const selected = selectPanels(panels, customer ? "customer" : "general");
  const view = editionView(
    selected,
    edition,
    !customer && openLatest,
    true,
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
    if (mode === m) return;
    const stage = canvas.current;
    const keep = editing && (m === "執筆" || m === "デザイン");
    const top = stage?.getBoundingClientRect().top ?? 0;
    const index =
      keep && stage
        ? Array.from(stage.querySelectorAll("[data-entry]")).findIndex(
            (node) => {
              const box = node.getBoundingClientRect();
              return box.top <= top + 100 && box.bottom > top;
            },
          )
        : -1;
    switchMode(m);
    setFold(false);
    if (stage && !keep) stage.scrollTop = 0;
    if (index >= 0)
      requestAnimationFrame(() => {
        canvas.current
          ?.querySelectorAll("[data-entry]")
          [index]?.scrollIntoView({ block: "start" });
      });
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
          <button aria-pressed={writing} onClick={() => show("執筆")}>
            執筆
          </button>
          <button
            aria-pressed={mode === "デザイン"}
            onClick={() => show("デザイン")}
          >
            誌面設計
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
          <button onClick={() => show("デザイン")}>‹ 誌面設計に戻る</button>
          {settings}
          {dispatch}
        </div>
      ) : (
        <div className={css.workspace} data-writing={writing}>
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
              {writing ? (
                focus.menu
              ) : (
                <span>{editing ? "誌面をクリックして編集" : "読者の表示"}</span>
              )}
              {mode === "デザイン" && (
                <button
                  className={css.toggleTools}
                  aria-expanded={!fold}
                  onClick={() => setFold(!fold)}
                >
                  {fold ? "設定を開く" : "設定をたたむ"}
                </button>
              )}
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
                {viewing && guest && customer ? (
                  <p className={css.pad}>
                    招待外の方にこの誌は表示されません。
                  </p>
                ) : (
                  <div
                    className={css.sheet}
                    style={{
                      background: looks[design.theme]?.[2],
                      color: looks[design.theme]?.[1],
                      fontFamily: looks[design.theme]?.[3]
                        ? "serif"
                        : "sans-serif",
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
                      <WritingPanel
                        id="cover"
                        name="COVER"
                        focus={writing ? focus : undefined}
                        settings={
                          <>
                            {cover}
                            {coverSettings}
                            <button
                              onClick={() => {
                                show("デザイン");
                                choose(1);
                              }}
                            >
                              表紙のデザインを開く
                            </button>
                          </>
                        }
                      >
                        {cover}
                      </WritingPanel>
                    </div>
                    <div className={css.body}>
                      {editing ? (
                        <Pages
                          focus={writing ? focus : undefined}
                          publisher={book.publisher}
                          tocSettings={tocSettings}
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
                          blocks={view.blocks.length ? view.blocks : undefined}
                        />
                      )}
                      {viewing && guest && (
                        <div id="subscribe" className={css.hint}>
                          <button id="upgrade" disabled>
                            無料で購読する
                          </button>
                          （見本）
                        </div>
                      )}
                      {viewing && edition === "free" && view.offer && (
                        <div id="upgrade" className={css.hint}>
                          <button disabled>有料購読に申し込む</button>
                          （プレビュー）
                        </div>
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
          {!writing && (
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
                          {(["sample", "free", "paid"] as const).map((l, i) => (
                            <button
                              key={l}
                              aria-pressed={l === edition}
                              onClick={() => {
                                setEdition(l);
                                jump(0);
                              }}
                            >
                              {["見本", "無料購読", "有料購読"][i]}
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
                        onClick={() => choose(i)}
                      >
                        {name}
                      </button>
                    ))}
                  </nav>
                  {tab === 1 && (
                    <div className={css.subtabs}>
                      {["表紙画", "レイアウト", "配色・書体"].map((v, i) => (
                        <button
                          key={v}
                          aria-pressed={coverPart === i}
                          onClick={() => {
                            setCoverPart(i);
                            if (pane.current) pane.current.scrollTop = 0;
                            jump(0);
                          }}
                        >
                          {v}
                        </button>
                      ))}
                    </div>
                  )}
                  <div className={css.panel} ref={pane}>
                    {tab === 0 &&
                      (settings ?? (
                        <>
                          <h2>基本設定</h2>
                          <p>誌名　{book.title}</p>
                          <p>発行者　{book.publisher}</p>
                          <p>
                            誌全体の設定は、戻るボタンから発行元で変更できます。
                          </p>
                        </>
                      ))}
                    {tab === 1 && (
                      <div className={css.inputs}>
                        {rename && (
                          <label>
                            誌名
                            <input
                              value={book.title}
                              maxLength={100}
                              onChange={(e) => rename(e.target.value)}
                            />
                          </label>
                        )}
                        <label>
                          特集タイトル
                          <input
                            maxLength={120}
                            value={draft.title}
                            onChange={(e) => update({ title: e.target.value })}
                          />
                        </label>
                      </div>
                    )}
                    {tab === 1 && coverPart === 0 && (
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
                    {tab === 1 && coverPart === 1 && (
                      <>
                        <h2>表紙のレイアウト</h2>
                        <CoverChoices
                          part="layout"
                          book={book}
                          draft={draft}
                          update={update}
                          photo={photo}
                        />
                        {coverSettings}
                      </>
                    )}
                    {tab === 1 && coverPart === 2 && (
                      <>
                        <h2>配色・書体</h2>
                        <p>
                          選んだテーマを目次と記事にも反映します。本文の配色は「デザイン」で変更できます。
                        </p>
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
                    {tab === 2 && (
                      <>
                        {tocSettings}
                        <h2>目次に掲載する記事</h2>
                        {!panels.some(
                          (p) => p.kind === "article" || p.kind === "headline",
                        ) && <p>記事を追加するとここに表示されます。</p>}
                        {panels.map((p, i) =>
                          p.kind === "article" || p.kind === "headline" ? (
                            <label
                              className="flex items-center gap-2 py-2"
                              key={i}
                            >
                              <input
                                type="checkbox"
                                checked={p.toc}
                                onChange={(e) =>
                                  update({
                                    panels: panels.map((v, j) =>
                                      j === i
                                        ? { ...p, toc: e.target.checked }
                                        : v,
                                    ),
                                  })
                                }
                              />
                              {p.title || "見出し未入力（" + (i + 1) + "）"}
                            </label>
                          ) : null,
                        )}
                      </>
                    )}
                    {tab === 4 && (
                      <>
                        <h2>本文と目次のテーマ</h2>
                        <div className={css.options}>
                          {looks.map(([label, ink, paper, serif], theme) => (
                            <button
                              key={label}
                              style={{
                                background: paper,
                                color: ink,
                                fontFamily: serif ? "serif" : "sans-serif",
                              }}
                              aria-pressed={design.theme === theme}
                              onClick={() =>
                                update({
                                  design: {
                                    ...design,
                                    coverTheme:
                                      design.coverTheme ?? design.theme,
                                    theme,
                                  },
                                })
                              }
                            >
                              {label}
                            </button>
                          ))}
                        </div>
                        <button
                          onClick={() =>
                            update({
                              design: {
                                ...design,
                                theme: design.coverTheme ?? design.theme,
                              },
                            })
                          }
                        >
                          表紙に合わせる
                        </button>
                        <ArticleSettings
                          value={design}
                          change={(design) => update({ design })}
                        />
                        <p>
                          「プレビュー」で見本・無料購読・有料購読を確認できます。
                        </p>
                      </>
                    )}
                    {tab === 3 && (
                      <>
                        <h2>{tools[tab]}</h2>
                        <div className={css.options}>
                          {templates.map(([label, role]) => {
                            const a = makeSection(label, role, book.publisher);
                            const disabled =
                              panelCount(panels) + panelCount([a]) > 100 ||
                              (["opening", "afterword", "profile"].includes(
                                role,
                              ) &&
                                panels.some((p) => sectionOf(p) === role)) ||
                              (label === "画像つき" &&
                                panels
                                  .flatMap((p) =>
                                    p.kind === "article" ? p.children : [p],
                                  )
                                  .filter((p) => p.kind === "image").length >=
                                  6);
                            return (
                              <button
                                type="button"
                                key={label}
                                disabled={disabled}
                                onClick={() => {
                                  const next = insertSection(panels, a);
                                  setAll(true);
                                  update({ panels: next });
                                  requestAnimationFrame(() =>
                                    canvas.current
                                      ?.querySelectorAll("[data-entry]")
                                      [next.indexOf(a)]?.scrollIntoView({
                                        block: "start",
                                      }),
                                  );
                                }}
                              >
                                ＋ {label}
                              </button>
                            );
                          })}
                        </div>
                        {tab === 3 && (
                          <>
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
                                          update({
                                            customerTitle: e.target.value,
                                          })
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
                            <button
                              aria-pressed={all}
                              onClick={() => setAll(!all)}
                            >
                              {all ? "記事だけ表示" : "全セクションを表示"}
                            </button>
                          </>
                        )}
                        {sectionPanels}
                      </>
                    )}
                  </div>
                  {handoff}
                  <footer className={css.foot}>
                    {tab > 0 ? (
                      <button onClick={() => choose(tab - 1)}>戻る</button>
                    ) : (
                      <span>後で設定できます</span>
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
          )}
        </div>
      )}
    </div>
  );
}
