"use client";
import { Upgrades } from "@/components/parari/newsletter/Upgrades";
import { useState, useEffect, useRef } from "react";
import { Launch } from "@/components/parari/newsletter/Launch";
import {
  WritingDesk,
  type PickPhoto,
} from "@/components/parari/newsletter/WritingDesk";
import { photo } from "@/components/parari/newsletter/photo";
import type { Setup } from "@/components/parari/newsletter/localDraft";
import { ShareImage } from "@/components/parari/newsletter/ShareImage";
import MyAreaHeader from "@/components/parari/navigation/MyAreaHeader";
import { supabase } from "@/lib/supabaseClient";
import {
  call,
  date,
  login,
  primary,
  secondary,
  url,
  Receipt,
  Studio,
} from "@/components/parari/newsletter/client";
import { Cover } from "@/components/parari/newsletter/Cover";
import { EditionBody } from "@/components/parari/newsletter/EditionBody";
import {
  empty,
  standard,
  manuscript,
  Destination,
  lake,
  themes,
  Draft,
} from "@/lib/parari/newsletter/edition";
import {
  PublicationSettings,
  PairForm,
} from "@/components/parari/newsletter/PublicationSettings";
import {
  Dispatch,
  DispatchStatus,
} from "@/components/parari/newsletter/Dispatch";
import { applyCover } from "@/components/parari/newsletter/paper";
import { articleTemplate } from "@/components/parari/newsletter/PanelEditor";
import {
  selectPanels,
  layout,
  publishable,
} from "@/lib/parari/newsletter/edition";

const input =
  "block w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-2 text-base";
const card = "space-y-4 rounded-2xl border bg-white p-5 sm:p-7";
const title = "break-words font-serif text-2xl font-bold";
const pct = (n: number, total: number) =>
  total ? Math.round((100 * n) / total) + "%" : "―";
const sample = [
  "今月のひとこま",
  "窓辺からの手紙",
  "特集",
  "一枚の写真から",
  "今月の報告",
  "お知らせ",
  "今月の予定",
  "ひとこと",
];
function Report({
  book,
  issue,
  ack,
}: {
  book: string;
  issue: string;
  ack: boolean;
}) {
  const [rows, set] = useState<Receipt[]>(),
    [error, fail] = useState("");
  useEffect(() => {
    call<{ readers: Receipt[] }>("report", { book, issue })
      .then((r) => set(r.readers))
      .catch((e) => fail(e.message));
  }, [book, issue]);
  return (
    <div className="mt-3 rounded-xl bg-slate-50 p-4">
      <p className="mb-2 text-xs">現在の購読者 ・ 発行後の登録は集計対象外</p>
      {error ||
        (!rows
          ? "読み込み中…"
          : !rows.length
            ? "購読者はまだいません。"
            : rows.map((r) => (
                <details key={r.email} className="border-t py-2 text-sm">
                  <summary className="cursor-pointer break-all">
                    {!r.targeted
                      ? "― 対象外"
                      : !r.first
                        ? "🔴 未閲覧"
                        : !ack
                          ? "🟢 閲覧済み"
                          : r.confirmed
                            ? "🟢 確認済み"
                            : "🟡 未確認"}
                    　{r.email}
                  </summary>
                  <p>閲覧 {r.opens}回</p>
                  {[
                    ["初回", r.first],
                    ["最終", r.last],
                    ["確認", r.confirmed],
                  ].map(([name, s]) =>
                    s ? (
                      <p key={name}>
                        {name}　{new Date(s).toLocaleString("ja-JP")}
                      </p>
                    ) : null,
                  )}
                </details>
              )))}
    </div>
  );
}
export default function NewsletterStudio() {
  const [data, set] = useState<Studio>(),
    [busy, wait] = useState(false),
    [error, fail] = useState(""),
    [note, say] = useState("");

  const [creating, setCreating] = useState(false);
  const [draft, write] = useState<Draft>(),
    [report, inspect] = useState("");
  const [dirty, mark] = useState(false),
    locked = useRef(false),
    revision = useRef(0);
  const book = data?.book;
  const [customerTab, tab] = useState(false);
  const partner = data?.partner?.book;
  const active = customerTab && partner ? data.partner : data;
  const current = active?.book;
  const context = {
    partner: partner?.id,
    publisher: book?.publisher,
    customerPublisher: partner?.publisher,
  };
  async function change(
    action: string,
    fields: Record<string, unknown>,
    message: string,
  ) {
    await run(async () => {
      await call(action, fields);
      await reload();
      if (action === "pair") tab(true);
      inspect("");
      say(message);
    });
  }
  const [target, changeTarget] = useState<"general" | "customer">("general");
  const customer = target === "customer";
  const display = customer && partner ? partner : book;
  const issueTitle =
    customer && partner ? draft?.customerTitle || draft?.title : draft?.title;
  const issueCover =
    customer && partner ? draft?.customerCover || draft?.cover : draft?.cover;
  const panels = draft?.panels || [];
  const mixed = panels.some(
    (p) =>
      (p.kind === "headline" || p.kind === "article") &&
      p.target === "customer",
  );
  const selected = selectPanels(panels, target);
  const view = layout(
    selected,
    panels.some((p) => p.kind === "headline" || p.kind === "article"),
  );
  const [saving, savingNow] = useState(false);
  const edits = useRef(0);
  useEffect(() => {
    if (!draft || !dirty || busy || error) return;
    const n = edits.current;
    const timer = setTimeout(async () => {
      if (locked.current || n !== edits.current) return;
      locked.current = true;
      savingNow(true);
      try {
        const result = await call<{ revision: number }>("save", {
          book: book.id,
          ...context,
          revision: revision.current,
          draft,
        });
        revision.current = result.revision;
        set((v) => ({
          ...v,
          book: { ...v.book, draft, revision: result.revision },
        }));
        if (n === edits.current) {
          mark(false);
        }
      } catch (e) {
        if (n === edits.current)
          fail(e.message || "自動保存できませんでした。");
      } finally {
        locked.current = false;
        savingNow(false);
      }
    }, 2000);
    return () => clearTimeout(timer);
  }, [dirty, draft, busy, saving, error, book]);
  async function run(job: () => Promise<void>) {
    if (locked.current) return;
    locked.current = true;
    wait(true);
    fail("");
    say("");
    try {
      await job();
    } catch (e) {
      fail(e.message || "通信エラー");
    } finally {
      locked.current = false;
      wait(false);
    }
  }
  async function reload() {
    const v = await call<Studio>("studio");
    revision.current = v.book?.revision || 0;
    set(v);
  }
  useEffect(() => {
    void run(reload);
    const watch = supabase?.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") location.reload();
    });
    return () => watch?.data.subscription.unsubscribe();
  }, []);
  function update(change: Partial<Draft>) {
    edits.current++;
    fail("");
    write((v) => ({ ...v, ...change }));
    mark(true);
    say("");
  }
  async function submit(publish: boolean, destination: Destination = target) {
    if (publish && destination !== "general" && !partner) return;
    const payload = manuscript(
      draft,
      revision.current,
      publish,
      publish ? destination : "general",
      partner?.id || null,
      book.publisher,
      partner?.publisher,
    );
    const labels = [
      destination !== "customer" ? book : null,
      destination !== "general" ? partner : null,
    ]
      .filter(Boolean)
      .map((b) => "「" + b.title + "」第" + (b.last_number + 1) + "号")
      .join(" と ");
    if (
      publish &&
      !confirm(
        labels +
          " を発行しますか？ 表紙と目次は一般公開されます。発行後の修正はできません。",
      )
    )
      return;
    await run(async () => {
      const r = await call<{ revision: number }>(publish ? "publish" : "save", {
        book: book.id,
        ...context,
        destination: publish ? destination : "general",
        revision: payload.revision,
        draft,
      });
      revision.current = r.revision;
      mark(false);
      if (publish) {
        write(undefined);

        inspect("");
        tab(destination === "customer");
        say(labels + " を発行しました。");
        await reload();
      } else {
        set({ ...data, book: { ...book, draft, revision: r.revision } });
        say("下書きを保存しました");
      }
    });
  }
  useEffect(() => {
    if (!dirty || !draft) return;
    function warn(e: BeforeUnloadEvent) {
      e.preventDefault();
      e.returnValue = true;
    }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty, draft]);
  function start() {
    const d = book.draft || {
      ...empty(book.design),
      panels: [articleTemplate(sample[book.design])],
    };
    changeTarget(customerTab && partner ? "customer" : "general");
    write({
      ...d,
      design:
        d.design ??
        data.previousDesign ??
        (book.draft ? standard : applyCover({ ...standard, theme: 1 }, "01")),
      customerCover: d.customerCover || lake(partner?.design ?? book.design),
      body: "",
      panels: d.panels ?? [{ kind: "text", text: d.body }],
    });

    mark(false);
    say("");
    fail("");
  }
  async function copy(href: string) {
    try {
      await navigator.clipboard.writeText(location.origin + href);
      say("URLをコピーしました");
    } catch {
      prompt("URL", location.origin + href);
    }
  }

  const pickPhoto: PickPhoto = (file, done, isCover = false) => {
    if (saving) {
      fail("保存後にもう一度画像を選択してください。");
      return;
    }
    void run(async () => done(await photo(file, isCover)));
  };
  function activate(v: Setup) {
    if (book || v.audience !== "general" || v.fee !== "free") return;
    if (
      !confirm(
        "「" +
          v.title +
          "」の誌名・発行者名・紹介文・線画を公開し、無料購読の受付を開始しますか？ 本文は下書きのままです。メールは送りません。",
      )
    )
      return;
    void run(async () => {
      manuscript(v.draft, 0, false, "general", null, v.publisher);
      const { id } = await call<{ id: string }>("create", {
        title: v.title,
        publisher: v.publisher,
        org: v.org || null,
        intro: v.intro,
        design: Math.max(
          0,
          themes.findIndex((_, i) => lake(i) === v.draft.cover),
        ),
        open: v.open,
      });
      try {
        await call("save", {
          book: id,
          revision: 0,
          draft: v.draft,
          publisher: v.publisher,
        });
      } catch {
        fail(
          "募集は開始されましたが、原稿の保存を確認できません。端末の原稿は「新しい誌面を試す」に残っています。",
        );
        await reload();
        return;
      }
      say("先行購読の受付を開始し、創刊号の下書きを保存しました。");
      await reload();
    });
  }
  const composing = data && (!book || creating || draft);
  return (
    <main
      className={
        composing
          ? "min-h-screen bg-[#f5f6f7] text-slate-900"
          : "min-h-screen bg-[#f5f6f7] px-3 py-5 text-slate-900"
      }
    >
      <div className={composing ? "w-full" : "mx-auto max-w-4xl space-y-5"}>
        {!composing && (
          <>
            {" "}
            <MyAreaHeader title="NEWSLETTER" area="studio" />
            <div className="flex flex-wrap justify-between gap-2 text-sm">
              <a href="/my/works">← 作品一覧</a>
              <span>無料は1誌まで　各誌100人まで（開発版）</span>
            </div>
          </>
        )}{" "}
        {error && (
          <p
            role="alert"
            className="sticky top-2 z-10 rounded-xl bg-red-50 p-4 text-red-900"
          >
            {error === "login" ? (
              <a className="underline" href={login("/my/newsletters")}>
                ログインして始める
              </a>
            ) : (
              error
            )}
          </p>
        )}
        {note && (
          <p
            role="status"
            className="rounded-xl bg-emerald-50 p-3 text-emerald-900"
          >
            {note}
          </p>
        )}
        {busy && <p role="status">処理中…</p>}
        <fieldset disabled={busy} inert={busy} className="min-w-0 space-y-5">
          {!data ? null : !book || creating ? (
            <Launch
              key={data.owner}
              owner={data.owner}
              data={data}
              photo={pickPhoto}
              activate={!book ? activate : undefined}
              close={book ? () => setCreating(false) : undefined}
            />
          ) : draft ? (
            <WritingDesk
              entitlements={data.entitlements}
              book={book}
              partner={partner}
              draft={draft}
              update={update}
              photo={pickPhoto}
              openLatest={book.open_latest}
              status={saving ? "保存中…" : dirty ? "保存する" : "保存済み"}
              save={() =>
                void submit(false).catch(() =>
                  fail("本文とタイトルを確認してください。"),
                )
              }
              exit={() => {
                if (
                  !saving &&
                  (!dirty || confirm("未保存の変更を破棄して戻りますか？"))
                ) {
                  write(undefined);
                  mark(false);
                  say("");
                  fail("");
                }
              }}
              dispatch={
                <div className="space-y-4 p-5">
                  <div className="flex gap-2">
                    <button
                      className={target === "general" ? primary : secondary}
                      onClick={() => changeTarget("general")}
                    >
                      一般用
                    </button>
                    <button
                      className={target === "customer" ? primary : secondary}
                      onClick={() => changeTarget("customer")}
                    >
                      顧客用
                    </button>
                  </div>
                  {target === "customer" && !partner && (
                    <p className="text-sm text-amber-800">
                      顧客用の見本です。発行するには発行管理で顧客誌を追加してください。
                    </p>
                  )}
                  <Cover
                    design={draft.design}
                    book={display}
                    src={issueCover}
                    feature={issueTitle || "無題"}
                    number={display.last_number + 1}
                    author={draft.author}
                  />
                  <EditionBody
                    design={draft.design}
                    style={draft.design.article}
                    blocks={view.blocks}
                    toc={view.toc}
                  />
                  {!publishable(selected) && (
                    <p className="text-sm text-amber-800">
                      本文、見出し、画像、ボタンの入力を確認してください。
                    </p>
                  )}
                  <Dispatch
                    key={target}
                    data={data}
                    target={target}
                    ready={!!issueTitle?.trim() && publishable(selected)}
                    both={
                      !!draft.title.trim() &&
                      publishable(selectPanels(panels, "general")) &&
                      publishable(selectPanels(panels, "customer"))
                    }
                    saving={saving}
                    ack={draft.ack}
                    submit={(request) =>
                      void run(async () => {
                        await call(request.action, {
                          ...context,
                          ...request,
                          book: book.id,
                          revision: revision.current,
                          draft,
                        });
                        mark(false);
                        write(undefined);

                        tab(request.destination === "customer");
                        inspect("");
                        say(
                          request.action === "test"
                            ? "テスト版を書棚に掲載しました。指定先の会員登録状況は表示しません。"
                            : "発行を予約しました。",
                        );
                        await reload();
                      })
                    }
                  />
                  <div className="flex flex-wrap gap-2">
                    {" "}
                    <button
                      className={primary}
                      disabled={
                        saving ||
                        !issueTitle?.trim() ||
                        (customer && !partner) ||
                        !publishable(selected)
                      }
                      onClick={() =>
                        void submit(true).catch(() =>
                          fail("本文とタイトルの入力を確認してください。"),
                        )
                      }
                    >
                      {customer
                        ? "顧客用を発行"
                        : mixed || partner
                          ? "一般用を発行"
                          : "今すぐ発行"}
                    </button>
                    {partner && (
                      <button
                        className={secondary}
                        disabled={
                          saving ||
                          !draft.title.trim() ||
                          !publishable(selectPanels(panels, "general")) ||
                          !publishable(selectPanels(panels, "customer"))
                        }
                        onClick={() =>
                          void submit(true, "both").catch(() =>
                            fail("両誌の本文・タイトルを確認してください。"),
                          )
                        }
                      >
                        2誌同時に発行
                      </button>
                    )}
                  </div>
                </div>
              }
            />
          ) : (
            <>
              <button
                className={secondary}
                onClick={() => {
                  setCreating(true);
                  say("");
                  fail("");
                }}
              >
                ＋ 新しい誌面を試す
              </button>
              {partner ? (
                <div className="flex gap-2">
                  {[false, true].map((v) => (
                    <button
                      key={String(v)}
                      className={v === customerTab ? primary : secondary}
                      onClick={() => {
                        tab(v);
                        inspect("");
                      }}
                    >
                      {v ? "顧客用" : "一般用"}
                    </button>
                  ))}
                </div>
              ) : (
                !data.schedule && <PairForm data={data} change={change} />
              )}
              <DispatchStatus data={data} active={active} change={change} />
              <section className={card}>
                <div className="flex flex-wrap gap-5">
                  <img
                    className="w-44 rounded-xl object-cover"
                    src={lake(current.design)}
                    alt=""
                  />
                  <div className="min-w-0">
                    <small>
                      {current.last_number ? "発行中" : "創刊準備中"}
                      　／　購読者 {active.subscribers}人
                    </small>
                    <h2 className={title}>{current.title}</h2>
                    <p>{current.publisher}</p>
                  </div>
                </div>
                <Upgrades key={current.id} book={current.id} />
                <PublicationSettings
                  key={current.id + current.revision}
                  data={active}
                  change={change}
                />
                <p className="text-sm">
                  {current.customer ? "招待制 ・ " : null}
                  {current.open_latest
                    ? "最新号を一般公開（記事ごとの指定が優先）"
                    : "表紙・目次・見本に指定した記事を一般公開"}{" "}
                  ・ メール配信なし
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    disabled={!!data.schedule}
                    className={primary}
                    onClick={start}
                  >
                    {book.draft
                      ? "下書きを開く"
                      : current.last_number
                        ? "＋ 次号を作成"
                        : "創刊号を作成"}
                  </button>
                  <a className={secondary} href={url(current.id)}>
                    公開ページ
                  </a>
                  <button
                    className={secondary}
                    onClick={() => copy(url(current.id))}
                  >
                    固定URLをコピー
                  </button>
                  <button
                    className={secondary}
                    onClick={() => void run(reload)}
                  >
                    更新
                  </button>
                </div>
                {!current.customer && (
                  <ShareImage
                    key={current.id + current.last_number}
                    book={current.id}
                  />
                )}
              </section>
              <section className={card}>
                <h2 className="text-lg font-bold">発行履歴と閲覧状況</h2>
                {!active.issues.length && (
                  <p>発行後、号ごとの閲覧状況がここに表示されます。</p>
                )}
                {active.issues.map((i) => (
                  <div key={i.id} className="space-y-3 border-t py-4">
                    <p className="text-sm">
                      {date(i.date)}　 第{i.number}号
                    </p>
                    <a
                      className="block break-words text-lg font-bold"
                      href={url(current.id, i.id)}
                    >
                      {i.title} ↗
                    </a>
                    <p>
                      発行時 {i.total}人　閲覧 {i.opened}人（
                      {pct(i.opened, i.total)}）
                      {i.ack &&
                        "　確認 " +
                          i.confirmed +
                          "人（" +
                          pct(i.confirmed, i.total) +
                          "）"}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <button
                        className={secondary}
                        onClick={() => inspect(report === i.id ? "" : i.id)}
                      >
                        読者別の状況
                      </button>
                      <button
                        className={secondary}
                        onClick={() => copy(url(current.id, i.id))}
                      >
                        号別URLをコピー
                      </button>
                    </div>
                    {!current.customer && (
                      <ShareImage book={current.id} issue={i.id} />
                    )}
                    {report === i.id && (
                      <Report book={current.id} issue={i.id} ack={i.ack} />
                    )}
                  </div>
                ))}
              </section>
            </>
          )}
        </fieldset>
      </div>
    </main>
  );
}
