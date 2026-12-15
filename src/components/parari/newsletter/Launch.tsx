"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { type Destination, type Draft } from "@/lib/parari/newsletter/edition";
import { galleries, galleryOf, sampleCover } from "./coverArt";
import { Cover } from "./Cover";
import { OrganizationSelect } from "./PublicationSettings";
import { CoverChoices, WritingDesk, type PickPhoto } from "./WritingDesk";
import { shapes, skeleton, examples, article } from "./paper";
import { type Studio } from "./client";
import { decodeSetup, encodeSetup, localDraft, type Setup } from "./localDraft";
import { SampleGallery } from "./SampleGallery";
import { days } from "@/lib/parari/newsletter/manual";
import { ContinueBook } from "./ContinueBook";
import css from "./desk.module.css";
function fresh(): Setup {
  return {
    step: 0,
    title: "わたしの NEWSLETTER",
    publisher: "",
    org: "",
    intro: "",
    audience: "general",
    fee: "free",
    price: "500",
    shape: 1,
    sample: -1,
    draft: skeleton(1),
    custom: false,
    open: false,
    edited: false,
  };
}
const questions = [
  "新しいニュースレター",
  "誰に届けたいですか？",
  "どなたが発行しますか？",
  "誌名を決めましょう",
  "購読料はどうしますか？",
  "どんな構成で書きますか？",
  "表紙をどう見せますか？",
  "誌面の雰囲気を選ぶ",
  "創刊号の準備ができました",
  "誌面を書く",
  "テンプレートから作る",
  "創刊の設定",
];
const hints = [
  "どこから始めても、同じ誌面で書き続けられます。",
  "届ける相手に合わせて公開範囲を決めます。",
  "MY ORGANIZATIONS から選ぶか、発行者名を入力します。",
  "仮の名前のままでも進めます。",
  "後で決める場合は無料で準備を進めます。",
  "まずは記事の数と順序を選びます。写真や色はあとで変えられます。",
  "4つの画風と世界の旅から選べます。後から写真にも変更できます。",
  "本文はそのまま、書体と配色を試せます。",
  "非公開です。まだ募集や発行は始まっていません。",
  "",
  "分野と構成を選び、見出しを直接書き換えられます。",
  "後から変更できます。",
];
const audiences: Destination[] = ["general", "customer", "both"];
const audienceNames = ["一般の方", "お客さま", "両方に届ける"];
const blank = "（未設定）";
// 2026-12-14 JST: open new drafts directly in the desk. Restored SSOT always wins.
function firstIssue(): Setup {
  const draft = skeleton(1);
  return {
    ...fresh(),
    step: 9,
    title: "余白のたより",
    custom: true,
    draft: {
      ...draft,
      title: "旅先で、本を開く。",
      design: {
        ...draft.design,
        tocStyle: "gray",
        tocTitle: "今号の目次",
      },
      panels: [
        article(
          "巻頭言",
          "旅に出るとき、鞄に一冊だけ本を入れます。いつでも読めると思って、ずっと机の隅に置いてあった本です。\n\n海の見えるテラスで、ようやく一ページ目を開きました。",
          false,
        ),
        article(
          "朝のコーヒーと、一冊の本",
          "波の音を聞きながら、昨日と同じ行をもう一度読む。場所が変わると、同じ言葉も少し違って聞こえます。",
        ),
        article(
          "帰り道に見つけた小さな書店",
          "窓辺には、この町の人が選んだ十冊が並んでいました。",
        ),
        article(
          "編集後記",
          "次の号では、京都の路地で出会った景色をお届けします。",
        ),
      ],
    },
  };
}
export function Launch({
  data,
  owner,
  trial,
  photo,
  activate,
  close,
}: {
  data: Studio;
  owner: string;
  trial?: { entry: 0 | 1 | 2 | 3; show: () => void };
  photo: PickPhoto;
  activate?: (setup: Setup) => void;
  close?: () => void;
}) {
  const entry = trial?.entry;
  const [v, set] = useState<Setup>(() =>
      entry === 1
        ? { ...fresh(), step: 10 }
        : entry === 2
          ? { ...fresh(), step: 9, draft: skeleton(0), shape: 0 }
          : entry === 3
            ? { ...fresh(), step: 9 }
            : firstIssue(),
    ),
    [loaded, ready] = useState(false),
    [resume, select] = useState(false),
    [status, saveStatus] = useState(""),
    [problem, fail] = useState(""),
    [industry, category] = useState(0),
    [format, toggle] = useState(0);
  const [gallery, showGallery] = useState(entry === 0);
  const stamp = useRef<string>(undefined),
    queue = useRef(Promise.resolve()),
    generation = useRef(0),
    pending = useRef(false);
  const latest = useRef(v);
  const key = "first:" + owner + (entry ? ":" + entry : "");
  useEffect(() => {
    let alive = true;
    localDraft(key)
      .then((row) => {
        if (!alive) return;
        if (row) {
          const read = decodeSetup(row);
          stamp.current = read.stamp;
          latest.current = read.setup;
          set(read.setup);
          toggle(galleryOf(read.setup.draft.cover));
          category(Math.max(0, Math.floor(read.setup.sample / 3)));
          select(entry === undefined && read.setup.step !== 9);
          saveStatus("端末に保存済み");
        }
        ready(true);
      })
      .catch(() => {
        if (alive)
          fail(
            "このブラウザで保存した原稿を読み込めません。ストレージ設定をご確認ください。",
          );
      });
    const warn = (e: BeforeUnloadEvent) => {
      if (pending.current) {
        e.preventDefault();
        e.returnValue = true;
      }
    };
    window.addEventListener("beforeunload", warn);
    return () => {
      alive = false;
      window.removeEventListener("beforeunload", warn);
    };
  }, [key, entry]);
  function change(p: Partial<Setup>) {
    const next = { ...latest.current, ...p };
    latest.current = next;
    set(next);
    const n = ++generation.current;
    pending.current = true;
    saveStatus("保存中…");
    fail("");
    queue.current = queue.current
      .then(async () => {
        if (n !== generation.current) return;
        const id = crypto.randomUUID();
        let row;
        try {
          row = encodeSetup(next, id);
        } catch {
          if (n === generation.current) {
            fail(
              "未保存です。文字数・画像数・本文の構造タグをご確認ください。",
            );
            saveStatus("未保存");
          }
          return;
        }
        await localDraft(key, row, stamp.current);
        stamp.current = id;
        if (n === generation.current) {
          pending.current = false;
          saveStatus("端末に保存済み");
        }
      })
      .catch((e) => {
        if (n === generation.current) {
          fail(e.message || "端末に保存できません。");
          saveStatus("未保存");
        }
      });
  }
  const go = (step: number, p: Partial<Setup> = {}) => {
    change({ ...p, step });
    window.scrollTo(0, 0);
  };
  const { draft, step } = v;
  const update = (p: Partial<Draft>) =>
    change({
      draft: { ...latest.current.draft, ...p },
      edited: latest.current.edited || !!p.panels || p.title !== undefined,
    });
  const rename = (title: string) => change({ custom: true, title });
  const publisher = (org: string, publisher: string) =>
    change({
      org,
      publisher,
      title: v.custom
        ? v.title
        : (publisher.trim() || "わたしの") + " NEWSLETTER",
    });
  const identity = {
    title: v.title,
    publisher: v.publisher,
    last_number: 0,
  };
  const back = () => {
    if (pending.current) {
      fail("保存が終わってから戻ってください。");
      return;
    }
    if (entry) return trial?.show();
    showGallery(true);
    select(true);
    window.scrollTo(0, 0);
  };
  function choice(
    name: string,
    hint: string,
    i: number,
    click: () => void,
    active?: boolean,
    icon?: ReactNode,
  ) {
    return (
      <button
        key={name}
        className={css.choice}
        aria-pressed={active}
        onClick={click}
      >
        {icon || <em>0{i + 1}</em>}
        <span>
          <strong>{name}</strong>
          <small>{hint}</small>
        </span>
        {active ? "✓" : "›"}
      </button>
    );
  }
  function wire(i: number) {
    return (
      <span className={css.wire}>
        <i />
        {Array.from({ length: 1 + i * 2 }, (_, k) => (
          <b key={k} style={{ height: [40, 13, 6][i] }} />
        ))}
      </span>
    );
  }
  const trialDraft =
    owner === "trial" && (!!stamp.current || generation.current > 0);
  function start(n: number) {
    if (
      (resume || v.edited) &&
      !confirm("この端末の創刊準備中の原稿を置き換えますか？")
    )
      return;
    select(false);
    showGallery(false);
    go(n === 1 ? 9 : n, {
      ...fresh(),
      step: n === 1 ? 9 : n,
      ...(n === 9 ? { draft: skeleton(0), shape: 0 } : {}),
    });
  }
  if (!loaded) return <p role="status">{problem || "下書きを確認中…"}</p>;
  const settings = (
    <div className={css.inputs}>
      <OrganizationSelect data={data} value={v.org} choose={publisher} />
      {!v.org && (
        <label>
          発行者名
          <input
            maxLength={160}
            value={v.publisher}
            onChange={(e) => publisher("", e.target.value)}
          />
        </label>
      )}
    </div>
  );
  const title = (
    <div className={css.inputs}>
      <label>
        誌名
        <input
          value={v.title}
          maxLength={100}
          onChange={(e) => rename(e.target.value)}
        />
      </label>
    </div>
  );
  const audience = (
    <div className={css.inputs}>
      <label>
        届ける相手
        <select
          value={v.audience}
          onChange={(e) =>
            change({ audience: e.target.value as Destination, open: false })
          }
        >
          {audiences.map((a, i) => (
            <option key={a} value={a}>
              {audienceNames[i]}
            </option>
          ))}
        </select>
      </label>
      {v.audience === "general" ? (
        <label>
          <input
            type="checkbox"
            checked={v.open}
            onChange={(e) => change({ open: e.target.checked })}
          />{" "}
          最新号の記事を標準で公開する（記事ごとの指定が優先）
        </label>
      ) : (
        <small>
          顧客用は非公開で準備します。この画面から募集は始まりません。
        </small>
      )}
    </div>
  );
  const fees = (
    <>
      <div className={css.options}>
        {(["free", "paid", "later"] as const).map((fee, i) => (
          <button
            key={fee}
            aria-pressed={v.fee === fee}
            onClick={() => change({ fee })}
          >
            {["無料", "有料", "後で決める"][i]}
          </button>
        ))}
      </div>
      {v.fee === "free" && (
        <small>
          無料購読からのアップグレードも可能です。「記事」で有料購読限定の記事を指定し、料金や支払い方法を誌の紹介文に記載してください。入金確認と承認は手動です。
        </small>
      )}
      {v.fee === "paid" && (
        <div className={css.inputs}>
          <label>
            月額の予定価格（円）
            <input
              inputMode="numeric"
              value={v.price}
              onChange={(e) =>
                change({ price: e.target.value.replace(/\D/g, "").slice(0, 7) })
              }
            />
          </label>
          <small>
            自動決済を伴う有料購読は現在下書きのみです。手動承認で運用する場合は「無料」を選び、記事ごとに有料購読を指定してください。
          </small>
        </div>
      )}
    </>
  );
  const details = (
    <details open>
      <summary>誌名・発行者・購読条件</summary>
      {settings}
      {title}
      {audience}
      {fees}
      <div className={css.inputs}>
        <label>
          発行周期
          <select
            value={v.frequency ?? "manual"}
            onChange={(e) =>
              change({ frequency: e.target.value as Setup["frequency"] })
            }
          >
            <option value="manual">手動</option>
            <option value="weekly">毎週</option>
          </select>
        </label>
        {v.frequency === "weekly" && (
          <>
            <label>
              曜日
              <select
                value={v.publishDay ?? "sunday"}
                onChange={(e) => change({ publishDay: e.target.value })}
              >
                {days.map((day, i) => (
                  <option key={day} value={day}>
                    {"日月火水木金土"[i]}曜日
                  </option>
                ))}
              </select>
            </label>
            <label>
              時刻（日本時間）
              <input
                type="time"
                value={v.publishTime ?? "08:00"}
                onChange={(e) => change({ publishTime: e.target.value })}
              />
            </label>
            <small>
              通常のBOOKに引き継ぐ標準日時です。予約は各号で確定します。
            </small>
          </>
        )}

        <label>
          紹介文
          <textarea
            maxLength={300}
            value={v.intro}
            onChange={(e) =>
              change({ intro: e.target.value.replace(/[\r\n]/g, " ") })
            }
          />
        </label>
      </div>
    </details>
  );
  const release = (
    <div className={css.pad}>
      <h2>先行募集の準備</h2>
      <p>
        募集を開始すると誌名・発行者名・紹介文・青い線画を公開し、この端末の原稿をサーバーに下書き保存します。ポスターや写真は創刊号の発行時に公開します。メールは送信しません。
      </p>
      {activate && v.audience === "general" && v.fee === "free" ? (
        <>
          <p>
            {v.title}　／　{v.publisher || "発行者未設定"}
            <br />
            {v.intro}
            <br />
            {v.open
              ? "発行後は最新号を公開（記事ごとの指定が優先）"
              : "発行後は表紙・目次と見本に指定した記事を公開"}
          </p>
          {!v.publisher.trim() || !v.title.trim() ? (
            <p>上で誌名と発行者を入力してください。</p>
          ) : (
            <button
              className={css.primary}
              disabled={status !== "端末に保存済み"}
              onClick={() => activate(v)}
            >
              公開内容を確認する
            </button>
          )}
        </>
      ) : (
        <p>
          {!activate
            ? "新しい誌面を試すための非公開下書きです。既存誌は変更されません。"
            : "現在、募集を開始できるのは無料の一般誌のみです。選択した設定で執筆とプレビューを続けられます。"}
        </p>
      )}
    </div>
  );
  if (entry === 0 && (gallery || step === 0))
    return (
      <SampleGallery
        title={v.title}
        resume={
          trialDraft
            ? () => {
                showGallery(false);
                select(false);
                go(step || 1);
              }
            : undefined
        }
        pick={(item) => {
          if (
            trialDraft &&
            !confirm(
              "このブラウザの下書き1件と設定を、この見本で置き換えますか？",
            )
          )
            return;
          showGallery(false);
          select(false);
          toggle(galleryOf(item.draft.cover));
          go(9, {
            ...fresh(),
            title: item.title,
            publisher: item.publisher,
            custom: true,
            edited: true,
            draft: structuredClone(item.draft),
          });
        }}
      />
    );
  if (!resume && step === 9)
    return (
      <WritingDesk
        entitlements={data.entitlements}
        book={identity}
        draft={draft}
        update={update}
        photo={photo}
        rename={rename}
        settings={details}
        initialTab={entry === 2 ? 3 : entry === 0 || entry === 1 ? 1 : 0}
        handoff={
          <ContinueBook value={v} owner={owner} pending={pending.current} />
        }
        exit={back}
        status={status || "端末に保存"}
        save={() => change({})}
        dispatch={release}
        audience={v.audience}
        openLatest={v.open}
        warning={problem}
      />
    );
  const page = resume ? 0 : step;
  const invalid =
    (page === 3 && !v.title.trim()) ||
    (page === 4 && v.fee === "paid" && !Number(v.price));
  return (
    <div className={css.desk}>
      <header className={css.row}>
        {page ? (
          <button onClick={back}>{entry ? "作り方" : "‹ 作り方"}</button>
        ) : close ? (
          <button onClick={close}>‹ 発行管理</button>
        ) : (
          <a href="/my/works">‹ 作品一覧</a>
        )}
        <strong>PARARI</strong>
        <small>非公開</small>
      </header>
      {page > 0 && page <= 8 && (
        <div
          style={{ background: "#275f96", height: 3, width: page * 12.5 + "%" }}
        />
      )}
      {problem && (
        <div className={css.warn} role="alert">
          {problem}
        </div>
      )}
      <div className={css.pad}>
        <b>
          {page > 0 && page <= 8 ? "STEP　0" + page + " / 08" : "NEWSLETTER"}
        </b>
        {!(entry === 1 && page === 10) && <h1>{questions[page]}</h1>}
        <p>{hints[page]}</p>
        {page === 0 && (
          <>
            {resume && (
              <div className={css.inputs}>
                <strong>{v.title || "誌名未定"}</strong>
                <button
                  className={css.primary}
                  onClick={() => {
                    select(false);
                    go(step || 1);
                  }}
                >
                  {step === 9 ? "下書きを開く" : "続きを開く"}
                </button>
                {step === 9 && (
                  <button
                    onClick={() => {
                      select(false);
                      go(1);
                    }}
                  >
                    設定を見直す
                  </button>
                )}
              </div>
            )}
            {choice("見本から作る", "海辺の読書の創刊号を開く", 3, () => {
              if (
                (resume || v.edited) &&
                !confirm("この端末の創刊準備中の原稿を見本に置き換えますか？")
              )
                return;
              select(false);
              go(9, firstIssue());
            })}
            {choice("質問に答えて作る", "基本設定から誌面を作る", 0, () =>
              start(1),
            )}
            {choice("テンプレートから作る", "8分野から誌面を選ぶ", 1, () =>
              start(10),
            )}
            {choice("白紙から作る", "設定は後で、1記事から始める", 2, () =>
              start(9),
            )}
            <p>
              創刊準備中の原稿は、このブラウザに1件だけ保存します。
              {resume ? "別の作り方を選ぶと置き換わります。" : ""}
              共有端末の利用や閲覧データの消去にご注意ください。
            </p>
          </>
        )}
        {page === 1 &&
          audiences.map((a, i) =>
            choice(
              audienceNames[i],
              [
                "表紙と目次を公開",
                "招待制・非公開で準備",
                "共通原稿から一般用と顧客用を準備",
              ][i],
              i,
              () => change({ audience: a, open: false }),
              a === v.audience,
            ),
          )}
        {page === 2 && settings}
        {page === 3 && title}
        {page === 4 && fees}
        {page === 5 && (
          <>
            <small>
              {v.title}　／　{v.publisher || blank}
            </small>
            {shapes.map((n, i) =>
              choice(
                n,
                [
                  "表紙 → 記事 1本",
                  "表紙 → 目次 → 記事 3本",
                  "巻頭言 → 目次 → 記事 5本",
                ][i],
                i,
                () => {
                  if (v.edited && i !== v.shape) {
                    fail(
                      "執筆済みの記事を保護しています。記事数の変更は「構成」で行えます。",
                    );
                    return;
                  }
                  change({
                    shape: i,
                    draft: v.edited
                      ? draft
                      : { ...draft, panels: skeleton(i).panels },
                  });
                },
                v.shape === i,
                wire(i),
              ),
            )}
          </>
        )}
        {(page === 6 || page === 7) && (
          <CoverChoices
            book={identity}
            draft={draft}
            update={update}
            photo={photo}
            styles={page === 7}
          />
        )}
        {page === 8 && (
          <>
            <small>
              {audienceNames[audiences.indexOf(v.audience)]}　／　
              {v.fee === "paid" ? "月額 " + v.price + "円（予定）" : "無料"}
              　／　{shapes[v.shape]}
            </small>
            {details}
          </>
        )}
        {page === 10 && (
          <>
            <div className={css.options}>
              {examples.map(([name], i) => (
                <button
                  key={name}
                  aria-pressed={industry === i}
                  onClick={() => {
                    category(i);
                    if (Math.floor(v.sample / 3) !== i) change({ sample: -1 });
                  }}
                >
                  {name}
                </button>
              ))}
            </div>
            <div className={css.options}>
              {[...galleries.map((g) => g.name), "骨格のみ"].map((s, i) => (
                <button
                  key={s}
                  aria-pressed={format === i}
                  onClick={() => {
                    toggle(i);
                    if (
                      v.sample >= 0 &&
                      galleries[i] &&
                      galleries.some(
                        (_, idx) => draft.cover === sampleCover(idx, industry),
                      )
                    )
                      change({
                        draft: {
                          ...draft,
                          cover: sampleCover(i, industry),
                        },
                      });
                  }}
                >
                  {s}
                </button>
              ))}
            </div>
            {shapes.map((s, i) => {
              const id = industry * 3 + i;
              return choice(
                examples[industry][i + 1],
                s + " ・ " + [1, 3, 5][i] + "記事",
                i,
                () =>
                  change({
                    sample: id,
                    shape: i,
                    draft: {
                      ...skeleton(i, id),
                      cover: sampleCover(format, industry),
                    },
                  }),
                v.sample === id,
                !galleries[format] ? (
                  wire(i)
                ) : (
                  <img
                    alt=""
                    className="w-20"
                    src={sampleCover(format, industry)}
                  />
                ),
              );
            })}
            {galleries[format] && v.sample >= 0 && (
              <Cover
                design={draft.design}
                book={identity}
                feature={draft.title}
                src={draft.cover}
                number={1}
              />
            )}
          </>
        )}
        {page === 11 && (
          <>
            {settings}
            {title}
            {audience}
            {fees}
          </>
        )}
      </div>
      {[6, 7, 8].includes(page) && (
        <Cover
          design={draft.design}
          book={identity}
          feature={draft.title || "今号の特集タイトル"}
          src={draft.cover}
          number={1}
        />
      )}
      {!!page && (
        <footer className={css.actions}>
          {entry && (page === 1 || page === 10) ? (
            <button onClick={trial?.show}>作成の流れ</button>
          ) : (
            <button
              onClick={() =>
                go(
                  page === 1 || page === 10
                    ? 0
                    : page === 11
                      ? v.sample >= 0
                        ? 10
                        : 0
                      : page - 1,
                )
              }
            >
              ‹ 戻る
            </button>
          )}
          <small>{status}</small>
          <button
            className={css.primary}
            disabled={invalid || (page === 10 && v.sample < 0)}
            onClick={() => go(page === 11 || page === 10 ? 9 : page + 1)}
          >
            {page === 8 || page === 10 || page === 11 ? "書き始める" : "次へ"}
          </button>
        </footer>
      )}
    </div>
  );
}
