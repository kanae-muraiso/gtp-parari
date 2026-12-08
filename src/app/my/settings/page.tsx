// src/app/my/settings/page.tsx
// 2026-11-24 JST
// PART: Account settings and expandable STUDIO entry guidance.

"use client";

import Link from "next/link";
import {useUiLanguage,UiLanguageSwitch} from "@/components/parari/settings/UiLanguage";

import SquareConnectionPanel from "@/components/parari/billing/SquareConnectionPanel";
import useParariExperience from "@/components/parari/hooks/useParariExperience";
import MyAreaHeader from "@/components/parari/navigation/MyAreaHeader";
import { WORKSPACE_PALETTE } from "@/components/parari/navigation/workspacePalette";
import StudioCreateEntry from "@/components/parari/navigation/StudioCreateEntry";
import {LectureExtensionOption} from "@/components/parari/settings/LectureExtensionOption";
import EnglishAuthoringSettings from "@/components/parari/settings/EnglishAuthoringSettings";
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
  const {t}=useUiLanguage();

  return (
    <main className="min-h-screen bg-neutral-50">
      <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-8">
        <MyAreaHeader title={t("設定","Settings")} area="settings" />

        <div className="mx-auto mt-8 max-w-3xl space-y-3">
          <section className="rounded-3xl border border-neutral-200 bg-white p-5"><h2 className="text-sm font-bold">{t("表示言語","Interface language")}</h2><p className="my-2 text-xs text-neutral-500">{t("このブラウザで使用する表示言語を設定します。作品本文は変わりません。","Choose the interface language for this browser. Your work content will not change.")}</p><UiLanguageSwitch /></section>
          <SettingsGroup
            title={t("アカウント","Account")}
            description={t("氏名などの基本情報と、利用中のプランを設定します。","Manage personal information and membership.")}
            defaultOpen
          >
            <SettingsCard
              title={t("基本設定","Basic settings")}
              description={t("氏名や表示名など、アカウントの情報を設定します。","Manage your name and account profile.")}
              href="/my/profile?returnTo=/my/settings"
            />
            {!loading && studioEnabled ? (
              <SettingsCard
                title={t("プラン","Plan")}
                description={t("現在のプランや利用できる機能を確認します。","Check your current plan and available features.")}
                href="/billing"
              />
            ) : null}
          </SettingsGroup>

          {!loading && studioEnabled ? (
            <>
              <SettingsGroup
                title={t("作品・公開","Works & publishing")}
                description={t("作品の発表方法や、作者としての見え方を設定します。","Manage publishing and your author profile.")}
              >
                <section aria-labelledby="publish-work" className="rounded-2xl border border-neutral-200 p-4">
                  <h3 id="publish-work" className="text-sm font-bold text-neutral-950">{t("作品を発表する","Publish your works")}</h3>
                  <p className="mt-1 text-xs leading-6 text-neutral-600">
                    {t("作品のURLを知らせる方法や、PARARIで見つけてもらうための設定を確認できます。","Learn how to share your work URLs and make them discoverable on PARARI.")}
                  </p>
                  <details className="mt-2">
                    <summary className="cursor-pointer text-sm font-semibold text-neutral-800">{t("作品を読んでもらう方法を見る","How readers discover your work")}</summary>
                    <ol className="mt-4 list-decimal space-y-4 pl-5 text-sm">
                      <GuideStep title={t("作品のURLを知らせる","Share your work URL")} action={{ label: t("作品一覧でURLを確認する","View URLs in My WORKS"), href: "/my/works" }}>
                        {t("作品を「限定公開」にして、URLをメッセージで送ったり、自分のサイトに載せたりできます。URLを知っている人なら誰でも読めます。","Set a work to Unlisted and share its URL in a message or on your website. Anyone with the URL can read it.")}
                      </GuideStep>
                      <GuideStep title={t("ユーザーネームを決める","Choose a username")} action={{ label: t("ユーザーネームを設定する","Set username"), href: "/my/profile?returnTo=/my/settings" }}>
                        {t("ユーザーネームを決めると、www.parari.app/あなたのユーザーネーム/ が公開ページのURLになります。初期設定では、公開作品の一覧が表示されます。","Your username creates a public page at www.parari.app/your-username/. It initially lists your public works.")}
                      </GuideStep>
                      <GuideStep title={t("PARARIで作品を見つけてもらう","Make your work discoverable")} action={{ label: t("作品の公開設定を開く","Open publishing settings"), href: "/my/works" }}>
                        {t("公開プロフィールに掲載した作品は、LIBRARYの「作品・作者を探す」で作品名から検索できます。","Works listed in your public profile can be found by title through LIBRARY.")}
                      </GuideStep>
                      <GuideStep title={t("ファンになってもらう","Connect with fans")}>
                        {t("公開作品を読んだ人が「ファンになる」を押すと、その読者の本棚から、あなたの作品をまとめて見られるようになります。","Readers who become your fans can see your works together in their bookshelves.")}
                      </GuideStep>
                    </ol>
                    <Link className="mt-4 inline-block text-sm font-semibold text-sky-800 underline underline-offset-4" href="/my/profile/public">
                      {t("公開プロフィールを編集する","Edit public profile")}
                    </Link>
                  </details>
                </section>

                <SettingsCard
                  title={t("作者の書棚設定","Author bookshelf")}
                  description={t("公開する作品の並び方や、作者としての掲載を設定します。","Manage the arrangement and display of your published works.")}
                  href="/my/author-library-settings"
                />
              </SettingsGroup>

              <SettingsGroup
                title={t("販売・決済","Sales & payments")}
                description={t("販売者情報、Square接続、作品の販売管理をまとめています。","Manage seller information, Square and work sales.")}
              >
                <SettingsCard
                  title={t("販売者情報・特定商取引法・個人情報の取扱い","Seller information & legal disclosures")}
                  description={t("有料販売に必要な表示を登録し、購入者に公開します。Square接続とは別に必要です。","Provide required seller disclosures separately from Square.")}
                  href="/my/settings/seller"
                />
                <SquareConnectionPanel />
              </SettingsGroup>
            </>
          ) : null}

          <SettingsGroup
            title={studioEnabled ? t("STUDIOの利用","STUDIO preferences") : t("STUDIOを始める","Start STUDIO")}
            description={studioEnabled
              ? t("起動時の画面や執筆支援、利用の休止を設定します。","Manage startup, writing assistance and workspace availability.")
              : t("作品づくりやクラス運営を始めるための環境です。","Start creating works and managing classes.")}
            defaultOpen={!loading && !studioEnabled}
          >
            {!loading && studioEnabled ? (
              <>
                <StartDestinationPanel />
                <EnglishAuthoringSettings />
                <StudioPausePanel />
              </>
            ) : !loading ? (
              <div className={`rounded-2xl border p-4 ${WORKSPACE_PALETTE.studio.header}`}>
                <p className="mb-4 text-sm leading-7 text-blue-950/80">
                  {t("PARARIのSTUDIOは、作品をつくる人もクラスを開く人も使う、共通の制作・運営環境です。無料で利用を開始できます。","STUDIO is the shared workspace for creators and class organizers. You can start for free.")}
                </p>
                <StudioCreateEntry />
              </div>
            ) : (
              <p className="text-sm text-neutral-500">{t("利用できる設定を確認しています…","Checking available settings…")}</p>
            )}
          </SettingsGroup>
          {!loading && <LectureExtensionOption />}
          <SettingsCard
            title="PARARI宣言 / PARARI Manifesto"
            description={t("PARARIの理念と目指す世界を、日本語と英語で読むことができます。","Read the PARARI manifesto in Japanese or English.")}
            href="/my/settings/manifesto"
          />
        </div>
      </div>
    </main>
  );
}
