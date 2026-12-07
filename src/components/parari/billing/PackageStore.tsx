import {translate,type MessageKey} from "@/lib/parari/i18n/messages";
import type {UiLocale} from "@/lib/parari/i18n/locale";
// PARARI package storefront. Product labels are independent of stored billing codes.
// Availability is defined here for display; purchase eligibility is enforced by the checkout API.
import Link from "next/link";
import VideoMembership from "@/components/parari/billing/VideoMembership";
import {videoSalesAvailability,annualPlusAvailability} from "@/lib/billing/videoMixerPricing";

const upcoming = [
  {
    line: "WRITERS",
    caption: "書く・出版する",
    packages: [{ name: "WRITERS C", description: "高度な制作・運営向け。提供内容を検討中です。" }],
  },
  {
    line: "CLASS",
    caption: "教室・サークルを運営する",
    packages: [
      { name: "CLASS A", description: "小さなクラスを無料から始めるための構成。" },
      { name: "CLASS B", description: "クラスの規模が育った方向けの構成。" },
      { name: "CLASS C", description: "複数クラス・大規模運営向けの構成。" },
    ],
  },
  {
    line: "BUSINESS",
    caption: "自分の商品・サービスを販売する",
    packages: [
      { name: "BUSINESS A", description: "事業を小さく始めるための構成。" },
      { name: "BUSINESS B", description: "販売・予約などの事業運営向け構成。" },
      { name: "BUSINESS C", description: "高度な運営と自動化のための構成。" },
    ],
  },
] as const;

function AvailabilityCard({ name, description, locale }: { name: string; description: string; locale:UiLocale }) {
  return (
    <article aria-label={name+" · "+translate(locale,"packages.soon")} className="rounded-2xl border border-neutral-200 bg-neutral-100 p-5 text-neutral-400">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h4 className="text-base font-bold text-neutral-500">{name}</h4>
        <span className="rounded-full border border-neutral-200 px-2 py-1 text-[10px] font-semibold">{translate(locale,"packages.soon")}</span>
      </div>
      <p className="min-h-12 text-xs leading-6">{description}</p>
      <div aria-disabled="true" className="mt-5 rounded-xl border border-neutral-200 bg-neutral-200 px-4 py-3 text-center text-xs font-bold text-neutral-400">
        {translate(locale,"packages.unavailable")}
      </div>
    </article>
  );
}

export default function PackageStore({ language="ja",locale=language }: { language?:"ja"|"en";locale?:UiLocale; checkoutOnPage?: boolean }) {
  const t=(key:MessageKey)=>translate(locale,key);
  return (
    <div className="space-y-8">
      <section aria-labelledby="writers-packages">
        <div className="mb-4">
          <p className="text-xs font-semibold tracking-[0.16em] text-neutral-400">01 / WRITERS</p>
          <h2 id="writers-packages" className="mt-1 text-xl font-bold text-neutral-950">{t("packages.writers")}</h2>
          <p className="mt-2 text-sm leading-6 text-neutral-600">{t("packages.writersBody")}</p>
        </div>
        <div id="membership"><div id="writers-b"><VideoMembership source="writers" language={language} locale={locale} availability={videoSalesAvailability(process.env)} annual={annualPlusAvailability(process.env)}/></div></div>
        <div className="mt-4"><AvailabilityCard name="WRITERS C" locale={locale} description={locale==="ja"?upcoming[0].packages[0].description:t("packages.soon")} /></div>
      </section>

      {upcoming.slice(1).map((group, index) => (
        <section key={group.line} aria-labelledby={`package-${group.line.toLowerCase()}`}>
          <p className="text-xs font-semibold tracking-[0.16em] text-neutral-400">0{index + 2} / {group.line}</p>
          <h2 id={`package-${group.line.toLowerCase()}`} className="mt-1 text-xl font-bold text-neutral-600">{locale==="ja"?(group.line==="CLASS"?"クラスパッケージ":"ビジネスパッケージ"):group.line}</h2>
          <p className="mt-2 mb-4 text-sm text-neutral-400">{locale==="ja"?group.caption+" — 商品構成を準備しています。":t("packages.upcoming")}</p>
          <div className="grid gap-4 md:grid-cols-3">
            {group.packages.map((item) => <AvailabilityCard key={item.name} name={item.name} locale={locale} description={locale==="ja"?item.description:t("packages.soon")} />)}
          </div>
        </section>
      ))}

      <section aria-label={"ALL ACCESS · "+t("packages.soon")} className="rounded-2xl border border-neutral-200 bg-neutral-100 px-5 py-6 text-neutral-500">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold">PARARI ALL ACCESS</h2>
            <p className="mt-1 text-xs leading-6 text-neutral-400">{locale==="ja"?"複数パッケージをまとめて使うための統合商品。内容と料金は検討中です。":t("packages.upcoming")}</p>
          </div>
          <span className="rounded-full border border-neutral-200 px-3 py-2 text-xs font-bold text-neutral-400">{t("packages.unavailable")}</span>
        </div>
      </section>

      <p className="text-xs leading-6 text-neutral-500">
        {t("packages.existing")}
      </p>
    </div>
  );
}
