"use client";
import { useState, useEffect, useRef } from "react";
import {
  call,
  date,
  login,
  primary,
  secondary,
  url,
  Reading,
} from "@/components/parari/newsletter/client";
import { looks } from "@/components/parari/newsletter/paper";
import { Cover } from "@/components/parari/newsletter/Cover";
import { EditionBody } from "@/components/parari/newsletter/EditionBody";
import { coverSrc } from "@/lib/parari/newsletter/edition";
import { supabase } from "@/lib/supabaseClient";
export default function Read({
  book,
  issue,
}: {
  book: string;
  issue?: string;
}) {
  const [value, set] = useState<Reading>(),
    [error, fail] = useState(""),
    [busy, wait] = useState(false),
    [opened, mark] = useState(false);
  const recorded = useRef("");
  useEffect(() => {
    let live = true;
    call<Reading>("read", { book, issue })
      .then((v) => {
        if (live) set(v);
      })
      .catch((e) => {
        if (live) fail(e.message);
      });
    const auth = supabase?.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") location.reload();
    });
    return () => {
      live = false;
      auth?.data.subscription.unsubscribe();
    };
  }, [book, issue]);
  useEffect(() => {
    const id = value?.issue?.id;
    if (!id || !value.member || (!value.body && !value.blocks?.length)) return;
    function record() {
      if (document.visibilityState !== "visible" || recorded.current === id)
        return;
      recorded.current = id;
      call("open", { book, issue: id })
        .then(() => mark(true))
        .catch(() => {
          recorded.current = "";
          fail("閲覧記録を保存できませんでした。再読み込みしてください。");
        });
    }
    record();
    document.addEventListener("visibilitychange", record);
    return () => document.removeEventListener("visibilitychange", record);
  }, [value, book]);
  async function act(action: string) {
    if (busy) return;
    if (
      action === "upgrade" &&
      !confirm(
        "有料購読の申込を発行者に送ります。自動課金はありません。料金と支払い方法は発行者にご確認ください。",
      )
    )
      return;
    if (
      action === "unsubscribe" &&
      !confirm(
        "購読を解除しますか？ 書棚から外れ、購読者限定の号は読めなくなります。",
      )
    )
      return;
    wait(true);
    fail("");
    try {
      await call(action, {
        book,
        issue: value.issue?.id,
        consent: action === "subscribe" || action === "upgrade",
      });
      if (action === "confirm") set({ ...value, confirmed: true });
      else location.reload();
    } catch (e) {
      if (e.message === "login") location.assign(login(url(book, issue)));
      else fail(e.message);
    } finally {
      wait(false);
    }
  }
  if (!value)
    return (
      <p className="p-8">
        {error === "login" ? (
          <a href={login(url(book, issue))}>ログインして読む</a>
        ) : (
          error || "読み込み中…"
        )}
      </p>
    );
  const { issue: i, book: b, member, owner, issues, allowed } = value;
  const current = issues.findIndex((row) => row.id === i?.id);
  return (
    <main className="min-h-screen bg-[#f6f6f2] px-3 py-6 text-slate-900">
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="flex justify-between text-sm">
          <a className="font-bold tracking-widest" href="/my/bookshelf">
            PARARI　LIBRARY
          </a>
          {owner && <a href="/my/newsletters">発行管理へ →</a>}
        </div>
        <article
          style={{
            background: looks[value?.design?.theme]?.[2],
            color: looks[value?.design?.theme]?.[1],
            fontFamily:value?.design ? (looks[value.design.theme]?.[3]?"serif":"sans-serif"):undefined,
          }}
          className="overflow-hidden rounded-xl bg-white shadow-sm"
        >
          {i && value.design ? (
            <a className="block" href={url(book)} aria-label={b.title}>
              <Cover
                design={value.design}
                book={b}
                feature={i.title}
                number={i.number}
                published={i.published_at}
                src={coverSrc(book, i.id, b.design)}
                author={value.author}
              />
            </a>
          ) : (
            <>
              <div className="space-y-2 p-6">
                <a
                  href={url(book)}
                  className="text-sm font-semibold text-blue-900"
                >
                  {b.title}
                </a>
                <h1 className="break-words font-serif text-3xl font-bold">
                  {i?.title || "創刊準備中"}
                </h1>
                <p className="break-words text-sm text-slate-600">
                  {i && "第" + i.number + "号　" + date(i.published_at) + "　"}
                  発行 {b.publisher} {value.author && "／ 執筆 " + value.author}
                </p>
              </div>
              <img
                src={coverSrc(book, i?.id, b.design)}
                alt=""
                className="aspect-[2/1] w-full object-cover"
              />
            </>
          )}
          <div className="p-6 md:p-10">
            {i ? (
              <EditionBody
                design={value.design}
                style={value.design?.article}
                blocks={value.blocks}
                text={value.body}
                toc={value.toc}
              />
            ) : (
              <p>創刊号をお待ちください。</p>
            )}
            {i && !allowed && !value.blocks?.length && (
              <p className="text-center font-semibold">
                本文を読むには購読が必要です。
              </p>
            )}
            {member &&
              (value.body || value.blocks?.length > 0) &&
              i?.requires_ack && (
                <button
                  className={primary + " mt-6"}
                  disabled={busy || !opened || value.confirmed}
                  onClick={() => act("confirm")}
                >
                  {value.confirmed ? "✓ 確認済み" : "確認しました"}
                </button>
              )}
            <section
              id="subscribe"
              className="mt-8 space-y-3 rounded-xl bg-slate-50 p-5"
            >
              <h2
                id={!member ? "upgrade" : undefined}
                className="break-words text-lg font-bold"
              >
                {b.title}
              </h2>
              <p className="break-words">{b.intro}</p>
              {b.customer && (
                <p className="text-sm font-bold">
                  招待制 ・ ご案内を受けたメールアドレスでログインしてください。
                </p>
              )}
              {member && !owner && (value.offer || value.upgrade) && (
                <div id="upgrade" className="space-y-2 border-y py-4">
                  {value.upgrade === "paid" ? (
                    <p>
                      有料購読中 ・ 第{value.firstPaid}
                      号から有料記事を読めます。
                    </p>
                  ) : value.upgrade === "pending" ? (
                    <>
                      <p>
                        有料購読を申込済みです。発行者の入金確認後に有料記事を読めます。
                      </p>
                      <button
                        className={secondary}
                        disabled={busy}
                        onClick={() => act("cancelUpgrade")}
                      >
                        申込を取り消す
                      </button>
                    </>
                  ) : (
                    <>
                      <h3 className="font-bold">有料購読にアップグレード</h3>
                      <p className="text-sm">
                        料金・支払い方法は発行者にご確認ください。自動課金はありません。入金確認後、承認時の前号から有料記事が読めます。
                      </p>
                      <button
                        className={primary}
                        disabled={busy}
                        onClick={() => act("upgrade")}
                      >
                        有料購読に申し込む
                      </button>
                    </>
                  )}
                </div>
              )}
              {owner ? (
                <p>発行者として閲覧中</p>
              ) : member ? (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <a href="/my/bookshelf">購読中 ・ 書棚を見る →</a>
                  <button
                    className={secondary}
                    disabled={busy}
                    onClick={() => act("unsubscribe")}
                  >
                    購読解除
                  </button>
                </div>
              ) : (
                <>
                  <p className="text-sm">
                    毎号PARARIの書棚に届きます。
                    {value.offer
                      ? "有料記事は無料購読後にアップグレードをお申し込みください。"
                      : ""}
                    メール配信はありません。登録メールアドレスと各号の閲覧・確認状況が発行者に共有されます。
                  </p>
                  <button
                    className={primary}
                    disabled={busy}
                    onClick={() => act("subscribe")}
                  >
                    {i ? "無料で購読する" : "無料で先行購読する"}
                  </button>
                </>
              )}
              {error && <p role="alert">{error}</p>}
            </section>
          </div>
        </article>
        {i && (
          <nav className="flex justify-between">
            <span>
              {issues[current + 1] && (
                <a href={url(book, issues[current + 1].id)}>← 前号</a>
              )}
            </span>
            {issues[current - 1] && (
              <a href={url(book, issues[current - 1].id)}>次号 →</a>
            )}
          </nav>
        )}
        {issues.length > 0 && (
          <section>
            <h2 className="mb-3 text-lg font-bold">発行号一覧</h2>
            {issues.map((row) => (
              <a
                className="flex items-center gap-4 border-t py-3"
                key={row.id}
                href={url(book, row.id)}
              >
                <img
                  loading="lazy"
                  src={coverSrc(book, row.id, b.design)}
                  className="aspect-[2/1] w-24 rounded object-cover"
                  alt=""
                />
                <span className="min-w-0 break-words">
                  <small>
                    第{row.number}号　{date(row.date)}{" "}
                    {row.id === i.id && "・表示中"}
                  </small>
                  <br />
                  {row.title}
                </span>
              </a>
            ))}
          </section>
        )}
      </div>
    </main>
  );
}
