import type {Metadata} from "next";
import {requestUiLocale} from "@/lib/parari/i18n/server";
import {localizedHref} from "@/lib/parari/i18n/locale";
import {newsletterBookCopy,newsletterIntroCopy} from "@/lib/parari/extensions/newsletterCopy";
import ExtensionStartButton from "@/components/parari/extensions/ExtensionStartButton";
import PublicLocaleSelect from "@/components/parari/settings/PublicLocaleSelect";
const url="https://www.parari.app/newsletter",title="NEWSLETTER by PARARI";
export async function generateMetadata({searchParams}:{searchParams:Promise<{lang?:string}>}):Promise<Metadata>{
 const locale=await requestUiLocale((await searchParams).lang),description=newsletterBookCopy[locale][0],image=url+"/opengraph-image";
 return {title,description,alternates:{canonical:url},openGraph:{title,description,url,siteName:"PARARI",type:"website",images:[{url:image,width:1200,height:630,alt:title}]},twitter:{card:"summary_large_image",title,description,images:[image]}};
}
export default async function NewsletterPage({searchParams}:{searchParams:Promise<{lang?:string}>}){
 const locale=await requestUiLocale((await searchParams).lang),c=newsletterBookCopy[locale],intro=newsletterIntroCopy[locale];
 return <main lang={locale} className="min-h-screen bg-[#f5f7f4] text-[#18332b]"><div className="mx-auto max-w-5xl px-5 py-6 sm:px-8">
 <header className="flex flex-wrap items-center justify-between gap-4"><a href={localizedHref("/extension",locale)} className="text-sm font-bold tracking-[.14em]">PARARI EXTENSIONS</a><PublicLocaleSelect locale={locale}/></header>
 <section className="mt-12 grid items-center gap-8 md:grid-cols-2"><div><h1 className="text-4xl font-bold tracking-tight sm:text-5xl">NEWSLETTER</h1><p className="mt-5 text-xl leading-8">{c[0]}</p><p className="mt-4 text-sm leading-7 text-neutral-700">{c[1]}</p><ExtensionStartButton id="newsletter" locale={locale} label={intro.start}/></div><img src="/newsletter/opengraph-image" width={1200} height={630} alt={title} className="h-auto w-full rounded-2xl shadow-sm"/></section>
 <section className="mt-12 max-w-3xl"><h2 className="text-xl font-bold">{intro.heading}</h2><ol className="mt-4 list-decimal space-y-3 pl-6 text-sm leading-7 text-neutral-700">{intro.steps.map(step=><li key={step} className="pl-1">{step}</li>)}</ol></section>
 <footer className="mt-12 border-t border-neutral-200 py-6 text-sm"><a href={localizedHref("/extension",locale)} className="underline">PARARI EXTENSIONS</a></footer></div></main>;
}
