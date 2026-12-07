import {translate,type MessageKey} from "@/lib/parari/i18n/messages";
import {legacyUiLanguage,localizedHref} from "@/lib/parari/i18n/locale";
import PublicLocaleSelect from "@/components/parari/settings/PublicLocaleSelect";
import {requestUiLocale} from "@/lib/parari/i18n/server";
// PARARI public product storefront for Japan.
import Link from "next/link";
import PackageStore from "@/components/parari/billing/PackageStore";

export const metadata = {
  title: "パッケージ | PARARI",
  description: "PARARI WRITERS A・Bと、開発予定のCLASS・BUSINESSパッケージをご案内します。",
};

export const dynamic="force-dynamic";
export default async function PackagesPage({searchParams}:{searchParams:Promise<{lang?:string}>}) {
  const locale=await requestUiLocale((await searchParams).lang),language=legacyUiLanguage(locale);
  const t=(key:MessageKey)=>translate(locale,key);
  return (
    <main lang={locale} className="min-h-screen bg-[#f7f6f3] text-neutral-950">
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-12">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <Link href="/" className="text-base font-bold tracking-[0.15em] text-neutral-900">PARARI</Link>
          <Link href={localizedHref("/login",language)} className="rounded-full border border-neutral-300 bg-white px-4 py-2 text-xs font-bold text-neutral-700 hover:bg-neutral-50">{t("common.signIn")}</Link>
        </header>
        <div className="mt-12 mb-12 max-w-3xl">
          <p className="text-xs font-bold tracking-[0.18em] text-neutral-400">PACKAGES</p>
          <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">{t("packages.title")}</h1>
          <p className="mt-5 text-sm leading-8 text-neutral-600">
            {t("packages.intro")}
          </p>
        </div>
        <div className="mb-4 flex justify-end"><PublicLocaleSelect locale={locale}/></div>{locale!=="ja"&&locale!=="en"&&<p className="mb-4 text-xs text-neutral-600">{t("landing.legacyNotice")}</p>}<div lang={language}><PackageStore language={language} /></div>
        <footer className="mt-14 border-t border-neutral-200 pt-6 text-xs text-neutral-400">
          <Link href="/" className="underline underline-offset-4">{t("packages.back")}</Link>
          <span className="mx-3">·</span>
          <Link href="/billing" className="underline underline-offset-4">{t("packages.manage")}</Link>
        </footer>
      </div>
    </main>
  );
}
