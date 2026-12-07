"use client";

import Link from "next/link";
import {usePreferredUiLocale} from "@/components/parari/settings/PreferredUiLocale";

import MyAreaHeader from "@/components/parari/navigation/MyAreaHeader";
import StudioCreateEntry from "@/components/parari/navigation/StudioCreateEntry";

export default function StartStudioPage() {
  const {t,locale}=usePreferredUiLocale("ja");
  return <main lang={locale} className="min-h-screen bg-white">
    <div className="mx-auto w-full max-w-2xl px-4 py-6 sm:px-6 sm:py-8">
      <MyAreaHeader title={t("local.enableStudio")} area="studio" />
      <section className="mt-6 space-y-5 rounded-2xl border border-neutral-200 bg-white p-5">
        <h1 className="text-xl font-bold text-neutral-900">{t("local.enableStudio")}</h1>
        <p className="text-sm leading-7 text-neutral-600">
          {t("studio.startIntro")}
        </p>
        <StudioCreateEntry />
        <Link href="/mypage" className="inline-block text-sm font-medium text-blue-800 underline underline-offset-4">
          {t("studio.backLibrary")}
        </Link>
      </section>
    </div>
  </main>;
}
