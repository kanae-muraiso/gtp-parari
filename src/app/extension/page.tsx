import type { Metadata } from "next";
import {extensionCatalog} from "@/lib/parari/extensions/catalog";
import {requestUiLocale} from "@/lib/parari/i18n/server";
import {localizedHref,supportedPageLocale,legacyUiLanguage} from "@/lib/parari/i18n/locale";
import {translate,type MessageKey} from "@/lib/parari/i18n/messages";
import PublicLocaleSelect from "@/components/parari/settings/PublicLocaleSelect";
export const metadata:Metadata={
 title:"PARARI EXTENSIONS",
 description:"Find the tools you need. One PARARI account, a growing collection of tools.",
 alternates:{canonical:"https://www.parari.app/extension"},
 openGraph:{title:"PARARI EXTENSIONS",description:"Find the tools you need.",url:"https://www.parari.app/extension",siteName:"PARARI",type:"website",images:[{url:"https://www.parari.app/ogp/parari-ogp.png",width:1200,height:630}]},
 twitter:{card:"summary_large_image",title:"PARARI EXTENSIONS",description:"Find the tools you need.",images:["https://www.parari.app/ogp/parari-ogp.png"]}
};
export default async function ExtensionsPage({searchParams}:{searchParams:Promise<{lang?:string}>}){
 const language=await requestUiLocale((await searchParams).lang);
 const t=(key:MessageKey)=>translate(language,key);
 const legacy=legacyUiLanguage(language);
 return <main lang={language} className="min-h-screen bg-[#f5f7f4] text-[#18332b]">
  <div className="mx-auto max-w-6xl px-5 py-6 sm:px-8">
   <header className="flex flex-wrap items-center justify-between gap-4"><a href={localizedHref("/",language)} className="font-bold tracking-[.18em]">PARARI</a><div className="flex items-center gap-4 text-sm"><PublicLocaleSelect locale={language}/><a href="/my/settings" className="underline underline-offset-4">{t("common.settings")}</a></div></header>
   <h1 className="mt-14 text-4xl font-bold tracking-tight sm:text-5xl">PARARI EXTENSIONS</h1>
   <p className="mt-3 text-neutral-600">{t("extensions.tagline")}</p>
   <section aria-label={t("extensions.tools")} className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
    {extensionCatalog.map(tool=><a key={tool.id} href={localizedHref(tool.path,supportedPageLocale(language,tool.languages))} aria-label={tool.name} className="block overflow-hidden rounded-xl border border-neutral-200 bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-800"><img src={tool.ogp} alt={tool.alt} width={1200} height={630} className="block h-auto w-full aspect-[1200/630] object-cover"/><div className="px-4 py-3"><h2 className="text-sm font-bold">{tool.id==="calendar-panel"?t("diary.name"):tool.id==="exchange-diary"?t("diary.exchangeName"):tool.name}</h2><p className="mt-1 text-sm leading-6 text-neutral-600">{t(tool.descriptionKey)}</p></div></a>)}
   </section>
   <footer className="mt-16 border-t border-neutral-200 py-6 text-xs text-neutral-500">© PARARI · <a className="underline" href={localizedHref("/privacy",legacy)}>{t("common.privacy")}</a> · <a className="underline" href={localizedHref("/tokusho",legacy)}>{t("common.salesTerms")}</a></footer>
  </div>
 </main>;
}
