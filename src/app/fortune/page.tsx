import type {Metadata} from "next";
import {requestUiLocale} from "@/lib/parari/i18n/server";
import {localizedHref} from "@/lib/parari/i18n/locale";
import {translate} from "@/lib/parari/i18n/messages";
import {FORTUNE_METHODS} from "@/components/parari/panels/fortune/fortuneSsot";
import {fortuneCopy} from "@/components/parari/panels/fortune/fortuneCopy";
import {FortunePanelRenderer} from "@/components/parari/panels/fortune/FortunePanel";
import ExtensionStartButton from "@/components/parari/extensions/ExtensionStartButton";
import PublicLocaleSelect from "@/components/parari/settings/PublicLocaleSelect";
const url="https://www.parari.app/fortune",image=url+"/opengraph-image",title="FORTUNE PANEL by PARARI";
export async function generateMetadata({searchParams}:{searchParams:Promise<{lang?:string}>}):Promise<Metadata>{
 const locale=await requestUiLocale((await searchParams).lang),description=translate(locale,"extensions.fortune.description");
 return {title,description,alternates:{canonical:url},openGraph:{title,description,url,siteName:"PARARI",type:"website",images:[{url:image,width:1200,height:630,alt:title}]},twitter:{card:"summary_large_image",title,description,images:[image]}};
}
export default async function FortunePage({searchParams}:{searchParams:Promise<{lang?:string}>}){
 const locale=await requestUiLocale((await searchParams).lang),c=fortuneCopy(locale);
 return <main lang={locale} className="min-h-screen bg-purple-50 text-[#34254b]"><div className="mx-auto max-w-5xl px-5 py-6 sm:px-8">
 <header className="flex flex-wrap items-center justify-between gap-4"><a href={localizedHref("/extension",locale)} className="text-sm font-bold tracking-[.14em]">PARARI EXTENSIONS</a><PublicLocaleSelect locale={locale}/></header>
 <section className="mt-12 grid items-center gap-8 md:grid-cols-2"><div><h1 className="text-4xl font-bold tracking-tight sm:text-5xl">FORTUNE PANEL</h1><p className="mt-5 text-lg leading-8">{translate(locale,"extensions.fortune.description")}</p><ExtensionStartButton id="fortune" locale={locale}/></div><img src="/fortune/opengraph-image" width={1200} height={630} alt={title} className="h-auto w-full rounded-2xl shadow-sm"/></section>
 <section className="mt-12 grid items-start gap-5 md:grid-cols-3">{FORTUNE_METHODS.map((method,i)=><article key={method} className="rounded-2xl bg-white p-3"><h2 className="sr-only">{c.methods[i]}</h2><FortunePanelRenderer block={{id:"demo-"+method,kind:"panel",tag:"FORTUNE",raw:"",start:0,end:0,implemented:true}} data={{id:"parari-demo-"+method,method,title:"",style:"gentle",periods:["day","week","month"]}}/></article>)}</section>
 <footer className="mt-12 border-t border-purple-200 py-6 text-sm"><a href={localizedHref("/extension",locale)} className="underline">PARARI EXTENSIONS</a></footer></div></main>;
}
