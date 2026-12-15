"use client";
import { useState } from "react";
import { inviteList } from "@/lib/parari/newsletter/edition";
import { primary, secondary, Studio } from "./client";
const input = "block w-full min-w-0 rounded-xl border bg-white p-2";
type Change = (
  action: string,
  fields: Record<string, unknown>,
  message: string,
) => Promise<void>;
export function OrganizationSelect({
  data,
  value,
  choose,
}: {
  data: Studio;
  value: string;
  choose: (id: string, name: string) => void;
}) {
  return (
    <div className="space-y-2 text-sm">
      <label>
        事業者を選択
        <select
          className={input}
          value={value}
          onChange={(e) => {
            const id = e.target.value;
            choose(id, data.organizations.find((o) => o.id === id)?.name || "");
          }}
        >
          <option value="">発行者名を手入力</option>
          {data.organizations.map((o) => (
            <option key={o.id} value={o.id}>
              {o.parent
                ? data.organizations.find((v) => v.id === o.parent)?.name +
                  " ／ "
                : ""}
              {o.name}
            </option>
          ))}
        </select>
      </label>
      <p>
        公開するのは発行者名だけです。
        <a
          className="underline"
          href="/my/organizations"
          target="_blank"
          rel="noreferrer"
        >
          事業者を管理 ↗
        </a>
      </p>
    </div>
  );
}

export function PairForm({ data, change }: { data: Studio; change: Change }) {
  const [name, set] = useState(""),
    [intro, describe] = useState(""),
    [org, pick] = useState(data.book.org_id || ""),
    [publisher, by] = useState(data.book.publisher);
  return (
    <details className="rounded-xl border bg-white p-4">
      <summary className="cursor-pointer font-semibold">
        ＋ 招待制の顧客誌を追加
      </summary>
      <div className="mt-4 space-y-3">
        <p className="text-sm">
          2誌目はPLUS以上・モニター向けです。一般誌とは別のURLと購読者リストを作ります。メールは送信されません。
        </p>
        <label className="block">
          顧客誌の名前
          <input
            className={input}
            value={name}
            maxLength={100}
            onChange={(e) => set(e.target.value)}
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
        <input
          className={input}
          aria-label="顧客誌の発行者名"
          readOnly={!!org}
          value={publisher}
          onChange={(e) => by(e.target.value)}
          maxLength={160}
        />
        <input
          className={input}
          aria-label="顧客誌の紹介文"
          placeholder="紹介文（任意）"
          value={intro}
          onChange={(e) => describe(e.target.value)}
          maxLength={300}
        />
        <button
          className={primary}
          disabled={!name.trim() || !publisher.trim()}
          onClick={() => {
            if (
              confirm(
                "誌名・発行者・紹介文と最新号の表紙・目次は一般公開されます。顧客誌を追加しますか？",
              )
            )
              void change(
                "pair",
                {
                  book: data.book.id,
                  title: name,
                  org: org || null,
                  publisher,
                  intro,
                  design: data.book.design,
                  revision: data.book.revision,
                },
                "顧客誌を追加しました。顧客用の画面で招待先を登録できます。",
              );
          }}
        >
          顧客誌を作成
        </button>
      </div>
    </details>
  );
}
export function PublicationSettings({
  data,
  change,
}: {
  data: Studio;
  change: Change;
}) {
  const b = data.book;
  const [org, pick] = useState(b.org_id || ""),
    [raw, set] = useState("");
  const { emails, invalid, duplicates } = inviteList(raw);
  const add = emails.filter(
    (e) => !data.invites.some((i) => i.email === e) && !invalid.includes(e),
  );
  const publisher = data.organizations.find((o) => o.id === org)?.name;
  return (
    <div className="space-y-4">
      <details>
        <summary className="cursor-pointer text-sm">発行事業者の設定</summary>
        <div className="mt-2 space-y-3">
          <OrganizationSelect data={data} value={org} choose={pick} />
          <button
            className={secondary}
            disabled={!publisher || org === b.org_id}
            onClick={() => {
              if (
                confirm(
                  "発行者名を「" +
                    publisher +
                    "」に変更しますか？ 発行済みの号は変わりません。",
                )
              )
                void change(
                  "bind",
                  { book: b.id, org, publisher, revision: b.revision },
                  "発行事業者を変更しました。",
                );
            }}
          >
            事業者を紐付ける
          </button>
        </div>
      </details>
      {b.customer && (
        <div className="space-y-3 border-t pt-4">
          <h3 className="font-bold">顧客誌への招待</h3>
          <p className="text-sm">
            招待先を登録し、固定URLを直接お知らせください。メールは送信されません。本人が購読を承諾すると書棚に入ります。
          </p>
          <textarea
            aria-label="招待先"
            className={input}
            value={raw}
            placeholder="メールアドレスを改行またはカンマで区切って貼り付け"
            maxLength={20000}
            onChange={(e) => set(e.target.value)}
          />
          {raw && (
            <p className="text-sm">
              新規 {add.length} 件 ／ 重複・登録済み{" "}
              {duplicates + emails.length - invalid.length - add.length} 件 ／
              形式エラー {invalid.length} 件 {invalid.slice(0, 3).join("、")}
            </p>
          )}
          <button
            className={secondary}
            disabled={!add.length || add.length > 100 || !!invalid.length}
            onClick={() => {
              if (confirm(add.length + "件の招待先を登録しますか？"))
                void change(
                  "invite",
                  { book: b.id, emails: add.join("\n") },
                  "招待先を登録しました。",
                );
            }}
          >
            招待先を登録（1回100件まで）
          </button>
          {data.invites.map((v) => (
            <div
              key={v.email}
              className="flex flex-wrap items-center gap-2 text-sm"
            >
              <span className="mr-auto break-all">{v.email}</span>
              <span>{v.active ? "購読中" : "未購読"}</span>
              <button
                className={secondary}
                onClick={() => {
                  if (
                    confirm(
                      v.email +
                        " の招待を取り消しますか？ 購読中の場合は過去号も読めなくなります。",
                    )
                  )
                    void change(
                      "revoke",
                      { book: b.id, emails: v.email },
                      "招待を取り消しました。",
                    );
                }}
              >
                招待取消
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
