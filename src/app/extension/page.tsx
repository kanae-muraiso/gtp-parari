import type { Metadata } from "next";
import {extensionCatalog} from "@/lib/parari/extensions/catalog";
export const metadata:Metadata={
 title:"PARARI EXTENSIONS",
 description:"Find the tools you need. One PARARI account, a growing collection of tools.",
 alternates:{canonical:"https://www.parari.app/extension"},
 openGraph:{title:"PARARI EXTENSIONS",description:"Find the tools you need.",url:"https://www.parari.app/extension",siteName:"PARARI",type:"website",images:[{url:"https://www.parari.app/ogp/parari-ogp.png",width:1200,height:630}]},
 twitter:{card:"summary_large_image",title:"PARARI EXTENSIONS",description:"Find the tools you need.",images:["https://www.parari.app/ogp/parari-ogp.png"]}
};
export default async function ExtensionsPage({searchParams}:{searchParams:Promise<{lang?:string}>}){
 const ja=(await searchParams).lang!=="en",language=ja?"ja":"en";
 return <main lang={language} className="min-h-screen bg-[#f5f7f4] text-[#18332b]">
  <div className="mx-auto max-w-6xl px-5 py-6 sm:px-8">
   <header className="flex flex-wrap items-center justify-between gap-4"><a href="/" className="font-bold tracking-[.18em]">PARARI</a><div className="flex items-center gap-4 text-sm"><a className="underline underline-offset-4" href={"/extension?lang="+(ja?"en":"ja")}>{ja?"English":"日本語"}</a><a href="/my/settings" className="underline underline-offset-4">{ja?"設定":"Settings"}</a></div></header>
   <h1 className="mt-14 text-4xl font-bold tracking-tight sm:text-5xl">PARARI EXTENSIONS</h1>
   <p className="mt-3 text-neutral-600">{ja?"あなたに必要な道具を見つける。":"Find the tools you need."}</p>
   <section aria-label="Tools" className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
    {extensionCatalog.map(tool=><a key={tool.id} href={tool.path+"?lang="+(tool.languages.some(l=>l===language)?language:"ja")} aria-label={tool.name} className="block overflow-hidden rounded-xl border border-neutral-200 bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-800"><img src={tool.ogp} alt={tool.alt} width={1200} height={630} className="block h-auto w-full aspect-[1200/630] object-cover"/><div className="px-4 py-3"><h2 className="text-sm font-bold">{tool.name}</h2><p className="mt-1 text-sm leading-6 text-neutral-600">{ja?tool.description.ja:tool.description.en}</p></div></a>)}
   </section>
   <footer className="mt-16 border-t border-neutral-200 py-6 text-xs text-neutral-500">© PARARI · <a className="underline" href={"/privacy?lang="+language}>{ja?"プライバシー":"Privacy"}</a> · <a className="underline" href={"/tokusho?lang="+language}>{ja?"販売条件":"Sales terms"}</a></footer>
  </div>
 </main>;
}
