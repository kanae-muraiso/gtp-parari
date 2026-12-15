"use client";

// 2026-12-15 JST | Keep drafts in an isolated document for the active user only.
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabaseClient";

export default function Workspace() {
  const [html, setHtml] = useState("");
  const [status, setStatus] = useState(0);
  useEffect(() => {
    if (!supabase) {
      setStatus(503);
      return;
    }
    let current: string | undefined;
    let pending: AbortController | undefined;
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      const id = session?.user.id;
      if (id && current === id && event !== "TOKEN_REFRESHED") return;
      pending?.abort();
      if (!id || id !== current) {
        setHtml("");
        setStatus(id ? 0 : 401);
      }
      current = id;
      if (!session || !id) return;
      pending = new AbortController();
      const { signal } = pending;
      void fetch("/api/internal/ssot-tool", {
        signal,
        cache: "no-store",
        redirect: "error",
        headers: { Authorization: "Bearer " + session.access_token },
      })
        .then(async (response) => {
          const source =
            response.ok &&
            response.headers.get("content-type")?.startsWith("text/plain")
              ? await response.text()
              : "";
          if (signal.aborted) return;
          if (source) setHtml(source);
          else {
            setHtml("");
            setStatus(response.status || 503);
          }
        })
        .catch(() => {
          if (!signal.aborted) setStatus(503);
        });
    });
    return () => {
      pending?.abort();
      data.subscription.unsubscribe();
    };
  }, []);

  if (html)
    return (
      <iframe
        title="SSOT 作成ツール"
        srcDoc={html}
        referrerPolicy="no-referrer"
        className="fixed inset-0 h-dvh w-full border-0 bg-white"
      />
    );
  return (
    <main className="mx-auto max-w-md px-6 py-20 text-slate-800">
      <p className="mb-4 font-serif text-2xl font-bold">PARARI</p>
      <p role="status">
        {status === 0
          ? "利用権限を確認しています…"
          : status === 401
            ? "ログインしてください。"
            : status === 403
              ? "このツールは内部管理者専用です。"
              : "現在ツールを開けません。時間をおいて再度お試しください。"}
      </p>
      {status !== 0 && (
        <a
          className="mt-6 inline-block text-blue-800 underline"
          href={status === 401 ? "/login?returnTo=%2Ftools%2Fssot" : "/"}
        >
          {status === 401 ? "ログインして戻る" : "PARARIへ戻る"}
        </a>
      )}
    </main>
  );
}
