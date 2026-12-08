"use client";
import { useSyncExternalStore,useEffect } from "react";
import {setPreferredUiLocale,getPreferredUiLocale,usePreferredUiLocale} from "./PreferredUiLocale";
import PublicLocaleSelect from "./PublicLocaleSelect";
import {LEGACY_UI_LANGUAGE_KEY,UI_LOCALE_EVENT,legacyUiLanguage,localizedHref} from "@/lib/parari/i18n/locale";
export type UiLanguage="ja"|"en";
const KEY=LEGACY_UI_LANGUAGE_KEY,EVENT=UI_LOCALE_EVENT;
function snapshot():UiLanguage{return legacyUiLanguage(getPreferredUiLocale());}
function subscribe(fn:()=>void){window.addEventListener(EVENT,fn);window.addEventListener("storage",fn);return()=>{window.removeEventListener(EVENT,fn);window.removeEventListener("storage",fn)}}
export function setUiLanguage(language:UiLanguage){try{localStorage.setItem(KEY,language)}catch{}window.dispatchEvent(new Event(EVENT));}
export function useUiLanguage(){const language=useSyncExternalStore(subscribe,snapshot,()=>"ja" as UiLanguage);return {language,t:(ja:string,en:string)=>language==="en"?en:ja,setLanguage:setUiLanguage};}
export function UiLanguageDocument(){const {locale}=usePreferredUiLocale("ja");useEffect(()=>{document.documentElement.lang=locale},[locale]);return null;}
export function UiLanguageSwitch(){const {locale}=usePreferredUiLocale("ja");return <PublicLocaleSelect locale={locale} inPlace/>;}
