"use client";
import { useSyncExternalStore,useEffect } from "react";
import {setPreferredUiLocale} from "./PreferredUiLocale";
import {LEGACY_UI_LANGUAGE_KEY,UI_LOCALE_EVENT} from "@/lib/parari/i18n/locale";
export type UiLanguage="ja"|"en";
const KEY=LEGACY_UI_LANGUAGE_KEY,EVENT=UI_LOCALE_EVENT;
function snapshot():UiLanguage{try{const saved=localStorage.getItem(KEY);if(saved==="ja"||saved==="en")return saved;return navigator.language.toLowerCase().startsWith("ja")?"ja":"en"}catch{return "ja"}}
function subscribe(fn:()=>void){window.addEventListener(EVENT,fn);window.addEventListener("storage",fn);return()=>{window.removeEventListener(EVENT,fn);window.removeEventListener("storage",fn)}}
export function setUiLanguage(language:UiLanguage){try{localStorage.setItem(KEY,language)}catch{}window.dispatchEvent(new Event(EVENT));}
export function useUiLanguage(){const language=useSyncExternalStore(subscribe,snapshot,()=>"ja" as UiLanguage);return {language,t:(ja:string,en:string)=>language==="en"?en:ja,setLanguage:setUiLanguage};}
export function UiLanguageDocument(){const {language}=useUiLanguage();useEffect(()=>{document.documentElement.lang=language},[language]);return null;}
export function UiLanguageSwitch(){const {language}=useUiLanguage();return <div role="group" aria-label="Language / 表示言語" className="inline-flex rounded-full border border-neutral-300 bg-white p-0.5 text-xs text-neutral-800">{(["ja","en"] as const).map(l=><button key={l} type="button" aria-pressed={language===l} onClick={()=>setPreferredUiLocale(l)} className={"rounded-full px-3 py-1.5 font-semibold "+(language===l?"bg-neutral-900 text-white":"hover:bg-neutral-100")}>{l==="ja"?"日本語":"English"}</button>)}</div>;}
