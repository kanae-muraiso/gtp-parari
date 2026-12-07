"use client";
import Link from "next/link";
import {UiLanguageSwitch,useUiLanguage} from "@/components/parari/settings/UiLanguage";
import LogoutButton from "@/components/parari/navigation/LogoutButton";
export default function VideoHeader({title="My VIDEO",settings=false}:{title?:string;settings?:boolean}={}){
 const {t}=useUiLanguage();
 return <header className="rounded-2xl border border-neutral-200 bg-white px-4 py-3">
  <div className="flex flex-wrap items-center justify-between gap-3"><Link href="/my/video-mixer" className="font-black tracking-[.18em] text-neutral-900">PARARI <span className="text-xs tracking-wider">VIDEO</span></Link><div className="flex flex-wrap items-center gap-2"><UiLanguageSwitch/><Link href={settings?"/my/video-mixer":"/my/video-mixer/settings"} className="rounded-full border border-neutral-200 px-3 py-2 text-xs font-semibold">{settings?"My VIDEO":t("設定","Settings")}</Link><LogoutButton returnTo="/video-mixer"/></div></div>
  <h1 className="mt-3 text-lg font-bold">{title}</h1>
 </header>;
}
