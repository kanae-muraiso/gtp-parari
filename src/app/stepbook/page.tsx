import type {Metadata} from "next";
import {requestUiLocale} from "@/lib/parari/i18n/server";
import {translate} from "@/lib/parari/i18n/messages";
import ExtensionStartButton from "@/components/parari/extensions/ExtensionStartButton";
import PublicLocaleSelect from "@/components/parari/settings/PublicLocaleSelect";
export const metadata:Metadata={title:"STEPBOOK by PARARI",description:"Step-by-step learning with PARARI",openGraph:{images:["/stepbook/opengraph-image"]}};
export default async function StepbookPage({searchParams}:{searchParams:Promise<{lang?:string}>}){
 const locale=await requestUiLocale((await searchParams).lang),ja=locale==="ja";
 return <main className="mx-auto max-w-5xl px-5 py-8 text-neutral-800"><header className="flex justify-between items-center"><a href="/extension" className="text-sm font-semibold">PARARI EXTENSIONS</a><PublicLocaleSelect locale={locale}/></header><section className="grid gap-7 py-12 md:grid-cols-2 items-center"><div><h1 className="text-4xl font-bold uppercase">STEPBOOK</h1><p className="mt-5 text-lg leading-7">{translate(locale,"extensions.stepbook.description")}</p><ExtensionStartButton id="stepbook" locale={locale} label={ja?"STEPBOOKを始める":"Start STEPBOOK"}/></div><div className="rounded-2xl border bg-blue-50 p-6"><img className="rounded-xl w-full" src="/stepbook/opengraph-image" alt="STEPBOOK"/></div></section><ul className="space-y-3 text-sm"><li>TIME — {ja?"受講開始からの時間で解放":"Release by time since enrollment"}</li><li>READ — {ja?"読了確認で次へ":"Continue after reading"}</li><li>TEST — {ja?"テスト合格で次へ":"Continue after passing a quiz"}</li></ul></main>;
}
