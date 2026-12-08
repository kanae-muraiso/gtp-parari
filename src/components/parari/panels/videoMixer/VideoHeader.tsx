"use client";
import Link from "next/link";
import {usePreferredUiLocale} from "@/components/parari/settings/PreferredUiLocale";
import PublicLocaleSelect from "@/components/parari/settings/PublicLocaleSelect";
import {localizedHref} from "@/lib/parari/i18n/locale";
import LogoutButton from "@/components/parari/navigation/LogoutButton";
export default function VideoHeader({title="My LOCAL",settings=false}:{title?:string;settings?:boolean}={}){
 const {t,locale}=usePreferredUiLocale("ja");
 return <header className="rounded-2xl border border-neutral-200 bg-white px-4 py-3">
  <div className="flex flex-wrap items-center justify-between gap-3"><Link href="/my/video-mixer" className="font-black tracking-[.18em] text-neutral-900">PARARI <span className="text-xs tracking-wider">LOCAL</span></Link><div className="flex flex-wrap items-center gap-2"><Link href={localizedHref("/extension",locale)} className="shrink-0 rounded-lg px-2 py-1.5 text-xs font-bold tracking-wide text-neutral-700 hover:bg-neutral-100">EXTENSIONS</Link><PublicLocaleSelect locale={locale} inPlace/><Link href={settings?"/my/video-mixer":"/my/video-mixer/settings"} className="rounded-full border border-neutral-200 px-3 py-2 text-xs font-semibold">{settings?"My LOCAL":t("common.settings")}</Link><LogoutButton returnTo={localizedHref("/extension",locale)}/></div></div>
  <h1 className="mt-3 text-lg font-bold">{title}</h1>
 </header>;
}
