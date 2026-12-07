// src/app/mypage/page.tsx
// 2026-11-24 JST
// PART: LIBRARY home panels and per-user Studio guidance dismissal.

"use client";

import Link from "next/link";
import {usePreferredUiLocale} from "@/components/parari/settings/PreferredUiLocale";
import PublicLocaleSelect from "@/components/parari/settings/PublicLocaleSelect";
import {
  useEffect,
  useState,
} from "react";

import useParariExperience from "@/components/parari/hooks/useParariExperience";
import MyAreaHeader from "@/components/parari/navigation/MyAreaHeader";
import MyPrimaryTabs from "@/components/parari/navigation/MyPrimaryTabs";
import { WORKSPACE_PALETTE } from "@/components/parari/navigation/workspacePalette";
import { supabase } from "@/lib/supabaseClient";

const notices: Array<{
  id: string;
  title: string;
  message: string;
}> = [];

type HomeCardProps = {
  title: string;
  description: string;
  href: string;
  action: string;
  onDismiss?: () => void;
  dismissing?: boolean;
  dismissError?: string;
  studio?: boolean;
};

function HomeCard({
  title,
  description,
  href,
  action,
  onDismiss,
  dismissing = false,
  dismissError,
  studio = false,
}: HomeCardProps) {
  const {t}=usePreferredUiLocale("ja");
  return (
    <section className={`rounded-2xl border p-5 ${studio ? WORKSPACE_PALETTE.studio.header : "border-neutral-200 bg-white"}`}>
      <div className="flex items-center justify-between gap-4">
        <div>
          <div className="text-sm font-bold text-neutral-950">
            {title}
          </div>
          <p className="mt-1 text-xs leading-6 text-neutral-500">
            {description}
          </p>
        </div>

        <Link
          href={href}
          className={`shrink-0 text-xs font-bold transition ${studio ? "text-blue-800 hover:text-blue-950" : "text-emerald-800 hover:text-emerald-950"}`}
        >
          {action} →
        </Link>
      </div>
      {onDismiss ? (
        <div className="mt-3">
          <button
            type="button"
            onClick={onDismiss}
            disabled={dismissing}
            aria-label={t("library.hideStudioAria")}
            title={t("library.hideStudio")}
            className="text-xs font-medium text-neutral-400 underline underline-offset-2 hover:text-neutral-700 disabled:opacity-50"
          >
            {dismissing ? t("lecture.work.saving") : t("library.hideStudio")}
          </button>
          {dismissError ? <p role="alert" className="mt-2 text-xs text-rose-700">{dismissError}</p> : null}
        </div>
      ) : null}
    </section>
  );
}

export default function MyPage() {
  const {t,locale}=usePreferredUiLocale("ja");
  const {
    hasCalendar,
    hasMessages,
    hasParticipationPurchase,
    loading,
    studioEnabled,
  } = useParariExperience();

  const [studioCardDismissed, setStudioCardDismissed] = useState(false);
  const [studioCardPreferenceLoaded, setStudioCardPreferenceLoaded] = useState(false);
  const [dismissingStudioCard, setDismissingStudioCard] = useState(false);
  const [studioCardDismissError, setStudioCardDismissError] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function loadStudioCardPreference() {
      if (!supabase) {
        setStudioCardPreferenceLoaded(true);
        return;
      }

      const { data: { user }, error } = await supabase.auth.getUser();
      if (cancelled) return;

      if (error || !user) {
        setStudioCardPreferenceLoaded(true);
        return;
      }

      setStudioCardDismissed(user.user_metadata?.studio_start_card_dismissed === true);
      setStudioCardPreferenceLoaded(true);
    }

    void loadStudioCardPreference();
    return () => {
      cancelled = true;
    };
  }, []);

  async function dismissStudioCard() {
    if (!supabase || dismissingStudioCard) return;
    setDismissingStudioCard(true);
    setStudioCardDismissError("");

    const { error } = await supabase.auth.updateUser({
      data: { studio_start_card_dismissed: true },
    });

    if (error) {
      console.error("[LIBRARY HOME] Studio card dismissal save failed:", error);
      setStudioCardDismissError(t("library.hideFailed"));
      setDismissingStudioCard(false);
      return;
    }

    setStudioCardDismissed(true);
    setDismissingStudioCard(false);
  }

  return (
    <main lang={locale} className="min-h-screen bg-white">
      <div className="mx-auto w-full max-w-[768px] px-4 py-6 sm:px-6 sm:py-8">
        <MyAreaHeader title="HOME" area="library" navigation={<MyPrimaryTabs active="home" embedded />} />

        <div className="mt-3 flex justify-end"><PublicLocaleSelect locale={locale} inPlace/></div>
        {notices.length > 0 ? (
          <div className="mt-5 space-y-2">
            {notices.map((notice) => (
              <div
                key={notice.id}
                className="rounded-2xl border border-neutral-300 bg-white px-5 py-4"
              >
                <div className="text-sm font-bold text-neutral-950">
                  {notice.title}
                </div>
                <p className="mt-1 text-xs leading-6 text-neutral-600">
                  {notice.message}
                </p>
              </div>
            ))}
          </div>
        ) : null}

        <div className="mt-6 space-y-4">
          <HomeCard
            title={t("library.openSpace")}
            description={t("library.discover")}
            href="/my/authors"
            action={t("library.discoverAction")}
          />

          <HomeCard
            title={t("library.shelf")}
            description={t("library.shelfDescription")}
            href="/my/bookshelf"
            action={t("library.openShelf")}
          />

          {!loading && !studioEnabled && studioCardPreferenceLoaded && !studioCardDismissed ? (
            <HomeCard
              title={t("library.studio")}
              description={t("library.studioDescription")}
              href="/my/start-studio"
              action={t("local.enableStudio")}
              onDismiss={() => void dismissStudioCard()}
              dismissing={dismissingStudioCard}
              dismissError={studioCardDismissError}
              studio
            />
          ) : null}

          {!loading && hasParticipationPurchase ? (
            <HomeCard
            title={t("library.records")}
            description={t("library.recordsDescription")}
            href="/my/bookshelf/records?tab=participation"
            action={t("library.recordsAction")}
            />
          ) : null}

          {!loading && hasCalendar ? (
            <HomeCard
              title={t("library.calendar")}
              description={t("library.calendarDescription")}
              href="/my/calendar"
              action={t("library.calendarAction")}
            />
          ) : null}

          {!loading && hasMessages ? (
            <HomeCard
              title={t("library.messages")}
              description={t("library.messagesDescription")}
              href="/my/messages"
              action={t("lecture.work.open")}
            />
          ) : null}
        </div>

      </div>
    </main>
  );
}
