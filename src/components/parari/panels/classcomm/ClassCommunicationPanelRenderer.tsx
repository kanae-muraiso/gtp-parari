"use client";

import { useCallback, useEffect, useState } from "react";
import type { PanelRendererProps } from "../panelDefinitionTypes";
import { supabase } from "@/lib/supabaseClient";
import type { ClassCommunicationData } from "./classCommunicationTypes";

type CommunicationRequest = {
  id: string;
  status: "pending" | "approved" | "denied";
  response_text?: string;
};
type MemberOption = { id: string; name: string; role?: string };
type ChoiceOption = { id: string; label: string };

export function ClassCommunicationPanelRenderer({ data, renderNestedPanelViewer }: PanelRendererProps<ClassCommunicationData>) {
  const [memberId, setMemberId] = useState("");
  const [memberOptions, setMemberOptions] = useState<MemberOption[]>([]);
  const [record, setRecord] = useState<CommunicationRequest | null>(null);
  const [afterSsot, setAfterSsot] = useState("");
  const [mode, setMode] = useState<ClassCommunicationData["mode"]>(data.mode);
  const [choices, setChoices] = useState<ChoiceOption[]>([]);
  const [selectedChoiceId, setSelectedChoiceId] = useState("");
  const [selectedChoiceLabel, setSelectedChoiceLabel] = useState("");
  const [branchSsot, setBranchSsot] = useState("");
  const [ownerPreview, setOwnerPreview] = useState(false);
  const [changingChoice, setChangingChoice] = useState(false);
  const [state, setState] = useState<"loading" | "ready" | "login" | "inactive" | "error">("loading");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    setState("loading");
    if (!supabase || !data.schoolId || !data.panelId) { setState("error"); return; }
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.access_token) { setState("login"); return; }
    const auth = { Authorization: `Bearer ${session.access_token}` };
    const previewResponse = await fetch(`/api/classes/communications?preview=1&school=${encodeURIComponent(data.schoolId)}&panel=${encodeURIComponent(data.panelId)}`, { headers: auth, cache: "no-store" });
    const previewBody = await previewResponse.json().catch(() => null);
    if (previewResponse.ok && previewBody?.ok && previewBody.ownerPreview === true) {
      const available = Array.isArray(previewBody.choices) ? previewBody.choices.filter((item: unknown): item is ChoiceOption =>
        Boolean(item && typeof item === "object" && typeof (item as ChoiceOption).id === "string" && typeof (item as ChoiceOption).label === "string")) : [];
      setMode("choice"); setChoices(available); setRecord(null); setMemberOptions([]);
      setSelectedChoiceId(""); setSelectedChoiceLabel(""); setBranchSsot(""); setOwnerPreview(true); setState("ready");
      return;
    }
    setOwnerPreview(false);
    const membershipResponse = await fetch(`/api/classes?school=${encodeURIComponent(data.schoolId)}${memberId ? `&member=${encodeURIComponent(memberId)}` : ""}`, { headers: auth, cache: "no-store" });
    const membership = await membershipResponse.json().catch(() => null);
    if (!membershipResponse.ok || !membership?.memberId) {
      setState(membershipResponse.status === 401 ? "login" : "error");
      return;
    }
    setMemberOptions(Array.isArray(membership.members) ? membership.members : []);
    if (!memberId) setMemberId(membership.memberId);
    const response = await fetch(`/api/classes/communications?school=${encodeURIComponent(data.schoolId)}&member=${encodeURIComponent(membership.memberId)}&panel=${encodeURIComponent(data.panelId)}`, { headers: auth, cache: "no-store" });
    const body = await response.json().catch(() => null);
    if (!response.ok || !body?.ok) { setState(response.status === 401 ? "login" : "error"); return; }
    if (!body.active) { setState("inactive"); return; }
    setMode(body.mode === "choice" ? "choice" : "approval");
    if (body.mode === "choice") {
      const available = Array.isArray(body.choices) ? body.choices.filter((item: unknown): item is ChoiceOption =>
        Boolean(item && typeof item === "object" && typeof (item as ChoiceOption).id === "string" && typeof (item as ChoiceOption).label === "string")) : [];
      setChoices(available);
      setRecord(null);
      const selectedId = typeof body.selectedChoiceId === "string" ? body.selectedChoiceId : "";
      setSelectedChoiceId(selectedId);
      const selected = available.find(choice => choice.id === selectedId);
      setSelectedChoiceLabel(selected?.label ?? "");
      if (selected) {
        const branchResponse = await fetch(`/api/classes/communications?after=1&school=${encodeURIComponent(data.schoolId)}&member=${encodeURIComponent(membership.memberId)}&panel=${encodeURIComponent(data.panelId)}`, { headers: auth, cache: "no-store" });
        const branch = await branchResponse.json().catch(() => null);
        if (branchResponse.ok && branch?.ok) setBranchSsot(branch.bodySsot ?? "");
        else setMessage(branch?.message || "選択後の内容を読み込めませんでした。");
      } else setBranchSsot("");
      setState("ready");
      return;
    }
    setRecord(body.request ?? null);
    if (body.request?.status === "approved") {
      const afterResponse = await fetch(`/api/classes/communications?after=1&school=${encodeURIComponent(data.schoolId)}&member=${encodeURIComponent(membership.memberId)}&panel=${encodeURIComponent(data.panelId)}`, { headers: auth, cache: "no-store" });
      const afterBody = await afterResponse.json().catch(() => null);
      if (afterResponse.ok && afterBody?.ok && typeof afterBody.afterSsot === "string") setAfterSsot(afterBody.afterSsot);
      else setMessage(afterBody?.message || "許可後の内容を読み込めませんでした。");
    } else setAfterSsot("");
    setState("ready");
  }, [data.panelId, data.schoolId, memberId]);

  useEffect(() => { void load().catch(() => setState("error")); }, [load]);

  const request = async () => {
    if (!supabase || busy) return;
    setBusy(true); setMessage("");
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) { setState("login"); return; }
      const response = await fetch("/api/classes/communications", {
        method: "POST", headers: { Authorization: `Bearer ${session.access_token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ action: "request", schoolId: data.schoolId, memberId, panelId: data.panelId, requestText: data.prompt }),
      });
      const body = await response.json().catch(() => null);
      if (!response.ok || !body?.ok) throw new Error(body?.message || "申請を送信できませんでした。");
      setRecord(body.request); setAfterSsot(""); setMessage("申請を受け付けました。");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "申請を送信できませんでした。");
    } finally { setBusy(false); }
  };

  const choose = async (choice: ChoiceOption) => {
    if (!supabase || busy) return;
    setBusy(true); setMessage("");
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) { setState("login"); return; }
      const response = await fetch("/api/classes/communications", {
        method: "POST", headers: { Authorization: `Bearer ${session.access_token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ action: "choose", schoolId: data.schoolId, ...(ownerPreview ? { preview: true } : { memberId }), panelId: data.panelId, choiceId: choice.id }),
      });
      const body = await response.json().catch(() => null);
      if (!response.ok || !body?.ok) throw new Error(body?.message || "選択内容を保存できませんでした。");
      setSelectedChoiceId(choice.id); setSelectedChoiceLabel(choice.label); setBranchSsot(body.bodySsot ?? ""); setChangingChoice(false);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "選択内容を保存できませんでした。");
    } finally { setBusy(false); }
  };

  if (state === "loading") return <div className="rounded-xl bg-neutral-50 p-4 text-sm text-neutral-600">通信状況を確認しています…</div>;
  if (state === "login") return <div className="rounded-xl bg-sky-50 p-4 text-sm text-sky-900">この手続きにはPARARIへのログインが必要です。ログイン後、このページを再読み込みしてください。</div>;
  if (state === "inactive") return <div className="rounded-xl bg-neutral-50 p-4 text-sm text-neutral-700">この手続きは在籍中の生徒が利用できます。</div>;
  if (state === "error") return <div className="rounded-xl bg-rose-50 p-4 text-sm text-rose-800">通信パネルを読み込めませんでした。事業との関連付けと在籍状況をご確認ください。</div>;

  return (
    <section className="space-y-3 rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4">
      {ownerPreview ? <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-950">先生向けの動作シミュレーションです。選択や入力は保存されず、主催者にも送信されません。</p> : null}
      <div className="whitespace-pre-wrap text-sm leading-7 text-neutral-800">{data.prompt}</div>
      {memberOptions.length > 1 ? <label className="block text-sm font-semibold">対象の生徒<select className="mt-1 block min-h-11 w-full rounded-lg border bg-white px-3" value={memberId} onChange={(event) => { setRecord(null); setSelectedChoiceId(""); setBranchSsot(""); setState("loading"); setMemberId(event.target.value); }}>
        {memberOptions.map(member => <option key={member.id} value={member.id}>{member.name}</option>)}
      </select></label> : null}
      {mode === "choice" ? (
        <div className="space-y-3">
          {selectedChoiceId && !changingChoice ? <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-200 bg-white p-3">
            <span className="text-sm">選択中：<strong>{selectedChoiceLabel}</strong></span>
            <button type="button" className="min-h-9 text-sky-900 underline" onClick={() => setChangingChoice(true)}>選び直す</button>
          </div> : null}
          {!selectedChoiceId || changingChoice ? <div className="grid gap-2">
            {choices.map(choice => <button key={choice.id} type="button" disabled={busy} onClick={() => void choose(choice)} className="min-h-11 rounded-xl border border-sky-300 bg-white px-4 py-2 text-left font-semibold text-sky-950 disabled:opacity-50">{busy ? "保存中…" : choice.label}</button>)}
            {choices.length === 0 ? <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">このパネルには選択肢が設定されていません。</p> : null}
          </div> : null}
          {selectedChoiceId && !changingChoice && branchSsot.trim() ? <div className="rounded-xl border border-sky-200 bg-white p-3">{renderNestedPanelViewer?.(branchSsot)}</div> : null}
        </div>
      ) : !record ? (
        <button type="button" disabled={busy || !memberId} onClick={() => void request()}
          className="min-h-11 rounded-xl bg-emerald-800 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">
          {busy ? "送信中…" : data.requestLabel}
        </button>
      ) : record.status === "pending" ? (
        <div className="rounded-xl border border-emerald-200 bg-white p-3 text-sm leading-6 text-neutral-700">{data.pendingText}<button type="button" className="mt-2 block min-h-9 text-emerald-900 underline" onClick={() => { setState("loading"); void load().catch(() => setState("error")); }}>回答を確認する</button></div>
      ) : record.status === "denied" ? (
        <div className="rounded-xl border border-rose-200 bg-white p-3 text-sm leading-6 text-neutral-700">
          <strong className="block text-rose-800">{data.deniedText}</strong>
          {record.response_text ? <p className="mt-2 whitespace-pre-wrap">{record.response_text}</p> : null}
        </div>
      ) : (
        <div className="space-y-3 rounded-xl border border-amber-200 bg-white p-3 text-sm leading-6 text-neutral-700">
          <div><strong className="block text-emerald-900">{data.approvedText}</strong>
            {record.response_text ? <p className="mt-2 whitespace-pre-wrap">{record.response_text}</p> : null}
          </div>
          {afterSsot.trim() ? renderNestedPanelViewer?.(afterSsot) : null}
        </div>
      )}
      {message ? <p role="status" className="text-sm text-rose-700">{message}</p> : null}
    </section>
  );
}
