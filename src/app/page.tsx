// src/app/page.tsx
// 2026/09/15 JST

"use client";

import React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useParticipations } from "@/components/parari/navigation/ParticipationProvider";
import { classRequest } from "@/lib/classRequests";
import { supabase } from "@/lib/supabaseClient";

export default function HomePage() {
  const router = useRouter();
  const { userId, items, loading, error, refresh, navigate } = useParticipations();
  const [checkedOwner, setCheckedOwner] = React.useState<{ userId: string; school: { name: string } | null } | null>(null);
  const [workspacePreference, setWorkspacePreference] = React.useState<{
    start_destination: "library" | "studio" | "last" | null;
    last_workspace: "library" | "studio" | null;
  } | null>(null);
  const [workspacePreferenceLoaded, setWorkspacePreferenceLoaded] = React.useState(false);

  React.useEffect(() => {
    if (!userId) return;
    const controller = new AbortController();
    void classRequest<{ userId: string; owned: { name: string } | null }>("?home=1", undefined, controller.signal)
      .then(result => {
        if (!controller.signal.aborted) setCheckedOwner({ userId: result.userId, school: result.owned });
      })
      .catch(() => {
        if (!controller.signal.aborted) setCheckedOwner({ userId, school: null });
      });
    return () => controller.abort();
  }, [userId]);

  React.useEffect(() => {
    let cancelled = false;

    if (!userId) {
      if (!loading) {
        setWorkspacePreference(null);
        setWorkspacePreferenceLoaded(true);
      }
      return () => {
        cancelled = true;
      };
    }

    setWorkspacePreferenceLoaded(false);
    void (async () => {
      if (!supabase) {
        if (!cancelled) {
          setWorkspacePreference(null);
          setWorkspacePreferenceLoaded(true);
        }
        return;
      }

      const { data, error } = await supabase
        .from("user_workspace_preferences")
        .select("start_destination, last_workspace")
        .eq("user_id", userId)
        .maybeSingle();

      if (cancelled) return;

      if (error) {
        console.error("load workspace start preference failed:", error);
        setWorkspacePreference(null);
      } else {
        const start = data?.start_destination;
        const last = data?.last_workspace;
        setWorkspacePreference({
          start_destination: start === "library" || start === "studio" || start === "last" ? start : null,
          last_workspace: last === "library" || last === "studio" ? last : null,
        });
      }
      setWorkspacePreferenceLoaded(true);
    })();

    return () => {
      cancelled = true;
    };
  }, [userId, loading]);

  const preferredWorkspace =
    workspacePreference?.start_destination === "last"
      ? workspacePreference.last_workspace
      : workspacePreference?.start_destination ?? null;

  React.useEffect(() => {
    if (!userId || !workspacePreferenceLoaded || !preferredWorkspace) return;
    router.replace(preferredWorkspace === "studio" ? "/my/studio" : "/mypage");
  }, [userId, workspacePreferenceLoaded, preferredWorkspace, router]);

  const ownership = checkedOwner?.userId === userId ? checkedOwner : null;
  React.useEffect(() => {
    if (userId && workspacePreferenceLoaded && !preferredWorkspace && !loading && !error && ownership && !ownership.school && items.length === 0) {
      router.replace("/mypage");
    }
  }, [userId, workspacePreferenceLoaded, preferredWorkspace, loading, error, ownership, items.length, router]);

  if (loading || (userId && (!workspacePreferenceLoaded || preferredWorkspace || !ownership))) {
    return <main className="min-h-screen bg-white px-6 py-12 text-sm" role="status">行き先を確認しています…</main>;
  }

  if (userId) {
    if (!error && !ownership?.school && items.length === 0) return null;
    return (
      <main className="min-h-screen bg-[#f7f4ee] px-6 py-12 text-neutral-900">
        <section className="mx-auto max-w-3xl">
          <h1 className="text-2xl font-bold">行き先を選ぶ</h1>
          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Destination href="/mypage" name="PARARI" />
            {ownership?.school && <Destination href="/my/manage?tab=class" name={ownership.school.name} detail="教室を運営" />}
            {items.map(item => <Destination key={item.key} href={item.href} name={item.name}
              detail={item.state === "active" ? undefined : item.action}
              onClick={event => {
                if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
                event.preventDefault();
                void navigate(item.key);
              }} />)}
          </div>
          {error && <p role="alert" className="mt-4 text-sm">{error} <button onClick={refresh} className="underline">再読み込み</button></p>}
        </section>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#f7f4ee] text-neutral-900">
      <section className="mx-auto flex min-h-screen max-w-3xl flex-col justify-center px-6 py-16">
        <p className="mb-4 text-sm tracking-[0.28em] text-neutral-500">
          PARARI
        </p>

        <h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">
          PARARI（ぱらり）
        </h1>

        <p className="mt-6 text-lg leading-8 text-neutral-700">
          写真と文章でページを作り、束ねて1冊の本にできる
          デジタル・コミュニケーションツールです。
        </p>

        <p className="mt-4 text-base leading-8 text-neutral-600">
          ぱらりと読めて、きちんと届く。SNSでは流れてしまう想いや案内を、
          ひとつのURLにまとめて届けられます。
        </p>

        <div className="mt-10 flex flex-wrap gap-3">
          <Link
            href="/login"
            className="rounded-full bg-neutral-900 px-6 py-3 text-sm font-medium text-white"
          >
            ログイン・登録
          </Link>

          <Link
            href="/packages"
            className="rounded-full border border-neutral-300 bg-white px-6 py-3 text-sm font-medium text-neutral-800"
          >
            パッケージを見る
          </Link>
          <Link
            href="https://parari.cpp.co.jp/"
            className="rounded-full border border-neutral-300 bg-white px-6 py-3 text-sm font-medium text-neutral-800"
          >
            ぱらりとは？
          </Link>
        </div>
        <a href="#manifesto" className="mt-8 w-fit text-sm font-medium text-neutral-700 underline decoration-neutral-400 underline-offset-4">
          PARARI宣言 / PARARI Manifesto
        </a>
      </section>
      <section id="manifesto" aria-labelledby="manifesto-title" className="mx-auto max-w-5xl scroll-mt-8 border-t border-neutral-300 px-6 py-16 sm:py-24">
        <header className="mb-10 text-center">
          <p className="mb-3 text-xs font-medium tracking-[0.28em] text-neutral-500">PARARI</p>
          <h2 id="manifesto-title" className="text-3xl font-semibold tracking-tight sm:text-4xl">PARARI宣言</h2>
          <p lang="en" className="mt-2 text-lg tracking-wide text-neutral-600">PARARI MANIFESTO</p>
        </header>
        <div className="grid gap-12 md:grid-cols-2 md:gap-0">
          <article lang="ja" aria-label="PARARI宣言 日本語" className="space-y-5 text-base leading-8 text-neutral-700 md:pr-8">
            <p className="text-xl font-semibold text-neutral-900">人は誰もが専門家である。</p>
            <p>誰もが、それぞれの人生の中で培ってきた知識、経験、技術、思想を持っている。</p>
            <p>それを表現し、発表し、他者に伝え、教え、社会に還元する機会は、すべての人に開かれているべきである。</p>
            <p>書くこと。<br />創ること。<br />教えること。<br />学ぶこと。<br />そして、自らの能力によって収益を得ること。</p>
            <p>そのために、高度なIT知識や大きな資金が必要であってはならない。</p>
            <p>AIの進化によって、創作することの障壁は急速に低くなりつつある。PARARIは、その創作物を発表し、社会に届けることの障壁を低くしたい。</p>
            <p>作品は、それを生み出した人のものである。プラットフォームのものではない。</p>
            <p>作者は自らの作品を所有し、保存し、自由に持ち出せるべきである。</p>
            <p>技術は人間の可能性を制限するためではなく、広げるために存在する。</p>
            <p>PARARIは、人々が自らの可能性を発見し、表現し、社会とつながるための環境を提供する。</p>
            <p className="text-lg font-semibold text-neutral-900">創作する自由を。<br />発表する自由を。<br />自らの可能性を実現する自由を。</p>
            <p>それがPARARIの目指す世界である。</p>
            <p className="text-sm text-neutral-500">2026年12月<br />PARARI</p>
          </article>
          <article lang="en" aria-label="PARARI Manifesto in English" className="space-y-5 border-t border-neutral-300 pt-8 text-base leading-8 text-neutral-700 md:border-l md:border-t-0 md:pl-8 md:pt-0">
            <p className="text-xl font-semibold text-neutral-900">Everyone is an expert.</p>
            <p>Each of us has knowledge, experience, skills, and ideas cultivated throughout our lives.</p>
            <p>Everyone should have the opportunity to express them, publish them, share them with others, teach, and contribute to society.</p>
            <p>To write.<br />To create.<br />To teach.<br />To learn.<br />And to earn income through our own abilities.</p>
            <p>None of this should require advanced technical knowledge or substantial financial resources.</p>
            <p>As AI advances, the barriers to creation are rapidly falling. PARARI seeks to lower the barriers to publishing what we create and sharing it with the world.</p>
            <p>A work belongs to the person who created it, not to the platform.</p>
            <p>Creators should be able to own their work, preserve it, and take it with them freely.</p>
            <p>Technology exists to expand human potential, not to limit it.</p>
            <p>PARARI provides an environment in which people can discover their potential, express themselves, and connect with society.</p>
            <p className="text-lg font-semibold text-neutral-900">The freedom to create.<br />The freedom to publish.<br />The freedom to realize our potential.</p>
            <p>That is the world PARARI strives to create.</p>
            <p className="text-sm text-neutral-500">December 2026<br />PARARI</p>
          </article>
        </div>
      </section>
    </main>
  );
}

function Destination({ href, name, detail, onClick }: {
  href: string;
  name: string;
  detail?: string;
  onClick?: React.MouseEventHandler<HTMLAnchorElement>;
}) {
  return (
    <Link href={href} onClick={onClick} className="min-w-0 rounded-2xl border border-neutral-200 bg-white p-4 hover:border-neutral-500 focus-visible:outline focus-visible:outline-2">
      <span aria-hidden="true" className="mb-3 grid size-10 place-items-center rounded-xl bg-neutral-900 font-bold text-white">{Array.from(name)[0]}</span>
      <span className="block break-words text-sm font-bold">{name}</span>
      {detail && <span className="mt-1 block text-xs text-neutral-600">{detail}</span>}
    </Link>
  );
}
