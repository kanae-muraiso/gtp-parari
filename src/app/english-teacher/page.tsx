import type {Metadata} from "next";
import {requestUiLocale} from "@/lib/parari/i18n/server";
import PublicLocaleSelect from "@/components/parari/settings/PublicLocaleSelect";
export const metadata:Metadata={title:"ENGLISH TEACHER by PARARI",description:"Assign lessons and review learning progress with CLASS, STEPBOOK and TEST.",openGraph:{images:["/english-teacher/opengraph-image"]}};
export default async function EnglishTeacher({searchParams}:{searchParams:Promise<{lang?:string}>}){
 const locale=await requestUiLocale((await searchParams).lang),ja=locale==="ja";
 return <main lang={locale} className="mx-auto max-w-5xl px-5 py-8 text-neutral-800"><header className="flex items-center justify-between"><a href="/extension" className="text-sm font-semibold">PARARI EXTENSIONS</a><PublicLocaleSelect locale={locale}/></header><section className="grid items-center gap-8 py-12 md:grid-cols-2"><div><h1 className="text-4xl font-bold">ENGLISH TEACHER</h1><p className="mt-5 text-lg leading-7">{ja?"いつもの教材を、教室の生徒に。STEPBOOKとTESTを使って、宿題の割当から学習進捗の確認まで。":"Assign your PARARI materials to CLASS students, and review STEPBOOK progress and TEST results."}</p><a href="/my/learning" className="mt-6 inline-block rounded-lg bg-sky-800 px-5 py-3 font-semibold text-white">{ja?"教材・課題を管理する":"Open learning dashboard"}</a><p className="mt-3 text-sm text-neutral-600">{ja?"教室・生徒・契約の管理はCLASSで行います。":"Manage schools, students and contracts in CLASS."}</p></div><img className="w-full rounded-xl" src="/english-teacher/opengraph-image" alt="ENGLISH TEACHER"/></section></main>;
}
