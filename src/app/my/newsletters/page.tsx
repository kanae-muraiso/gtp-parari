"use client";
import { useState, useEffect, useRef } from "react";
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
import { Cover, CoverSettings } from "@/components/parari/newsletter/Cover";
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
  OrganizationSelect,
  PublicationSettings,
  PairForm,
} from "@/components/parari/newsletter/PublicationSettings";
import {
  Dispatch,
  DispatchStatus,
} from "@/components/parari/newsletter/Dispatch";
import {
  articleTemplate,
  PanelEditor,
} from "@/components/parari/newsletter/PanelEditor";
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
async function photo(file: File, cover = false) {
  if (
    !/^image\/(jpeg|png|webp)$/.test(file.type) ||
    file.size > 12 * 1024 * 1024
  )
    throw Error("12MB以内のJPEG・PNG・WebPを選択してください。");
  const im = await createImageBitmap(file);
  const canvas = document.createElement("canvas"),
    ctx = canvas.getContext("2d");
  const ratio = cover ? Math.min(2, Math.max(0.8, im.width / im.height)) : 2;
  const width = Math.min(im.width, im.height * ratio);
  try {
    for (const size of [1200, 900, 640]) {
      canvas.width = size;
      canvas.height = size / ratio;
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, size, size / ratio);
      ctx.drawImage(
        im,
        (im.width - width) / 2,
        (im.height - width / ratio) / 2,
        width,
        width / ratio,
        0,
        0,
        size,
        size / ratio,
      );
      const jpeg = canvas.toDataURL("image/jpeg", 0.82);
      if (jpeg.length <= 240000) return jpeg;
    }
    throw Error("画像を小さくしてお試しください。");
  } finally {
    im.close();
  }
}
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
  const [design, choose] = useState(0),
    [name, rename] = useState(""),
    [publisher, by] = useState(""),
    [intro, describe] = useState(""),
    [open, expose] = useState(false);
  const [draft, write] = useState<Draft>(),
    [preview, show] = useState<"edit" | "guest" | "member">("edit"),
    [report, inspect] = useState("");
  const [dirty, mark] = useState(false),
    locked = useRef(false),
    revision = useRef(0);
  const book = data?.book;
  const [org, pick] = useState("");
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
    if (!draft || !dirty || busy || error || preview !== "edit") return;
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
          say("自動保存しました");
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
  }, [dirty, draft, busy, saving, preview, error, book]);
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
        show("edit");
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
      design: d.design ?? data.previousDesign ?? standard,
      customerCover: d.customerCover || lake(partner?.design ?? book.design),
      body: "",
      panels: d.panels ?? [{ kind: "text", text: d.body }],
    });
    show("edit");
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
  return (
    <main className="min-h-screen bg-[#f5f6f7] px-3 py-5 text-slate-900">
      <div className="mx-auto max-w-4xl space-y-5">
        <MyAreaHeader title="NEWSLETTER" area="studio" />
        <div className="flex flex-wrap justify-between gap-2 text-sm">
          <a href="/my/works">← 作品一覧</a>
          <span>無料は1誌まで　各誌100人まで（開発版）</span>
        </div>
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
        <fieldset disabled={busy} className="min-w-0 space-y-5">
          {!data ? null : !book ? (
            <form
              className={card}
              onSubmit={(e) => {
                e.preventDefault();
                if (
                  !confirm(
                    "誌名・発行者・紹介文・線画を公開し、先行購読を受け付けますか？",
                  )
                )
                  return;
                void run(async () => {
                  await call("create", {
                    title: name,
                    org: org || null,
                    publisher,
                    intro,
                    design,
                    open,
                  });
                  await reload();
                  say("先行購読の受付を開始しました。");
                });
              }}
            >
              <h2 className={title}>書棚に届くニュースレター</h2>
              <p className="text-sm text-slate-600">
                最初の一冊を作ります。毎号PARARIの書棚に届き、メール配信はありません。
              </p>
              <h3 className="font-bold">01　誌面の線画を選ぶ</h3>
              <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                {themes.map((t, n) => (
                  <button
                    type="button"
                    key={t}
                    aria-pressed={design === n}
                    onClick={() => choose(n)}
                    className={
                      "overflow-hidden rounded-xl border pb-2 text-xs font-bold " +
                      (design === n ? "ring-2 ring-blue-800" : "")
                    }
                  >
                    <img className="mb-2 w-full" src={lake(n)} alt="" />
                    {t}
                  </button>
                ))}
              </div>
              <h3 className="font-bold">02　発行者と誌名</h3>
              <label className="block">
                ニュースレター名
                <input
                  required
                  maxLength={100}
                  value={name}
                  onChange={(e) => rename(e.target.value)}
                  className={input}
                />
              </label>
              <OrganizationSelect
                data={data}
                value={org}
                choose={(id, v) => {
                  pick(id);
                  by(v);
                }}
              />
              <label className="block">
                発行者名
                <input
                  required
                  maxLength={160}
                  readOnly={!!org}
                  value={publisher}
                  onChange={(e) => by(e.target.value)}
                  className={input}
                />
              </label>
              <label className="block">
                紹介文（任意）
                <input
                  maxLength={300}
                  value={intro}
                  onChange={(e) => describe(e.target.value)}
                  className={input}
                />
              </label>
              <h3 className="font-bold">03　未購読者に見せる範囲</h3>
              <select
                aria-label="公開範囲"
                className={input}
                value={open ? "all" : "toc"}
                onChange={(e) => expose(e.target.value === "all")}
              >
                <option value="toc">トップ画像と目次のみ</option>
                <option value="all">最新号の全文</option>
              </select>
              <p className="text-sm">
                誌名・発行者・紹介文と各号のタイトル、トップ画像、目次は一般公開されます。過去号の本文は購読者限定です。この開発版では創刊後の誌名・公開設定の変更や廃刊はできません。
              </p>
              <button
                className={primary}
                disabled={!name.trim() || !publisher.trim()}
              >
                誌を作成して先行購読を受け付ける
              </button>
            </form>
          ) : draft ? (
            <section inert={busy} className={card}>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  className={secondary}
                  onClick={() => {
                    if (saving) return;
                    if (!dirty || confirm("未保存の変更を破棄しますか？")) {
                      write(undefined);
                      mark(false);
                      say("");
                      fail("");
                    }
                  }}
                >
                  ← 発行管理
                </button>
                {(["edit", "guest", "member"] as const).map((v, j) => (
                  <button
                    key={v}
                    className={preview === v ? primary : secondary}
                    onClick={() => {
                      show(v);
                    }}
                  >
                    {["編集", "未購読者", "購読者"][j]}
                  </button>
                ))}
              </div>
              {preview === "edit" && (
                <div className="space-y-3">
                  <h2 className="font-bold">表紙</h2>
                  <div className="mx-auto max-w-md">
                    <Cover
                      design={draft.design}
                      book={book}
                      src={draft.cover}
                      number={book.last_number + 1}
                      feature={draft.title || "今号の特集タイトル"}
                    />
                  </div>
                  <CoverSettings
                    value={draft.design}
                    change={(design) => update({ design })}
                  />
                </div>
              )}
              {preview === "edit" ? (
                <>
                  {partner && (
                    <h3 className="font-semibold">一般用 ・ {book.title}</h3>
                  )}
                  <input
                    className={input + " font-serif text-2xl font-bold"}
                    maxLength={120}
                    aria-label="今号のタイトル"
                    value={draft.title}
                    onChange={(e) => update({ title: e.target.value })}
                    placeholder="今号のタイトル"
                  />
                  <label className="block cursor-pointer">
                    <span className="mt-2 block text-sm text-blue-900">
                      表紙の写真を選ぶ
                    </span>
                    <input
                      disabled={saving}
                      type="file"
                      className="sr-only"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        e.target.value = "";
                        if (f)
                          void run(async () =>
                            update({ cover: await photo(f, true) }),
                          );
                      }}
                    />
                  </label>
                  <button
                    className={secondary}
                    onClick={() => update({ cover: lake(book.design) })}
                  >
                    線画に戻す
                  </button>
                  {partner && (
                    <div className="space-y-3 rounded-xl bg-slate-50 p-4">
                      <h3 className="font-semibold">
                        顧客用 ・ {partner.title}
                      </h3>
                      <input
                        className={input}
                        aria-label="顧客用タイトル"
                        placeholder="空欄なら一般用と同じタイトル"
                        value={draft.customerTitle || ""}
                        maxLength={120}
                        onChange={(e) =>
                          update({ customerTitle: e.target.value })
                        }
                      />
                      <img
                        src={draft.customerCover}
                        className="w-44 rounded-lg"
                        alt="顧客用の表紙"
                      />
                      <label className="block text-sm">
                        顧客用の写真を選択
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          className="block w-full"
                          disabled={saving}
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            e.target.value = "";
                            if (f)
                              void run(async () =>
                                update({ customerCover: await photo(f, true) }),
                              );
                          }}
                        />
                      </label>
                      <button
                        className={secondary}
                        onClick={() => update({ customerCover: draft.cover })}
                      >
                        一般用の表紙をコピー
                      </button>
                    </div>
                  )}
                  <input
                    aria-label="執筆者"
                    className={input}
                    value={draft.author}
                    onChange={(e) => update({ author: e.target.value })}
                    placeholder="執筆者（任意）"
                    maxLength={100}
                  />
                  <PanelEditor
                    style={draft.design.article}
                    panels={panels}
                    onChange={(v) => update({ panels: v })}
                    chooseImage={(file, done) => {
                      if (saving) {
                        fail("保存後に画像を選択してください。");
                        return;
                      }
                      void run(async () => done(await photo(file)));
                    }}
                  />
                  {partner && (
                    <p className="rounded-lg bg-blue-50 p-3 text-sm">
                      発行前に両方の表紙と目次を確認してください。顧客誌でも表紙・目次は一般公開されます。掲載先が共通の本文は両方に入ります。
                    </p>
                  )}
                  {mixed && !partner && (
                    <p className="rounded-lg bg-amber-50 p-3 text-sm">
                      顧客用はプレビューのみです。一般用を発行すると、共通・顧客用の原稿は下書きに残ります。誌名・今号のタイトル・トップ画像・号の執筆者は共通です。
                    </p>
                  )}
                  <label className="block">
                    <input
                      type="checkbox"
                      checked={draft.ack}
                      onChange={(e) => update({ ack: e.target.checked })}
                    />{" "}
                    読者に「確認しました」を求める
                  </label>
                </>
              ) : (
                <>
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
                    author={preview === "member" ? draft.author : undefined}
                  />
                  <EditionBody
                    style={draft.design.article}
                    blocks={
                      preview === "member" ||
                      (target === "general" && book.open_latest)
                        ? view.blocks
                        : undefined
                    }
                    toc={view.toc}
                  />
                  {!publishable(selected) && (
                    <p className="text-sm text-amber-800">
                      本文、見出し、画像、ボタンの入力を確認してください。
                    </p>
                  )}
                  {preview === "guest" && <p>無料で購読する</p>}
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
                        show("edit");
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
                  {preview === "member" && draft.ack && (
                    <button className={secondary} disabled>
                      確認しました
                    </button>
                  )}
                </>
              )}
              <div className="sticky bottom-2 flex flex-wrap items-center gap-2 rounded-xl border bg-white p-3">
                <small aria-live="polite">
                  {saving ? "保存中…" : dirty ? "未保存" : "保存済み"}
                </small>
                <button
                  className={secondary}
                  disabled={saving}
                  onClick={() =>
                    void submit(false).catch(() =>
                      fail("本文とタイトルの入力を確認してください。"),
                    )
                  }
                >
                  下書き保存
                </button>
                {preview === "edit" ? (
                  <button className={primary} onClick={() => show("guest")}>
                    発行前に確認
                  </button>
                ) : (
                  <>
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
                  </>
                )}
              </div>
            </section>
          ) : (
            <>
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
                <PublicationSettings
                  key={current.id + current.revision}
                  data={active}
                  change={change}
                />
                <p className="text-sm">
                  {current.customer ? "招待制 ・ " : null}
                  {current.open_latest
                    ? "最新号の全文を一般公開"
                    : "トップ画像と目次を一般公開"}{" "}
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
