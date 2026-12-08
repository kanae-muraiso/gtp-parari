import {translate,type MessageKey} from "@/lib/parari/i18n/messages";
import {legacyUiLanguage,localizedHref,type UiLocale} from "@/lib/parari/i18n/locale";
import PublicLocaleSelect from "@/components/parari/settings/PublicLocaleSelect";
import ExtensionStartButton from "@/components/parari/extensions/ExtensionStartButton";
import VideoMembership from "@/components/parari/billing/VideoMembership";
const RETURN="/lecture";
export default function LectureMembership({availability,locale,annual}:{availability:{mode:string;jpy:boolean;usd:boolean};locale:UiLocale;annual:{jpy:boolean;usd:boolean}}){
 const language=legacyUiLanguage(locale),t=(key:MessageKey)=>translate(locale,key);
 return <main lang={locale} className="min-h-screen bg-[#f5f7f4] text-[#18332b]">
  <div className="mx-auto max-w-6xl px-5 py-6 sm:px-8">
   <header className="flex flex-wrap items-center justify-between gap-3"><a href={localizedHref("/",locale)} className="font-bold tracking-[.18em]">PARARI</a><div className="flex items-center gap-4 text-sm"><a href={localizedHref("/extension",locale)} className="underline underline-offset-4">EXTENSIONS</a><PublicLocaleSelect locale={locale}/><a href={"/my/video-mixer?lang="+locale} className="rounded-full border border-emerald-900/30 px-4 py-2 font-semibold">My LOCAL</a></div></header>
   <section className="grid items-center gap-8 py-14 lg:grid-cols-2">
    <div><p className="text-xs font-bold tracking-[.2em] text-emerald-800">PARARI · LECTURE</p><h1 className="mt-5 text-4xl font-bold leading-tight tracking-tight sm:text-5xl">{t("lecture.title")}</h1><p className="mt-5 text-lg leading-8 text-neutral-600">{t("lecture.intro")}</p><ExtensionStartButton id="lecture" locale={locale}/><a href="#membership" className="ml-3 mt-6 inline-flex rounded-xl border border-emerald-900/30 px-5 py-3 text-sm font-semibold">{t("landing.pricing")}</a></div>
    <img src="/lecture/opengraph-image" alt="LECTURE by PARARI — slides, audio and notes" width={1200} height={630} className="w-full rounded-2xl"/>
   </section>
   <section id="membership" className="mt-14 scroll-mt-6"><div className="mb-6"><h2 className="text-3xl font-bold tracking-tight">{t("landing.pricing")}</h2><p className="mt-2 text-sm text-neutral-600">{t("landing.startFree")}</p></div><VideoMembership availability={availability} language={language} source="lecture-extractor" annual={annual} locale={locale}/></section>
   <section className="mt-8 rounded-2xl border border-emerald-900/10 bg-white p-6 text-sm leading-7 text-neutral-600"><h2 className="font-bold text-[#18332b]">{t("lecture.storage")}</h2><p className="mt-2">{t("lecture.storageBody")}</p></section>
   <footer className="py-10 text-center text-xs text-neutral-500">© PARARI · <a className="underline" href={"/privacy?lang="+language}>{t("common.privacy")}</a> · <a className="underline" href={"/tokusho?lang="+language}>{t("common.salesTerms")}</a></footer>
  </div>
 </main>;
}
