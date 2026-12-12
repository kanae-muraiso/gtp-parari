import type {Metadata} from "next";
import {requestUiLocale} from "@/lib/parari/i18n/server";
import {localizedHref} from "@/lib/parari/i18n/locale";
import {translate} from "@/lib/parari/i18n/messages";
import {gamePublicationPolicy} from "@/lib/parari/i18n/gameDescriptions";
import {GAME_IDS,normalizeGameConfig} from "@/components/parari/panels/game/gameConfig";
import {GamePanelRenderer} from "@/components/parari/panels/game/GamePanelBindings";
import ExtensionStartButton from "@/components/parari/extensions/ExtensionStartButton";
import PublicLocaleSelect from "@/components/parari/settings/PublicLocaleSelect";
const url="https://www.parari.app/game",title="GAME PANEL by PARARI",image=url+"/opengraph-image";
export async function generateMetadata({searchParams}:{searchParams:Promise<{lang?:string}>}):Promise<Metadata>{
 const locale=await requestUiLocale((await searchParams).lang),description=translate(locale,"extensions.game.description");
 return {title,description,alternates:{canonical:url},openGraph:{title,description,url,siteName:"PARARI",type:"website",images:[{url:image,width:1200,height:630,alt:title}]},twitter:{card:"summary_large_image",title,description,images:[image]}};
}
export default async function GamePage({searchParams}:{searchParams:Promise<{lang?:string}>}){
 const locale=await requestUiLocale((await searchParams).lang);
 return <main lang={locale} className="min-h-screen bg-emerald-50 text-[#18332b]"><div className="mx-auto max-w-5xl px-5 py-6 sm:px-8">
 <header className="flex flex-wrap items-center justify-between gap-4"><a href={localizedHref("/extension",locale)} className="text-sm font-bold tracking-[.14em]">PARARI EXTENSIONS</a><PublicLocaleSelect locale={locale}/></header>
 <section className="mt-12 grid items-center gap-8 md:grid-cols-2"><div><h1 className="text-4xl font-bold tracking-tight sm:text-5xl">GAME PANEL</h1><p className="mt-5 text-lg leading-8">{translate(locale,"extensions.game.description")}</p><p className="mt-3 text-sm">{gamePublicationPolicy[locale]}</p><ExtensionStartButton id="game" locale={locale}/></div><img src="/game/opengraph-image" width={1200} height={630} alt={title} className="h-auto w-full rounded-2xl shadow-sm"/></section>
 <section className="mt-12 grid items-start gap-5 md:grid-cols-3">{GAME_IDS.map(game=><article key={game} className="rounded-2xl bg-white p-2"><GamePanelRenderer block={{id:"demo-"+game,kind:"panel",tag:"GAME",raw:"",start:0,end:0,implemented:true}} data={normalizeGameConfig({id:"demo-"+game,game})}/></article>)}</section>
 <footer className="mt-12 border-t border-emerald-200 py-6 text-sm"><a href={localizedHref("/extension",locale)} className="underline">PARARI EXTENSIONS</a></footer></div></main>;
}
