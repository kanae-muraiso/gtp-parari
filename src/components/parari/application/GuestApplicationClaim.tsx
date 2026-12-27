"use client";

import { useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import { isVerifiedParariMember } from "@/features/application/domain/registrationPolicy";

type ClaimResult = {
  ok?: boolean;
  claimed?: number;
  conflicts?: number;
  formFailures?: number;
  failed?: number;
  message?: string;
};

// Independent of auth callback. The member initiates and confirms the action.
export default function GuestApplicationClaim() {
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ClaimResult | null>(null);

  async function claim() {
    if (!confirmed || busy) return;
    setBusy(true);
    setResult(null);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token || !isVerifiedParariMember(session.user)) {
        setResult({ message: "メール認証済みのPARARIアカウントでログインしてください。" });
        return;
      }
      const response = await fetch("/api/application/claim-guest", {
        method: "POST",
        headers: { Authorization: `Bearer ${session.access_token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ confirmed: true }),
        cache: "no-store",
      });
      const body: ClaimResult = await response.json();
      setResult(response.ok ? body : { message: body.message || "過去の申込を引き継げませんでした。" });
      setConfirmed(false);
    } catch {
      setResult({ message: "過去の申込を確認できませんでした。時間をおいてお試しください。" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <details className="mb-5 rounded-2xl border border-neutral-200 bg-neutral-50 p-4">
      <summary className="cursor-pointer text-sm font-semibold text-neutral-800">過去のゲスト申込を引き継ぐ</summary>
      <p className="mt-3 text-sm leading-6 text-neutral-600">
        登録前に現在のメールアドレスで本人確認を済ませた申込を、ご自身の申込一覧に引き継げます。
        申込の確定・取消状態、参加証や支払状況は変更しません。
      </p>
      <p className="mt-2 text-xs leading-6 text-neutral-600">
        本人確認の記録がない申込は自動で引き継ぎません。当時の確認・取消リンクをご利用いただくか、主催者にお問い合わせください。
      </p>
      <label className="mt-3 flex items-start gap-2 text-sm">
        <input type="checkbox" checked={confirmed} disabled={busy} onChange={event => setConfirmed(event.target.checked)} className="mt-1" />
        自分の過去のゲスト申込をこのアカウントに紐付けることを確認しました。
      </label>
      <button type="button" disabled={!confirmed || busy} onClick={() => void claim()} className="mt-3 rounded-full bg-neutral-950 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">
        {busy ? "確認中…" : "確認して引き継ぐ"}
      </button>
      {result && <div role="status" className="mt-3 text-sm leading-6 text-neutral-700">
        {result.message ? <p>{result.message}</p> : <>
          <p>{result.claimed ?? 0}件の申込を引き継ぎました。</p>
          {!!result.conflicts && <p>{result.conflicts}件は重複防止のため変更していません。既存の確認リンクをご利用ください。</p>}
          {!!result.failed && <p>{result.failed}件の引継ぎに失敗しました。申込は削除していません。</p>}
          {!!result.formFailures && <p>{result.formFailures}件の関連フォームの引継ぎに失敗しました。主催者にお問い合わせください。</p>}
          {result.claimed === 0 && !result.conflicts && !result.failed && <p>引き継げる本人確認済みの申込はありませんでした。</p>}
          {!!result.claimed && <button type="button" className="mt-2 underline" onClick={() => window.location.reload()}>申込一覧を再表示</button>}
        </>}
      </div>}
    </details>
  );
}
