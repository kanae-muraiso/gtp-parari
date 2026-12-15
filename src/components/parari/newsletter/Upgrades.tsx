"use client";
import { useState } from "react";
import { call, primary, secondary } from "./client";
type Request = {
  reader: string;
  email: string;
  requested: string;
  approved: string | null;
  first: number | null;
};
export function Upgrades({ book }: { book: string }) {
  const [rows, set] = useState<Request[]>([]),
    [busy, wait] = useState(false),
    [error, fail] = useState("");
  async function refresh(row?: Request, approve = false) {
    if (busy) return;
    if (
      row &&
      !confirm(
        row.email +
          " の" +
          (approve
            ? "入金を確認し、有料購読を承認しますか？"
            : row.approved
              ? "有料購読を解除し、無料購読に戻しますか？"
              : "申込を取り消しますか？"),
      )
    )
      return;
    wait(true);
    fail("");
    try {
      if (row)
        await call(approve ? "approveUpgrade" : "removeUpgrade", {
          book,
          reader: row.reader,
          requested: row.requested,
        });
      set((await call<{ rows: Request[] }>("upgrades", { book })).rows);
    } catch (e) {
      fail(e.message);
    } finally {
      wait(false);
    }
  }
  return (
    <details
      className="my-4 space-y-3 rounded-xl border p-4"
      onToggle={(e) => {
        if (e.currentTarget.open) void refresh();
      }}
    >
      <summary className="cursor-pointer font-semibold">
        有料購読の申込・承認
      </summary>
      <p className="text-sm">
        料金と支払い方法を読者にご案内ください。入金確認後に承認すると、前号から有料記事を読めるようになります。自動課金・メール送信はありません。
      </p>
      <button disabled={busy} className={secondary} onClick={() => refresh()}>
        {busy ? "処理中…" : "更新"}
      </button>
      {error ? (
        <p role="alert">{error}</p>
      ) : (
        !busy && !rows.length && <p>申込はありません。</p>
      )}
      {rows.map((row) => (
        <div
          className="flex flex-wrap items-center gap-2 border-t py-3"
          key={row.reader}
        >
          <div className="mr-auto break-all">
            {row.email}
            <p className="text-sm">
              {row.approved
                ? "有料購読中 ・ 第" + row.first + "号から"
                : "承認待ち"}{" "}
              ・ {new Date(row.requested).toLocaleDateString()}
            </p>
          </div>
          {!row.approved && (
            <button
              disabled={busy}
              className={primary}
              onClick={() => refresh(row, true)}
            >
              入金確認・承認
            </button>
          )}
          <button
            disabled={busy}
            className={secondary}
            onClick={() => refresh(row)}
          >
            {row.approved ? "無料に戻す" : "申込取消"}
          </button>
        </div>
      ))}
    </details>
  );
}
