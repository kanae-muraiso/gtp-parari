"use client";

import { useCallback, useEffect, useState } from "react";
import { classRequest } from "@/lib/classRequests";

type RequestRow = { id: string; panel_key: string; memberName: string; request_text: string; response_text: string; status: "pending" | "approved" | "denied"; requested_at: string };

export function ClassCommunicationInbox({ onChanged }: { onChanged?: () => void }) {
  const [rows, setRows] = useState<RequestRow[]>([]);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [message, setMessage] = useState("");

  const load = useCallback(async (signal?: AbortSignal) => {
    const result = await classRequest<{ requests: RequestRow[] }>("/communications", undefined, signal);
    setRows(result.requests);
    setDrafts(Object.fromEntries(result.requests.map((row) => [row.id, row.response_text ?? ""])));
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    void load(controller.signal).then(() => setMessage("")).catch((error) => {
      if (!controller.signal.aborted) setMessage(error instanceof Error ? error.message : "通信申請を読み込めませんでした。");
    }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [load]);

  const decide = async (row: RequestRow, status: "approved" | "denied") => {
    setBusyId(row.id); setMessage("");
    try {
      await classRequest("/communications", { action: "decide", id: row.id, status, responseText: drafts[row.id] ?? "" });
      await load();
      setMessage(status === "approved" ? `${row.memberName}さんの申請を許可しました。` : `${row.memberName}さんの申請に回答しました。`);
      onChanged?.();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "回答を保存できませんでした。");
    } finally { setBusyId(""); }
  };

  return <section className="grid gap-3 rounded-2xl border border-emerald-200 bg-white p-4">
    <div className="flex flex-wrap items-center justify-between gap-2"><div><h3 className="font-bold">通信パネルへの申請</h3><p className="text-sm text-neutral-600">回答すると、許可された生徒にはパネル内の次の内容が表示されます。</p></div><button type="button" className="min-h-10 rounded-lg border px-3" disabled={loading} onClick={() => { setLoading(true); void load().catch(e => setMessage(e.message)).finally(() => setLoading(false)); }}>更新</button></div>
    {loading ? <p>申請を読み込んでいます…</p> : rows.length === 0 ? <p className="rounded-xl bg-neutral-50 p-3 text-sm text-neutral-600">通信パネルへの申請はありません。</p> : rows.map((row) => <article key={row.id} className="grid gap-2 rounded-xl border border-neutral-200 p-3">
      <div className="flex flex-wrap justify-between gap-2"><strong>{row.memberName}さん</strong><span className="text-sm text-neutral-600">{row.status === "pending" ? "回答待ち" : row.status === "approved" ? "許可済み" : "許可しない"} ・ {new Date(row.requested_at).toLocaleString("ja-JP")}</span></div>
      <p className="whitespace-pre-wrap rounded-lg bg-neutral-50 p-3 text-sm leading-6">{row.request_text || "申請内容なし"}</p>
      {row.status === "pending" ? <><label className="grid gap-1 text-sm">回答<textarea rows={3} maxLength={5000} className="rounded-lg border p-2" value={drafts[row.id] ?? ""} onChange={event => setDrafts(current => ({ ...current, [row.id]: event.target.value }))} placeholder="生徒に伝える回答を書きます。"/></label><div className="flex flex-wrap gap-2"><button type="button" className="min-h-10 rounded-lg bg-emerald-800 px-3 font-semibold text-white disabled:opacity-50" disabled={busyId === row.id} onClick={() => void decide(row, "approved")}>許可して次へ進める</button><button type="button" className="min-h-10 rounded-lg border px-3 disabled:opacity-50" disabled={busyId === row.id} onClick={() => void decide(row, "denied")}>許可しない</button></div></> : row.response_text ? <p className="whitespace-pre-wrap text-sm text-neutral-700">回答：{row.response_text}</p> : null}
    </article>)}
    {message ? <p role="status" className="text-sm text-neutral-700">{message}</p> : null}
  </section>;
}
