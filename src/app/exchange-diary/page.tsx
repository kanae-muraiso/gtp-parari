import type { Metadata } from "next";
import {requestUiLocale} from "@/lib/parari/i18n/server";
import {localizedHref} from "@/lib/parari/i18n/locale";
import {translate} from "@/lib/parari/i18n/messages";
import PublicLocaleSelect from "@/components/parari/settings/PublicLocaleSelect";

const url="https://www.parari.app/exchange-diary";
const image=url+"/opengraph-image";
const title="EXCHANGE DIARY by PARARI";

export async function generateMetadata({searchParams}:{searchParams:Promise<{lang?:string}>}):Promise<Metadata>{
 const locale=await requestUiLocale((await searchParams).lang);
 const description=translate(locale,"diary.exchangeDescription");
 return {title,description,alternates:{canonical:url},openGraph:{title,description,url,siteName:"PARARI",type:"website",images:[{url:image,width:1200,height:630,alt:"EXCHANGE DIARY by PARARI — Your pages, one shared book"}]},twitter:{card:"summary_large_image",title,description,images:[image]}};
}

export default async function ExchangeDiaryPage({searchParams}:{searchParams:Promise<{lang?:string}>}){
 const locale=await requestUiLocale((await searchParams).lang);
 const t=(key:Parameters<typeof translate>[1])=>translate(locale,key);
 return <main lang={locale} className="min-h-screen bg-[#f5f7f4] text-[#18332b]">
  <div className="mx-auto max-w-5xl px-5 py-6 sm:px-8">
   <header className="flex flex-wrap items-center justify-between gap-4">
    <a href={localizedHref("/extension",locale)} className="text-sm font-bold tracking-[.14em]">PARARI EXTENSIONS</a>
    <PublicLocaleSelect locale={locale}/>
   </header>
   <section className="mt-12 grid items-center gap-8 md:grid-cols-2">
    <div><p className="text-sm font-bold tracking-[.12em]">{t("diary.exchangeName")}</p>
     <h1 className="mt-4 text-4xl font-bold tracking-tight sm:text-5xl">{t("diary.exchangeName")}</h1>
     <p className="mt-5 text-lg leading-8 text-neutral-600">{t("diary.exchangeDescription")}</p>
     <a href={localizedHref("/my/settings",locale)} className="mt-6 inline-flex rounded-xl bg-[#18332b] px-5 py-3 font-semibold text-white">{t("common.settings")} →</a>
    </div>
    <img src="/exchange-diary/opengraph-image" alt="EXCHANGE DIARY by PARARI" width={1200} height={630} className="h-auto w-full rounded-2xl shadow-sm"/>
   </section>
   <section className="mt-12 grid gap-4 md:grid-cols-3">
    {(["diary.exchangeHint","diary.plusRequired","diary.personalHint"] as const).map((key,i)=><article key={key} className="rounded-xl border border-neutral-200 bg-white p-5"><div aria-hidden="true" className="mb-3 text-3xl font-medium">{["+","◎","↗"][i]}</div><p className="leading-7 text-neutral-700">{t(key)}</p></article>)}
   </section>
   <section className="mt-8 rounded-xl border border-neutral-200 bg-white p-6">
    <p className="leading-7">{t("diary.bookHint")}</p>
    <p className="mt-3 text-sm leading-6 text-neutral-500">{t("notification.inAppOnly")}</p>
   </section>
   <footer className="mt-12 border-t border-neutral-200 py-6 text-sm"><a href={localizedHref("/extension",locale)} className="underline underline-offset-4">PARARI EXTENSIONS</a></footer>
  </div>
 </main>;
}
