"use client";
// 2026-12-15 JST | Explicit private handoff via normal work creation and revision checks.
import { useState, useRef } from "react";
import { activateStudioForCurrentUser } from "@/lib/parari/workspace/activateStudio";
import { supabase } from "@/lib/supabaseClient";
import { bookSource, issuePage } from "@/lib/parari/newsletter/workDraft";
import { writingHref } from "@/lib/parari/newsletter/issueNavigation";
import { parseBookPageRefs, replaceBookOutline } from "@/lib/parari/book/pageRefs";
import type { Setup } from "./localDraft";
import css from "./desk.module.css";

export function ContinueBook({
  value,
  owner,
  pending,
}: {
  value: Setup;
  owner: string;
  pending: boolean;
}) {
  const [busy, setBusy] = useState(false),
    [note, say] = useState("");
  const lock = useRef(false);
  async function open() {
    if (!supabase || lock.current) return;
    lock.current = true;
    setBusy(true);
    say("");
    let partial = false;
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session) {
        if (pending) return say("端末への保存後にお試しください。");
        location.assign(
          "/login?returnTo=" +
            encodeURIComponent(location.pathname + location.search),
        );
        return;
      }
      if (owner !== "trial" && session.user.id !== owner)
        throw Error("ログインし直してください。");
      const title = value.title.trim() || "新しいNEWSLETTER";
      const header = bookSource(value);
      const sample = issuePage(value.draft, "");
      const digest = await crypto.subtle.digest(
        "SHA-256",
        new TextEncoder().encode(header + sample),
      );
      const key =
        "parari:newsletter:transfer:" +
        session.user.id +
        ":" +
        Array.from(new Uint8Array(digest)).join("-");
      const ids = JSON.parse(sessionStorage.getItem(key) || "null") ?? {
        book: crypto.randomUUID(),
        page: crypto.randomUUID(),
      };
      const { data, error: workspaceError } = await supabase.rpc("get_my_parari_experience");
      if (workspaceError) throw Error("制作環境を確認できませんでした。もう一度お試しください。");
      const videoHome = session.user.user_metadata?.parari_home_workspace === "video";
      const enable = videoHome || !(Array.isArray(data) ? data[0] : data)?.studio_enabled;
      if (
        !confirm(
          (enable ? "制作機能 STUDIO を有効にします。" +
            (videoHome ? "起動時の画面も STUDIO に切り替わります。" : "") + "\n" : "") +
          "「" +
            title +
            "」を非公開のBOOKとPAGEに保存して通常のエディタを開きます。同じ原稿を保存済みの場合はその作品を開きます。購読募集・発行は始まりません。一般・顧客の同時発行、価格、最新号の全文公開は引き継ぎません。",
        )
      )
        return;
      if (enable) await activateStudioForCurrentUser();
      sessionStorage.setItem(key, JSON.stringify(ids));
      async function post(path: string, body: unknown) {
        const r = await fetch("/api/works/" + path, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: "Bearer " + session!.access_token,
          },
          body: JSON.stringify(body),
        });
        const res = await r.json();
        if (!r.ok || !res.ok)
          throw Error(res.message || "作品を保存できませんでした。");
        return res;
      }
      const create = (
        kind: "book" | "page",
        initialTitle: string,
        ssot: string,
        parentBookId?: string,
      ) =>
        post("create", {
          parentBookId,
          createRequestId: ids[kind],
          stableSlug: "nl-" + ids[kind],
          template: { privateWork: true, kind, initialTitle, ssot },
        });
      const book = await create("book", title, header);

      partial = true;
      const { data: row, error } = await supabase
        .from("parari_books")
        .select("content,revision,visibility")
        .eq("owner", session.user.id)
        .eq("id", book.id)
        .single();
      if (error || !row || row.visibility !== "private")
        throw Error("非公開のBOOKを確認できません。");
      if (ids.done === book.id) {
        // Older sessions only recorded the BOOK ID. Never overwrite a subsequent edit.
        const refs = parseBookPageRefs(row.content);
        const pageId = ids.savedPage ?? refs[0]?.id;
        if (!pageId || !refs.some(ref => ref.id === pageId))
          throw Error("この号はBOOKから外れています。作品一覧から確認してください。");
        location.assign(writingHref(pageId));
        return;
      }
      const page = await create(
        "page",
        value.draft.title.trim() || "創刊号",
        issuePage(value.draft, book.id),
        book.id,
      );
      const content = replaceBookOutline(header, [
        { kind: "page", id: page.id },
      ]);
      if (row.content !== content) {
        if (row.content.trim() !== header.trim())
          throw Error("BOOKが変更されています。作品リストで確認してください。");
        await post("update", {
          workId: book.id,
          title,
          content,
          expectedRevision: row.revision,
        });
      }
      sessionStorage.setItem(key, JSON.stringify({ ...ids, done: book.id, savedPage: page.id }));
      location.assign(writingHref(page.id));
    } catch (e) {
      say(
        (e instanceof Error ? e.message : "保存できませんでした。") +
          (partial
            ? " 非公開の作品が作成済みです。同じ内容で再試行できます。"
            : ""),
      );
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <div className={css.handoff}>
      <button disabled={pending || busy} onClick={open}>
        {busy ? "保存中…" : "通常のエディタで続きを書く"}
      </button>
      {note && <p role="alert">{note}</p>}
    </div>
  );
}
