"use client";
import { useState } from "react";
import { inviteList, type Destination } from "@/lib/parari/newsletter/edition";
import { proofUrl, Studio, primary, secondary } from "./client";
const input = "mt-2 block w-full min-w-0 rounded-lg border bg-white px-2 py-2";
const names = { general: "一般用", customer: "顧客用", both: "2誌同時" };
const jst = (iso: string) =>
  new Date(iso).toLocaleString("ja-JP", {
    timeZone: "Asia/Tokyo",
    dateStyle: "medium",
    timeStyle: "short",
  });
function TimeField({
  value,
  set,
}: {
  value: string;
  set: (s: string) => void;
}) {
  return (
    <label className="block">
      発行日時（日本時間 JST）
      <input
        className={input}
        type="datetime-local"
        value={value}
        onChange={(e) => set(e.target.value)}
      />
    </label>
  );
}
type Request = {
  action: "test" | "schedule";
  destination: Destination;
  emails?: string;
  due?: string;
};
export function Dispatch({
  data,
  target,
  ready,
  both,
  saving,
  ack,
  submit,
}: {
  data: Studio;
  target: "general" | "customer";
  ready: boolean;
  both: boolean;
  saving: boolean;
  ack: boolean;
  submit: (request: Request) => void;
}) {
  const [addresses, edit] = useState(""),
    [due, set] = useState("");
  const active = target === "general" ? data : data.partner;
  if (!active) return null;
  const list = inviteList(addresses);
  const valid = list.emails.length <= 10 && !list.invalid.length;
  function reserve(destination: Destination) {
    if (
      confirm(
        names[destination] +
          "を " +
          due.replace("T", " ") +
          "（日本時間）に正式発行しますか？ 発行後の修正はできません。",
      )
    )
      submit({ action: "schedule", destination, due: due + ":00+09:00" });
  }
  return (
    <fieldset disabled={saving} className="min-w-0 space-y-3 text-sm">
      <div className="space-y-2 rounded-xl bg-slate-50 p-4">
        <b>発行前の確認</b>
        {[data, ...(data.partner ? [data.partner] : [])].map((v) => (
          <p
            key={v.book.id}
            className={active === v ? "font-semibold text-blue-900" : ""}
          >
            {v.book.title} 第{v.book.last_number + 1}号 ／ {v.book.publisher} ／{" "}
            {v.book.customer ? "招待制" : "一般"}・無料 ／ 現在 {v.subscribers}{" "}
            人 ／ {v.book.open_latest ? "最新号全文を公開" : "表紙と目次を公開"}
          </p>
        ))}
        <p>
          確認ボタン{ack ? "あり" : "なし"} ・
          書棚に掲載。メール・端末へのプッシュ配信はありません。
        </p>
      </div>
      <details className="space-y-3 rounded-xl border border-amber-300 bg-amber-50 p-4">
        <summary className="cursor-pointer font-semibold">
          テスト発行（{names[target]}）
        </summary>
        <p>
          自分の書棚で確認できます。ほかの人にも見せる場合は、確認済みのPARARI登録メールアドレスを10件まで入力してください。指定した人は購読資格にかかわらず、この版の全文を読めます。
        </p>
        <textarea
          className={input}
          aria-label="テスト発行先"
          placeholder="自分だけなら空欄のまま"
          maxLength={3000}
          value={addresses}
          onChange={(e) => edit(e.target.value)}
        />
        {active.emails?.length > 0 && (
          <button
            className={secondary}
            onClick={() => edit(active.emails.join("\n"))}
          >
            前回の宛先を使う
          </button>
        )}
        {!valid && (
          <p role="alert">メールアドレスの形式と件数を確認してください。</p>
        )}
        <button
          className={primary}
          disabled={!ready || !valid}
          onClick={() => {
            if (
              confirm(
                active.book.title +
                  " のテスト版を自分" +
                  (list.emails.length ? "と次の宛先に指定した会員" : "") +
                  "の書棚に掲載します。前のテスト版は失効します。\n" +
                  list.emails.join("\n"),
              )
            )
              submit({
                action: "test",
                destination: target,
                emails: addresses,
              });
          }}
        >
          テスト発行する
        </button>
      </details>
      <details className="space-y-3 rounded-xl border p-4">
        <summary className="cursor-pointer font-semibold">予約発行</summary>
        <TimeField value={due} set={set} />
        <p>
          毎分、予約を確認します。購読者数は実際の発行時点で確定します。原稿を直す場合は予約解除後に再予約してください。
        </p>
        <div className="flex flex-wrap gap-2">
          <button
            className={primary}
            disabled={!due || !ready}
            onClick={() => reserve(target)}
          >
            {names[target]}を予約
          </button>
          {data.partner && (
            <button
              className={secondary}
              disabled={!due || !both}
              onClick={() => reserve("both")}
            >
              2誌同時に予約
            </button>
          )}
        </div>
      </details>
    </fieldset>
  );
}
export function DispatchStatus({
  data,
  active,
  change,
}: {
  data: Studio;
  active: Studio;
  change: (
    action: string,
    fields: Record<string, unknown>,
    message: string,
  ) => Promise<void>;
}) {
  const [due, set] = useState("");
  const q = data.schedule,
    t = active.test;
  const args = { book: data.book.id, revision: data.book.revision };
  return (
    <>
      {q && (
        <section className="space-y-3 rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm">
          <h3 className="font-bold">
            {q.failed ? "予約発行に失敗しました" : "発行予約中"}　
            {names[q.destination]}　{jst(q.due)}（日本時間）
          </h3>
          {q.failed ? (
            <p role="alert">
              下書きは残っています。予約を解除し、事業者情報と原稿を確認してから再予約してください。
            </p>
          ) : (
            <>
              <TimeField value={due} set={set} />
              <button
                className={secondary}
                disabled={!due}
                onClick={() => {
                  if (
                    confirm(
                      "予約日時を " +
                        due.replace("T", " ") +
                        "（日本時間）に変更しますか？",
                    )
                  )
                    void change(
                      "reschedule",
                      { ...args, due: due + ":00+09:00" },
                      "予約日時を変更しました。",
                    );
                }}
              >
                予約日時を変更
              </button>
            </>
          )}
          <button
            className={secondary}
            onClick={() => {
              if (confirm("予約を解除して下書きに戻しますか？"))
                void change(
                  "cancel",
                  args,
                  "予約を解除しました。下書きを編集できます。",
                );
            }}
          >
            予約を解除して下書きに戻す
          </button>
        </section>
      )}
      {t && (
        <section className="space-y-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm">
          <h3 className="font-bold">TEST　{t.title}</h3>
          <p>
            {jst(t.created)}（日本時間）
            {t.ack && "　確認 " + t.confirmed + "人（自分を含む）"}
          </p>
          <div className="flex flex-wrap gap-2">
            <a className={primary} href={proofUrl(active.book.id, t.id)}>
              テスト版を開く
            </a>
            <button
              className={secondary}
              onClick={() => {
                if (
                  confirm(
                    "テスト版を全員の書棚から削除し、閲覧を終了しますか？",
                  )
                )
                  void change(
                    "dropTest",
                    { book: active.book.id, issue: t.id },
                    "テストを終了しました。",
                  );
              }}
            >
              テスト終了
            </button>
          </div>
        </section>
      )}
    </>
  );
}
