"use client";
import { useParams } from "next/navigation";
import { useState, useEffect } from "react";
import {
  call,
  Reading,
  primary,
  login,
  proofUrl,
} from "@/components/parari/newsletter/client";
import { Cover } from "@/components/parari/newsletter/Cover";
import { EditionBody } from "@/components/parari/newsletter/EditionBody";
import { supabase } from "@/lib/supabaseClient";
export default function Proof() {
  const { book, id } = useParams<{ book: string; id: string }>();
  const [value, set] = useState<Reading & { cover: string }>(),
    [error, fail] = useState(""),
    [busy, wait] = useState(false);
  useEffect(() => {
    let live = true;
    async function load() {
      try {
        const r = await call<Reading & { cover: string }>("proof", {
          book,
          issue: id,
        });
        if (live) {
          set(r);
          fail("");
        }
      } catch (e) {
        if (live) {
          set(undefined);
          fail(
            e.message === "login"
              ? "login"
              : "テスト版を開けません。対象外か、発行者がテストを終了しました。",
          );
        }
      }
    }
    set(undefined);
    void load();
    const listener = supabase?.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") location.reload();
    });
    window.addEventListener("focus", load);
    return () => {
      live = false;
      listener?.data.subscription.unsubscribe();
      window.removeEventListener("focus", load);
    };
  }, [book, id]);
  const v = value?.issue.id === id ? value : undefined;
  return (
    <main className="mx-auto max-w-2xl space-y-5 break-words px-5 pb-16">
      <div className="sticky top-0 z-10 flex justify-between gap-3 bg-amber-100 p-4 text-sm text-amber-950">
        <b>TEST　テスト発行</b>
        <a href="/my/bookshelf">書棚に戻る</a>
      </div>
      {error === "login" ? (
        <a href={login(proofUrl(book, id))}>ログインしてテスト版を読む</a>
      ) : error ? (
        <p role="alert">{error}</p>
      ) : !v ? (
        <p>読み込み中…</p>
      ) : (
        <>
          {v.design ? (
            <Cover
              design={v.design}
              book={v.book}
              feature={v.issue.title}
              src={v.cover}
              author={v.author}
              proof
            />
          ) : (
            <>
              <p>
                {v.book.title}　／　{v.book.publisher}
              </p>
              <h1 className="font-serif text-3xl font-bold">{v.issue.title}</h1>
              {v.author && <p>{v.author}</p>}
              <img
                className="w-full rounded-lg"
                src={v.cover}
                alt="テスト版の表紙"
              />
            </>
          )}
          <EditionBody
            design={v.design}
            style={v.design?.article}
            text={v.body}
            blocks={v.blocks}
            toc={v.toc}
          />
          {v.issue.requires_ack && (
            <button
              className={primary}
              disabled={busy || v.confirmed}
              onClick={async () => {
                wait(true);
                try {
                  await call("ackTest", { book, issue: id });
                  set({ ...v, confirmed: true });
                } catch {
                  fail("確認できませんでした。テスト版を再度開いてください。");
                } finally {
                  wait(false);
                }
              }}
            >
              {v.confirmed ? "✓ テスト確認済み" : "確認しました（テスト）"}
            </button>
          )}
          <p className="text-sm text-slate-600">
            正式な購読や閲覧統計には含まれません。再テスト・正式発行・テスト終了で閲覧できなくなります。
          </p>
        </>
      )}
    </main>
  );
}
