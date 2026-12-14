// src/app/page.tsx
// 2026/09/15 JST

"use client";

import React from "react";
import PublicAnalytics from "@/components/parari/analytics/PublicAnalytics";

import Link from "next/link";
import {useUiLanguage} from "@/components/parari/settings/UiLanguage";
import {usePreferredUiLocale} from "@/components/parari/settings/PreferredUiLocale";
import {localizedHref} from "@/lib/parari/i18n/locale";
import PublicLocaleSelect from "@/components/parari/settings/PublicLocaleSelect";

import ParariManifesto, { manifestoTitle } from "@/components/parari/Manifesto";
import { useRouter } from "next/navigation";
import { useParticipations } from "@/components/parari/navigation/ParticipationProvider";
import { classRequest } from "@/lib/classRequests";
import { supabase } from "@/lib/supabaseClient";

export default function HomePage() {
  const router = useRouter();
  const {t}=useUiLanguage();
  const {locale,t:msg}=usePreferredUiLocale("ja");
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

      const {data:{user}}=await supabase.auth.getUser();
      if(cancelled)return;
      if(user?.id===userId&&user.user_metadata?.parari_home_workspace==="video"){router.replace("/my/video-mixer");return;}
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
  }, [userId, loading,router]);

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
    return <main className="min-h-screen bg-white px-6 py-12 text-sm" role="status">{t("行き先を確認しています…","Checking your workspace…")}</main>;
  }

  if (userId) {
    if (!error && !ownership?.school && items.length === 0) return null;
    return (
      <main className="min-h-screen bg-[#f7f4ee] px-6 py-12 text-neutral-900">
        <section className="mx-auto max-w-3xl">
          <h1 className="text-2xl font-bold">{t("行き先を選ぶ","Choose your workspace")}</h1>
          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Destination href="/mypage" name="PARARI" />
            {ownership?.school && <Destination href="/my/manage?tab=class" name={ownership.school.name} detail={t("教室を運営","Manage classes")} />}
            {items.map(item => <Destination key={item.key} href={item.href} name={item.name}
              detail={item.state === "active" ? undefined : item.action}
              onClick={event => {
                if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
                event.preventDefault();
                void navigate(item.key);
              }} />)}
          </div>
          {error && <p role="alert" className="mt-4 text-sm">{error} <button onClick={refresh} className="underline">{t("再読み込み","Reload")}</button></p>}
        </section>
      </main>
    );
  }

  return (
    <main lang={locale} className="min-h-screen bg-[#f7f4ee] text-neutral-900">
      <section className="mx-auto flex min-h-screen max-w-3xl flex-col justify-center px-6 py-16">
        <p className="mb-4 text-sm tracking-[0.28em] text-neutral-500">
          PARARI
        </p>

        <h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">
          {msg("home.title")}
        </h1>

        <p className="mt-6 text-lg leading-8 text-neutral-700">
          {msg("home.intro")}
        </p>

        <p className="mt-4 text-base leading-8 text-neutral-600">
          {msg("home.share")}
        </p>

        <div className="mt-6"><PublicLocaleSelect locale={locale}/></div>
        <div className="mt-10 flex flex-wrap gap-3">
          <Link
            href={localizedHref("/login",locale)}
            className="rounded-full bg-neutral-900 px-6 py-3 text-sm font-medium text-white"
          >
            {msg("common.signIn")}
          </Link>

          <Link
            href={localizedHref("/extension",locale)}
            className="rounded-full border border-neutral-300 bg-white px-6 py-3 text-sm font-medium text-neutral-800"
          >
            PARARI EXTENSIONS
          </Link>
          <Link
            href={localizedHref("/packages",locale)}
            className="rounded-full border border-neutral-300 bg-white px-6 py-3 text-sm font-medium text-neutral-800"
          >
            {msg("home.packages")}
          </Link>
          <Link
            href="https://parari.cpp.co.jp/"
            className="rounded-full border border-neutral-300 bg-white px-6 py-3 text-sm font-medium text-neutral-800"
          >
            {msg("home.about")}
          </Link>
        </div>
        <a href="#manifesto" className="mt-8 w-fit text-sm font-medium text-neutral-700 underline decoration-neutral-400 underline-offset-4">
          {manifestoTitle(locale)}
        </a>
      </section>
      <ParariManifesto locale={locale} />
      <PublicAnalytics expectedPath="/" />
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
