"use client";
import { useEffect, useState } from "react";
import { call, ShelfItem, url, proofUrl, TestItem } from "./client";
import { coverSrc } from "@/lib/parari/newsletter/edition";
export default function NewsletterShelf({ user }: { user: string }) {
  const [items, set] = useState<ShelfItem[]>([]);
  const [tests, deliver] = useState<TestItem[]>([]);
  useEffect(() => {
    let live = true;
    function load() {
      void call<{ items: ShelfItem[]; tests?: TestItem[] }>("shelf")
        .then((r) => {
          if (live) {
            set(r.items);
            deliver(r.tests || []);
          }
        })
        .catch(() => {});
    }
    load();
    window.addEventListener("focus", load);
    return () => {
      live = false;
      window.removeEventListener("focus", load);
    };
  }, [user]);
  if (!tests.length && !items.length) return null;
  return (
    <section className="my-6">
      {tests.length > 0 && (
        <div className="mb-5 space-y-2">
          <h2 className="font-bold">テスト発行</h2>
          {tests.map((t) => (
            <a
              href={proofUrl(t.book, t.id)}
              key={t.id}
              className="flex flex-wrap items-center gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3"
            >
              <b className="rounded bg-amber-900 px-2 py-1 text-xs text-white">
                TEST
              </b>
              <span className="min-w-0 break-words">
                {t.title}　／　{t.headline}
              </span>
              {t.confirmed && <small>確認済み</small>}
            </a>
          ))}
        </div>
      )}
      {items.length > 0 && (
        <h2 className="mb-3 font-bold">購読中のニュースレター</h2>
      )}
      <div className="flex gap-4 overflow-x-auto pb-3">
        {items.map((i) => (
          <a
            key={i.id}
            href={url(i.id)}
            className="w-52 shrink-0 overflow-hidden rounded-xl border bg-white"
          >
            <img
              src={coverSrc(i.id, i.issue_id, i.design)}
              alt=""
              className="aspect-[2/1] w-full object-cover"
            />
            <div className="p-3">
              <small className="text-blue-800">
                登録　{i.number ? "第" + i.number + "号" : "創刊準備中"}{" "}
                {i.fresh && <b>NEW</b>}
              </small>
              <h3 className="truncate font-bold">{i.title}</h3>
              <p className="truncate text-sm">{i.headline}</p>
            </div>
          </a>
        ))}
      </div>
    </section>
  );
}
