"use client";

import { useEffect, useState } from "react";
import { classRequest } from "@/lib/classRequests";

type RequestRow = { id: string; enrollment_id: string; requested_at: string; status: string; ends_on: string | null; memberName: string };
const panel = "grid gap-3 rounded-xl border border-neutral-200 bg-white p-4";
const button = "min-h-11 w-fit rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm font-medium disabled:opacity-50";
const primary = "min-h-11 w-fit rounded-lg bg-emerald-800 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50";
export function ClassWithdrawalOperatorPanel({ onChanged }: { onChanged?: () => void }) {
  const [rows, setRows] = useState<RequestRow[]>([]);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState("");
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    void classRequest<{ requests: RequestRow[] }>("/withdrawals", undefined, controller.signal)
      .then(data => { if (!controller.signal.aborted) { setRows(data.requests); setError(""); } })
      .catch(cause => { if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "退会申請を取得できませんでした。"); });
    return () => controller.abort();
  }, [refresh]);
  async function decide(row: RequestRow, accept: boolean) {
    setBusy(row.id); setError(""); setNotice("");
    try {
      const result = await classRequest<{ endsOn?: string; waivedDues?: number; notification?: "sent" | "failed" | "no-recipient" }>("/withdrawals", { action: "decide", id: row.id, accept });
      const notificationText = result.notification === "sent" ? "結果を本人・保護者へメールしました。"
        : result.notification === "no-recipient" ? "連絡先メールが見つからないため、本人・保護者へ別途連絡してください。"
          : "結果メールを送信できませんでした。本人・保護者へ別途連絡してください。";
      setNotice(accept
        ? row.memberName + "さんの退会を承認しました。終了日：" + result.endsOn + (result.waivedDues ? "。終了月より後の未確定月謝 " + result.waivedDues + "件を停止しました。" : "") + " " + notificationText
        : row.memberName + "さんの退会申請を却下しました。 " + notificationText);
      setRefresh(value => value + 1); onChanged?.();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "退会申請を処理できませんでした。"); }
    finally { setBusy(""); }
  }
  return <section className={panel}>
    <h3 className="font-bold">退会申請</h3>
    <p className="text-sm text-neutral-600">承認日が毎月9日までなら当月末、10日以降なら翌月末が終了日です。終了月の月謝は対象に残し、それより後の未確定月謝だけ停止します。</p>
    {error && <p role="alert" className="text-sm text-red-800">{error}</p>}
    {!error && !rows.length && <p className="text-sm text-neutral-600">退会申請はありません。</p>}
    {rows.map(row => <article key={row.id} className="grid gap-2 border-t pt-3 text-sm">
      <div className="flex flex-wrap justify-between gap-2"><strong>{row.memberName}</strong><span>{row.status === "pending" ? "確認待ち" : "終了日 " + (row.ends_on ?? "未確定")}</span></div>
      <p>申請日：{new Intl.DateTimeFormat("ja-JP", { dateStyle: "medium", timeZone: "Asia/Tokyo" }).format(new Date(row.requested_at))}</p>
      {row.status === "pending" && <div className="flex gap-2">
        <button type="button" className={primary} disabled={!!busy} onClick={() => void decide(row, true)}>{busy === row.id ? "処理中…" : "承認して終了日を確定"}</button>
        <button type="button" className={button} disabled={!!busy} onClick={() => void decide(row, false)}>却下</button>
      </div>}
    </article>)}
    {notice && <p role="status" className="text-sm text-emerald-800">{notice}</p>}
  </section>;
}

export function ClassWithdrawalRequestPanel({ schoolId, memberId }: { schoolId: string; memberId: string }) {
  const [row, setRow] = useState<{ enrollment: { status: string; ends_on: string | null }; request: { id: string; status: string; requested_at: string; ends_on: string | null } | null } | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const path = "/withdrawals?school=" + encodeURIComponent(schoolId) + "&member=" + encodeURIComponent(memberId);
    void classRequest<typeof row>(path, undefined, controller.signal)
      .then(data => { if (!controller.signal.aborted && data) { setRow(data); setError(""); } })
      .catch(cause => { if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "退会情報を取得できませんでした。"); });
    return () => controller.abort();
  }, [schoolId, memberId, refresh]);
  async function submit(action: "request" | "cancel") {
    setBusy(true); setError(""); setNotice("");
    try {
      await classRequest("/withdrawals", { action, schoolId, memberId, ...(action === "cancel" ? { id: row?.request?.id } : {}) });
      setNotice(action === "request" ? "退会届を先生に送りました。確認後、終了日が決まります。" : "退会申請を取り消しました。");
      setRefresh(value => value + 1);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "退会手続きを保存できませんでした。"); }
    finally { setBusy(false); }
  }
  if (error && !row) return <section className={panel}><h2 className="font-bold">退会手続き</h2><p role="alert" className="text-sm text-red-800">{error}</p></section>;
  if (!row) return <section className={panel}><h2 className="font-bold">退会手続き</h2><p role="status" className="text-sm">退会情報を確認しています…</p></section>;
  const request = row?.request;
  return <section className={panel} aria-label="退会手続き">
    <h2 className="font-bold">退会手続き</h2>
    {request?.status === "pending" ? <>
      <p className="text-sm">退会届を受け付けています。先生の確認後に終了日が確定します。</p>
      <button type="button" className={button} disabled={busy} onClick={() => void submit("cancel")}>{busy ? "処理中…" : "退会申請を取り消す"}</button>
    </> : request?.status === "accepted" ? <p className="text-sm">退会が確定しました。受講・利用の最終日：<strong>{request.ends_on}</strong></p>
      : row?.enrollment.ends_on ? <p className="text-sm">受講・利用の最終日：<strong>{row.enrollment.ends_on}</strong></p>
        : <><p className="text-sm text-neutral-600">退会届を送ると、先生が確認します。終了日は確認日と月次締切に基づいて決まります。</p>
          <button type="button" className={primary} disabled={busy || row?.enrollment.status !== "active"} onClick={() => void submit("request")}>{busy ? "送信中…" : "退会届を送る"}</button></>}
    {notice && <p role="status" className="text-sm text-emerald-800">{notice}</p>}
    {error && <p role="alert" className="text-sm text-red-800">{error}</p>}
  </section>;
}
