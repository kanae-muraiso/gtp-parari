"use client";
import { useEffect, useState } from "react";
import {
  days,
  setNewsletterMode,
  field,
  localDate,
  nextDate,
  patch,
  split,
} from "@/lib/parari/newsletter/manual";
import { supabase } from "@/lib/supabaseClient";
import { structuredIssue } from "@/lib/parari/newsletter/workDraft";
import { readBookPurpose } from "@/lib/parari/book/mode";
import { call, url } from "./client";
const box =
  "rounded-xl border border-stone-200 bg-white my-3 p-4 space-y-3 text-sm text-stone-800";
const input = "border border-stone-300 bg-white rounded-lg p-2 max-w-full";
const button =
  "rounded-full bg-stone-800 text-white px-4 py-2 disabled:opacity-40";
type Editor = { source: string; change: (s: string) => void };
export function ManualBook({ source, change }: Editor) {
  if (split(source).tag !== "BOOK") return null;
  const purpose = readBookPurpose(source);
  const enabled = purpose.mode === "newsletter";
  const set = (s: Record<string, string>) => change(patch(source, s));
  const weekly = field(source, "frequency") === "weekly";
  return (
    <section className={box}>
      <label className="font-bold">
        <input
          type="checkbox"
          checked={enabled}
          onChange={(e) =>
            change(setNewsletterMode(source, e.target.checked ? "" : null))
          }
        />{" "}
        このBOOKをNEWSLETTERとして発行する
      </label>
      {enabled && (
        <>
          <label className="block">
            発行対象　
            <select
              className={input}
              value={purpose.newsletterMode}
              onChange={(e) =>
                change(
                  setNewsletterMode(
                    source,
                    e.target.value as "" | "general" | "customer",
                  ),
                )
              }
            >
              <option value="">未設定（執筆のみ）</option>
              <option value="general">一般向け</option>
              <option value="customer">顧客向け</option>
            </select>
          </label>
          {purpose.newsletterMode === "customer" && (
            <p>
              顧客向けはここで執筆できます。発行には顧客誌の発行画面をお使いください。一般誌への発行はできません。
            </p>
          )}
          <p>
            創刊時はBOOKのタイトルが誌名になります。新しいPAGEを1号分として書き、各PAGEの「今号の発行」で確定します。オフにしても予約は残ります。
          </p>
          <label className="block">
            発行者名　
            <input
              className={input}
              value={field(source, "publisher")}
              placeholder={field(source, "author") || "未入力時は著者名"}
              maxLength={160}
              onChange={(e) => set({ publisher: e.target.value })}
            />
          </label>
          <div className="flex flex-wrap gap-2 items-center">
            標準の発行日時
            <select
              aria-label="発行周期"
              className={input}
              value={weekly ? "weekly" : "manual"}
              onChange={(e) =>
                set(
                  e.target.value === "weekly"
                    ? {
                        frequency: "weekly",
                        publishDay: "monday",
                        publishTime: "08:00",
                        timezone: "Asia/Tokyo",
                      }
                    : { frequency: "manual" },
                )
              }
            >
              <option value="manual">手動</option>
              <option value="weekly">毎週</option>
            </select>
            {weekly && (
              <>
                <select
                  aria-label="曜日"
                  className={input}
                  value={field(source, "publishDay") || "monday"}
                  onChange={(e) => set({ publishDay: e.target.value })}
                >
                  {days.map((d, i) => (
                    <option key={d} value={d}>
                      {"日月火水木金土"[i]}曜日
                    </option>
                  ))}
                </select>
                <input
                  className={input}
                  type="time"
                  aria-label="発行時間"
                  value={field(source, "publishTime") || "08:00"}
                  onChange={(e) => set({ publishTime: e.target.value })}
                />{" "}
                日本時間
              </>
            )}
          </div>
          <p>
            発行時にはBOOKと原稿のPAGEを非公開にする必要があります。新しく追加する空白のPAGEは非公開で作成します。
          </p>
          <a
            className="underline"
            href="/my/newsletters"
            target="_blank"
            rel="noreferrer"
          >
            購読者・予約の管理
          </a>
        </>
      )}
    </section>
  );
}
type Check = {
  title: string;
  publisher: string;
  number: number;
  headline: string;
  due: string | null;
  cover: string;
  subscribers: number;
  open: boolean;
  binding: boolean;
  stamp: string;
  ack: boolean;
  existing: boolean;
};
type Response = {
  protect?: "BOOK" | "PAGE";
  message?: string;
  preview?: Check;
  id?: string;
};
function display(date: string | null) {
  return date
    ? localDate(date).replace("T", " ") + "（日本時間）"
    : "手動・確定時に発行";
}
export function ManualIssue({
  book,
  page,
  header,
  source,
  change,
  busy,
  bookRev,
  pageRev,
}: Editor & {
  book: string;
  page: string;
  header: string;
  busy: boolean;
  bookRev: number;
  pageRev: number;
}) {
  const [check, setCheck] = useState<Check>();
  const [pending, wait] = useState(false);
  const [note, say] = useState("");
  const [link, done] = useState("");
  const [protect, setProtect] = useState<Response["protect"]>();
  useEffect(() => {
    setProtect(undefined);
    setCheck(undefined);
    say("");
    done("");
  }, [source, header, page, bookRev, pageRev]);
  const purpose = readBookPurpose(header);
  const canPublish =
    purpose.mode === "newsletter" && purpose.newsletterMode === "general";
  const mode = field(source, "publishMode") || "inherit";
  const at = field(source, "publishAt");
  let summary = "",
    invalid = false;
  try {
    summary = display(nextDate(header, source));
  } catch (e) {
    invalid = true;
    summary = (e as Error).message;
  }
  async function makePrivate() {
    if (
      !protect ||
      !window.confirm(
        "この" +
          protect +
          "を非公開にしますか？ 共有中のURLからも他の人が読めなくなります。",
      )
    )
      return;
    wait(true);
    try {
      const token = (await supabase?.auth.getSession())?.data.session
        ?.access_token;
      if (!token) throw Error("ログインしてください。");
      const res = await fetch("/api/works/visibility", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + token,
        },
        body: JSON.stringify({
          workId: protect === "BOOK" ? book : page,
          visibility: "private",
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok)
        throw Error(data.message || "非公開に変更できませんでした。");
      setProtect(undefined);
      say(protect + "を非公開にしました。もう一度発行内容をご確認ください。");
    } catch (e) {
      say((e as Error).message);
    } finally {
      wait(false);
    }
  }
  async function submit() {
    wait(true);
    say("");
    try {
      const r = await call<Response>("manual", {
        book,
        page,
        bookRev,
        pageRev,
        confirm: check?.stamp,
      });
      setProtect(r.protect);
      setCheck(r.preview);
      if (r.message) say(r.message);
      if (r.id) {
        done(url(r.id));
        say(
          check?.due
            ? "予約しました。原稿を修正する場合は予約を取り消して再予約してください。"
            : "発行しました。",
        );
      }
    } catch (e) {
      setCheck(undefined);
      say((e as Error).message);
    } finally {
      wait(false);
    }
  }
  return (
    <details className={box}>
      <summary className="cursor-pointer font-bold">
        今号の発行　<span className="font-normal">{summary}</span>
      </summary>
      <div className="flex flex-wrap gap-2">
        <select
          className={input}
          aria-label="今号の発行方法"
          value={mode}
          onChange={(e) =>
            change(
              patch(source, { publishMode: e.target.value, publishAt: "" }),
            )
          }
        >
          <option value="inherit">BOOKの設定に従う</option>
          <option value="scheduled">今号だけ日時指定</option>
          <option value="manual">今号だけ手動</option>
        </select>
        {mode === "scheduled" && (
          <input
            aria-label="今号の発行日時（日本時間）"
            className={input}
            type="datetime-local"
            value={at.slice(0, 16)}
            onChange={(e) =>
              change(
                patch(source, {
                  publishAt: e.target.value ? e.target.value + ":00+09:00" : "",
                }),
              )
            }
          />
        )}
      </div>
      {structuredIssue(source) ? (
        <p>
          今号で作った表紙・目次と記事ごとの閲覧範囲を使います。保存だけでは発行されません。
        </p>
      ) : (
        <>
          <p>発行用の表紙を選択（本文中の画像はそのままです）</p>
          <div className="flex gap-2 overflow-x-auto p-1">
            {Array.from({ length: 8 }, (_, i) => (
              <button
                key={i}
                type="button"
                className="shrink-0 aria-pressed:ring-2 ring-sky-700 rounded"
                aria-pressed={Number(field(source, "newsletterCover")) === i}
                onClick={() =>
                  change(patch(source, { newsletterCover: String(i) }))
                }
              >
                <img
                  loading="lazy"
                  width={88}
                  alt={"表紙 " + (i + 1)}
                  src={"/newsletter/retro/" + i + ".webp"}
                />
              </button>
            ))}
          </div>
          <p>
            保存だけでは発行されません。確定時の本文を1本の記事として発行します。
          </p>
        </>
      )}
      {check && (
        <div className="bg-stone-50 p-3 space-y-2">
          <img src={check.cover} alt="今号の表紙" className="w-full max-w-sm" />
          <strong>
            {check.title}　第{check.number}号「{check.headline}」
          </strong>
          <p>
            発行者　{check.publisher} ／ {display(check.due)}
          </p>
          <p>
            一般誌・購読者は現在{check.subscribers}人。
            {check.open
              ? "最新号の全文を一般公開します。"
              : "本文は購読者に限定します。"}
            {check.ack && "読了確認が必要です。"}
          </p>
          {check.existing && (
            <p>
              {check.binding
                ? "確定するとこのBOOKを既存の一般誌に紐付けます。"
                : ""}
              既存誌の誌名・発行者・公開条件を使用します。
            </p>
          )}
          <p>
            発行時点の購読者に届きます。既存のテスト版は発行時に終了します。
          </p>
        </div>
      )}
      {note && <p role="status">{note}</p>}
      {!canPublish ? (
        <p>
          {purpose.mode === "newsletter" &&
          purpose.newsletterMode === "customer"
            ? "顧客向けは専用の発行画面をご利用ください。"
            : "発行するにはBOOKの設定で発行対象を選んでください。"}
        </p>
      ) : protect ? (
        <button
          type="button"
          disabled={pending || busy}
          className={button}
          onClick={makePrivate}
        >
          {protect}を非公開にする
        </button>
      ) : link ? (
        <a href={link} target="_blank" rel="noreferrer" className="underline">
          読者用ページを開く
        </a>
      ) : (
        <button
          type="button"
          className={button}
          disabled={invalid || pending || busy}
          onClick={submit}
        >
          {pending
            ? "処理中…"
            : busy
              ? "保存を確認中…"
              : !check
                ? "発行内容を確認"
                : check.due
                  ? "発行予約を確定"
                  : "今すぐ発行"}
        </button>
      )}
      {check && (
        <button
          type="button"
          className="ml-3"
          disabled={pending}
          onClick={() => setCheck(undefined)}
        >
          戻る
        </button>
      )}
      <a
        className="block underline"
        href="/my/newsletters"
        target="_blank"
        rel="noreferrer"
      >
        予約の確認・取り消し
      </a>
    </details>
  );
}
