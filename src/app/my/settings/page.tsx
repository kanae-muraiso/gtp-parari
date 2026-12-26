// src/app/my/settings/page.tsx
// 2026-11-24 JST
// PART: Account settings and expandable STUDIO entry guidance.

"use client";

import Link from "next/link";
import {usePreferredUiLocale} from "@/components/parari/settings/PreferredUiLocale";
import PublicLocaleSelect from "@/components/parari/settings/PublicLocaleSelect";
import {workSubscriberCopy} from "@/lib/parari/workSubscriptions/managementCopy";
import {settingsText} from "@/lib/parari/i18n/settingsCopy";

import SquareConnectionPanel from "@/components/parari/billing/SquareConnectionPanel";
import useParariExperience from "@/components/parari/hooks/useParariExperience";
import MyAreaHeader from "@/components/parari/navigation/MyAreaHeader";
import { WORKSPACE_PALETTE } from "@/components/parari/navigation/workspacePalette";
import StudioCreateEntry from "@/components/parari/navigation/StudioCreateEntry";
import {LectureExtensionOption} from "@/components/parari/settings/LectureExtensionOption";
import StartDestinationPanel from "@/components/parari/settings/StartDestinationPanel";
import StudioPausePanel from "@/components/parari/settings/StudioPausePanel";

type SettingsCardProps = {
  title: string;
  description: string;
  href: string;
};

function SettingsCard({ title, description, href }: SettingsCardProps) {
  return (
    <Link
      href={href}
      className="block rounded-3xl border border-neutral-200 bg-white p-5 shadow-sm transition hover:border-neutral-300 hover:bg-neutral-50"
    >
      <div className="flex items-center justify-between gap-4">
        <div>
          <div className="text-sm font-bold text-neutral-950">
            {title}
          </div>
          <p className="mt-1 text-xs leading-6 text-neutral-500">
            {description}
          </p>
        </div>
        <span className="shrink-0 text-sm text-neutral-400">→</span>
      </div>
    </Link>
  );
}

function SettingsGroup({
  title,
  description,
  children,
  defaultOpen = false,
}: {
  title: string;
  description: string;
  children: React.ReactNode;
  defaultOpen?: boolean;
}) {
  return (
    <details
      open={defaultOpen}
      className="rounded-3xl border border-neutral-200 bg-white p-5 shadow-sm"
    >
      <summary className="cursor-pointer list-none">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-bold text-neutral-950">{title}</h2>
            <p className="mt-1 text-xs leading-6 text-neutral-500">{description}</p>
          </div>
          <span className="shrink-0 text-sm text-neutral-400" aria-hidden="true">⌄</span>
        </div>
      </summary>
      <div className="mt-4 grid gap-3 border-t border-neutral-100 pt-4">
        {children}
      </div>
    </details>
  );
}

function GuideStep({
  title,
  children,
  action,
}: {
  title: string;
  children: React.ReactNode;
  action?: { label: string; href: string };
}) {
  return (
    <li className="space-y-1 pl-1">
      <h3 className="font-bold text-neutral-950">{title}</h3>
      <p className="leading-6 text-neutral-600">{children}</p>
      {action ? (
        <Link className="inline-block font-semibold text-sky-800 underline underline-offset-4" href={action.href}>
          {action.label}
        </Link>
      ) : null}
    </li>
  );
}

export default function SettingsHomePage() {
  const { studioEnabled, loading } = useParariExperience();
  const {t,locale}=usePreferredUiLocale("ja");
  const copy=(key:Parameters<typeof settingsText>[1])=>settingsText(locale,key);

  return (
    <main lang={locale} className="min-h-screen bg-neutral-50">
      <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-8">
        <MyAreaHeader title={t("common.settings")} area="settings" />

        <div className="mx-auto mt-8 max-w-3xl space-y-3">
          {!loading && <LectureExtensionOption />}
          <section className="rounded-3xl border border-neutral-200 bg-white p-5"><h2 className="text-sm font-bold">{t("common.language")}</h2><p className="my-2 text-xs text-neutral-500">{copy("languageHint")}</p><PublicLocaleSelect locale={locale} inPlace/></section>
          <SettingsGroup
            title={copy("account")}
            description={copy("accountHint")}
            defaultOpen
          >
            <SettingsCard
              title={copy("basic")}
              description={copy("basicHint")}
              href="/my/profile?returnTo=/my/settings"
            />
            <SettingsCard title={workSubscriberCopy(locale).preferences} description={workSubscriberCopy(locale).preferencesHint} href={"/my/work-subscriptions?lang="+locale}/>
            {!loading && studioEnabled ? (
              <SettingsCard
                title={copy("plan")}
                description={copy("planHint")}
                href="/billing"
              />
            ) : null}
          </SettingsGroup>

          {!loading && studioEnabled ? (
            <>
              <SettingsGroup
                title={copy("publishing")}
                description={copy("publishingHint")}
              >
                <section aria-labelledby="publish-work" className="rounded-2xl border border-neutral-200 p-4">
                  <h3 id="publish-work" className="text-sm font-bold text-neutral-950">{copy("publish")}</h3>
                  <p className="mt-1 text-xs leading-6 text-neutral-600">
                    {copy("publishHint")}
                  </p>
                  <details className="mt-2">
                    <summary className="cursor-pointer text-sm font-semibold text-neutral-800">{copy("discover")}</summary>
                    <ol className="mt-4 list-decimal space-y-4 pl-5 text-sm">
                      <GuideStep title={copy("share")} action={{ label: copy("shareAction"), href: "/my/works" }}>
                        {copy("shareHint")}
                      </GuideStep>
                      <GuideStep title={copy("username")} action={{ label: t("create.setUsername"), href: "/my/profile?returnTo=/my/settings" }}>
                        {copy("usernameHint")}
                      </GuideStep>
                      <GuideStep title={copy("discover")} action={{ label: copy("discoverAction"), href: "/my/works" }}>
                        {copy("discoverHint")}
                      </GuideStep>
                      <GuideStep title={copy("fans")}>
                        {copy("fansHint")}
                      </GuideStep>
                    </ol>
                    <Link className="mt-4 inline-block text-sm font-semibold text-sky-800 underline underline-offset-4" href="/my/profile/public">
                      {copy("editProfile")}
                    </Link>
                  </details>
                </section>

                <SettingsCard
                  title={copy("shelf")}
                  description={copy("shelfHint")}
                  href="/my/author-library-settings"
                />
              </SettingsGroup>

              <SettingsGroup
                title={copy("sales")}
                description={copy("salesHint")}
              >
                <SettingsCard
                  title={copy("seller")}
                  description={copy("sellerHint")}
                  href="/my/settings/seller"
                />
                <SquareConnectionPanel />
              </SettingsGroup>
            </>
          ) : null}

          <SettingsGroup
            title={studioEnabled ? copy("studioPrefs") : t("library.studio")}
            description={studioEnabled
              ? copy("studioPrefsHint")
              : t("library.studioDescription")}
            defaultOpen={!loading && !studioEnabled}
          >
            {!loading && studioEnabled ? (
              <>
                <StartDestinationPanel />
                <StudioPausePanel />
              </>
            ) : !loading ? (
              <div className={`rounded-2xl border p-4 ${WORKSPACE_PALETTE.studio.header}`}>
                <p className="mb-4 text-sm leading-7 text-blue-950/80">
                  {t("studio.startIntro")}
                </p>
                <StudioCreateEntry />
              </div>
            ) : (
              <p className="text-sm text-neutral-500">{t("common.loading")}</p>
            )}
          </SettingsGroup>
          <SettingsCard
            title="PARARI宣言 / PARARI Manifesto"
            description={copy("manifestoHint")}
            href="/my/settings/manifesto"
          />
        </div>
      </div>
    </main>
  );
}
