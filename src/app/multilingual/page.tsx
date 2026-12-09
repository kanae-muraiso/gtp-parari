import type {Metadata} from "next";
import {requestUiLocale} from "@/lib/parari/i18n/server";
import {UI_LOCALES,localizedHref} from "@/lib/parari/i18n/locale";
import {multilingualCopy,multilingualManualHref} from "@/lib/parari/extensions/multilingualCopy";
import ExtensionStartButton from "@/components/parari/extensions/ExtensionStartButton";
import PublicLocaleSelect from "@/components/parari/settings/PublicLocaleSelect";

const url="https://www.parari.app/multilingual",image=url+"/opengraph-image",title="MULTILINGUAL by PARARI";
export async function generateMetadata({searchParams}:{searchParams:Promise<{lang?:string}>}):Promise<Metadata>{
 const locale=await requestUiLocale((await searchParams).lang),description=multilingualCopy[locale][0];
 return {title,description,alternates:{canonical:url},openGraph:{title,description,url,siteName:"PARARI",type:"website",images:[{url:image,width:1200,height:630,alt:title}]},twitter:{card:"summary_large_image",title,description,images:[image]}};
}
export default async function MultilingualPage({searchParams}:{searchParams:Promise<{lang?:string}>}){
 const locale=await requestUiLocale((await searchParams).lang),c=multilingualCopy[locale];
 return <main lang={locale} className="min-h-screen bg-[#f5f7f4] text-[#18332b]"><div className="mx-auto max-w-5xl px-5 py-6 sm:px-8">
 <header className="flex flex-wrap items-center justify-between gap-4"><a href={localizedHref("/extension",locale)} className="text-sm font-bold tracking-[.14em]">PARARI EXTENSIONS</a><PublicLocaleSelect locale={locale}/></header>
 <section className="mt-12 grid items-center gap-8 md:grid-cols-2"><div><h1 className="text-4xl font-bold tracking-tight sm:text-5xl">MULTILINGUAL</h1><p className="mt-5 text-xl leading-8">{c[0]}</p><p className="mt-3 text-sm font-semibold text-emerald-800">{c[1]}</p><ExtensionStartButton id="multilingual" locale={locale}/></div><img src="/multilingual/opengraph-image" width={1200} height={630} alt={title} className="h-auto w-full rounded-2xl shadow-sm"/></section>
 <section className="mt-10 flex flex-wrap gap-2">{UI_LOCALES.map(language=><span key={language.code} className="rounded-full border border-emerald-200 bg-white px-3 py-1 text-sm">{language.label}</span>)}</section>
 <section className="mt-8 grid gap-4 sm:grid-cols-2">{c.slice(2,6).map((feature,i)=><article key={feature} className="flex items-start gap-4 rounded-2xl border border-neutral-200 bg-white p-5"><span aria-hidden className="text-lg font-semibold text-emerald-700">0{i+1}</span><h2 className="font-semibold leading-7">{feature}</h2></article>)}</section>
 <p className="mt-5 text-sm leading-7 text-neutral-600">{c[7]}</p>
 <section className="mt-10 rounded-2xl border border-emerald-200 bg-white p-6"><h2 className="text-lg font-bold">{c[6]}</h2><a href={multilingualManualHref(locale)} className="mt-3 inline-flex rounded-lg border border-emerald-800 px-4 py-3 text-sm font-semibold text-emerald-900">{c[6]} →</a></section>
 <footer className="mt-12 border-t border-neutral-200 py-6 text-sm"><a href={localizedHref("/extension",locale)} className="underline">PARARI EXTENSIONS</a></footer>
 </div></main>;
}
