import {translate,type MessageKey} from "@/lib/parari/i18n/messages";
import {legacyUiLanguage,localizedHref} from "@/lib/parari/i18n/locale";
import PublicLocaleSelect from "@/components/parari/settings/PublicLocaleSelect";
import {requestUiLocale} from "@/lib/parari/i18n/server";
import type {Metadata} from "next";
import ExtensionStartButton from "@/components/parari/extensions/ExtensionStartButton";
import VideoMembership from "@/components/parari/billing/VideoMembership";
import {videoSalesAvailability,annualPlusAvailability} from "@/lib/billing/videoMixerPricing";
export const dynamic="force-dynamic";
export async function generateMetadata():Promise<Metadata>{
 const live=videoSalesAvailability(process.env).mode==="live";
 const title="VIDEO MIXER by PARARI";
 const description="Sync two videos with one master audio track. Create side-by-side or stacked practice videos for dance, coaching and instruction. Start for free.";
 const url="https://www.parari.app/video-mixer";
 const image="https://www.parari.app/ogp/video-mixer-ogp.jpg";
 return {title,description,robots:{index:live,follow:live},
  openGraph:{title,description,url,siteName:"PARARI",type:"website",locale:"en_US",images:[{url:image,width:1200,height:630,type:"image/jpeg",alt:"VIDEO MIXER by PARARI — Sync two videos with one master audio track."}]},
  twitter:{card:"summary_large_image",title,description,images:[image]}
 };
}
const layoutCards=[
 {name:"Side by side",ja:"左右分割",w:160,h:90,rects:[[0,0,80,90],[80,0,80,90]]},
 {name:"Stack without crop",ja:"上下配置・切り抜きなし",w:80,h:90,rects:[[0,0,80,45],[0,45,80,45]]},
 {name:"Phone layout",ja:"スマートフォン縦画面",w:51,h:90,rects:[[0,8,51,29],[0,53,51,29]]}
];
function LayoutDiagram({item}:{item:typeof layoutCards[number]}){
 return <svg viewBox="0 0 180 110" className="h-24 w-full" aria-hidden="true"><g transform={"translate("+((180-item.w)/2)+","+((110-item.h)/2)+")"}><rect width={item.w} height={item.h} rx="2" fill="#182c25"/>{item.rects.map(([x,y,w,h],i)=><g key={i}><rect x={x} y={y} width={w} height={h} rx="1" stroke="#182c25" fill={i?"#b5c7ef":"#8ed3b7"}/><text x={x+w/2} y={y+h/2} dominantBaseline="central" textAnchor="middle" fontSize="14" fontWeight="bold" fill="#173a30">{i?"B":"A"}</text></g>)}</g></svg>;
}
export default async function VideoMixerLanding({searchParams}:{searchParams:Promise<{lang?:string}>}){
 const locale=await requestUiLocale((await searchParams).lang),language=legacyUiLanguage(locale);
 const t=(key:MessageKey)=>translate(locale,key);
 const availability=videoSalesAvailability(process.env);
 const features=([1,2,3,4] as const).map(i=>[t(`video.feature${i}`),t(`video.feature${i}body`)]);
 const steps=([1,2,3,4] as const).map(i=>[String(i).padStart(2,"0"),t(`video.step${i}`)]);
 return <main lang={locale} className="min-h-screen bg-[#f5f7f4] text-[#18332b]">
 <div className="mx-auto max-w-6xl px-5 py-6 sm:px-8">
 <header className="flex flex-wrap items-center justify-between gap-3"><a href={localizedHref("/",locale)} className="font-bold tracking-[.18em]">PARARI</a><div className="flex items-center gap-4 text-sm"><a href={localizedHref("/extension",locale)} className="underline underline-offset-4">EXTENSIONS</a><PublicLocaleSelect locale={locale}/><a href={"/my/video-mixer?lang="+locale} className="rounded-full border border-emerald-900/30 px-4 py-2 font-semibold">My LOCAL</a></div></header>
 <section className="grid items-center gap-10 py-14 sm:py-20 lg:grid-cols-[1fr_1fr]">
 <div><p className="text-xs font-bold tracking-[.2em] text-emerald-800">PARARI · VIDEO MIXER</p><h1 className="mt-5 text-4xl font-bold leading-tight tracking-tight sm:text-6xl">{t("video.title")}</h1><p className="mt-6 max-w-xl text-lg leading-8 text-neutral-600">{t("video.intro")}</p><ExtensionStartButton id="video-mixer" locale={locale}/><a href="#membership" className="ml-3 mt-6 inline-flex rounded-xl border border-emerald-900/30 px-5 py-3 text-sm font-semibold">{t("landing.pricing")}</a></div>
 <div className="rounded-3xl bg-[#18332b] p-5 text-white shadow-sm sm:p-7"><div className="flex items-center justify-between text-xs tracking-widest text-emerald-100"><span>VIDEO COMPOSITION</span><span>PREVIEW</span></div><div className="mt-5 grid aspect-video grid-cols-2 gap-1 overflow-hidden rounded-xl"><div className="grid place-items-center bg-[#8ed3b7] text-3xl font-bold text-emerald-950">A</div><div className="grid place-items-center bg-[#b5c7ef] text-3xl font-bold text-emerald-950">B</div></div><div className="mt-4 flex items-center justify-between gap-2"><span className="rounded-full border border-white/30 px-3 py-1 text-xs">Mirror A</span><span className="rounded-full bg-white px-4 py-2 text-sm font-bold text-emerald-950">▶</span><span className="rounded-full border border-white/30 px-3 py-1 text-xs">Mirror B</span></div><div className="mt-6 grid grid-cols-3 gap-2">{layoutCards.map(item=><div className="rounded-xl bg-white/10 p-2 text-center" key={item.name}><LayoutDiagram item={item}/><p className="text-[10px]">{t(item.name==="Side by side"?"video.side":item.name==="Stack without crop"?"video.stack":"video.phone")}</p></div>)}</div><p className="mt-3 text-center text-xs text-emerald-100/80">{t("video.diagram")}</p></div>
 </section>
 <section className="grid gap-3 sm:grid-cols-4">{steps.map(([n,label])=><div key={n} className="rounded-2xl border border-emerald-900/10 bg-white p-5"><p className="text-xs font-bold text-emerald-800">{n}</p><p className="mt-2 font-semibold">{label}</p></div>)}</section>
 <section className="mt-14 grid gap-5 sm:grid-cols-2">{features.map(([name,body])=><article key={name} className="rounded-2xl bg-white p-6"><h2 className="text-lg font-bold">{name}</h2><p className="mt-3 text-sm leading-7 text-neutral-600">{body}</p></article>)}</section>
 <section id="membership" className="mt-14 scroll-mt-6"><div className="mb-6"><h2 className="text-3xl font-bold tracking-tight">{t("landing.pricing")}</h2><p className="mt-2 text-sm text-neutral-600">{t("landing.startFree")}</p></div><VideoMembership availability={availability} language={language} annual={annualPlusAvailability(process.env)} locale={locale}/></section>
 <section className="mt-8 rounded-2xl border border-emerald-900/10 bg-white/80 p-6 text-sm leading-7 text-neutral-600"><h2 className="font-bold text-[#18332b]">{t("video.compat")}</h2><p className="mt-2">{t("video.compatBody")}</p><p className="mt-2">{t("video.rights")}</p></section>
 <footer className="py-10 text-center text-xs text-neutral-500">© PARARI · <a className="underline" href={"/privacy?lang="+language}>{t("common.privacy")}</a> · <a className="underline" href={"/tokusho?lang="+language}>{t("common.salesTerms")}</a></footer>
 </div></main>;
}
